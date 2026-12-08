import { ELITE_AFFIX_META, ENEMIES, TIER_META, WEAPONS } from '@core/catalog';
import { resolveHeroSkin } from '@core/heroes';
import { ARENA_H, ARENA_W, clipRayToArena, GameEngine } from '@core/GameEngine';
import { solveTwoBoneIK } from '@core/ik';
import { ChapterId, EliteAffix, EnemyEntity, EnemyKind, EquippedWeapon, HeroId, HeroSkinDef, SkinAccessory, WeaponTier } from '@core/types';
import {
  drawHdWeaponInHand,
  drawHdWeaponInThumb,
  onHdWeaponSpriteReady,
  preloadHdWeaponSprites,
} from './weaponSprites';
import { drawLiveBossRig, drawMoonTwinRig } from './bossRig';
import { drawLiveEliteRig, drawLootGoblinRig } from './eliteRig';
import { drawLiveMobRig } from './mobRig';
import {
  ArenaEdgeBadgeKind,
  drawArenaEdgeBadge,
  drawArenaRewardOrb,
  drawHealPickupOrb,
  drawPlayerArenaBuffAuras,
  drawRiskAltarProp,
  drawSupplyCrateProp,
} from './arenaProps';
import { getActiveCustomVfxRenderer, getVisualProfile } from './visualProfile';

export const VIEW_W = 1120;
export const VIEW_H = 720;
/** 高清画质全端统一像素预算（约真 1080P = 210 万像素）：按各设备屏幕比例自动换算最优 DPR，零拉伸且绝不击穿浏览器 2D 管线带宽 */
export const HIGH_QUALITY_MAX_PIXELS = 2_100_000;

export function computeBudgetDpr(viewW: number, viewH: number, rawDpr: number, ecoMode: boolean): number {
  if (ecoMode) return 1;
  const safeRaw = Math.max(1, rawDpr || 1);
  const budgetDpr = Math.sqrt(HIGH_QUALITY_MAX_PIXELS / Math.max(1, viewW * viewH));
  const clamped = Math.max(1, Math.min(2, safeRaw, budgetDpr));
  return Math.round(clamped * 1000) / 1000;
}

export interface LogicalViewport {
  viewW: number;
  viewH: number;
  orientation: 'landscape' | 'portrait';
}

/**
 * 按真实屏幕宽高比动态计算逻辑视野尺寸，彻底杜绝横/竖屏与全面屏画面拉伸变形。
 * - 桌面 1120×720 保持经典 1120×720
 * - 手机横屏（如 844×390）保持舒适放大倍率并自然扩展左右视野
 * - 手机竖屏（如 390×844）以 520 宽为基准自然扩展上下视野，角色清晰不细长
 */
export function computeLogicalViewport(cssW: number, cssH: number): LogicalViewport {
  const safeW = Math.max(1, cssW);
  const safeH = Math.max(1, cssH);
  const aspect = safeW / safeH;

  if (aspect >= 1) {
    const baseH = safeH <= 520 ? 620 : VIEW_H;
    const viewW = Math.max(640, Math.round(baseH * aspect));
    return { viewW, viewH: baseH, orientation: 'landscape' };
  }

  const baseW = safeW <= 540 ? 520 : 680;
  const viewH = Math.max(640, Math.round(baseW / aspect));
  return { viewW: baseW, viewH, orientation: 'portrait' };
}

/**
 * 纯代码多关节程序化骨骼渲染器（零外部生图依赖）
 * - 2-Bone IK 双腿迈步 / 四足狼奔跑 / 二段折翼机械蝠
 * - 4 节物理围巾链 + 灵动眼球追踪
 * - 6 槽可视化手持武器（带猫爪手掌、3 阶段挥砍多边形 Smear 残影、弹簧后坐力与枪口闪光）
 */
export interface CameraBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  focusOffsetY: number;
}

/**
 * 计算带 HUD 安全留白（Overscan）的镜头边界：
 * 即使角色走到竞技场最顶边/最底边，角色与边界依然完整落在顶栏与底部操控区之间的清晰视野内，绝不被 HUD 或拇指遮挡。
 */
export function computeCameraBounds(
  viewW: number,
  viewH: number,
  orientation: 'landscape' | 'portrait',
  arenaW: number = ARENA_W,
  arenaH: number = ARENA_H,
): CameraBounds {
  const padTop = orientation === 'portrait' ? 190 : 88;
  const padBottom = orientation === 'portrait' ? 260 : 104;
  const padSide = orientation === 'portrait' ? 44 : 56;
  const focusOffsetY = orientation === 'portrait' ? 55 : 12;

  return {
    minX: -padSide,
    maxX: arenaW - viewW + padSide,
    minY: -padTop,
    maxY: arenaH - viewH + padBottom,
    focusOffsetY,
  };
}

interface GlyphSprite {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  adv: number;
}

export class RigRenderer {
  private ctx: CanvasRenderingContext2D;
  public viewW = VIEW_W;
  public viewH = VIEW_H;
  public orientation: 'landscape' | 'portrait' = 'landscape';
  private cssW = VIEW_W;
  private cssH = VIEW_H;
  /** 开发特效库等桌面大屏场景开启：1:1 原生像素清晰度（最高支持 2560×1440，零 CSS 放大发糊） */
  public nativeSharpness = false;
  private ecoMode = false;
  private dpr = 1;
  public camX = ARENA_W / 2 - VIEW_W / 2;
  public camY = ARENA_H / 2 - VIEW_H / 2;
  /** 预渲染离屏数字精灵图集（普通白/暴击金/灼烧橙/受击红）——彻底替代运行时 strokeText 消除卡顿 */
  private digitAtlases = new Map<string, Map<string, GlyphSprite>>();
  /** 状态文案离屏位图缓存（⚡电浆爆!/闪避! 等，LRU 最多 64 项） */
  private textBitmapCache = new Map<string, { canvas: HTMLCanvasElement; w: number; h: number }>();
  /** 预烘焙神阶霰弹炽焰漩涡与炽焰弹丸精灵（路线 B 2K 硬边 + 现网 main 原版双轨预烘焙，支持零开销热切换） */
  private flameVortexSprite: HTMLCanvasElement | null = null;
  private shotgunPelletSprite: HTMLCanvasElement | null = null;
  private empBlastCoreSprite: HTMLCanvasElement | null = null;
  private empBlastRingSprite: HTMLCanvasElement | null = null;
  /** 预烘焙三大元素共鸣专属 256×256 丝滑无刺贴图（火+雷电浆爆 / 火+冰淬裂晶爆 / 冰+雷磁锁六角力场） */
  private reactOverloadSprite: HTMLCanvasElement | null = null;
  private reactQuenchSprite: HTMLCanvasElement | null = null;
  private reactMaglockSprite: HTMLCanvasElement | null = null;
  /** 预烘焙 96×96 怪物元素附着边缘柔晕贴图（火/冰/雷/碎甲，1 次 drawImage 零卡顿） */
  private statusGlowSprites = new Map<string, HTMLCanvasElement>();
  /** 预烘焙 5 张英雄专属大招 320×320 / 256×256 高清底图（0 逐帧 createRadialGradient、0 setLineDash） */
  private ultFlameWheelSprite: HTMLCanvasElement | null = null;
  private ultThunderDomainSprite: HTMLCanvasElement | null = null;
  private ultShadowVoidSprite: HTMLCanvasElement | null = null;
  private ultFrostDomainSprite: HTMLCanvasElement | null = null;
  private ultCyberOverdriveSprite: HTMLCanvasElement | null = null;
  private classicFlameVortexSprite: HTMLCanvasElement | null = null;
  private classicShotgunPelletSprite: HTMLCanvasElement | null = null;
  /** 预烘焙单次贴图电浆激光束与端点辉光球（1 次 drawImage 替代 3 层 lineCap='round' 粗描边 + 多次 arc，彻底解决横屏双激光掉帧） */
  private laserBeamSprites = new Map<string, HTMLCanvasElement>();
  private laserOrbSprites = new Map<string, HTMLCanvasElement>();
  /** 预烘焙等离子/电浆爆冲击波环贴图（1 次 drawImage 替代 3 次圆弧绘制） */
  private plasmaRingSprites = new Map<string, HTMLCanvasElement>();
  /** 妖灵图鉴未解锁剪影复用离屏画布 */
  private enemySilhouetteCanvas: HTMLCanvasElement | null = null;
  /** 怪海自动 LOD 标志（同屏 > 48 只或省电模式自动省去次要装饰，100% 保留剪影与灵动动作） */
  private compactMobLod = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const c = canvas.getContext('2d');
    if (!c) throw new Error('Failed to get 2D canvas context');
    this.ctx = c;
    this.syncViewport(canvas.clientWidth || VIEW_W, canvas.clientHeight || VIEW_H, false);
    this.initDigitAtlases();
    this.initVfxSprites();
    preloadHdWeaponSprites();
    // 移动端 WebView GPU 上下文偶发回收恢复时，自动重设 DPR 矩阵并重建离屏精灵，根治“卡一下缩成左上角半屏”
    if (typeof canvas.addEventListener === 'function') {
      canvas.addEventListener('contextrestored', () => {
        this.applyCanvasResolution();
        this.initDigitAtlases();
        this.initVfxSprites();
      });
    }
  }

  private initVfxSprites(): void {
    if (typeof document === 'undefined') return;
    // 1. 128×128 路线 B 烈焰旋刃风暴贴图（3 道两头收尖的硬边旋涡炎刃，零粗圆头香肠弧，运行时单次 drawImage）
    const fv = document.createElement('canvas');
    fv.width = 128;
    fv.height = 128;
    const fctx = fv.getContext('2d');
    if (fctx) {
      fctx.translate(64, 64);
      const steps = 16;
      for (let k = 0; k < 3; k++) {
        const baseA = (k / 3) * Math.PI * 2;
        const span = 1.48;
        // 深暗烈焰切边
        fctx.fillStyle = '#9a3412';
        fctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const a = baseA + span * u;
          const r = 56;
          if (i === 0) fctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else fctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        for (let i = steps; i >= 0; i--) {
          const u = i / steps;
          const a = baseA + span * u;
          const taper = Math.pow(Math.sin(Math.PI * Math.pow(u, 1.25)), 0.72);
          const r = 56 - 16 * taper;
          fctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        fctx.closePath();
        fctx.fill();

        // 炽焰橙主体弯刃
        fctx.fillStyle = '#fb923c';
        fctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const a = baseA + span * u;
          const r = 54;
          if (i === 0) fctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else fctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        for (let i = steps; i >= 0; i--) {
          const u = i / steps;
          const a = baseA + span * u;
          const taper = Math.pow(Math.sin(Math.PI * Math.pow(u, 1.25)), 0.72);
          const r = 54 - 11.5 * taper;
          fctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        fctx.closePath();
        fctx.fill();

        // 金白锋利内刃核
        fctx.fillStyle = '#fef08a';
        fctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const a = baseA + span * (0.12 + u * 0.8);
          const r = 53;
          if (i === 0) fctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else fctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        for (let i = steps; i >= 0; i--) {
          const u = i / steps;
          const a = baseA + span * (0.12 + u * 0.8);
          const taper = Math.pow(Math.sin(Math.PI * u), 0.75);
          const r = 53 - 4.5 * taper;
          fctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        fctx.closePath();
        fctx.fill();
      }
      this.flameVortexSprite = fv;
    }

    // 2. 36×10 路线 B 高速炽热钢珠/曳光霰弹弹丸（紧致金属白热弹头 + 纤细超音速金焰曳光尾 + 微火花，告别臃肿胡萝卜）
    const sp = document.createElement('canvas');
    sp.width = 36;
    sp.height = 10;
    const sctx = sp.getContext('2d');
    if (sctx) {
      // 1) 纤细超音速曳光尾流（透明 → 炽琥珀 → 浅白金，高度仅 ~4px）
      const wakeGrad = sctx.createLinearGradient(2, 5, 31, 5);
      wakeGrad.addColorStop(0, 'rgba(251, 146, 60, 0)');
      wakeGrad.addColorStop(0.45, 'rgba(251, 146, 60, 0.52)');
      wakeGrad.addColorStop(0.82, 'rgba(254, 240, 138, 0.9)');
      wakeGrad.addColorStop(1, 'rgba(255, 255, 255, 0.98)');
      sctx.fillStyle = wakeGrad;
      sctx.beginPath();
      sctx.moveTo(31, 5);
      sctx.lineTo(25, 2.5);
      sctx.lineTo(3, 4.6);
      sctx.lineTo(3, 5.4);
      sctx.lineTo(25, 7.5);
      sctx.closePath();
      sctx.fill();

      // 2) 细长纯白中心曳光线
      const coreLine = sctx.createLinearGradient(11, 5, 32, 5);
      coreLine.addColorStop(0, 'rgba(255, 255, 255, 0)');
      coreLine.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
      sctx.strokeStyle = coreLine;
      sctx.lineWidth = 1.25;
      sctx.beginPath();
      sctx.moveTo(11, 5);
      sctx.lineTo(31, 5);
      sctx.stroke();

      // 3) 紧致高热霰弹弹丸头部（小巧锐利白热核 + 金晕）
      const headGlow = sctx.createRadialGradient(30.5, 5, 0.6, 30.5, 5, 4.4);
      headGlow.addColorStop(0, '#ffffff');
      headGlow.addColorStop(0.45, 'rgba(254, 240, 138, 0.92)');
      headGlow.addColorStop(0.8, 'rgba(249, 115, 22, 0.45)');
      headGlow.addColorStop(1, 'rgba(249, 115, 22, 0)');
      sctx.fillStyle = headGlow;
      sctx.beginPath();
      sctx.arc(30.5, 5, 4.4, 0, Math.PI * 2);
      sctx.fill();

      sctx.fillStyle = '#ffffff';
      sctx.beginPath();
      sctx.moveTo(34.5, 5);
      sctx.lineTo(30.2, 3.2);
      sctx.lineTo(27.2, 5);
      sctx.lineTo(30.2, 6.8);
      sctx.closePath();
      sctx.fill();

      // 4) 2 粒超音速伴飞微火花
      sctx.fillStyle = 'rgba(254, 240, 138, 0.78)';
      sctx.fillRect(16, 2.2, 2.2, 1);
      sctx.fillRect(10, 6.9, 1.8, 1);
      this.shotgunPelletSprite = sp;
    }

    // 2A. 256×256 路线 B 雷鸣手雷无刺高压电浆爆裂核心 + 双层流光电离波贴图（运行时仅 2~3 次 drawImage，零尖刺、零掉帧）
    const ec = document.createElement('canvas');
    ec.width = 256;
    ec.height = 256;
    const ectx = ec.getContext('2d');
    if (ectx) {
      ectx.translate(128, 128);
      // 柔和连贯的高压电浆火球穹顶（纯白核 → 炽金 → 电青 → 靛蓝外晕，完全无割裂圆点）
      const dome = ectx.createRadialGradient(0, 0, 4, 0, 0, 118);
      dome.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
      dome.addColorStop(0.24, 'rgba(254, 240, 138, 0.86)');
      dome.addColorStop(0.52, 'rgba(56, 189, 248, 0.52)');
      dome.addColorStop(0.78, 'rgba(99, 102, 241, 0.18)');
      dome.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ectx.fillStyle = dome;
      ectx.beginPath();
      ectx.arc(0, 0, 118, 0, Math.PI * 2);
      ectx.fill();

      // 内部 5 团柔和融合的体积热流云（径向渐变无缝过渡，增加能量涌动层次）
      ectx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + 0.35;
        const cx = Math.cos(a) * 32;
        const cy = Math.sin(a) * 32;
        const puff = ectx.createRadialGradient(cx, cy, 2, cx, cy, 44);
        if (k % 2 === 0) {
          puff.addColorStop(0, 'rgba(253, 224, 71, 0.42)');
          puff.addColorStop(0.55, 'rgba(251, 146, 60, 0.16)');
          puff.addColorStop(1, 'rgba(251, 146, 60, 0)');
        } else {
          puff.addColorStop(0, 'rgba(125, 211, 252, 0.42)');
          puff.addColorStop(0.55, 'rgba(56, 189, 248, 0.16)');
          puff.addColorStop(1, 'rgba(56, 189, 248, 0)');
        }
        ectx.fillStyle = puff;
        ectx.beginPath();
        ectx.arc(cx, cy, 44, 0, Math.PI * 2);
        ectx.fill();
      }
      this.empBlastCoreSprite = ec;
    }

    const er = document.createElement('canvas');
    er.width = 256;
    er.height = 256;
    const rctx = er.getContext('2d');
    if (rctx) {
      rctx.translate(128, 128);
      // 1. 丝滑柔和的外环电青辉光带（无锯齿、无毛刺）
      const halo = rctx.createRadialGradient(0, 0, 82, 0, 0, 122);
      halo.addColorStop(0, 'rgba(56, 189, 248, 0)');
      halo.addColorStop(0.52, 'rgba(56, 189, 248, 0.42)');
      halo.addColorStop(0.72, 'rgba(125, 211, 252, 0.28)');
      halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
      rctx.fillStyle = halo;
      rctx.beginPath();
      rctx.arc(0, 0, 122, 0, Math.PI * 2);
      rctx.fill();

      // 2. 光滑高锐度外电离主环 + 纯白前缘高光环
      rctx.strokeStyle = 'rgba(56, 189, 248, 0.92)';
      rctx.lineWidth = 5.5;
      rctx.beginPath();
      rctx.arc(0, 0, 104, 0, Math.PI * 2);
      rctx.stroke();

      rctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      rctx.lineWidth = 2.1;
      rctx.beginPath();
      rctx.arc(0, 0, 104, 0, Math.PI * 2);
      rctx.stroke();

      // 3. 内侧 3 道丝滑收尖的液态电浆流光弧（贴合圆弧优雅涌动，绝无折线刺！）
      const arcSteps = 18;
      for (let k = 0; k < 3; k++) {
        const baseA = (k / 3) * Math.PI * 2;
        const span = 1.28;
        rctx.fillStyle = k === 0 ? 'rgba(253, 224, 71, 0.88)' : 'rgba(103, 232, 249, 0.82)';
        rctx.beginPath();
        for (let i = 0; i <= arcSteps; i++) {
          const u = i / arcSteps;
          const a = baseA + span * u;
          const x = Math.cos(a) * 99;
          const y = Math.sin(a) * 99;
          if (i === 0) rctx.moveTo(x, y);
          else rctx.lineTo(x, y);
        }
        for (let i = arcSteps; i >= 0; i--) {
          const u = i / arcSteps;
          const a = baseA + span * u;
          const taper = Math.pow(Math.sin(Math.PI * u), 0.8);
          const rr = 99 - 9.5 * taper;
          rctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        rctx.closePath();
        rctx.fill();
      }

      // 4. 内层谐波炽金副环
      rctx.strokeStyle = 'rgba(253, 224, 71, 0.62)';
      rctx.lineWidth = 2.4;
      rctx.beginPath();
      rctx.arc(0, 0, 78, 0, Math.PI * 2);
      rctx.stroke();
      this.empBlastRingSprite = er;
    }

    // 2B-1. 256×256 三大元素共鸣专属贴图（电浆爆 / 淬裂 / 磁锁 —— 丝滑无刺、1~2 次 drawImage 极速出图）
    const ro = document.createElement('canvas');
    ro.width = 256;
    ro.height = 256;
    const roctx = ro.getContext('2d');
    if (roctx) {
      roctx.translate(128, 128);
      // ⚡ 电浆爆（火 + 雷）：炽橙金热能超载穹顶 + 双层热浪环 + 3 道顺滑炽焰电弧流
      const grad = roctx.createRadialGradient(0, 0, 6, 0, 0, 118);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
      grad.addColorStop(0.24, 'rgba(254, 240, 138, 0.88)');
      grad.addColorStop(0.5, 'rgba(249, 115, 22, 0.56)');
      grad.addColorStop(0.76, 'rgba(225, 29, 72, 0.22)');
      grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      roctx.fillStyle = grad;
      roctx.beginPath();
      roctx.arc(0, 0, 118, 0, Math.PI * 2);
      roctx.fill();

      roctx.strokeStyle = 'rgba(251, 146, 60, 0.94)';
      roctx.lineWidth = 6;
      roctx.beginPath();
      roctx.arc(0, 0, 104, 0, Math.PI * 2);
      roctx.stroke();
      roctx.strokeStyle = 'rgba(254, 240, 138, 0.95)';
      roctx.lineWidth = 2.2;
      roctx.beginPath();
      roctx.arc(0, 0, 104, 0, Math.PI * 2);
      roctx.stroke();

      const steps = 18;
      for (let k = 0; k < 3; k++) {
        const baseA = (k / 3) * Math.PI * 2;
        const span = 1.35;
        roctx.fillStyle = k === 0 ? 'rgba(255, 255, 255, 0.9)' : 'rgba(253, 224, 71, 0.85)';
        roctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const a = baseA + span * u;
          if (i === 0) roctx.moveTo(Math.cos(a) * 95, Math.sin(a) * 95);
          else roctx.lineTo(Math.cos(a) * 95, Math.sin(a) * 95);
        }
        for (let i = steps; i >= 0; i--) {
          const u = i / steps;
          const a = baseA + span * u;
          const taper = Math.pow(Math.sin(Math.PI * u), 0.78);
          const rr = 95 - 12 * taper;
          roctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        roctx.closePath();
        roctx.fill();
      }
      this.reactOverloadSprite = ro;
    }

    const rq = document.createElement('canvas');
    rq.width = 256;
    rq.height = 256;
    const rqctx = rq.getContext('2d');
    if (rqctx) {
      rqctx.translate(128, 128);
      // 🔥 淬裂（火 + 冰）：冰蓝与绯红双色热震裂晶绽放（6 枚切面冰火晶瓣 + 蒸汽白闪核 + 双色交织环）
      const steam = rqctx.createRadialGradient(0, 0, 4, 0, 0, 104);
      steam.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
      steam.addColorStop(0.32, 'rgba(165, 243, 252, 0.62)');
      steam.addColorStop(0.62, 'rgba(244, 63, 94, 0.34)');
      steam.addColorStop(1, 'rgba(244, 63, 94, 0)');
      rqctx.fillStyle = steam;
      rqctx.beginPath();
      rqctx.arc(0, 0, 104, 0, Math.PI * 2);
      rqctx.fill();

      // 半冰半火对冲外环
      rqctx.lineWidth = 4.5;
      rqctx.strokeStyle = 'rgba(103, 232, 249, 0.92)';
      rqctx.beginPath();
      rqctx.arc(0, 0, 96, -Math.PI * 0.45, Math.PI * 0.45);
      rqctx.stroke();
      rqctx.strokeStyle = 'rgba(251, 113, 133, 0.92)';
      rqctx.beginPath();
      rqctx.arc(0, 0, 96, Math.PI * 0.55, Math.PI * 1.45);
      rqctx.stroke();

      // 6 枚切面冰火淬裂晶瓣（交替冰青/绯红，带纯白高光脊）
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        rqctx.save();
        rqctx.rotate(a);
        rqctx.fillStyle = k % 2 === 0 ? 'rgba(103, 232, 249, 0.9)' : 'rgba(251, 113, 133, 0.9)';
        rqctx.beginPath();
        rqctx.moveTo(26, 0);
        rqctx.lineTo(66, -12);
        rqctx.lineTo(106, 0);
        rqctx.lineTo(66, 12);
        rqctx.closePath();
        rqctx.fill();

        rqctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        rqctx.beginPath();
        rqctx.moveTo(34, 0);
        rqctx.lineTo(66, -4.5);
        rqctx.lineTo(96, 0);
        rqctx.lineTo(66, 4.5);
        rqctx.closePath();
        rqctx.fill();
        rqctx.restore();
      }
      this.reactQuenchSprite = rq;
    }

    const rm = document.createElement('canvas');
    rm.width = 256;
    rm.height = 256;
    const rmctx = rm.getContext('2d');
    if (rmctx) {
      rmctx.translate(128, 128);
      // ❄️ 磁锁（冰 + 雷）：极光青 + 电金六边形赛博电磁寒霜锁阵（6 顶点辉晶 + 双同心定身环）
      const field = rmctx.createRadialGradient(0, 0, 12, 0, 0, 114);
      field.addColorStop(0, 'rgba(224, 242, 254, 0.48)');
      field.addColorStop(0.55, 'rgba(56, 189, 248, 0.34)');
      field.addColorStop(0.85, 'rgba(192, 132, 252, 0.22)');
      field.addColorStop(1, 'rgba(56, 189, 248, 0)');
      rmctx.fillStyle = field;
      rmctx.beginPath();
      rmctx.arc(0, 0, 114, 0, Math.PI * 2);
      rmctx.fill();

      // 外层青白六边形锁框 + 内层金色反向六边形
      for (let layer = 0; layer < 2; layer++) {
        const rad = layer === 0 ? 102 : 76;
        const rot = layer === 0 ? 0 : Math.PI / 6;
        rmctx.strokeStyle = layer === 0 ? 'rgba(103, 232, 249, 0.95)' : 'rgba(253, 224, 71, 0.85)';
        rmctx.lineWidth = layer === 0 ? 4.2 : 2.6;
        rmctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + rot;
          const x = Math.cos(a) * rad;
          const y = Math.sin(a) * rad;
          if (k === 0) rmctx.moveTo(x, y);
          else rmctx.lineTo(x, y);
        }
        rmctx.closePath();
        rmctx.stroke();
      }

      // 6 枚六边形顶点纯白锁扣菱晶
      rmctx.fillStyle = '#ffffff';
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const vx = Math.cos(a) * 102;
        const vy = Math.sin(a) * 102;
        rmctx.beginPath();
        rmctx.moveTo(vx, vy - 8);
        rmctx.lineTo(vx + 6, vy);
        rmctx.lineTo(vx, vy + 8);
        rmctx.lineTo(vx - 6, vy);
        rmctx.closePath();
        rmctx.fill();
      }

      // 圆润内电离稳态环
      rmctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      rmctx.lineWidth = 2.0;
      rmctx.beginPath();
      rmctx.arc(0, 0, 90, 0, Math.PI * 2);
      rmctx.stroke();
      this.reactMaglockSprite = rm;
    }

    // 2B-2. 预烘焙 96×96 怪物元素附着边缘柔晕贴图（中心半透镂空保剪影清晰，外缘泛色）
    this.statusGlowSprites.clear();
    const statusSpecs: Array<[string, string, string]> = [
      ['fire', 'rgba(251, 146, 60, 0.52)', 'rgba(239, 68, 68, 0.18)'],
      ['ice', 'rgba(103, 232, 249, 0.5)', 'rgba(56, 189, 248, 0.16)'],
      ['thunder', 'rgba(253, 224, 71, 0.48)', 'rgba(56, 189, 248, 0.18)'],
      ['shatter', 'rgba(192, 132, 252, 0.52)', 'rgba(168, 85, 247, 0.18)'],
    ];
    for (const [key, midCol, outerCol] of statusSpecs) {
      const sc = document.createElement('canvas');
      sc.width = 96;
      sc.height = 96;
      const gctx = sc.getContext('2d');
      if (gctx) {
        const g = gctx.createRadialGradient(48, 48, 16, 48, 48, 46);
        g.addColorStop(0, 'rgba(0, 0, 0, 0)');
        g.addColorStop(0.55, midCol);
        g.addColorStop(0.8, outerCol);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        gctx.fillStyle = g;
        gctx.beginPath();
        gctx.arc(48, 48, 46, 0, Math.PI * 2);
        gctx.fill();
        this.statusGlowSprites.set(key, sc);
      }
    }

    // 2B-3. 预烘焙 5 张英雄专属奥义大招高清贴图（赤焰狐忍 / 雷霆机甲猫 / 影皇灵猫 / 霜月剑猫 / 星穹双枪兔）
    // (1) 赤焰狐忍 · 焚天炎轮（320×320：6 道九尾狐火螺旋流焰 + 金色神社印环）
    const ufw = document.createElement('canvas');
    ufw.width = 320;
    ufw.height = 320;
    const ufwCtx = ufw.getContext('2d');
    if (ufwCtx) {
      ufwCtx.translate(160, 160);
      const bg = ufwCtx.createRadialGradient(0, 0, 38, 0, 0, 152);
      bg.addColorStop(0, 'rgba(251, 146, 60, 0)');
      bg.addColorStop(0.58, 'rgba(234, 88, 12, 0.24)');
      bg.addColorStop(0.84, 'rgba(251, 146, 60, 0.42)');
      bg.addColorStop(0.95, 'rgba(244, 63, 94, 0.2)');
      bg.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ufwCtx.fillStyle = bg;
      ufwCtx.beginPath();
      ufwCtx.arc(0, 0, 152, 0, Math.PI * 2);
      ufwCtx.fill();

      // 6 道优雅卷曲的九尾狐火螺旋焰带
      const segs = 20;
      for (let k = 0; k < 6; k++) {
        const baseA = (k / 6) * Math.PI * 2;
        const span = 1.05;
        ufwCtx.fillStyle = k % 2 === 0 ? 'rgba(251, 146, 60, 0.78)' : 'rgba(244, 63, 94, 0.68)';
        ufwCtx.beginPath();
        for (let i = 0; i <= segs; i++) {
          const u = i / segs;
          const a = baseA + span * u;
          const rad = 112 + u * 30;
          if (i === 0) ufwCtx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ufwCtx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        for (let i = segs; i >= 0; i--) {
          const u = i / segs;
          const a = baseA + span * u;
          const taper = Math.pow(Math.sin(Math.PI * u), 0.75);
          const rad = 112 + u * 30 - 19 * taper;
          ufwCtx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ufwCtx.closePath();
        ufwCtx.fill();

        // 炽金内焰脊线
        ufwCtx.strokeStyle = 'rgba(254, 240, 138, 0.9)';
        ufwCtx.lineWidth = 2.2;
        ufwCtx.beginPath();
        for (let i = 2; i <= segs - 2; i++) {
          const u = i / segs;
          const a = baseA + span * u;
          const rad = 109 + u * 29;
          if (i === 2) ufwCtx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ufwCtx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ufwCtx.stroke();
      }

      ufwCtx.strokeStyle = 'rgba(254, 240, 138, 0.76)';
      ufwCtx.lineWidth = 2.6;
      ufwCtx.beginPath();
      ufwCtx.arc(0, 0, 134, 0, Math.PI * 2);
      ufwCtx.stroke();
      ufwCtx.strokeStyle = 'rgba(251, 146, 60, 0.55)';
      ufwCtx.lineWidth = 1.8;
      ufwCtx.beginPath();
      ufwCtx.arc(0, 0, 96, 0, Math.PI * 2);
      ufwCtx.stroke();
      this.ultFlameWheelSprite = ufw;
    }

    // (2) 雷霆机甲猫 · 天雷劫域（320×320：赛博轨道雷达刻度环 + 内六角雷暴定位网 + 4 主信标菱晶）
    const utd = document.createElement('canvas');
    utd.width = 320;
    utd.height = 320;
    const utdCtx = utd.getContext('2d');
    if (utdCtx) {
      utdCtx.translate(160, 160);
      const bg = utdCtx.createRadialGradient(0, 0, 14, 0, 0, 152);
      bg.addColorStop(0, 'rgba(56, 189, 248, 0.2)');
      bg.addColorStop(0.65, 'rgba(250, 204, 21, 0.1)');
      bg.addColorStop(0.92, 'rgba(56, 189, 248, 0.22)');
      bg.addColorStop(1, 'rgba(56, 189, 248, 0)');
      utdCtx.fillStyle = bg;
      utdCtx.beginPath();
      utdCtx.arc(0, 0, 152, 0, Math.PI * 2);
      utdCtx.fill();

      // 外围全息分段刻度环（预烘焙 24 段圆弧，运行期零 setLineDash 开销！）
      utdCtx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
      utdCtx.lineWidth = 3.2;
      for (let k = 0; k < 24; k++) {
        const a0 = (k / 24) * Math.PI * 2;
        utdCtx.beginPath();
        utdCtx.arc(0, 0, 144, a0, a0 + 0.17);
        utdCtx.stroke();
      }
      // 内侧青蓝轨道定位圈 + 48 枚精密雷达刻度线
      utdCtx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      utdCtx.lineWidth = 2.0;
      utdCtx.beginPath();
      utdCtx.arc(0, 0, 132, 0, Math.PI * 2);
      utdCtx.stroke();

      utdCtx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
      utdCtx.lineWidth = 1.5;
      for (let k = 0; k < 36; k++) {
        const a = (k / 36) * Math.PI * 2;
        const inner = k % 3 === 0 ? 120 : 126;
        utdCtx.beginPath();
        utdCtx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        utdCtx.lineTo(Math.cos(a) * 132, Math.sin(a) * 132);
        utdCtx.stroke();
      }

      // 内六角轨道雷暴瞄准格
      utdCtx.strokeStyle = 'rgba(56, 189, 248, 0.48)';
      utdCtx.lineWidth = 1.8;
      utdCtx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        if (k === 0) utdCtx.moveTo(Math.cos(a) * 96, Math.sin(a) * 96);
        else utdCtx.lineTo(Math.cos(a) * 96, Math.sin(a) * 96);
      }
      utdCtx.closePath();
      utdCtx.stroke();

      // 4 枚主方向金色信标节点
      utdCtx.fillStyle = '#fef08a';
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2;
        const nx = Math.cos(a) * 144;
        const ny = Math.sin(a) * 144;
        utdCtx.beginPath();
        utdCtx.moveTo(nx, ny - 7);
        utdCtx.lineTo(nx + 7, ny);
        utdCtx.lineTo(nx, ny + 7);
        utdCtx.lineTo(nx - 7, ny);
        utdCtx.closePath();
        utdCtx.fill();
      }
      this.ultThunderDomainSprite = utd;
    }

    // (3) 影皇灵猫 · 影界绝狱（320×320：深邃黑洞引力井 + 6 道渐粗向心吸积暗紫丝流 + 破碎虚空裂界外环）
    const usv = document.createElement('canvas');
    usv.width = 320;
    usv.height = 320;
    const usvCtx = usv.getContext('2d');
    if (usvCtx) {
      usvCtx.translate(160, 160);
      // 1) 深邃虚空引力井底晕（全域保持深邃暗紫渊底，外圈不发白发雾，衬托中央黄金光晕与纤细流线）
      const voidGrad = usvCtx.createRadialGradient(0, 0, 12, 0, 0, 154);
      voidGrad.addColorStop(0, 'rgba(3, 1, 10, 0.98)');
      voidGrad.addColorStop(0.24, 'rgba(10, 4, 24, 0.90)');
      voidGrad.addColorStop(0.58, 'rgba(24, 8, 54, 0.62)');
      voidGrad.addColorStop(0.82, 'rgba(46, 16, 101, 0.42)');
      voidGrad.addColorStop(0.94, 'rgba(88, 28, 135, 0.14)');
      voidGrad.addColorStop(1, 'rgba(76, 29, 149, 0)');
      usvCtx.fillStyle = voidGrad;
      usvCtx.beginPath();
      usvCtx.arc(0, 0, 154, 0, Math.PI * 2);
      usvCtx.fill();

      // 2) 6 道不等粗向心对数吸积丝流（恢复改版第一版纤细单线：4 紫 + 2 细金流，不喧宾夺主）
      const spSegs = 26;
      for (let k = 0; k < 6; k++) {
        const baseA = (k / 6) * Math.PI * 2;
        const isGold = k === 1 || k === 4;
        for (let i = 0; i < spSegs; i++) {
          const u0 = i / spSegs;
          const u1 = (i + 1) / spSegs;
          const a0 = baseA + u0 * 2.55;
          const a1 = baseA + u1 * 2.55;
          const r0 = 144 * Math.pow(1 - u0 * 0.82, 0.92);
          const r1 = 144 * Math.pow(1 - u1 * 0.82, 0.92);
          const alphaSeg = Math.sin(u0 * Math.PI) * (isGold ? 0.62 : 0.78);
          usvCtx.strokeStyle = isGold
            ? `rgba(253, 224, 71, ${alphaSeg.toFixed(3)})`
            : `rgba(192, 132, 252, ${alphaSeg.toFixed(3)})`;
          usvCtx.lineWidth = (isGold ? 1.5 : 2.5) * (0.35 + u0 * 0.95);
          usvCtx.lineCap = 'round';
          usvCtx.beginPath();
          usvCtx.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0);
          usvCtx.lineTo(Math.cos(a1) * r1, Math.sin(a1) * r1);
          usvCtx.stroke();
        }
      }

      // 3) 柔光渐隐虚空外沿（深邃克制的引力薄雾 + 6 道两端收尖渐隐流线弧 + 6 枚顺旋切线微拖尾金尘）
      const rimHaze = usvCtx.createRadialGradient(0, 0, 128, 0, 0, 155);
      rimHaze.addColorStop(0, 'rgba(109, 40, 217, 0)');
      rimHaze.addColorStop(0.55, 'rgba(139, 92, 246, 0.08)');
      rimHaze.addColorStop(0.78, 'rgba(168, 85, 247, 0.05)');
      rimHaze.addColorStop(1, 'rgba(109, 40, 217, 0)');
      usvCtx.fillStyle = rimHaze;
      usvCtx.beginPath();
      usvCtx.arc(0, 0, 155, 0, Math.PI * 2);
      usvCtx.fill();

      // 3B) 6 道两端平滑收尖并渐隐的虚空流线外弧（略带 2px 向心收束弧势，清晰标示判定范围却毫不生硬）
      const rimSegs = 14;
      usvCtx.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        const aStart = (k / 6) * Math.PI * 2 + 0.06;
        const aSpan = 0.84;
        for (let i = 0; i < rimSegs; i++) {
          const t0 = i / rimSegs;
          const t1 = (i + 1) / rimSegs;
          const tm = (t0 + t1) * 0.5;
          const taper = Math.sin(tm * Math.PI);
          const aa0 = aStart + t0 * aSpan;
          const aa1 = aStart + t1 * aSpan;
          const rr0 = 145 - t0 * 2.4;
          const rr1 = 145 - t1 * 2.4;
          const x0 = Math.cos(aa0) * rr0;
          const y0 = Math.sin(aa0) * rr0;
          const x1 = Math.cos(aa1) * rr1;
          const y1 = Math.sin(aa1) * rr1;

          usvCtx.strokeStyle = `rgba(168, 85, 247, ${(taper * 0.68).toFixed(3)})`;
          usvCtx.lineWidth = 0.35 + taper * 1.85;
          usvCtx.beginPath();
          usvCtx.moveTo(x0, y0);
          usvCtx.lineTo(x1, y1);
          usvCtx.stroke();

          if (tm > 0.25 && tm < 0.75) {
            const coreT = Math.sin(((tm - 0.25) / 0.5) * Math.PI);
            usvCtx.strokeStyle = `rgba(233, 213, 255, ${(coreT * 0.42).toFixed(3)})`;
            usvCtx.lineWidth = 0.75 * coreT;
            usvCtx.beginPath();
            usvCtx.moveTo(x0, y0);
            usvCtx.lineTo(x1, y1);
            usvCtx.stroke();
          }
        }
      }

      // 3C) 6 枚顺旋切线微拖尾金尘（替代孤立朝外小菱形，沿旋转切线略微向内收束，与吸积旋涡动势完全统一）
      const moteSegs = 6;
      for (let k = 0; k < 6; k++) {
        const headA = (k / 6) * Math.PI * 2 - 0.02;
        const tailSpan = 0.22;
        for (let i = 0; i < moteSegs; i++) {
          const u0 = i / moteSegs; // 0(头部) -> 1(尾部消散)
          const u1 = (i + 1) / moteSegs;
          const aa0 = headA + u0 * tailSpan;
          const aa1 = headA + u1 * tailSpan;
          const rr0 = 143.2 + u0 * 2.4; // 头部略偏内、尾部略偏外，呈现被吸入旋转轨迹
          const rr1 = 143.2 + u1 * 2.4;
          const fadeTail = Math.pow(1 - u0, 1.5);
          usvCtx.strokeStyle = `rgba(253, 224, 71, ${(fadeTail * 0.78).toFixed(3)})`;
          usvCtx.lineWidth = 0.3 + fadeTail * 1.45;
          usvCtx.beginPath();
          usvCtx.moveTo(Math.cos(aa0) * rr0, Math.sin(aa0) * rr0);
          usvCtx.lineTo(Math.cos(aa1) * rr1, Math.sin(aa1) * rr1);
          usvCtx.stroke();
        }
        const hx = Math.cos(headA) * 143.2;
        const hy = Math.sin(headA) * 143.2;
        usvCtx.fillStyle = 'rgba(254, 240, 138, 0.88)';
        usvCtx.beginPath();
        usvCtx.arc(hx, hy, 1.65, 0, Math.PI * 2);
        usvCtx.fill();
        usvCtx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        usvCtx.beginPath();
        usvCtx.arc(hx, hy, 0.85, 0, Math.PI * 2);
        usvCtx.fill();
      }
      this.ultShadowVoidSprite = usv;
    }

    // (4) 霜月剑猫 · 极寒冰域（320×320：六瓣切面霜月冰莲曼陀罗法阵 + 双银青月环）
    const ufd = document.createElement('canvas');
    ufd.width = 320;
    ufd.height = 320;
    const ufdCtx = ufd.getContext('2d');
    if (ufdCtx) {
      ufdCtx.translate(160, 160);
      const mist = ufdCtx.createRadialGradient(0, 0, 12, 0, 0, 152);
      mist.addColorStop(0, 'rgba(224, 242, 254, 0.32)');
      mist.addColorStop(0.58, 'rgba(56, 189, 248, 0.2)');
      mist.addColorStop(0.88, 'rgba(103, 232, 249, 0.26)');
      mist.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ufdCtx.fillStyle = mist;
      ufdCtx.beginPath();
      ufdCtx.arc(0, 0, 152, 0, Math.PI * 2);
      ufdCtx.fill();

      // 双层银青寒月外环
      ufdCtx.strokeStyle = 'rgba(103, 232, 249, 0.9)';
      ufdCtx.lineWidth = 3.2;
      ufdCtx.beginPath();
      ufdCtx.arc(0, 0, 144, 0, Math.PI * 2);
      ufdCtx.stroke();
      ufdCtx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
      ufdCtx.lineWidth = 1.6;
      ufdCtx.beginPath();
      ufdCtx.arc(0, 0, 132, 0, Math.PI * 2);
      ufdCtx.stroke();

      // 6 瓣切面霜月冰莲晶矛 + 内交错六角晶环
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        ufdCtx.save();
        ufdCtx.rotate(a);
        ufdCtx.fillStyle = 'rgba(186, 230, 253, 0.42)';
        ufdCtx.strokeStyle = 'rgba(224, 242, 254, 0.9)';
        ufdCtx.lineWidth = 1.6;
        ufdCtx.beginPath();
        ufdCtx.moveTo(142, 0);
        ufdCtx.lineTo(86, -15);
        ufdCtx.lineTo(24, 0);
        ufdCtx.lineTo(86, 15);
        ufdCtx.closePath();
        ufdCtx.fill();
        ufdCtx.stroke();

        // 中脊纯白冰光
        ufdCtx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ufdCtx.lineWidth = 1.8;
        ufdCtx.beginPath();
        ufdCtx.moveTo(30, 0);
        ufdCtx.lineTo(136, 0);
        ufdCtx.stroke();
        ufdCtx.restore();
      }
      // 交错 6 枚副冰晶花瓣
      ufdCtx.strokeStyle = 'rgba(125, 211, 252, 0.7)';
      ufdCtx.lineWidth = 1.6;
      ufdCtx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
        if (k === 0) ufdCtx.moveTo(Math.cos(a) * 102, Math.sin(a) * 102);
        else ufdCtx.lineTo(Math.cos(a) * 102, Math.sin(a) * 102);
      }
      ufdCtx.closePath();
      ufdCtx.stroke();
      this.ultFrostDomainSprite = ufd;
    }

    // (5) 星穹双枪兔 · 星穹狂潮（256×256：青粉霓虹赛博超频仪表环 + 双加速器扫弧 + 四角锁框）
    const uco = document.createElement('canvas');
    uco.width = 256;
    uco.height = 256;
    const ucoCtx = uco.getContext('2d');
    if (ucoCtx) {
      ucoCtx.translate(128, 128);
      const glow = ucoCtx.createRadialGradient(0, 0, 62, 0, 0, 120);
      glow.addColorStop(0, 'rgba(34, 211, 238, 0)');
      glow.addColorStop(0.58, 'rgba(34, 211, 238, 0.22)');
      glow.addColorStop(0.82, 'rgba(244, 114, 182, 0.28)');
      glow.addColorStop(1, 'rgba(244, 114, 182, 0)');
      ucoCtx.fillStyle = glow;
      ucoCtx.beginPath();
      ucoCtx.arc(0, 0, 120, 0, Math.PI * 2);
      ucoCtx.fill();

      // 双色赛博超频外扫弧（霓虹青 + 电音品红）
      ucoCtx.lineWidth = 4.2;
      ucoCtx.lineCap = 'round';
      ucoCtx.strokeStyle = 'rgba(34, 211, 238, 0.94)';
      ucoCtx.beginPath();
      ucoCtx.arc(0, 0, 106, -0.8, 0.8);
      ucoCtx.stroke();
      ucoCtx.beginPath();
      ucoCtx.arc(0, 0, 106, Math.PI - 0.8, Math.PI + 0.8);
      ucoCtx.stroke();

      ucoCtx.strokeStyle = 'rgba(244, 114, 182, 0.94)';
      ucoCtx.beginPath();
      ucoCtx.arc(0, 0, 96, Math.PI * 0.5 - 0.72, Math.PI * 0.5 + 0.72);
      ucoCtx.stroke();
      ucoCtx.beginPath();
      ucoCtx.arc(0, 0, 96, -Math.PI * 0.5 - 0.72, -Math.PI * 0.5 + 0.72);
      ucoCtx.stroke();

      // 24 格超频转速刻度
      ucoCtx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ucoCtx.lineWidth = 1.8;
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        const rIn = k % 2 === 0 ? 80 : 84;
        ucoCtx.beginPath();
        ucoCtx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
        ucoCtx.lineTo(Math.cos(a) * 89, Math.sin(a) * 89);
        ucoCtx.stroke();
      }
      this.ultCyberOverdriveSprite = uco;
    }

    // 2B. 现网原版（main 分支）128×128 烈焰漩涡 + 36×16 炽焰霰弹贴图（供 VisualProfile 热切换 100% 真实对比）
    const cfv = document.createElement('canvas');
    cfv.width = 128;
    cfv.height = 128;
    const cfctx = cfv.getContext('2d');
    if (cfctx) {
      cfctx.translate(64, 64);
      cfctx.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        const baseA = (k / 3) * Math.PI * 2;
        cfctx.strokeStyle = 'rgba(251, 146, 60, 0.35)';
        cfctx.lineWidth = 15;
        cfctx.beginPath();
        cfctx.arc(0, 0, 50, baseA, baseA + 1.38);
        cfctx.stroke();

        cfctx.strokeStyle = '#fb923c';
        cfctx.lineWidth = 9;
        cfctx.beginPath();
        cfctx.arc(0, 0, 50, baseA, baseA + 1.35);
        cfctx.stroke();

        cfctx.strokeStyle = '#fef08a';
        cfctx.lineWidth = 3.5;
        cfctx.beginPath();
        cfctx.arc(0, 0, 43, baseA + 0.14, baseA + 1.15);
        cfctx.stroke();
      }
      this.classicFlameVortexSprite = cfv;
    }

    const csp = document.createElement('canvas');
    csp.width = 28;
    csp.height = 10;
    const csctx = csp.getContext('2d');
    if (csctx) {
      const grad = csctx.createLinearGradient(2, 5, 24, 5);
      grad.addColorStop(0, 'rgba(249, 115, 22, 0)');
      grad.addColorStop(0.55, 'rgba(251, 146, 60, 0.72)');
      grad.addColorStop(1, '#fef08a');
      csctx.strokeStyle = grad;
      csctx.lineWidth = 2.8;
      csctx.lineCap = 'round';
      csctx.beginPath();
      csctx.moveTo(3, 5);
      csctx.lineTo(22, 5);
      csctx.stroke();

      csctx.fillStyle = '#fef08a';
      csctx.beginPath();
      csctx.arc(23, 5, 2.9, 0, Math.PI * 2);
      csctx.fill();
      csctx.fillStyle = '#ffffff';
      csctx.beginPath();
      csctx.arc(23.6, 5, 1.5, 0, Math.PI * 2);
      csctx.fill();
      this.classicShotgunPelletSprite = csp;
    }

    // 3. 重建动态激光/冲击波贴图缓存并预热默认色板，零首帧卡顿
    this.laserBeamSprites.clear();
    this.laserOrbSprites.clear();
    this.plasmaRingSprites.clear();
    this.getLaserBeamSprite('#38bdf8', '#38bdf8', '#ffffff');
    this.getLaserBeamSprite('#c084fc', '#38bdf8', '#ffffff');
    this.getLaserOrbSprite('#38bdf8', '#ffffff');
    this.getLaserOrbSprite('#c084fc', '#ffffff');
    this.getPlasmaRingSprite('#fb923c', '#fef08a');
    this.getPlasmaRingSprite('#fbbf24', '#ffffff');
  }

  private getPlasmaRingSprite(color: string, accentColor: string): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const key = `${color}|${accentColor}`;
    const hit = this.plasmaRingSprites.get(key);
    if (hit) return hit;

    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const gctx = c.getContext('2d');
    if (!gctx) return null;

    gctx.translate(64, 64);
    gctx.globalAlpha = 0.2;
    gctx.fillStyle = color;
    gctx.beginPath();
    gctx.arc(0, 0, 56, 0, Math.PI * 2);
    gctx.fill();

    gctx.globalAlpha = 0.92;
    gctx.strokeStyle = color;
    gctx.lineWidth = 6.5;
    gctx.beginPath();
    gctx.arc(0, 0, 56, 0, Math.PI * 2);
    gctx.stroke();

    gctx.globalAlpha = 0.96;
    gctx.strokeStyle = accentColor;
    gctx.lineWidth = 2.6;
    gctx.beginPath();
    gctx.arc(0, 0, 44, 0, Math.PI * 2);
    gctx.stroke();

    if (this.plasmaRingSprites.size >= 16) {
      const oldest = this.plasmaRingSprites.keys().next().value;
      if (oldest !== undefined) this.plasmaRingSprites.delete(oldest);
    }
    this.plasmaRingSprites.set(key, c);
    return c;
  }

  private getLaserBeamSprite(
    outerColor: string,
    midColor: string,
    coreColor: string,
  ): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const key = `${outerColor}|${midColor}|${coreColor}`;
    const hit = this.laserBeamSprites.get(key);
    if (hit) return hit;

    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 64;
    const gctx = c.getContext('2d');
    if (!gctx) return null;

    // 单张 16×64 预烘焙三层复合电浆光束纹理（锐利光芯 + 霓虹切边 + 轻透外辉，告别发糊雾柱）
    const outer = gctx.createLinearGradient(0, 0, 0, 64);
    outer.addColorStop(0, 'rgba(0,0,0,0)');
    outer.addColorStop(0.24, outerColor);
    outer.addColorStop(0.5, outerColor);
    outer.addColorStop(0.76, outerColor);
    outer.addColorStop(1, 'rgba(0,0,0,0)');
    gctx.globalAlpha = 0.28;
    gctx.fillStyle = outer;
    gctx.fillRect(0, 0, 16, 64);

    const mid = gctx.createLinearGradient(0, 16, 0, 48);
    mid.addColorStop(0, 'rgba(0,0,0,0)');
    mid.addColorStop(0.18, midColor);
    mid.addColorStop(0.5, midColor);
    mid.addColorStop(0.82, midColor);
    mid.addColorStop(1, 'rgba(0,0,0,0)');
    gctx.globalAlpha = 0.92;
    gctx.fillStyle = mid;
    gctx.fillRect(0, 16, 16, 32);

    const core = gctx.createLinearGradient(0, 24, 0, 40);
    core.addColorStop(0, 'rgba(0,0,0,0)');
    core.addColorStop(0.2, coreColor);
    core.addColorStop(0.8, coreColor);
    core.addColorStop(1, 'rgba(0,0,0,0)');
    gctx.globalAlpha = 1;
    gctx.fillStyle = core;
    gctx.fillRect(0, 24, 16, 16);

    if (this.laserBeamSprites.size >= 16) {
      const oldest = this.laserBeamSprites.keys().next().value;
      if (oldest !== undefined) this.laserBeamSprites.delete(oldest);
    }
    this.laserBeamSprites.set(key, c);
    return c;
  }

  private getLaserOrbSprite(outerColor: string, coreColor: string): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const key = `${outerColor}|${coreColor}`;
    const hit = this.laserOrbSprites.get(key);
    if (hit) return hit;

    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const gctx = c.getContext('2d');
    if (!gctx) return null;

    const outer = gctx.createRadialGradient(32, 32, 4, 32, 32, 31);
    outer.addColorStop(0, outerColor);
    outer.addColorStop(0.45, outerColor);
    outer.addColorStop(1, 'rgba(0,0,0,0)');
    gctx.globalAlpha = 0.65;
    gctx.fillStyle = outer;
    gctx.fillRect(0, 0, 64, 64);

    const core = gctx.createRadialGradient(32, 32, 1, 32, 32, 16);
    core.addColorStop(0, coreColor);
    core.addColorStop(0.55, coreColor);
    core.addColorStop(1, 'rgba(0,0,0,0)');
    gctx.globalAlpha = 1;
    gctx.fillStyle = core;
    gctx.fillRect(0, 0, 64, 64);

    if (this.laserOrbSprites.size >= 16) {
      const oldest = this.laserOrbSprites.keys().next().value;
      if (oldest !== undefined) this.laserOrbSprites.delete(oldest);
    }
    this.laserOrbSprites.set(key, c);
    return c;
  }

  /** 单四边形极速绘制三层复合电浆激光柱（彻底替代 3 次 lineCap='round' 粗描边 + 多次 arc） */
  private drawLaserBeamSprite(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    width: number,
    outerColor: string,
    midColor: string,
    coreColor: string,
    alpha: number,
    startOrbScale = 0,
    endOrbScale = 0,
    startOrbColor?: string,
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1 || alpha <= 0.01) return;
    const ang = Math.atan2(dy, dx);
    const beamSprite = this.getLaserBeamSprite(outerColor, midColor, coreColor);
    const fullH = width * 3.1;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x1, y1);
    ctx.rotate(ang);
    if (beamSprite) {
      ctx.drawImage(beamSprite, 0, -fullH * 0.5, len, fullH);
    } else {
      ctx.fillStyle = midColor;
      ctx.fillRect(0, -width * 0.55, len, width * 1.1);
      ctx.fillStyle = coreColor;
      ctx.fillRect(0, -Math.max(1, width * 0.2), len, Math.max(2, width * 0.4));
    }

    if (endOrbScale > 0) {
      const tipOrb = this.getLaserOrbSprite(midColor, coreColor);
      const r = width * endOrbScale;
      if (tipOrb) {
        ctx.drawImage(tipOrb, len - r, -r, r * 2, r * 2);
      } else {
        ctx.fillStyle = coreColor;
        ctx.beginPath();
        ctx.arc(len, 0, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (startOrbScale > 0) {
      const srcOrb = this.getLaserOrbSprite(startOrbColor ?? outerColor, coreColor);
      const r = width * startOrbScale;
      if (srcOrb) {
        ctx.drawImage(srcOrb, -r, -r, r * 2, r * 2);
      } else {
        ctx.fillStyle = coreColor;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private initDigitAtlases(): void {
    if (typeof document === 'undefined') return;
    const presets: Array<{ key: string; fontSize: number; color: string }> = [
      { key: '14:#f8fafc', fontSize: 14, color: '#f8fafc' },
      { key: '19:#fde047', fontSize: 19, color: '#fde047' },
      { key: '14:#fb923c', fontSize: 14, color: '#fb923c' },
      { key: '19:#fb7185', fontSize: 19, color: '#fb7185' },
    ];
    const chars = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '!', '-', '+'];
    for (const preset of presets) {
      const map = new Map<string, GlyphSprite>();
      for (const ch of chars) {
        const off = document.createElement('canvas');
        const octx = off.getContext('2d');
        if (!octx) continue;
        const font = `800 ${preset.fontSize}px system-ui, "Microsoft YaHei", sans-serif`;
        octx.font = font;
        const adv = Math.ceil(octx.measureText(ch).width);
        const pad = 4;
        const w = adv + pad * 2;
        const h = preset.fontSize + pad * 2 + 2;
        off.width = w;
        off.height = h;
        octx.font = font;
        octx.textAlign = 'center';
        octx.textBaseline = 'middle';
        octx.lineJoin = 'round';
        octx.strokeStyle = '#090d1a';
        octx.lineWidth = 3.2;
        octx.strokeText(ch, w / 2, h / 2);
        octx.fillStyle = preset.color;
        octx.fillText(ch, w / 2, h / 2);
        map.set(ch, { canvas: off, w, h, adv: Math.max(6, adv - 0.5) });
      }
      this.digitAtlases.set(preset.key, map);
    }
  }

  private getOrBakeTextBitmap(
    text: string,
    fontSize: number,
    color: string,
  ): { canvas: HTMLCanvasElement; w: number; h: number } | null {
    if (typeof document === 'undefined') return null;
    const key = `${fontSize}:${color}:${text}`;
    const hit = this.textBitmapCache.get(key);
    if (hit) return hit;
    const off = document.createElement('canvas');
    const octx = off.getContext('2d');
    if (!octx) return null;
    const font = `800 ${fontSize}px system-ui, "Microsoft YaHei", sans-serif`;
    octx.font = font;
    const pad = 5;
    const w = Math.ceil(octx.measureText(text).width) + pad * 2;
    const h = fontSize + pad * 2 + 2;
    off.width = w;
    off.height = h;
    octx.font = font;
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.lineJoin = 'round';
    octx.strokeStyle = '#090d1a';
    octx.lineWidth = 3.4;
    octx.strokeText(text, w / 2, h / 2);
    octx.fillStyle = color;
    octx.fillText(text, w / 2, h / 2);
    if (this.textBitmapCache.size >= 64) {
      const oldest = this.textBitmapCache.keys().next().value;
      if (oldest !== undefined) this.textBitmapCache.delete(oldest);
    }
    const entry = { canvas: off, w, h };
    this.textBitmapCache.set(key, entry);
    return entry;
  }

  public syncViewport(cssW: number, cssH: number, ecoMode?: boolean): LogicalViewport {
    if (typeof ecoMode === 'boolean') this.ecoMode = ecoMode;
    this.cssW = Math.max(1, cssW);
    this.cssH = Math.max(1, cssH);
    const vp = computeLogicalViewport(cssW, cssH);
    this.viewW = vp.viewW;
    this.viewH = vp.viewH;
    this.orientation = vp.orientation;
    this.applyCanvasResolution();
    return vp;
  }

  public resizeDpr(ecoMode = false): void {
    this.ecoMode = ecoMode;
    const cw = this.canvas.clientWidth || this.viewW;
    const ch = this.canvas.clientHeight || this.viewH;
    this.syncViewport(cw, ch, ecoMode);
  }

  private applyCanvasResolution(): void {
    const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    // 桌面 1080p/2K/4K 屏在 100% 缩放(rawDpr=1)下 CSS 尺寸大于逻辑 720p，若只乘 rawDpr 会把 720p 位图硬拉到 2K 导致画面发糊；
    // 引入 cssScale = css尺寸/逻辑尺寸，确保背板像素与屏幕物理像素 1:1 对齐（移动端 cssScale<1 不受影响）
    const cssScale =
      this.cssW > 0 && this.cssH > 0
        ? Math.max(this.cssW / Math.max(1, this.viewW), this.cssH / Math.max(1, this.viewH))
        : 1;
    const effectiveRaw = rawDpr * Math.max(1, cssScale);
    let dpr: number;
    if (this.nativeSharpness && !this.ecoMode) {
      const maxPx = 3_800_000;
      const budgetDpr = Math.sqrt(maxPx / Math.max(1, this.viewW * this.viewH));
      dpr = Math.round(Math.max(1, Math.min(2.5, effectiveRaw, budgetDpr)) * 1000) / 1000;
    } else {
      dpr = computeBudgetDpr(this.viewW, this.viewH, effectiveRaw, this.ecoMode);
    }
    this.dpr = dpr;
    const targetW = Math.round(this.viewW * dpr);
    const targetH = Math.round(this.viewH * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = ((clientX - rect.left) / Math.max(1, rect.width)) * this.viewW;
    const sy = ((clientY - rect.top) / Math.max(1, rect.height)) * this.viewH;
    return { x: sx + this.camX, y: sy + this.camY };
  }

  private lastRenderedEngine: GameEngine | null = null;

  public render(engine: GameEngine, dt: number): void {
    this.lastRenderedEngine = engine;
    const ctx = this.ctx;

    // 每帧强制锁定 DPR 逻辑坐标系并复位基础绘制状态：
    // 即使移动端 WebView GPU 偶发重置 Canvas2D 状态栈（卡一下丢失 transform），也能在下一帧零感知瞬间自愈！
    const expectedW = Math.round(this.viewW * this.dpr);
    const expectedH = Math.round(this.viewH * this.dpr);
    if (this.canvas.width !== expectedW || this.canvas.height !== expectedH) {
      this.canvas.width = expectedW;
      this.canvas.height = expectedH;
    }
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.setLineDash([]);

    // 平滑镜头跟随（带 HUD 安全区 Overscan：角色走到边缘时镜头继续外延，保证角色永不被顶/底 UI 遮挡）
    const bounds = computeCameraBounds(this.viewW, this.viewH, this.orientation, engine.arenaW, engine.arenaH);
    const desiredCamX = engine.playerX + engine.playerVx * 0.14 - this.viewW / 2;
    const desiredCamY = engine.playerY + engine.playerVy * 0.14 - this.viewH / 2 + bounds.focusOffsetY;
    const targetCamX =
      bounds.maxX < bounds.minX
        ? (bounds.minX + bounds.maxX) / 2
        : Math.max(bounds.minX, Math.min(bounds.maxX, desiredCamX));
    const targetCamY =
      bounds.maxY < bounds.minY
        ? (bounds.minY + bounds.maxY) / 2
        : Math.max(bounds.minY, Math.min(bounds.maxY, desiredCamY));
    const camLerp = Math.min(1, dt * 8.5);
    this.camX += (targetCamX - this.camX) * camLerp;
    this.camY += (targetCamY - this.camY) * camLerp;

    let shakeX = 0;
    let shakeY = 0;
    if (engine.screenShakeEnabled) {
      // 双轨镜头反馈：定向弹簧微后坐力（camKick）+ GDC Trauma² 平方衰减平滑正弦震屏（最大 11px）
      let oscX = 0;
      let oscY = 0;
      if (engine.shakeTrauma > 0.01) {
        const amp = engine.shakeTrauma * engine.shakeTrauma * 11;
        const st = engine.elapsedSec;
        oscX = (Math.sin(st * 44) * 0.65 + Math.sin(st * 71) * 0.35) * amp;
        oscY = (Math.cos(st * 53) * 0.65 + Math.cos(st * 83) * 0.35) * amp;
      }
      shakeX = Math.round(oscX + engine.camKickX);
      shakeY = Math.round(oscY + engine.camKickY);
    }

    ctx.save();
    try {
      ctx.fillStyle = '#090d1a';
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      // 切入世界坐标
      ctx.translate(-Math.round(this.camX) + shakeX, -Math.round(this.camY) + shakeY);

      this.drawArena(ctx, engine.chapterId, engine.elapsedSec, engine.arenaW, engine.arenaH);
      this.drawUltZones(ctx, engine);
      this.drawHazards(ctx, engine);
      this.drawArenaEvents(ctx, engine);
      this.drawDustAndRings(ctx, engine);
      this.drawPickups(ctx, engine);
      this.drawAfterimages(ctx, engine);

      // 按 Y 轴深度排序渲染敌人与主角（2.5D 俯视角立体遮挡感 + 轻量视口裁剪）
      const drawList: Array<{ y: number; draw: () => void }> = [];
      const eMinX = this.camX - 130;
      const eMaxX = this.camX + this.viewW + 130;
      const eMinY = this.camY - 130;
      const eMaxY = this.camY + this.viewH + 130;
      for (const e of engine.enemies) {
        if (!e.isBoss && (e.x < eMinX || e.x > eMaxX || e.y < eMinY || e.y > eMaxY)) continue;
        drawList.push({ y: e.y, draw: () => this.drawEnemy(ctx, e, engine.elapsedSec) });
      }
      this.compactMobLod = engine.ecoMode || drawList.length > 48;
      drawList.push({ y: engine.playerY, draw: () => this.drawPlayerWithWeapons(ctx, engine) });
      drawList.sort((a, b) => a.y - b.y);
      for (const item of drawList) item.draw();

      // V1.45 主角场地 Buff 光环（过载金电超频环 / 纳米修复光柱 / 星涡磁铁 / 临时护盾）与在途能量飞星
      drawPlayerArenaBuffAuras(ctx, {
        x: engine.playerX,
        y: engine.playerY,
        t: engine.elapsedSec,
        overdriveSec: engine.playerOverdriveTimer,
        healFlashSec: engine.playerHealFlashTimer,
        magnetPulseSec: engine.playerMagnetPulseTimer,
        tempShieldSec: engine.playerTempShieldTimer,
        altarFlashSec: engine.playerAltarFlashTimer,
      });
      for (let i = 0; i < engine.arenaRewardOrbs.length; i++) {
        drawArenaRewardOrb(ctx, engine.arenaRewardOrbs[i], engine.elapsedSec);
      }

      this.drawShockwaves(ctx, engine);
      this.drawBossShieldTethers(ctx, engine);
      this.drawHealerLinks(ctx, engine);
      this.drawTwinEclipseBeams(ctx, engine);
      this.drawSlashBursts(ctx, engine);
      this.drawAstrolabeZones(ctx, engine);
      this.drawBossLines(ctx, engine);
      this.drawBossDeathEffects(ctx, engine);
      this.drawBeams(ctx, engine);
      this.drawContinuousWeaponLasers(ctx, engine);
      this.drawContinuousArcStreams(ctx, engine);
      this.drawRotatingLasers(ctx, engine);
      this.drawLightningBolts(ctx, engine);
      this.drawProjectiles(ctx, engine);
      this.drawSparks(ctx, engine);
      this.drawFloatingTexts(ctx, engine);
    } finally {
      ctx.restore();
    }

    // V1.36 离屏补给晶箱与风险祭坛贴边方向箭头（借鉴 Vampire Survivors / Brotato 离屏战术引导）
    if (engine.phase === 'combat') {
      this.drawOffscreenEventIndicators(ctx, engine);
    }

    // 大招瞬间微暗舞台聚光灯（让技能光柱与法阵特效视觉对比度拉满）
    if (engine.ultCutInTimer > 0) {
      ctx.save();
      const alpha = Math.min(1, engine.ultCutInTimer / 0.28) * 0.36;
      const sx = engine.playerX - this.camX;
      const sy = engine.playerY - this.camY;
      const spot = ctx.createRadialGradient(sx, sy, 90, sx, sy, Math.max(this.viewW, this.viewH) * 0.72);
      spot.addColorStop(0, 'rgba(6, 10, 24, 0)');
      spot.addColorStop(1, `rgba(4, 7, 18, ${alpha})`);
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.restore();
    }

    // 受伤瞬间屏幕边缘护盾受击柔光反馈（柔和洋红，避免全屏血红闪烁）
    if (engine.playerHurtFlash > 0) {
      ctx.save();
      const alpha = (engine.playerHurtFlash / 0.22) * 0.22;
      const minDim = Math.min(this.viewW, this.viewH);
      const maxDim = Math.max(this.viewW, this.viewH);
      const vig = ctx.createRadialGradient(
        this.viewW / 2,
        this.viewH / 2,
        minDim * 0.32,
        this.viewW / 2,
        this.viewH / 2,
        maxDim * 0.65,
      );
      vig.addColorStop(0, 'rgba(244,114,182,0)');
      vig.addColorStop(1, `rgba(244,114,182,${alpha})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.restore();
    }
  }

  /** 绘制持续型英雄大招领域（天雷劫域 / 极寒冰域 / 焚天炎轮 / 星穹狂潮浮游炮 / 影界引力奇点） */
  private drawUltZones(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const t = engine.elapsedSec;
    const isClassicVfx = getVisualProfile().vfxPack === 'classic_v1';
    for (const z of engine.ultZones) {
      const fade = Math.min(1, z.life / 0.35, (z.maxLife - z.life + 0.15) / 0.3);
      ctx.save();
      ctx.translate(z.x, z.y);
      ctx.globalAlpha = Math.max(0.12, fade);

      if (z.kind === 'thunder_storm') {
        if (isClassicVfx || !this.ultThunderDomainSprite) {
          // 现网原版（main）：暗雷电浆领域 + 双旋转虚线电弧环
          const grad = ctx.createRadialGradient(0, 0, z.radius * 0.1, 0, 0, z.radius);
          grad.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
          grad.addColorStop(0.7, 'rgba(250, 204, 21, 0.09)');
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
          ctx.lineWidth = 2.6;
          ctx.setLineDash([16, 10]);
          ctx.save();
          ctx.rotate(z.rotation * 0.45);
          ctx.beginPath();
          ctx.arc(0, 0, z.radius * 0.96, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
          ctx.lineWidth = 2;
          ctx.setLineDash([10, 12]);
          ctx.save();
          ctx.rotate(-z.rotation * 0.65);
          ctx.beginPath();
          ctx.arc(0, 0, z.radius * 0.68, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          ctx.setLineDash([]);
        } else {
          // 路线 B：雷霆机甲猫 · 赛博轨道雷暴矩阵（双层对转预烘焙雷达底图 + 4 座轨道雷暴浮游塔，0 setLineDash）
          ctx.globalCompositeOperation = 'lighter';
          const size = z.radius * 2.12;
          ctx.save();
          ctx.rotate(z.rotation * 0.28);
          ctx.globalAlpha = Math.max(0.14, fade) * 0.88;
          ctx.drawImage(this.ultThunderDomainSprite, -size * 0.5, -size * 0.5, size, size);
          ctx.restore();

          const innerSize = z.radius * 1.44;
          ctx.save();
          ctx.rotate(-z.rotation * 0.48);
          ctx.globalAlpha = Math.max(0.12, fade) * 0.5;
          ctx.drawImage(this.ultThunderDomainSprite, -innerSize * 0.5, -innerSize * 0.5, innerSize, innerSize);
          ctx.restore();

          // 4 座环绕边界的机甲轨道引雷浮游塔
          const pylonR = z.radius * 0.94;
          for (let k = 0; k < 4; k++) {
            const a = z.rotation * 0.42 + (k / 4) * Math.PI * 2;
            const px = Math.cos(a) * pylonR;
            const py = Math.sin(a) * pylonR;
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(a + Math.PI * 0.5);
            ctx.globalAlpha = fade * 0.95;
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.moveTo(0, -10);
            ctx.lineTo(7, 2);
            ctx.lineTo(0, 8);
            ctx.lineTo(-7, 2);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.arc(0, -1, 3.2 + Math.sin(t * 14 + k) * 0.9, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      } else if (z.kind === 'frost_domain') {
        // ❄️ 霜月剑猫 · 极寒冰域：暴风雪地面六芒冰阵 + 临近碎裂脉冲光圈
        const almostBoom = z.life < 0.85;
        if (isClassicVfx || !this.ultFrostDomainSprite) {
          const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, z.radius);
          grad.addColorStop(0, almostBoom ? 'rgba(224, 242, 254, 0.32)' : 'rgba(56, 189, 248, 0.22)');
          grad.addColorStop(0.75, 'rgba(56, 189, 248, 0.12)');
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = almostBoom ? '#ffffff' : '#67e8f9';
          ctx.lineWidth = almostBoom ? 3.5 : 2.4;
          ctx.beginPath();
          ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
          ctx.stroke();

          ctx.save();
          ctx.rotate(z.rotation * 0.35);
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
          ctx.lineWidth = 2;
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * z.radius * 0.9, Math.sin(a) * z.radius * 0.9);
            ctx.stroke();
          }
          ctx.restore();
        } else {
          // 路线 B：霜月剑猫 · 六瓣霜月冰莲曼陀罗法阵 + 6 枚环绕寒月冰瓣 + 终爆前过冷白闪渐强
          ctx.globalCompositeOperation = 'lighter';
          const size = z.radius * 2.12;
          const boomPulse = almostBoom ? 0.85 + Math.sin(t * 24) * 0.15 : 0.84;
          ctx.save();
          ctx.rotate(z.rotation * 0.24);
          ctx.globalAlpha = Math.max(0.14, fade) * boomPulse;
          ctx.drawImage(this.ultFrostDomainSprite, -size * 0.5, -size * 0.5, size, size);
          ctx.restore();

          const innerSize = z.radius * 1.32;
          ctx.save();
          ctx.rotate(-z.rotation * 0.38 + Math.PI / 6);
          ctx.globalAlpha = Math.max(0.12, fade) * (almostBoom ? 0.72 : 0.45);
          ctx.drawImage(this.ultFrostDomainSprite, -innerSize * 0.5, -innerSize * 0.5, innerSize, innerSize);
          ctx.restore();

          // 6 枚沿冰域边缘飘逸旋飞的霜月冰瓣
          for (let k = 0; k < 6; k++) {
            const a = z.rotation * 0.55 + (k / 6) * Math.PI * 2;
            const pr = z.radius * (0.76 + Math.sin(t * 3.2 + k) * 0.08);
            const px = Math.cos(a) * pr;
            const py = Math.sin(a) * pr;
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(a + Math.PI * 0.5);
            ctx.fillStyle = almostBoom ? '#ffffff' : '#a5f3fc';
            ctx.globalAlpha = fade * 0.86;
            ctx.beginPath();
            ctx.moveTo(11, 0);
            ctx.quadraticCurveTo(0, -6.5, -13, 0);
            ctx.quadraticCurveTo(0, 2.5, 11, 0);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          if (almostBoom) {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3.2;
            ctx.globalAlpha = (0.5 + Math.sin(t * 28) * 0.45) * fade;
            ctx.beginPath();
            ctx.arc(0, 0, z.radius * (0.88 + (0.85 - z.life) * 0.14), 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      } else if (z.kind === 'flame_vortex') {
        if (isClassicVfx || !this.ultFlameWheelSprite) {
          // 现网原版（main）：护体旋转火环 + 4 颗圆球火弹
          const grad = ctx.createRadialGradient(0, 0, z.radius * 0.35, 0, 0, z.radius);
          grad.addColorStop(0, 'rgba(251, 146, 60, 0)');
          grad.addColorStop(0.75, 'rgba(251, 146, 60, 0.24)');
          grad.addColorStop(1, 'rgba(244, 63, 94, 0.08)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, z.radius * 0.92, 0, Math.PI * 2);
          ctx.stroke();

          for (let k = 0; k < 4; k++) {
            const a = z.rotation * 1.6 + (k / 4) * Math.PI * 2;
            const ox = Math.cos(a) * z.radius * 0.88;
            const oy = Math.sin(a) * z.radius * 0.88;
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.arc(ox, oy, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#f97316';
            ctx.lineWidth = 3;
            ctx.stroke();
          }
        } else {
          // 路线 B：赤焰狐忍 · 六尾狐火螺旋炎轮 + 5 团长尾炽金狐火灵彗
          ctx.globalCompositeOperation = 'lighter';
          const size = z.radius * 2.16;
          ctx.save();
          ctx.rotate(z.rotation * 0.85);
          ctx.globalAlpha = Math.max(0.16, fade) * 0.92;
          ctx.drawImage(this.ultFlameWheelSprite, -size * 0.5, -size * 0.5, size, size);
          ctx.restore();

          const innerSize = z.radius * 1.48;
          ctx.save();
          ctx.rotate(-z.rotation * 1.15);
          ctx.globalAlpha = Math.max(0.12, fade) * 0.56;
          ctx.drawImage(this.ultFlameWheelSprite, -innerSize * 0.5, -innerSize * 0.5, innerSize, innerSize);
          ctx.restore();

          // 5 团沿外环疾驰的赤焰狐火灵彗
          for (let k = 0; k < 5; k++) {
            const a = z.rotation * 1.55 + (k / 5) * Math.PI * 2;
            const ox = Math.cos(a) * z.radius * 0.88;
            const oy = Math.sin(a) * z.radius * 0.88;
            ctx.save();
            ctx.translate(ox, oy);
            ctx.rotate(a + Math.PI / 2);
            ctx.globalAlpha = fade * 0.96;
            ctx.fillStyle = '#f97316';
            ctx.beginPath();
            ctx.moveTo(16, 0);
            ctx.quadraticCurveTo(0, -12, -34, 0);
            ctx.quadraticCurveTo(0, 12, 16, 0);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.moveTo(13, 0);
            ctx.quadraticCurveTo(2, -7, -20, 0);
            ctx.quadraticCurveTo(2, 7, 13, 0);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(5, 0, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      } else if (z.kind === 'bullet_storm') {
        // 🔫 星穹双枪兔 · 星穹狂潮：赛博超频仪表环 + 3 架带等离子尾焰的装甲浮游炮
        if (!isClassicVfx && this.ultCyberOverdriveSprite) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const dialSize = 166;
          ctx.rotate(z.rotation * 1.35);
          ctx.globalAlpha = fade * 0.86;
          ctx.drawImage(this.ultCyberOverdriveSprite, -dialSize * 0.5, -dialSize * 0.5, dialSize, dialSize);
          ctx.restore();
        }

        for (let k = 0; k < 3; k++) {
          const a = z.rotation * 1.45 + (k / 3) * Math.PI * 2;
          const orbitR = isClassicVfx ? 52 : 60;
          const ox = Math.cos(a) * orbitR;
          const oy = Math.sin(a) * orbitR;
          if (isClassicVfx) {
            ctx.fillStyle = z.color;
            ctx.beginPath();
            ctx.arc(ox, oy, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.8;
            ctx.stroke();
          } else {
            // 浮游炮青粉等离子轨道推进尾焰弧
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = k % 2 === 0 ? '#22d3ee' : '#f472b6';
            ctx.lineWidth = 3.2;
            ctx.lineCap = 'round';
            ctx.globalAlpha = fade * 0.72;
            ctx.beginPath();
            ctx.arc(0, 0, orbitR, a - 0.58, a - 0.08);
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.translate(ox, oy);
            ctx.rotate(a + Math.PI / 2);
            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = '#090e1a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(14, 0);
            ctx.lineTo(-4, -10);
            ctx.lineTo(-10, 0);
            ctx.lineTo(-4, 10);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = k % 2 === 0 ? '#22d3ee' : '#f472b6';
            ctx.beginPath();
            ctx.moveTo(10.5, 0);
            ctx.lineTo(-2, -6);
            ctx.lineTo(-5.5, 0);
            ctx.lineTo(-2, 6);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(3, 0, 3.0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      } else if (z.kind === 'shadow_singularity') {
        if (isClassicVfx || !this.ultShadowVoidSprite) {
          // 现网原版（main）：虚空引力黑洞奇点 + 紫金吸力旋涡
          const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, z.radius);
          grad.addColorStop(0, 'rgba(15, 5, 36, 0.88)');
          grad.addColorStop(0.35, 'rgba(168, 85, 247, 0.34)');
          grad.addColorStop(0.8, 'rgba(251, 191, 36, 0.14)');
          grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([12, 8]);
          ctx.save();
          ctx.rotate(-z.rotation * 1.2);
          ctx.beginPath();
          ctx.arc(0, 0, z.radius * 0.82, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          ctx.setLineDash([]);

          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(0, 0, 12 + Math.sin(t * 14) * 3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // 路线 B：影皇灵猫 · 影界绝狱（黑洞引力井 + 向心坍缩引力环 + 螺旋吸入暗物质尘 + 环绕影刃余弧 + 纯黑事件视界与多普勒金紫光子环）
          const size = z.radius * 2.12;
          const coreR = 17 + Math.sin(t * 11 + z.id) * 1.8;

          // Layer 1: 深邃黑洞引力吸积盘（正常混合保持纯黑深渊质感，绝不被 lighter 洗白）
          ctx.save();
          ctx.rotate(-z.rotation * 1.1);
          ctx.globalAlpha = Math.max(0.22, fade) * 0.96;
          ctx.drawImage(this.ultShadowVoidSprite, -size * 0.5, -size * 0.5, size, size);
          ctx.restore();

          // Layer 2: 黄金比例钟形帝王金光晕（0.90r 柔缓衰减，可见金辉自然覆至约 70% 半径，外圈稳留 ~30% 深邃暗紫虚空带）+ 2 道向心引力环 + 6 枚吸入暗物质尘
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const goldAura = ctx.createRadialGradient(0, 0, coreR * 0.95, 0, 0, z.radius * 0.90);
          goldAura.addColorStop(0, 'rgba(250, 204, 21, 0)');
          goldAura.addColorStop(0.16, 'rgba(250, 204, 21, 0.19)');
          goldAura.addColorStop(0.44, 'rgba(250, 204, 21, 0.25)');
          goldAura.addColorStop(0.66, 'rgba(245, 158, 11, 0.16)');
          goldAura.addColorStop(0.84, 'rgba(245, 158, 11, 0.055)');
          goldAura.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.globalAlpha = Math.max(0.2, fade);
          ctx.fillStyle = goldAura;
          ctx.beginPath();
          ctx.arc(0, 0, z.radius * 0.90, 0, Math.PI * 2);
          ctx.fill();

          for (let k = 0; k < 2; k++) {
            const pullU = (t * 1.05 + z.id * 0.37 + k * 0.5) % 1; // 0(外缘) -> 1(吸入奇点)
            const pullR = z.radius * (0.95 - pullU * 0.8);
            const pullA = Math.sin(pullU * Math.PI) * fade * (k === 1 ? 0.62 : 0.54);
            ctx.strokeStyle = k === 0 ? 'rgba(192, 132, 252, 0.9)' : '#fde047';
            ctx.lineWidth = 1.45 + (1 - pullU) * 1.1;
            ctx.globalAlpha = pullA;
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(coreR + 2, pullR), 0, Math.PI * 2);
            ctx.stroke();
          }
          for (let m = 0; m < 6; m++) {
            const mu = (t * 1.35 + z.id * 0.23 + m / 6) % 1;
            const mr = z.radius * (0.96 - mu * 0.84);
            const ma = (m / 6) * Math.PI * 2 - mu * 3.4 - z.rotation * 0.5;
            const mx = Math.cos(ma) * mr;
            const my = Math.sin(ma) * mr;
            const mTailA = ma + 0.24;
            const mtx = Math.cos(mTailA) * (mr + 12 * (1 - mu * 0.4));
            const mty = Math.sin(mTailA) * (mr + 12 * (1 - mu * 0.4));
            ctx.strokeStyle = m % 3 === 0 ? '#fde047' : '#d8b4fe';
            ctx.lineWidth = 1.8 * (1 - mu * 0.45);
            ctx.globalAlpha = Math.sin(mu * Math.PI) * fade * 0.88;
            ctx.beginPath();
            ctx.moveTo(mtx, mty);
            ctx.lineTo(mx, my);
            ctx.stroke();
          }

          // Layer 3: 2 道高速反向巡航的月牙影刃余弧（离核心保持距离，轻盈克制）
          for (let b = 0; b < 2; b++) {
            const ba = z.rotation * 1.9 + b * Math.PI;
            const br = z.radius * (b === 0 ? 0.62 : 0.44);
            ctx.strokeStyle = b === 0 ? '#c084fc' : '#fde047';
            ctx.lineWidth = b === 0 ? 2.6 : 2.1;
            ctx.lineCap = 'round';
            ctx.globalAlpha = fade * (b === 1 ? 0.85 : 0.78);
            ctx.beginPath();
            ctx.arc(0, 0, br, ba, ba + 1.05);
            ctx.stroke();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.0;
            ctx.globalAlpha = fade * 0.86;
            ctx.beginPath();
            ctx.arc(0, 0, br, ba + 0.2, ba + 0.88);
            ctx.stroke();
          }
          ctx.restore();

          // Layer 4: 绝对纯黑事件视界核心（最顶层绘制，确保中心永远如黑洞般吞噬光线）+ 完整 360° 帝王金光子环
          ctx.save();
          ctx.globalAlpha = Math.max(0.35, fade);
          const halo = ctx.createRadialGradient(0, 0, coreR * 0.88, 0, 0, coreR * 2.15);
          halo.addColorStop(0, 'rgba(253, 224, 71, 0.44)');
          halo.addColorStop(0.26, 'rgba(168, 85, 247, 0.26)');
          halo.addColorStop(0.62, 'rgba(109, 40, 217, 0.08)');
          halo.addColorStop(1, 'rgba(109, 40, 217, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(0, 0, coreR * 2.15, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#03010a';
          ctx.beginPath();
          ctx.arc(0, 0, coreR, 0, Math.PI * 2);
          ctx.fill();

          // 完整 360° 帝王金爱因斯坦光子环（柔琥珀外晕 + 完整金色主环 + 极细白金内锋 + 对称微流光，彻底告别残缺 1/4 描边）
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.48)';
          ctx.lineWidth = 5.0;
          ctx.beginPath();
          ctx.arc(0, 0, coreR + 0.8, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.1;
          ctx.beginPath();
          ctx.arc(0, 0, coreR + 0.7, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255, 251, 235, 0.92)';
          ctx.lineWidth = 0.95;
          ctx.beginPath();
          ctx.arc(0, 0, coreR + 0.2, 0, Math.PI * 2);
          ctx.stroke();

          // 极轻对称旋转白金流光（仅作为完整金环上的微弱动态高光，视觉始终保持完整 360° 闭合）
          ctx.rotate(-z.rotation * 0.95);
          ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
          ctx.lineWidth = 1.5;
          for (let g = 0; g < 2; g++) {
            const ga = g * Math.PI;
            ctx.beginPath();
            ctx.arc(0, 0, coreR + 0.7, ga - 0.42, ga + 0.42);
            ctx.stroke();
          }
          ctx.restore();
          ctx.restore();
        }
      }

      ctx.restore();
    }
  }

  private drawArena(
    ctx: CanvasRenderingContext2D,
    chapterId: ChapterId,
    t: number,
    arenaW: number = ARENA_W,
    arenaH: number = ARENA_H,
  ): void {
    const theme =
      chapterId === 'shrine'
        ? {
            bg: '#160d18',
            grid: 'rgba(251, 113, 133, 0.065)',
            decoA: 'rgba(251, 191, 36, 0.11)',
            decoB: 'rgba(244, 63, 94, 0.09)',
            ring: 'rgba(251, 113, 133, 0.12)',
            moteA: 'rgba(251, 191, 36, 0.3)',
            moteB: 'rgba(251, 113, 133, 0.28)',
            borderOut: 'rgba(251, 191, 36, 0.65)',
            borderIn: 'rgba(244, 63, 94, 0.45)',
          }
        : chapterId === 'void'
          ? {
              bg: '#0c081a',
              grid: 'rgba(192, 132, 252, 0.075)',
              decoA: 'rgba(103, 232, 249, 0.1)',
              decoB: 'rgba(192, 132, 252, 0.11)',
              ring: 'rgba(192, 132, 252, 0.14)',
              moteA: 'rgba(103, 232, 249, 0.3)',
              moteB: 'rgba(192, 132, 252, 0.3)',
              borderOut: 'rgba(192, 132, 252, 0.7)',
              borderIn: 'rgba(103, 232, 249, 0.45)',
            }
          : {
              bg: '#0e1424',
              grid: 'rgba(56, 189, 248, 0.055)',
              decoA: 'rgba(45, 212, 191, 0.09)',
              decoB: 'rgba(56, 189, 248, 0.07)',
              ring: 'rgba(56, 189, 248, 0.08)',
              moteA: 'rgba(253, 224, 71, 0.25)',
              moteB: 'rgba(56, 189, 248, 0.25)',
              borderOut: 'rgba(244, 63, 94, 0.65)',
              borderIn: 'rgba(56, 189, 248, 0.35)',
            };

    // 竞技场外围悬空赛博平台暗纹（确保顶/底安全留白区质感高级，不露生硬纯黑边）
    const apron = 320;
    ctx.fillStyle = '#070b16';
    ctx.fillRect(-apron, -apron, arenaW + apron * 2, arenaH + apron * 2);
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.045)';
    ctx.lineWidth = 1;
    const outerStep = 96;
    const oxStart = Math.floor((this.camX - outerStep) / outerStep) * outerStep;
    const oxEnd = this.camX + this.viewW + outerStep;
    const oyStart = Math.floor((this.camY - outerStep) / outerStep) * outerStep;
    const oyEnd = this.camY + this.viewH + outerStep;
    for (let x = oxStart; x <= oxEnd; x += outerStep) {
      ctx.beginPath();
      ctx.moveTo(x, oyStart);
      ctx.lineTo(x, oyEnd);
      ctx.stroke();
    }
    for (let y = oyStart; y <= oyEnd; y += outerStep) {
      ctx.beginPath();
      ctx.moveTo(oxStart, y);
      ctx.lineTo(oxEnd, y);
      ctx.stroke();
    }
    ctx.strokeStyle = theme.borderIn;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 2;
    ctx.strokeRect(-18, -18, arenaW + 36, arenaH + 36);
    ctx.restore();

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, arenaW, arenaH);

    const tile = 72;
    const startX = Math.max(0, Math.floor(this.camX / tile) * tile);
    const endX = Math.min(arenaW, this.camX + this.viewW + tile);
    const startY = Math.max(0, Math.floor(this.camY / tile) * tile);
    const endY = Math.min(arenaH, this.camY + this.viewH + tile);

    for (let x = startX; x < endX; x += tile) {
      for (let y = startY; y < endY; y += tile) {
        const ix = Math.round(x / tile);
        const iy = Math.round(y / tile);
        if ((ix + iy) % 2 === 0) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
          ctx.fillRect(x, y, tile, tile);
        }
        const hash = Math.abs(((ix * 73856093) ^ (iy * 19349663)) % 41);
        if (hash === 7) {
          ctx.fillStyle = theme.decoA;
          ctx.beginPath();
          if (chapterId === 'shrine') {
            ctx.arc(x + 36, y + 36, 7, 0, Math.PI * 2);
          } else if (chapterId === 'void') {
            ctx.moveTo(x + 36, y + 26);
            ctx.lineTo(x + 46, y + 36);
            ctx.lineTo(x + 36, y + 46);
            ctx.lineTo(x + 26, y + 36);
            ctx.closePath();
          } else {
            ctx.ellipse(x + 36, y + 36, 9, 2.5, 0.6, 0, Math.PI * 2);
          }
          ctx.fill();
        } else if (hash === 23) {
          ctx.strokeStyle = theme.decoB;
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 14, y + 14, tile - 28, tile - 28);
        }
      }
    }

    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    for (let x = startX; x <= endX; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, startY);
      ctx.lineTo(x, endY);
      ctx.stroke();
    }
    for (let y = startY; y <= endY; y += tile) {
      ctx.beginPath();
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
      ctx.stroke();
    }

    // 中央章节专属法阵地纹
    ctx.save();
    ctx.translate(arenaW / 2, arenaH / 2);
    ctx.strokeStyle = theme.ring;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 180, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, 215, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 漂浮章节氛围萤火/灯笼光点
    for (let i = 0; i < 18; i++) {
      const fx = ((i * 197 + t * (10 + (i % 4) * 4)) % (arenaW - 80)) + 40;
      const fy = ((i * 311 + Math.sin(t * 0.9 + i) * 35) % (arenaH - 80)) + 40;
      if (fx < this.camX - 20 || fx > this.camX + this.viewW + 20 || fy < this.camY - 20 || fy > this.camY + this.viewH + 20) {
        continue;
      }
      ctx.fillStyle = i % 3 === 0 ? theme.moteA : theme.moteB;
      ctx.beginPath();
      ctx.arc(fx, fy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 竞技场霓虹边界护栏
    ctx.strokeStyle = theme.borderOut;
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, arenaW - 36, arenaH - 36);
    ctx.strokeStyle = theme.borderIn;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(26, 26, arenaW - 52, arenaH - 52);
  }

  /** 地面主题预警阵（Hades / Furi 级精准读招：外锁框 + 实时扩张倒计时环 + 临爆白闪 + 首领主题阵纹） */
  /** V1.36 绘制离屏补给晶箱与风险祭坛的贴边方向箭头（仅在目标超出视口时显示，零干扰） */
  private drawOffscreenEventIndicators(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const padX = 44;
    const padTop = 76;
    const padBottom = 88;
    const drawEdgeArrow = (worldX: number, worldY: number, color: string, badge: string): void => {
      const sx = worldX - this.camX;
      const sy = worldY - this.camY;
      if (sx >= 18 && sx <= this.viewW - 18 && sy >= 18 && sy <= this.viewH - 18) return;

      const cx = this.viewW / 2;
      const cy = this.viewH / 2;
      const dx = sx - cx;
      const dy = sy - cy;
      const ang = Math.atan2(dy, dx);
      const maxDx = Math.max(40, this.viewW / 2 - padX);
      const maxDyTop = Math.max(40, cy - padTop);
      const maxDyBot = Math.max(40, this.viewH - padBottom - cy);
      const tx = Math.abs(dx) > 1e-4 ? maxDx / Math.abs(dx) : Infinity;
      const ty = dy < -1e-4 ? maxDyTop / Math.abs(dy) : dy > 1e-4 ? maxDyBot / Math.abs(dy) : Infinity;
      const scale = Math.min(tx, ty, 1);
      const ix = cx + dx * scale;
      const iy = cy + dy * scale;
      const pulse = 0.86 + Math.sin(engine.elapsedSec * 7.2) * 0.14;

      ctx.save();
      ctx.translate(ix, iy);
      ctx.globalAlpha = pulse;

      // 发光胶囊底衬
      ctx.fillStyle = 'rgba(10, 16, 34, 0.9)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 指向目标的尖锐外箭头
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(23, 0);
      ctx.lineTo(15, -5.5);
      ctx.lineTo(15, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 使用同源赛博矢量微标替换系统 Emoji，跨平台 100% 一致
      if (badge === 'heal' || badge === 'overdrive' || badge === 'magnet' || badge === 'altar') {
        drawArenaEdgeBadge(ctx, badge as ArenaEdgeBadgeKind, color);
      } else {
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(badge, 0, 1);
      }
      ctx.restore();
    };

    for (const c of engine.supplyCrates) {
      const col = c.reward === 'magnet' ? '#38bdf8' : c.reward === 'heal' ? '#34d399' : '#fbbf24';
      drawEdgeArrow(c.x, c.y, col, c.reward);
    }
    if (engine.riskAltar && !engine.riskAltar.activated) {
      drawEdgeArrow(engine.riskAltar.x, engine.riskAltar.y, '#c084fc', 'altar');
    }
    // V1.47 双王/单王屏外方向预警微标（持大招令牌首领自动高亮金脉冲，彻底防盲区偷袭）
    const activeBosses = engine.getActiveBosses();
    for (const b of activeBosses) {
      const isCasting = engine.bossUltTokenOwnerId === b.id && (b.bossUltTimer ?? 0) > 0;
      const col = isCasting ? '#fde047' : b.survivorBoosted ? '#fb923c' : '#fb7185';
      drawEdgeArrow(b.x, b.y, col, isCasting ? '⚡' : '王');
    }
  }

  /** V1.45 渲染局内微交互事件：主角同源赛博矢量祭坛圣碑与补给晶箱（零 shadowBlur / 零 setLineDash） */
  private drawArenaEvents(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const t = engine.elapsedSec;
    if (engine.riskAltar && !engine.riskAltar.activated) {
      drawRiskAltarProp(ctx, engine.riskAltar, engine.playerX, engine.playerY, t);
    }

    for (const c of engine.supplyCrates) {
      drawSupplyCrateProp(ctx, c, t);
    }
  }

  private drawHazards(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const isClassic = getVisualProfile().vfxPack === 'classic_v1';
    for (const h of engine.hazards) {
      const prog = Math.max(0, Math.min(1, 1 - h.delaySec / Math.max(0.05, h.maxDelaySec)));
      const imminent = prog > 0.82;
      ctx.save();
      ctx.translate(h.x, h.y);

      if (isClassic) {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.14)';
        ctx.beginPath();
        ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = h.color;
        ctx.globalAlpha = 0.28 + prog * 0.25;
        ctx.beginPath();
        ctx.arc(0, 0, h.radius * prog, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = h.color;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        continue;
      }

      // 1. 暗对比底盘 + 外边界双层硬框（精确标示判定半径）
      ctx.fillStyle = 'rgba(9, 13, 26, 0.34)';
      ctx.beginPath();
      ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
      ctx.fill();

      // 2. 随引爆倒计时扩张的半透明核心盘 + 锐利进度内环
      ctx.fillStyle = imminent ? '#ffffff' : h.color;
      ctx.globalAlpha = imminent ? 0.34 : 0.16 + prog * 0.22;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3, h.radius * prog), 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = imminent ? '#ffffff' : h.color;
      ctx.lineWidth = imminent ? 2.6 : 1.7;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3, h.radius * prog), 0, Math.PI * 2);
      ctx.stroke();

      // 3. 主题几何阵纹（竹林十字斩纹 / 神殿炎菱印 / 猫神轨道十字准星 / 机皇双刃纹）
      ctx.strokeStyle = imminent ? '#fef08a' : h.color;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.55 + prog * 0.35;
      const innerR = h.radius * 0.42;
      if (h.color === '#34d399') {
        // 竹林影武者：X 交叉拔刀斩印
        ctx.beginPath();
        ctx.moveTo(-innerR, -innerR);
        ctx.lineTo(innerR, innerR);
        ctx.moveTo(innerR, -innerR);
        ctx.lineTo(-innerR, innerR);
        ctx.stroke();
      } else if (h.color === '#fb923c') {
        // 九尾炎灵狐：神殿菱形炎印
        ctx.beginPath();
        ctx.moveTo(0, -innerR);
        ctx.lineTo(innerR, 0);
        ctx.lineTo(0, innerR);
        ctx.lineTo(-innerR, 0);
        ctx.closePath();
        ctx.stroke();
      } else {
        // 零号机械猫神 / 终焉双刃机皇：战术十字准星锁定纹
        ctx.beginPath();
        ctx.moveTo(-innerR, 0);
        ctx.lineTo(-6, 0);
        ctx.moveTo(6, 0);
        ctx.lineTo(innerR, 0);
        ctx.moveTo(0, -innerR);
        ctx.lineTo(0, -6);
        ctx.moveTo(0, 6);
        ctx.lineTo(0, innerR);
        ctx.stroke();
      }

      // 4. 外圈 4 段弧形边界锁框（零 setLineDash，读招无比清晰）
      ctx.strokeStyle = imminent ? '#ffffff' : h.color;
      ctx.lineWidth = imminent ? 3.0 : 2.3;
      ctx.globalAlpha = 0.92;
      for (let k = 0; k < 4; k++) {
        const a0 = k * (Math.PI * 0.5) + 0.16;
        ctx.beginPath();
        ctx.arc(0, 0, h.radius, a0, a0 + Math.PI * 0.5 - 0.32);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /**
   * 渲染当前出战英雄与穿戴皮肤（4 套独立悬浮骨骼轮廓 × 12 套主题配色与头饰配件）
   * - 保留第一版标志性轻盈悬浮移动风格，接入身体蓄力/挥劈前冲、悬浮猫爪握持多武器与 5 节物理披风
   */
  private drawPlayerWithWeapons(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const px = engine.playerX;
    const py = engine.playerY;
    const facing = engine.playerFacingX;
    const moving = engine.playerMoving;
    const dashing = engine.playerDashTimer > 0;
    const t = engine.elapsedSec;
    const heroId = engine.activeHeroId;
    const skin = engine.getActiveSkin();
    const pal = skin.palette;

    // 1. 脚下英雄专属悬浮星阵（冲刺时金青爆亮加速旋转）
    drawHeroHoverRing(ctx, px, py + 14, heroId, skin, t, dashing);

    // 柔和悬浮地面暗影（随起伏轻微缩放，增强轻盈漂浮感）
    const hoverWave = moving ? Math.sin(t * 14) : Math.sin(t * 4.2);
    const bodyBob = moving ? hoverWave * 2.8 : hoverWave * 1.3;
    const shadowScale = 1 - bodyBob * 0.025;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(px, py + 16, 15 * shadowScale, 5.2 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. 5 节物理惯性宽幅披风（随皮肤切换颜色与描边）
    this.drawPhysicsScarf(ctx, engine, skin);

    const strobe =
      engine.playerInvincibleTimer > 0 && Math.floor(t * 18) % 2 === 0 ? 0.48 : 1;

    // 攻击蓄力/挥劈前冲动态
    let lungeX = 0;
    let lungeY = 0;
    let attackTilt = 0;
    let attackSx = 1;
    let attackSy = 1;
    if (engine.playerAttackPhase === 'windup' && engine.playerAttackAnim > 0) {
      lungeX = -Math.cos(engine.playerAttackAngle) * 4.2;
      lungeY = -Math.sin(engine.playerAttackAngle) * 2.8;
      attackTilt = -facing * 0.13;
      attackSx = 0.93;
      attackSy = 1.07;
    } else if (engine.playerAttackPhase === 'strike' && engine.playerAttackAnim > 0) {
      const p = Math.min(1, engine.playerAttackAnim / 0.16);
      lungeX = Math.cos(engine.playerAttackAngle) * 7.2 * p;
      lungeY = Math.sin(engine.playerAttackAngle) * 4.2 * p;
      attackTilt = Math.cos(engine.playerAttackAngle) * 0.16 * p;
      attackSx = 1 + 0.12 * p;
      attackSy = 1 - 0.07 * p;
    }

    const bodyX = px + lungeX;
    const bodyY = py + bodyBob + lungeY;

    ctx.save();
    ctx.globalAlpha = strobe;

    // 背后皮肤氛围光晕
    const glow = ctx.createRadialGradient(bodyX, bodyY - 2, 2, bodyX, bodyY - 2, 38);
    glow.addColorStop(0, dashing ? 'rgba(253, 224, 71, 0.44)' : pal.glowInner);
    glow.addColorStop(0.6, pal.glowOuter);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bodyX, bodyY - 2, 38, 0, Math.PI * 2);
    ctx.fill();

    // === 3. 英雄专属尾巴（猫尾 / 蓬松狐尾 / 雷霆机械尾 / 影皇灵尾） ===
    drawHeroTail(ctx, bodyX, bodyY, facing, heroId, skin, t, moving);

    // === 4. 英雄躯干、头部、护目镜与皮肤专属头饰 ===
    const hoverSquash = moving ? hoverWave * 0.045 : 0;
    const sx = (dashing ? 1.22 : 1 - hoverSquash) * attackSx;
    const sy = (dashing ? 0.82 : 1 + hoverSquash) * attackSy;
    const aimLocalX = Math.cos(engine.playerLookAngle) * facing * 2.2;
    const aimLocalY = Math.sin(engine.playerLookAngle) * 1.4;

    ctx.save();
    ctx.translate(bodyX, bodyY);
    ctx.rotate(engine.playerBodyLean + attackTilt);
    ctx.scale(facing * sx, sy);
    drawHeroBodyAndHead(ctx, heroId, skin, {
      t,
      moving,
      flairBright: engine.playerAttackPhase === 'strike' || dashing,
      aimLocalX,
      aimLocalY,
    });
    ctx.restore();

    // === 5. 悬浮赛博猫爪握持环身武器（含动静分离实时附魔与 T1~T4 神阶觉醒） ===
    for (const w of engine.weapons) {
      this.drawEquippedWeapon(ctx, w, skin, engine.elapsedSec);
    }

    // V1.22 相位护盾环与环绕护盾晶核（每层显示一颗环绕青色光球）
    if (engine.playerShieldCharges > 0) {
      const shieldR = 30;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.58)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -14, shieldR, 0, Math.PI * 2);
      ctx.stroke();

      const pips = Math.min(6, engine.playerShieldCharges);
      for (let pi = 0; pi < pips; pi++) {
        const ang = t * 2.4 + (pi / pips) * Math.PI * 2;
        const px = Math.cos(ang) * shieldR;
        const py = -14 + Math.sin(ang) * shieldR;
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  /**
   * 宽幅渐展物理披风（由 5 节物理链实时驱动，随皮肤自动换色）
   */
  private drawPhysicsScarf(ctx: CanvasRenderingContext2D, engine: GameEngine, skin: HeroSkinDef): void {
    const pts = engine.scarf.nodes;
    if (pts.length < 2) return;
    ctx.save();

    const upper: Array<{ x: number; y: number }> = [];
    const lower: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const prev = pts[Math.max(0, i - 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const halfW = i === 0 ? 3.5 : i === pts.length - 1 ? 1.8 : 5.2 + Math.sin((i / (pts.length - 1)) * Math.PI) * 2.4;
      upper.push({ x: p.x + nx * halfW, y: p.y + ny * halfW });
      lower.push({ x: p.x - nx * halfW, y: p.y - ny * halfW });
    }

    ctx.fillStyle = skin.palette.cape;
    ctx.beginPath();
    ctx.moveTo(upper[0].x, upper[0].y);
    for (let i = 1; i < upper.length; i++) ctx.lineTo(upper[i].x, upper[i].y);
    for (let i = lower.length - 1; i >= 0; i--) ctx.lineTo(lower[i].x, lower[i].y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = skin.palette.capeStroke;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 渲染环身挂载的武器（含动态多边形刀光 Smear、真实 3 阶段挥砍/突刺/后坐力、主题猫爪握柄与枪口闪光）
   */
  private drawEquippedWeapon(
    ctx: CanvasRenderingContext2D,
    w: EquippedWeapon,
    skin: HeroSkinDef,
    timeSec: number,
  ): void {
    const def = WEAPONS[w.defId];
    const tierColor = TIER_META[w.tier].color;
    const profile = getVisualProfile();
    const isClassicVfx = profile.vfxPack === 'classic_v1';

    // 1. 挥砍动态刀光扇形残影（支持 VisualProfile 热切：初版单层弧 vs 路线 B 三层硬边 + 刀尖星芒）
    if (def.style === 'slash' && w.angleHistory.length > 1) {
      const n = w.angleHistory.length;
      const outerR = def.visualLength + (isClassicVfx ? 16 : 20);
      const midR = def.visualLength + 12;
      const innerR = 14;
      ctx.save();

      if (isClassicVfx) {
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = w.angleHistory[i];
          const x = w.mountX + Math.cos(a) * outerR;
          const y = w.mountY + Math.sin(a) * outerR;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = n - 1; i >= 0; i--) {
          const a = w.angleHistory[i];
          ctx.lineTo(w.mountX + Math.cos(a) * innerR, w.mountY + Math.sin(a) * innerR);
        }
        ctx.closePath();
        ctx.fillStyle = def.color;
        ctx.globalAlpha = 0.34;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6;
        ctx.globalAlpha = 0.85;
        ctx.stroke();
        ctx.restore();
      } else if (def.id === 'dagger') {
        // 疾风双刃专属：双轨平行交叉快斩残影（外轨碧青主刃 + 内轨错位金焰副刃 + 双刃尖微星闪）
        const tierBoost = w.tier >= 4 ? 1.12 : w.tier >= 3 ? 1.05 : 1;
        const dOuter = (outerR + 2) * tierBoost;
        const dInner = Math.max(14, dOuter - 14);
        const twinOuter = dOuter - 10;
        const twinInner = Math.max(10, twinOuter - 9);
        const altAccent = w.tier >= 3 ? '#fde047' : def.accentColor;

        // 轨 1：外层疾风碧青主刃
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = w.angleHistory[i];
          const k = i / (n - 1);
          const r = dOuter - (1 - k) * 6;
          const x = w.mountX + Math.cos(a) * r;
          const y = w.mountY + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = n - 1; i >= 0; i--) {
          const a = w.angleHistory[i];
          const k = i / (n - 1);
          const r = dInner + (1 - k) * (dOuter - dInner) * 0.72;
          ctx.lineTo(w.mountX + Math.cos(a) * r, w.mountY + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = def.color;
        ctx.globalAlpha = 0.56;
        ctx.fill();

        // 轨 2：内侧平行错位第二把双刃金光弧（营造双匕连削残影感）
        const shiftA = w.swingDir * -0.14;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = w.angleHistory[i] + shiftA;
          const k = i / (n - 1);
          const r = twinOuter - (1 - k) * 4;
          const x = w.mountX + Math.cos(a) * r;
          const y = w.mountY + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = n - 1; i >= 0; i--) {
          const a = w.angleHistory[i] + shiftA;
          const k = i / (n - 1);
          const r = twinInner + (1 - k) * (twinOuter - twinInner) * 0.65;
          ctx.lineTo(w.mountX + Math.cos(a) * r, w.mountY + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = altAccent;
        ctx.globalAlpha = 0.74;
        ctx.fill();

        // 双平行锐白利刃边
        ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = w.angleHistory[i];
          const k = i / (n - 1);
          const r = dOuter - (1 - k) * 5;
          const x = w.mountX + Math.cos(a) * r;
          const y = w.mountY + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.globalAlpha = 0.96;
        ctx.stroke();

        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = w.angleHistory[i] + shiftA;
          const k = i / (n - 1);
          const r = twinOuter - (1 - k) * 4;
          const x = w.mountX + Math.cos(a) * r;
          const y = w.mountY + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = altAccent;
        ctx.lineWidth = 1.8;
        ctx.globalAlpha = 0.92;
        ctx.stroke();

        if (w.animState === 'strike') {
          const tipA = w.angleHistory[n - 1];
          const tips = [
            { x: w.mountX + Math.cos(tipA) * dOuter, y: w.mountY + Math.sin(tipA) * dOuter, s: 10.5, col: '#ffffff' },
            {
              x: w.mountX + Math.cos(tipA + shiftA) * twinOuter,
              y: w.mountY + Math.sin(tipA + shiftA) * twinOuter,
              s: 8,
              col: altAccent,
            },
          ];
          for (const tp of tips) {
            ctx.save();
            ctx.translate(tp.x, tp.y);
            ctx.rotate(tipA + 0.4);
            ctx.fillStyle = tp.col;
            ctx.globalAlpha = 0.95;
            ctx.beginPath();
            ctx.moveTo(0, -tp.s);
            ctx.lineTo(tp.s * 0.2, -tp.s * 0.2);
            ctx.lineTo(tp.s * 1.15, 0);
            ctx.lineTo(tp.s * 0.2, tp.s * 0.2);
            ctx.lineTo(0, tp.s);
            ctx.lineTo(-tp.s * 0.2, tp.s * 0.2);
            ctx.lineTo(-tp.s * 1.15, 0);
            ctx.lineTo(-tp.s * 0.2, -tp.s * 0.2);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        }
        ctx.restore();
      } else if (def.id === 'scythe') {
        // 绯月镰刀专属：厚重暗红扭曲内影 + 炽烈血月弧刃 + 镰尖星芒（高阶带橙金炎边）
        const sOuter = outerR + (w.tier >= 4 ? 8 : 4);
        const sInner = 12;

        // 1. 深暗血红内切畸变影层
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = w.angleHistory[i];
          const k = i / (n - 1);
          const r = sOuter + 3 - (1 - k) * 8;
          const x = w.mountX + Math.cos(a) * r;
          const y = w.mountY + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = n - 1; i >= 0; i--) {
          const a = w.angleHistory[i];
          const k = i / (n - 1);
          const r = sInner + (1 - k) * (sOuter - sInner) * 0.52;
          ctx.lineTo(w.mountX + Math.cos(a) * r, w.mountY + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = '#4c0519';
        ctx.globalAlpha = 0.72;
        ctx.fill();

        // 2. 绯红血月主弧带
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = w.angleHistory[i];
          const k = i / (n - 1);
          const r = sOuter - (1 - k) * 7;
          const x = w.mountX + Math.cos(a) * r;
          const y = w.mountY + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = n - 1; i >= 0; i--) {
          const a = w.angleHistory[i];
          const k = i / (n - 1);
          const r = sInner + 10 + (1 - k) * (sOuter - sInner) * 0.56;
          ctx.lineTo(w.mountX + Math.cos(a) * r, w.mountY + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = def.color;
        ctx.globalAlpha = 0.68;
        ctx.fill();

        // 3. 外缘高热蔷薇炎边 + 纯白死神锋线
        ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = w.angleHistory[i];
          const k = i / (n - 1);
          const r = sOuter - (1 - k) * 6;
          const x = w.mountX + Math.cos(a) * r;
          const y = w.mountY + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = w.tier >= 3 ? '#fb923c' : '#fda4af';
        ctx.lineWidth = 4.6;
        ctx.globalAlpha = 0.85;
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.globalAlpha = 0.96;
        ctx.stroke();

        // 4. 镰尖大型血月十字闪
        if (w.animState === 'strike') {
          const tipA = w.angleHistory[n - 1];
          const tipX = w.mountX + Math.cos(tipA) * sOuter;
          const tipY = w.mountY + Math.sin(tipA) * sOuter;
          const s = w.tier >= 4 ? 17 : 14;
          ctx.translate(tipX, tipY);
          ctx.rotate(tipA + 0.35);
          ctx.fillStyle = '#fda4af';
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.moveTo(0, -s * 1.25);
          ctx.lineTo(s * 0.24, -s * 0.24);
          ctx.lineTo(s * 1.35, 0);
          ctx.lineTo(s * 0.24, s * 0.24);
          ctx.lineTo(0, s * 1.25);
          ctx.lineTo(-s * 0.24, s * 0.24);
          ctx.lineTo(-s * 1.35, 0);
          ctx.lineTo(-s * 0.24, -s * 0.24);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = 0.98;
          ctx.beginPath();
          ctx.moveTo(0, -s * 0.72);
          ctx.lineTo(s * 0.16, -s * 0.16);
          ctx.lineTo(s * 0.85, 0);
          ctx.lineTo(s * 0.16, s * 0.16);
          ctx.lineTo(0, s * 0.72);
          ctx.lineTo(-s * 0.16, s * 0.16);
          ctx.lineTo(-s * 0.85, 0);
          ctx.lineTo(-s * 0.16, -s * 0.16);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else {
        // 星钢太刀等居合刀刃：深色硬边轮廓外切 + 冰蓝主刃带 + 双同心居合疾风速线 + 锋锐星芒
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = w.angleHistory[i];
          const k = i / (n - 1);
          const r = outerR - (1 - k) * 7;
          const x = w.mountX + Math.cos(a) * r;
          const y = w.mountY + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = n - 1; i >= 0; i--) {
          const a = w.angleHistory[i];
          const k = i / (n - 1);
          const r = innerR + (1 - k) * (outerR - innerR) * 0.65;
          ctx.lineTo(w.mountX + Math.cos(a) * r, w.mountY + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = def.color;
        ctx.globalAlpha = 0.46;
        ctx.fill();

        // 内层高亮主刃带
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = w.angleHistory[i];
          const k = i / (n - 1);
          const r = outerR - (1 - k) * 5;
          const x = w.mountX + Math.cos(a) * r;
          const y = w.mountY + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = n - 1; i >= 0; i--) {
          const a = w.angleHistory[i];
          const k = i / (n - 1);
          const r = midR - k * 8;
          ctx.lineTo(w.mountX + Math.cos(a) * r, w.mountY + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = def.accentColor;
        ctx.globalAlpha = 0.72;
        ctx.fill();

        // 居合斩内部双道细锐冰蓝风压速线
        ctx.globalCompositeOperation = 'lighter';
        for (let sl = 0; sl < 2; sl++) {
          const rShift = sl === 0 ? 7 : 15;
          ctx.beginPath();
          for (let i = 1; i < n; i++) {
            const a = w.angleHistory[i];
            const k = i / (n - 1);
            const r = Math.max(innerR + 4, outerR - rShift - (1 - k) * 5);
            const x = w.mountX + Math.cos(a) * r;
            const y = w.mountY + Math.sin(a) * r;
            if (i === 1) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = sl === 0 ? '#e0f2fe' : def.accentColor;
          ctx.lineWidth = sl === 0 ? 1.7 : 1.2;
          ctx.globalAlpha = sl === 0 ? 0.85 : 0.62;
          ctx.stroke();
        }

        // 外缘纯白锋利弧线
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = w.angleHistory[i];
          const k = i / (n - 1);
          const r = outerR - (1 - k) * 5;
          const x = w.mountX + Math.cos(a) * r;
          const y = w.mountY + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.globalAlpha = 0.98;
        ctx.stroke();

        // 挥砍瞬间刀尖拉长 4 芒居合星闪
        if (w.animState === 'strike') {
          const tipA = w.angleHistory[n - 1];
          const tipX = w.mountX + Math.cos(tipA) * outerR;
          const tipY = w.mountY + Math.sin(tipA) * outerR;
          const s = w.tier >= 4 ? 15.5 : 13;
          ctx.translate(tipX, tipY);
          ctx.rotate(tipA + 0.35);
          ctx.fillStyle = def.accentColor;
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.moveTo(0, -s * 1.2);
          ctx.lineTo(s * 0.22, -s * 0.22);
          ctx.lineTo(s * 1.35, 0);
          ctx.lineTo(s * 0.22, s * 0.22);
          ctx.lineTo(0, s * 1.2);
          ctx.lineTo(-s * 0.22, s * 0.22);
          ctx.lineTo(-s * 1.35, 0);
          ctx.lineTo(-s * 0.22, -s * 0.22);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = 0.98;
          ctx.beginPath();
          ctx.moveTo(0, -s * 0.82);
          ctx.lineTo(s * 0.16, -s * 0.16);
          ctx.lineTo(s * 1.05, 0);
          ctx.lineTo(s * 0.16, s * 0.16);
          ctx.lineTo(0, s * 0.82);
          ctx.lineTo(-s * 0.16, s * 0.16);
          ctx.lineTo(-s * 1.05, 0);
          ctx.lineTo(-s * 0.16, -s * 0.16);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 2. 武器本体位置（叠加突刺前冲或弹簧后坐力位移）
    const ox = Math.cos(w.aimAngle) * w.offsetAlongAim;
    const oy = Math.sin(w.aimAngle) * w.offsetAlongAim;
    const flipY = Math.abs(w.renderAngle) > Math.PI / 2 ? -1 : 1;

    ctx.save();
    ctx.translate(w.mountX + ox, w.mountY + oy);
    ctx.rotate(w.renderAngle);
    ctx.scale(1, flipY);

    // 按当前 weaponPack 插件决定渲染高清 PNG（含动静分离实时附魔）还是现网矢量几何
    const drewHdSprite =
      profile.weaponPack === 'route_b_hd' &&
      drawHdWeaponInHand(ctx, w.defId, tierColor, w.animState === 'strike', {
        tier: w.tier,
        overclockLevel: w.overclockLevel,
        timeSec,
        seed: w.uid * 0.73,
        enableFx: !isClassicVfx,
      });
    if (!drewHdSprite) {
      drawWeaponGeometry(ctx, w.defId, tierColor, def.color, def.accentColor, def.visualLength, w.animState === 'strike');
    }

    // 握持武器的悬浮主题猫爪小手（叠在握柄上方，真实抓握武器！）
    ctx.fillStyle = skin.palette.paw;
    ctx.beginPath();
    ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.strokeStyle = skin.palette.pawCuff;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-1.5, 0, 4.2, Math.PI * 0.65, Math.PI * 1.35);
    ctx.stroke();

    // 枪口闪光（支持初版十字星 vs 路线 B 锯齿硬边爆发火焰扇）
    if (w.muzzleFlashTimer > 0) {
      const mf = w.muzzleFlashTimer / 0.085;
      if (isClassicVfx) {
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = mf;
        ctx.beginPath();
        ctx.arc(def.visualLength + 5, 0, 8 * mf, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = def.accentColor;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(def.visualLength + 5, -13 * mf);
        ctx.lineTo(def.visualLength + 5, 13 * mf);
        ctx.moveTo(def.visualLength - 3, 0);
        ctx.lineTo(def.visualLength + 18 * mf, 0);
        ctx.stroke();
      } else {
        const mx = def.visualLength + 6;
        const isShotgun = w.defId === 'shotgun';
        const coneLen = (isShotgun ? 44 : 26) * (0.55 + mf * 0.55);
        const coneHalf = (isShotgun ? 21 : 10) * mf;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = mf;
        ctx.fillStyle = def.color;
        ctx.beginPath();
        ctx.moveTo(mx - 2, 0);
        ctx.lineTo(mx + coneLen * 0.72, -coneHalf);
        ctx.lineTo(mx + coneLen * 0.52, -coneHalf * 0.34);
        ctx.lineTo(mx + coneLen, 0);
        ctx.lineTo(mx + coneLen * 0.52, coneHalf * 0.34);
        ctx.lineTo(mx + coneLen * 0.72, coneHalf);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = def.accentColor;
        ctx.beginPath();
        ctx.moveTo(mx - 1, 0);
        ctx.lineTo(mx + coneLen * 0.62, -coneHalf * 0.45);
        ctx.lineTo(mx + coneLen * 0.78, 0);
        ctx.lineTo(mx + coneLen * 0.62, coneHalf * 0.45);
        ctx.closePath();
        ctx.fill();
        // 散射雷铳专属：前冲扩张弧形爆震气浪环
        if (isShotgun) {
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.4 * mf;
          ctx.globalAlpha = mf * 0.9;
          ctx.beginPath();
          ctx.arc(mx + 4, 0, 14 + (1 - mf) * 18, -0.78, 0.78);
          ctx.stroke();
        }
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = mf;
        ctx.beginPath();
        ctx.arc(mx + 2, 0, (isShotgun ? 6.8 : 5.2) * mf, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  /**
   * 渲染全 6 类骨骼敌人 & Boss（每一种均有清晰的腿/翼/手臂/武器动态！）
   */
  private drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity, t: number): void {
    const def = ENEMIES[e.kind];
    const r = e.radius;
    const isHit = e.flashTimer > 0;
    const isSlowed = Boolean(e.slowTimer && e.slowTimer > 0);
    const bodyCol = isHit ? '#ffffff' : isSlowed ? '#7dd3fc' : def.color;

    ctx.save();
    ctx.translate(e.x, e.y);

    // 蓄力攻击预警：
    // - 居合/机皇冲斩（bossDashChainLeft > 0）：Furi 级宽幅冲斩走廊
    // - 满月大劈斩 / 九尾烈焰横扫 / 皇权十字斩（bossDashChainLeft === 0 或 boss_fox）：清晰扇形斩击预警区（可绕后闪避！）
    // - 零号机械猫神炽翼天基齐射：六翼青金全息轨道锁定激光线
    if ((e.kind === 'boss_samurai' || e.kind === 'boss') && e.aiState === 'charge' && (e.bossDashChainLeft ?? 0) > 0) {
      const laneLen = 290;
      const halfW = r * 0.78;
      const col = e.kind === 'boss_samurai' ? '#34d399' : '#f43f5e';
      const pulse = 0.75 + Math.sin(t * 28) * 0.25;
      ctx.save();
      ctx.rotate(e.aimAngle);
      ctx.fillStyle = e.kind === 'boss_samurai' ? 'rgba(52, 211, 153, 0.16)' : 'rgba(244, 63, 94, 0.18)';
      ctx.fillRect(0, -halfW, laneLen, halfW * 2);
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.4;
      ctx.globalAlpha = 0.88 * pulse;
      ctx.beginPath();
      ctx.moveTo(0, -halfW);
      ctx.lineTo(laneLen, -halfW);
      ctx.moveTo(0, halfW);
      ctx.lineTo(laneLen, halfW);
      ctx.stroke();
      // 走廊内部流动前冲箭头，明确提示冲斩方向
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.82;
      const flow = (t * 220) % 72;
      for (let k = 0; k < 4; k++) {
        const ax = 28 + k * 72 + flow * 0.4;
        if (ax > laneLen - 16) continue;
        ctx.beginPath();
        ctx.moveTo(ax - 12, -halfW * 0.45);
        ctx.lineTo(ax + 4, 0);
        ctx.lineTo(ax - 12, halfW * 0.45);
        ctx.stroke();
      }
      ctx.restore();
    } else if (
      (e.kind === 'boss_samurai' || e.kind === 'boss' || e.kind === 'boss_fox') &&
      e.aiState === 'charge'
    ) {
      // 满月大劈斩 / 九尾烈焰横扫 / 皇权十字大劈斩：清晰扇形蓄力预警区（外框 + 随蓄力进度向外膨胀的充能波！）
      const arcR = e.kind === 'boss_fox' ? 168 : 162;
      const halfSpan = 1.22;
      const chargeProg = e.bossAnimMax
        ? Math.max(0, Math.min(1, 1 - (e.bossAnimTimer ?? 0) / Math.max(0.08, e.bossAnimMax)))
        : 0.5;
      const strokeCol =
        e.kind === 'boss_samurai' ? '#34d399' : e.kind === 'boss_fox' ? '#fb923c' : '#f43f5e';
      const fillRgba =
        e.kind === 'boss_samurai'
          ? 'rgba(52, 211, 153, 0.14)'
          : e.kind === 'boss_fox'
            ? 'rgba(251, 146, 60, 0.16)'
            : 'rgba(244, 63, 94, 0.16)';
      ctx.save();
      ctx.rotate(e.aimAngle);
      ctx.fillStyle = fillRgba;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, arcR, -halfSpan, halfSpan);
      ctx.closePath();
      ctx.fill();

      // 随蓄力进度外扩的内充能扇面，到达边缘瞬间挥斩！
      ctx.fillStyle = strokeCol;
      ctx.globalAlpha = 0.24 + chargeProg * 0.22;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, Math.max(18, arcR * chargeProg), -halfSpan, halfSpan);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, arcR, -halfSpan, halfSpan);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    } else if (e.kind === 'boss_catgod' && e.aiState === 'charge') {
      // 零号机械猫神炽翼天基齐射：六翼同步青金全息瞄准轨道线！
      const wingOffsets: Array<[number, number]> = [
        [-38, -28],
        [-56, -10],
        [-68, 10],
        [38, -28],
        [56, -10],
        [68, 10],
      ];
      const chargeProg = e.bossAnimMax
        ? Math.max(0, Math.min(1, 1 - (e.bossAnimTimer ?? 0) / Math.max(0.08, e.bossAnimMax)))
        : 0.5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      wingOffsets.forEach(([ox, oy], idx) => {
        const a = e.aimAngle + ((idx % 3) - 1) * 0.08;
        ctx.strokeStyle = idx % 2 === 0 ? '#38bdf8' : '#fde047';
        ctx.lineWidth = 1.6 + chargeProg * 1.4;
        ctx.globalAlpha = 0.4 + chargeProg * 0.5;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + Math.cos(a) * 260, oy + Math.sin(a) * 260);
        ctx.stroke();
      });
      ctx.restore();
    } else if (e.isElite && !e.isBoss && e.aiState === 'charge' && e.eliteAffix) {
      // 5 大独立小 Boss 级精英战将专属蓄力地面预警（走廊 / 扇形劈斩 / 双炮锁线 / 法阵环！）
      const chargeProg = e.bossAnimMax
        ? Math.max(0, Math.min(1, 1 - (e.bossAnimTimer ?? 0) / Math.max(0.08, e.bossAnimMax)))
        : 0.5;
      if (e.eliteAffix === 'berserk' && e.eliteChargeSkill !== 'secondary') {
        const laneLen = 235;
        const halfW = r * 0.8;
        ctx.save();
        ctx.rotate(e.aimAngle);
        ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
        ctx.fillRect(0, -halfW, laneLen, halfW * 2);
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -halfW);
        ctx.lineTo(laneLen, -halfW);
        ctx.moveTo(0, halfW);
        ctx.lineTo(laneLen, halfW);
        ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        const flow = (t * 200) % 64;
        for (let k = 0; k < 3; k++) {
          const ax = 26 + k * 64 + flow * 0.4;
          if (ax > laneLen - 14) continue;
          ctx.beginPath();
          ctx.moveTo(ax - 10, -halfW * 0.45);
          ctx.lineTo(ax + 4, 0);
          ctx.lineTo(ax - 10, halfW * 0.45);
          ctx.stroke();
        }
        ctx.restore();
      } else if (
        (e.eliteAffix === 'berserk' && e.eliteChargeSkill === 'secondary') ||
        (e.eliteAffix === 'vanguard' && e.eliteChargeSkill === 'secondary')
      ) {
        const arcR = e.eliteAffix === 'vanguard' ? 140 : 136;
        const halfSpan = 1.18;
        const col = e.eliteAffix === 'vanguard' ? '#c084fc' : '#f43f5e';
        const fillRgba = e.eliteAffix === 'vanguard' ? 'rgba(192, 132, 252, 0.16)' : 'rgba(244, 63, 94, 0.16)';
        ctx.save();
        ctx.rotate(e.aimAngle);
        ctx.fillStyle = fillRgba;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, arcR, -halfSpan, halfSpan);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.24 + chargeProg * 0.24;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, Math.max(16, arcR * chargeProg), -halfSpan, halfSpan);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.4;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, arcR, -halfSpan, halfSpan);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      } else if (e.eliteAffix === 'storm_caller' && e.eliteChargeSkill === 'secondary') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const side of [-1, 1]) {
          const ox = side * 32;
          const oy = 4;
          ctx.strokeStyle = side > 0 ? '#fde047' : '#38bdf8';
          ctx.lineWidth = 1.6 + chargeProg * 1.4;
          ctx.globalAlpha = 0.45 + chargeProg * 0.48;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(ox + Math.cos(e.aimAngle) * 220, oy + Math.sin(e.aimAngle) * 220);
          ctx.stroke();
        }
        ctx.restore();
      } else {
        const ringCol =
          e.eliteAffix === 'frost_nova' ? '#38bdf8' : e.eliteAffix === 'inferno' ? '#fb923c' : '#fde047';
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = ringCol;
        ctx.lineWidth = 2.4;
        ctx.globalAlpha = 0.5 + chargeProg * 0.45;
        ctx.beginPath();
        ctx.arc(0, 0, r * (1.25 + chargeProg * 0.85), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if ((e.kind === 'wolf' || e.kind === 'turret') && e.aiState === 'charge') {
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.8)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      const lineLen = e.kind === 'turret' ? 320 : 180;
      ctx.lineTo(Math.cos(e.aimAngle) * lineLen, Math.sin(e.aimAngle) * lineLen);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 现网原版保留精英脚下金色椭圆环（路线 B 已由独立战将专属主题悬浮星阵替代）
    if (e.isElite && getVisualProfile().weaponPack === 'classic_v1') {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.85, r * 1.25, r * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 接地阴影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.95, r * 0.9, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    const isClassicVfx = getVisualProfile().vfxPack === 'classic_v1';
    const isBurning = Boolean(e.burnTimer && e.burnTimer > 0);
    const isShocked = Boolean(e.shockTimer && e.shockTimer > 0);
    const isStunned = Boolean(e.stunTimer && e.stunTimer > 0);
    const isShattered = Boolean(e.shatterTimer && e.shatterTimer > 0);

    // 路线 B：元素附着镂空外缘柔晕（先于主体绘制，保剪影 100% 清晰且零卡顿，仅 1 次 drawImage）
    if (!isClassicVfx && (isBurning || isSlowed || isShocked || isShattered)) {
      const auraKey = isShattered ? 'shatter' : isBurning ? 'fire' : isSlowed ? 'ice' : 'thunder';
      const glowSprite = this.statusGlowSprites.get(auraKey);
      if (glowSprite) {
        const gs = r * (2.65 + Math.sin(t * 9 + e.id) * 0.14);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.78;
        ctx.drawImage(glowSprite, -gs * 0.5, -gs * 0.5, gs, gs);
        ctx.restore();
      }
      // 冰缓专属：脚下淡蓝寒霜冰环
      if (isSlowed) {
        ctx.save();
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.72)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.92, r * 1.15, r * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 受击弹性压扁（Hit-Squash）
    const sx = 1 + e.hitSquash * 0.28;
    const sy = 1 - e.hitSquash * 0.22;

    ctx.save();
    ctx.scale(e.facingX * sx, sy);

    this.drawEnemyModel(ctx, e, r, bodyCol, t);

    ctx.restore();

    // 路线 B：怪物边缘状态特效 + 0.09s 受击方向弧光与暴击星闪（严格压在攻击预警红线与血条之下，绝不干扰读招！）
    if (!isClassicVfx) {
      // 1. 🔥 灼烧：边缘 3 朵轻盈跃动的暖橙水滴火苗（绝不遮脸）
      if (isBurning) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let f = 0; f < 3; f++) {
          const phase = (t * 3.8 + f * 0.37 + e.id * 0.29) % 1;
          const fx = (f - 1) * r * 0.72 + Math.sin(t * 7 + f * 2) * 2.2;
          const fy = r * 0.35 - phase * (r * 1.35);
          const fs = (3.4 + (1 - phase) * 2.6) * (e.isBoss ? 1.35 : 1);
          ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.92;
          ctx.fillStyle = f === 1 ? '#fde047' : '#fb923c';
          ctx.beginPath();
          ctx.moveTo(fx, fy - fs * 1.4);
          ctx.quadraticCurveTo(fx + fs * 0.85, fy, fx, fy + fs * 0.55);
          ctx.quadraticCurveTo(fx - fs * 0.85, fy, fx, fy - fs * 1.4);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // 2. ❄️ 冰缓：左右两侧切面寒晶冰括弧（剪影一眼可辨）
      if (isSlowed) {
        ctx.save();
        ctx.fillStyle = 'rgba(165, 243, 252, 0.72)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        for (const side of [-1, 1]) {
          const cx = side * (r * 0.86);
          ctx.beginPath();
          ctx.moveTo(cx + side * 5.5, 0);
          ctx.lineTo(cx, -r * 0.48);
          ctx.lineTo(cx - side * 2.5, 0);
          ctx.lineTo(cx, r * 0.48);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. ⚡ 感电：丝滑倾斜闭合电离轨道环 + 2 颗环绕电荷辉点（无毛刺）
      if (isShocked) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const tilt = 0.38;
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.16, r * 0.46, tilt, 0, Math.PI * 2);
        ctx.stroke();
        for (let k = 0; k < 2; k++) {
          const oa = t * 8.5 + k * Math.PI + e.id;
          const lx = Math.cos(oa) * r * 1.16;
          const ly = Math.sin(oa) * r * 0.46;
          const rx = lx * Math.cos(tilt) - ly * Math.sin(tilt);
          const ry = lx * Math.sin(tilt) + ly * Math.cos(tilt);
          ctx.fillStyle = k === 0 ? '#ffffff' : '#67e8f9';
          ctx.beginPath();
          ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. 💫 磁锁定身：旋转青金四角定身锁框（一眼确认敌人被完全控住）
      if (isStunned) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.rotate(t * 2.2);
        const box = r + 6.5;
        const arm = Math.max(5, r * 0.34);
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 2.2;
        for (let c = 0; c < 4; c++) {
          ctx.rotate(Math.PI * 0.5);
          ctx.beginPath();
          ctx.moveTo(box - arm, -box);
          ctx.lineTo(box, -box);
          ctx.lineTo(box, -box + arm);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 5. 💎 碎甲易伤 (+25%)：紫青菱形破甲环标
      if (isShattered) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.85)';
        ctx.lineWidth = 1.7;
        const dR = r + 4.5 + Math.sin(t * 10 + e.id) * 1.2;
        ctx.beginPath();
        ctx.moveTo(0, -dR);
        ctx.lineTo(dR, 0);
        ctx.lineTo(0, dR);
        ctx.lineTo(-dR, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }

      // 6. 💥 受击瞬间（0.09s）：元素着色受击方向弧光 + 暴击四芒星闪
      if (isHit) {
        const hitRatio = Math.min(1, e.flashTimer / 0.09);
        const impactAng = (e.lastHitAngle ?? 0) + Math.PI;
        const hitCol = e.lastHitCrit
          ? '#fde047'
          : e.lastHitElement === 'fire'
            ? '#fb923c'
            : e.lastHitElement === 'ice'
              ? '#67e8f9'
              : e.lastHitElement === 'thunder'
                ? '#fef08a'
                : '#ffffff';
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = hitCol;
        ctx.lineWidth = (e.lastHitCrit ? 3.8 : 2.6) * hitRatio;
        ctx.globalAlpha = hitRatio * 0.95;
        ctx.beginPath();
        ctx.arc(0, 0, r + 3 + (1 - hitRatio) * 5, impactAng - 0.85, impactAng + 0.85);
        ctx.stroke();

        // 暴击受击四芒高光星闪
        if (e.lastHitCrit) {
          const ix = Math.cos(impactAng) * r * 0.72;
          const iy = Math.sin(impactAng) * r * 0.72;
          const st = Math.min(18, r * 0.82) * (0.55 + hitRatio * 0.65);
          ctx.translate(ix, iy);
          ctx.rotate(impactAng + 0.4);
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = hitRatio;
          ctx.beginPath();
          ctx.moveTo(0, -st);
          ctx.lineTo(st * 0.2, -st * 0.2);
          ctx.lineTo(st * 1.25, 0);
          ctx.lineTo(st * 0.2, st * 0.2);
          ctx.lineTo(0, st);
          ctx.lineTo(-st * 0.2, st * 0.2);
          ctx.lineTo(-st * 1.25, 0);
          ctx.lineTo(-st * 0.2, -st * 0.2);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 虚空瞬影刺客闪现红线预警 + 落点十字靶标
    if (e.kind === 'assassin' && e.aiState === 'charge' && e.blinkTargetX !== undefined && e.blinkTargetY !== undefined) {
      const tx = e.blinkTargetX - e.x;
      const ty = e.blinkTargetY - e.y;
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(tx, ty, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Boss 二/三阶段狂暴光环 & 转场护盾
    if (e.isBoss && (e.bossPhase === 2 || e.bossPhase === 3)) {
      ctx.save();
      const isP3 = e.bossPhase === 3;
      ctx.strokeStyle =
        e.phaseTransitionTimer && e.phaseTransitionTimer > 0
          ? '#fde047'
          : isP3
            ? 'rgba(192, 132, 252, 0.88)'
            : 'rgba(244, 63, 94, 0.78)';
      ctx.lineWidth = e.phaseTransitionTimer && e.phaseTransitionTimer > 0 ? 5 : isP3 ? 3.8 : 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, r + 11 + Math.sin(t * (isP3 ? 14 : 10)) * 3.5, 0, Math.PI * 2);
      ctx.stroke();
      if (isP3) {
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.6)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, r + 18 + Math.cos(t * 9) * 2.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // 5 大独立小 Boss 级精英战将：加速领域 + 紫晶护盾球 + 头顶金冠与战将尊号（净空避开高耸冠角！）
    if (e.isElite) {
      const affixMeta = e.eliteAffix ? ELITE_AFFIX_META[e.eliteAffix] : null;
      const auraCol = affixMeta ? affixMeta.color : '#fbbf24';
      ctx.save();
      if (getVisualProfile().weaponPack === 'classic_v1') {
        ctx.strokeStyle = `${auraCol}99`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, r + 7 + Math.sin(t * 7) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (e.eliteAffix === 'vanguard') {
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.arc(0, 0, 185, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (e.shieldTimer && e.shieldTimer > 0) {
        ctx.fillStyle = 'rgba(192, 132, 252, 0.16)';
        ctx.strokeStyle = '#e9d5ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r + 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      const cy = -r - 54 + Math.sin(t * 5.2) * 1.6;
      if (e.isBossLieutenant) {
        ctx.fillStyle = '#e879f9';
        ctx.strokeStyle = '#fdf4ff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, cy - 6);
        ctx.lineTo(7, cy + 1);
        ctx.lineTo(0, cy + 6);
        ctx.lineTo(-7, cy + 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        const ltLabel = affixMeta ? `副官·${affixMeta.championName}` : '护卫副官';
        ctx.save();
        ctx.font = 'bold 10.5px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#090d1a';
        ctx.fillText(ltLabel, 1, cy - 9);
        ctx.fillStyle = '#f0abfc';
        ctx.fillText(ltLabel, 0, cy - 10);
        ctx.restore();
      } else {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(-7, cy + 4);
        ctx.lineTo(-9, cy - 3);
        ctx.lineTo(-3.5, cy + 0.5);
        ctx.lineTo(0, cy - 5.5);
        ctx.lineTo(3.5, cy + 0.5);
        ctx.lineTo(9, cy - 3);
        ctx.lineTo(7, cy + 4);
        ctx.closePath();
        ctx.fill();

        if (affixMeta) {
          ctx.save();
          ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#090d1a';
          ctx.fillText(affixMeta.championName, 1, cy - 8);
          ctx.fillStyle = auraCol;
          ctx.fillText(affixMeta.championName, 0, cy - 9);
          ctx.restore();
        }
      }
    }

    // 血条（受伤、精英或 Boss 始终显示；九尾/机械猫神与独立精英战将均留足冠角净空绝不遮挡剪影！）
    const pct = Math.max(0, e.hp / e.maxHp);
    if (e.isBoss || e.isElite || pct < 1) {
      const bw = e.isBoss ? 108 : e.isElite ? 74 : Math.max(26, r * 1.9);
      const bh = e.isBoss ? 7 : e.isElite ? 5.5 : 3.5;
      const bossHpOffset =
        e.kind === 'boss_fox' ? 98 : e.kind === 'boss_catgod' ? 90 : 58;
      const by = -r - (e.isBoss ? bossHpOffset : e.isElite ? 42 : 12);
      const eliteBarCol = e.eliteAffix ? ELITE_AFFIX_META[e.eliteAffix].color : '#fbbf24';
      ctx.fillStyle = 'rgba(9, 13, 26, 0.88)';
      ctx.fillRect(-bw / 2 - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = e.isBoss
        ? e.bossPhase === 3
          ? '#c084fc'
          : e.bossPhase === 2
            ? '#fb923c'
            : '#f43f5e'
        : e.isElite
          ? eliteBarCol
          : pct > 0.5
            ? '#34d399'
            : '#fbbf24';
      ctx.fillRect(-bw / 2, by, bw * pct, bh);
      // Boss 血条 70% / 35% 阶段锁血刻度线
      if (e.isBoss) {
        ctx.fillStyle = '#090d1a';
        ctx.fillRect(-bw / 2 + bw * 0.7 - 0.8, by, 1.6, bh);
        ctx.fillRect(-bw / 2 + bw * 0.35 - 0.8, by, 1.6, bh);
      }
    }

    // 属性附着状态指示徽标（火/冰/雷/磁锁破甲 —— 路线 B 升级为高对比描边微图标，现网原版保留圆点）
    const badges: Array<{ kind: 'fire' | 'ice' | 'thunder' | 'shatter'; color: string }> = [];
    if (e.burnTimer && e.burnTimer > 0) badges.push({ kind: 'fire', color: '#fb923c' });
    if (e.slowTimer && e.slowTimer > 0) badges.push({ kind: 'ice', color: '#38bdf8' });
    if (e.shockTimer && e.shockTimer > 0) badges.push({ kind: 'thunder', color: '#fde047' });
    if (e.shatterTimer && e.shatterTimer > 0) badges.push({ kind: 'shatter', color: '#c084fc' });
    if (badges.length > 0) {
      const bossBadgeOffset =
        e.kind === 'boss_fox' ? 108 : e.kind === 'boss_catgod' ? 100 : 68;
      const py = -r - (e.isBoss ? bossBadgeOffset : e.isElite ? 32 : 20);
      const spacing = isClassicVfx ? 7 : 9;
      const startX = -((badges.length - 1) * spacing) / 2;
      for (let idx = 0; idx < badges.length; idx++) {
        const bx = startX + idx * spacing;
        const b = badges[idx];
        if (isClassicVfx) {
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.arc(bx, py, 2.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = b.color;
          ctx.strokeStyle = '#090d1a';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          if (b.kind === 'fire') {
            ctx.moveTo(bx, py - 4.2);
            ctx.quadraticCurveTo(bx + 3.4, py + 0.5, bx, py + 3.4);
            ctx.quadraticCurveTo(bx - 3.4, py + 0.5, bx, py - 4.2);
          } else if (b.kind === 'ice') {
            ctx.moveTo(bx, py - 4);
            ctx.lineTo(bx + 3.4, py);
            ctx.lineTo(bx, py + 4);
            ctx.lineTo(bx - 3.4, py);
          } else if (b.kind === 'thunder') {
            ctx.moveTo(bx + 1.2, py - 4.2);
            ctx.lineTo(bx - 2.6, py + 0.4);
            ctx.lineTo(bx + 0.4, py + 0.4);
            ctx.lineTo(bx - 1.2, py + 4.2);
            ctx.lineTo(bx + 2.6, py - 0.4);
            ctx.lineTo(bx - 0.4, py - 0.4);
          } else {
            ctx.moveTo(bx, py - 3.8);
            ctx.lineTo(bx + 3.8, py);
            ctx.lineTo(bx, py + 3.8);
            ctx.lineTo(bx - 3.8, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  private drawEnemyModel(
    ctx: CanvasRenderingContext2D,
    e: EnemyEntity,
    r: number,
    bodyCol: string,
    t: number,
    forceFullDetail = false,
  ): void {
    // 路线 B：
    // - 全 4 大关底首领：主角同源实时多关节程序化悬浮骨骼（bossRig.ts）
    // - 全 5 大独立小 Boss 精英战将：主角同源实时多关节悬浮骨骼（eliteRig.ts）
    // - 全 12 种常规妖灵：主角同源实时多关节灵动骨骼（mobRig.ts，扇翅/IK迈步挥刀/四足奔跑/开伞/拉弓/蓄力膨胀 + 怪海自动 LOD）
    // - classic_v1 时完整回退原生旧矢量骨骼供特效图书馆 A/B 对比
    if (getVisualProfile().weaponPack !== 'classic_v1') {
      if (e.bossNodeKind) {
        this.drawBossTacticalNode(ctx, e, r, bodyCol, t);
        return;
      }
      if (e.kind === 'loot_goblin') {
        drawLootGoblinRig(ctx, e, r, bodyCol, t);
        return;
      }
      if (e.isBoss && drawLiveBossRig(ctx, e, r, bodyCol, t)) {
        return;
      }
      if (e.isElite && !e.isBoss && e.eliteAffix && drawLiveEliteRig(ctx, e, r, bodyCol, t)) {
        return;
      }
      if (!e.isBoss && drawLiveMobRig(ctx, e, r, bodyCol, t, !forceFullDetail && this.compactMobLod)) {
        return;
      }
    }
    if (e.bossNodeKind) {
      this.drawBossTacticalNode(ctx, e, r, bodyCol, t);
      return;
    }
    if (e.kind === 'loot_goblin') {
      drawLootGoblinRig(ctx, e, r, bodyCol, t);
      return;
    }
    switch (e.kind) {
      case 'slime':
        this.drawSlime(ctx, e, r, bodyCol);
        break;
      case 'bat':
        this.drawArticulatedBat(ctx, e, r, bodyCol);
        break;
      case 'samurai':
        this.drawSamuraiMecha(ctx, e, r, bodyCol);
        break;
      case 'wolf':
        this.drawQuadrupedWolf(ctx, e, r, bodyCol);
        break;
      case 'mage':
        this.drawCultistMage(ctx, e, r, bodyCol, t);
        break;
      case 'golem':
        this.drawCrystalGolem(ctx, e, r, bodyCol, t);
        break;
      case 'parasol':
        this.drawParasolSpirit(ctx, e, r, bodyCol, t);
        break;
      case 'lantern':
        this.drawLanternBomber(ctx, e, r, bodyCol, t);
        break;
      case 'turret':
        this.drawLaserTurret(ctx, e, r, bodyCol, t);
        break;
      case 'splitter':
        this.drawDataSplitter(ctx, e, r, bodyCol, t);
        break;
      case 'assassin':
        this.drawShadowAssassin(ctx, e, r, bodyCol, t);
        break;
      case 'frost_archer':
        this.drawFrostArcher(ctx, e, r, bodyCol, t);
        break;
      case 'boss_fox':
        this.drawNineTailBoss(ctx, e, r, bodyCol, t);
        break;
      case 'boss_catgod':
        this.drawCatGodBoss(ctx, e, r, bodyCol, t);
        break;
      case 'boss':
      case 'boss_samurai':
        this.drawTwinBladeBoss(ctx, e, r, bodyCol, t);
        break;
    }
  }

  /**
   * 供妖灵图鉴卡片缩略图与高清动态详情弹窗复用的实时骨骼渲染器（支持未解锁剪影模式）
   */
  public renderEnemyPortrait(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    kind: EnemyKind,
    t: number,
    options?: { silhouette?: boolean; detailStage?: boolean },
  ): void {
    const def = ENEMIES[kind];
    if (!def) return;
    const silhouette = Boolean(options?.silhouette);
    const detailStage = Boolean(options?.detailStage);
    const useHdEnemy = getVisualProfile().weaponPack !== 'classic_v1';

    // 针对 16 种妖灵的真实视觉包围盒做居中归一化缩放（避免大体型 Boss 或蝙蝠翅膀被裁切）
    const fitTable: Record<EnemyKind, { scale: number; offsetY: number }> = {
      slime: { scale: 1.28, offsetY: 6 },
      bat: { scale: 0.96, offsetY: 2 },
      samurai: { scale: 1.06, offsetY: 4 },
      wolf: { scale: 0.98, offsetY: 4 },
      mage: { scale: 1.08, offsetY: 5 },
      golem: { scale: 0.82, offsetY: 4 },
      parasol: { scale: 0.96, offsetY: 7 },
      lantern: { scale: 1.12, offsetY: 4 },
      turret: { scale: 1.06, offsetY: 5 },
      splitter: { scale: 1.08, offsetY: 2 },
      assassin: { scale: 1.12, offsetY: 4 },
      frost_archer: { scale: 1.08, offsetY: 4 },
      boss: { scale: 0.5, offsetY: 6 },
      boss_samurai: { scale: 0.5, offsetY: 6 },
      boss_fox: { scale: 0.35, offsetY: 16 },
      boss_catgod: { scale: 0.33, offsetY: 10 },
      loot_goblin: { scale: 0.96, offsetY: 5 },
      boss_zhulong: { scale: 0.42, offsetY: 8 },
      boss_spider: { scale: 0.42, offsetY: 10 },
      boss_astrolabe: { scale: 0.42, offsetY: 5 },
      boss_taotie: { scale: 0.42, offsetY: 7 },
      boss_twins: { scale: 0.45, offsetY: 8 },
      boss_xuanwu: { scale: 0.39, offsetY: 5 },
    };
    const fit = fitTable[kind] ?? { scale: 1, offsetY: 4 };
    const unitScale = Math.min(width / 76, height / 58) * (detailStage ? 0.96 : 0.92);
    const finalScale = unitScale * fit.scale;

    const previewEnemy: EnemyEntity = {
      id: 0,
      kind,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      knockVx: 0,
      knockVy: 0,
      radius: def.radius,
      hp: def.baseHp,
      maxHp: def.baseHp,
      speed: def.speed,
      damage: def.damage,
      goldDrop: def.goldDrop,
      facingX: 1,
      walkPhase: t * 4.2,
      hitSquash: 0,
      flashTimer: 0,
      attackSwing: 0,
      aiState: 'chase',
      aiTimer: 0,
      aimAngle: 0,
      isBoss: Boolean(def.isBoss),
      bossPhase: 1,
    };

    ctx.clearRect(0, 0, width, height);
    ctx.save();

    const cx = width / 2;
    const cy = height / 2 + (useHdEnemy && def.isBoss ? 8 : fit.offsetY) * unitScale;
    const glowR = Math.min(width, height) * (detailStage ? 0.52 : 0.56);
    const glow = ctx.createRadialGradient(cx, height * 0.5, 2, cx, height * 0.5, glowR);
    if (silhouette) {
      glow.addColorStop(0, def.isBoss ? 'rgba(251, 191, 36, 0.16)' : 'rgba(148, 163, 184, 0.14)');
      glow.addColorStop(0.65, 'rgba(30, 41, 59, 0.08)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      glow.addColorStop(0, `${def.color}42`);
      glow.addColorStop(0.62, `${def.accent}18`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
    }
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, height * 0.5, glowR, 0, Math.PI * 2);
    ctx.fill();

    if (detailStage) {
      const baseY = height * 0.82;
      const ringRx = Math.min(width * 0.34, 72);
      const ringRy = ringRx * 0.28;
      ctx.strokeStyle = silhouette ? 'rgba(148, 163, 184, 0.3)' : `${def.accent}77`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx, baseY, ringRx, ringRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = silhouette ? 'rgba(100, 116, 139, 0.18)' : `${def.color}44`;
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.ellipse(cx, baseY, ringRx * 1.24, ringRy * 1.24, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (silhouette && typeof document !== 'undefined') {
      const sDpr = 2;
      const sw = Math.max(1, Math.round(width * sDpr));
      const sh = Math.max(1, Math.round(height * sDpr));
      if (!this.enemySilhouetteCanvas) {
        this.enemySilhouetteCanvas = document.createElement('canvas');
      }
      const sc = this.enemySilhouetteCanvas;
      if (sc.width !== sw || sc.height !== sh) {
        sc.width = sw;
        sc.height = sh;
      }
      const sctx = sc.getContext('2d');
      if (sctx) {
        sctx.setTransform(1, 0, 0, 1, 0, 0);
        sctx.clearRect(0, 0, sw, sh);
        sctx.save();
        sctx.scale(sDpr, sDpr);
        sctx.translate(cx, cy);
        sctx.scale(finalScale, finalScale);
        this.drawEnemyModel(sctx, previewEnemy, def.radius, '#334155', t, true);
        sctx.restore();

        sctx.save();
        sctx.globalCompositeOperation = 'source-in';
        sctx.fillStyle = def.isBoss ? '#292524' : '#1e293b';
        sctx.fillRect(0, 0, sw, sh);
        sctx.restore();

        ctx.save();
        ctx.shadowColor = def.isBoss ? 'rgba(251, 191, 36, 0.44)' : 'rgba(148, 163, 184, 0.36)';
        ctx.shadowBlur = detailStage ? 10 : 6;
        ctx.drawImage(sc, 0, 0, sw, sh, 0, 0, width, height);
        ctx.restore();
      }
    } else {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(
        cx,
        cy + def.radius * 0.92 * finalScale,
        def.radius * 0.85 * finalScale,
        def.radius * 0.3 * finalScale,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(finalScale, finalScale);
      this.drawEnemyModel(ctx, previewEnemy, def.radius, def.color, t, true);
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * 供开发特效图书馆 / 预览卡片复用的 5 大独立小 Boss 级精英战将实时肖像渲染器
   */
  public renderElitePortrait(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    affix: EliteAffix,
    t: number,
  ): void {
    const meta = ELITE_AFFIX_META[affix];
    const r = 28;
    const scale = Math.min(width / 82, height / 72);
    const preview: EnemyEntity = {
      id: 99,
      kind: 'samurai',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      knockVx: 0,
      knockVy: 0,
      radius: r,
      hp: 1000,
      maxHp: 1000,
      speed: 80,
      damage: 20,
      goldDrop: 10,
      facingX: 1,
      walkPhase: t * 3.5,
      hitSquash: 0,
      flashTimer: 0,
      attackSwing: 0,
      aiState: 'chase',
      aiTimer: 1,
      aimAngle: 0,
      isBoss: false,
      isElite: true,
      eliteAffix: affix,
      bossAnim: 'idle',
      bossAnimTimer: 0,
      bossAnimMax: 0.1,
    };

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    const cx = width / 2;
    const cy = height * 0.57;
    const glowR = Math.min(width, height) * 0.56;
    const glow = ctx.createRadialGradient(cx, height * 0.5, 2, cx, height * 0.5, glowR);
    glow.addColorStop(0, `${meta.color}48`);
    glow.addColorStop(0.65, `${meta.accentColor}16`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, height * 0.5, glowR, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    drawLiveEliteRig(ctx, preview, r, meta.color, t);
    ctx.restore();
  }

  private drawSlime(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string): void {
    const hop = Math.abs(Math.sin(e.walkPhase * 0.75));
    const stretch = (hop - 0.45) * 0.36;
    ctx.translate(0, -hop * 12);
    ctx.scale(1 - stretch, 1 + stretch);

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI, 0, false);
    ctx.lineTo(r, r * 0.55);
    ctx.quadraticCurveTo(0, r * 0.9, -r, r * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 内部晶莹气泡
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.beginPath();
    ctx.arc(-5, -4, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // 灵动大眼
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(2, 0, 2.7, 0, Math.PI * 2);
    ctx.arc(9, 0, 2.7, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 双节折翼机械蝠（内翼 + 外翼相位差折叠拍打） */
  private drawArticulatedBat(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string): void {
    const flap1 = Math.sin(e.walkPhase * 1.9);
    const flap2 = Math.sin(e.walkPhase * 1.9 - 0.6); // 外翼滞后相位，拟真拍打！
    ctx.translate(0, Math.sin(e.walkPhase * 0.8) * 5);

    for (const side of [-1, 1]) {
      const elbowX = side * (r * 0.95);
      const elbowY = -r * 0.45 + flap1 * 7;
      const tipX = side * (r * 1.95);
      const tipY = -r * 0.2 + flap2 * 12;

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(elbowX, elbowY);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(side * r * 1.15, r * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f0abfc';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff2a85';
    ctx.beginPath();
    ctx.arc(2, -1, 2.3, 0, Math.PI * 2);
    ctx.arc(6.5, -1, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 双足迈步 + 挥刀机甲武士 */
  private drawSamuraiMecha(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string): void {
    const p = e.walkPhase;
    const bob = -Math.abs(Math.sin(p)) * 3.5;

    // 真实双腿迈步
    for (const [offset, ph] of [
      [-4, p + Math.PI],
      [4, p],
    ]) {
      const hip = { x: offset, y: 4 + bob };
      const foot = {
        x: offset + Math.sin(ph) * 8,
        y: r + 1 - Math.max(0, Math.cos(ph)) * 5.5,
      };
      const { joint } = solveTwoBoneIK(hip, foot, 7, 7, 1);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hip.x, hip.y);
      ctx.lineTo(joint.x, joint.y);
      ctx.lineTo(foot.x, foot.y);
      ctx.stroke();
    }

    ctx.translate(0, bob);
    // 机甲躯干与头盔面罩
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(-8, -4, 16, 12, 4);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, -10, 9, 0, Math.PI * 2);
    ctx.fill();

    // 武士兜鍪 + 金角
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, -12, 9.5, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -16);
    ctx.lineTo(0, -24);
    ctx.lineTo(6, -16);
    ctx.stroke();

    // 青火双目
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(1, -11, 3, 2.8);
    ctx.fillRect(5.5, -11, 3, 2.8);

    // 持刀手臂（靠近主角时高举挥砍！）
    ctx.save();
    ctx.translate(7, -1);
    const bladeAng = e.attackSwing > 0 ? -1.4 + (1 - e.attackSwing) * 2.5 : Math.sin(p) * 0.35 - 0.3;
    ctx.rotate(bladeAng);
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(18, -8);
    ctx.stroke();
    ctx.restore();
  }

  /** 真实四足相位差奔跑妖狼 */
  private drawQuadrupedWolf(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string): void {
    const p = e.walkPhase * 1.2;
    const charging = e.aiState === 'charge';
    const dashing = e.aiState === 'action';
    const jitter = charging ? (Math.random() - 0.5) * 3.5 : 0;
    const bodyY = charging ? 4 : -Math.abs(Math.sin(p)) * 4.5;

    ctx.translate(jitter, bodyY);
    if (dashing) ctx.scale(1.25, 0.82);

    // 四条腿：前腿与后腿反相伸展收缩，跑起来像真狼！
    const legs: Array<[number, number, string]> = [
      [-11, p + Math.PI, '#881337'],
      [9, p, '#881337'],
      [-9, p + 0.5, '#be123c'],
      [11, p + Math.PI + 0.5, '#be123c'],
    ];
    for (const [hipX, lp, lCol] of legs) {
      const swing = charging ? -0.5 : Math.sin(lp);
      const lift = charging ? 0 : Math.max(0, Math.cos(lp)) * 5;
      ctx.strokeStyle = lCol;
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hipX, 4);
      ctx.lineTo(hipX + swing * 9, r - 1 - lift);
      ctx.stroke();
    }

    // 蓬松狼尾
    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.quadraticCurveTo(-24, -4 + Math.sin(p) * 4, -27, -10);
    ctx.stroke();

    // 矫健身躯 + 尖耳狼头
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.ellipse(0, 0, 15, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(10, -8);
    ctx.lineTo(22, -2);
    ctx.lineTo(13, 6);
    ctx.lineTo(6, -1);
    ctx.closePath();
    ctx.fill();

    // 狼耳 & 凶光眼
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(14, -3, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 举杖蓄力发光紫晶秘术师 */
  private drawCultistMage(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string, t: number): void {
    const charging = e.aiState === 'charge';
    ctx.translate(0, Math.sin(t * 5 + e.id) * 4);

    // 悬浮法袍
    ctx.fillStyle = '#2e1065';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.25);
    ctx.lineTo(r * 0.95, r * 0.85);
    ctx.lineTo(-r * 0.95, r * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 金瞳
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(3, -5, 3, 0, Math.PI * 2);
    ctx.fill();

    // 手持紫晶法杖（蓄力时高举抖动并聚集发光能量球！）
    const staffY = charging ? -12 + (Math.random() - 0.5) * 3 : -2;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(11, 8);
    ctx.lineTo(14, staffY - 12);
    ctx.stroke();

    ctx.fillStyle = charging ? '#fef08a' : '#e879f9';
    ctx.beginPath();
    ctx.arc(14, staffY - 15, charging ? 6.5 : 4, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 双粗壮机械臂踏步晶石巨傀 */
  private drawCrystalGolem(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string, t: number): void {
    const p = e.walkPhase * 0.7;
    const stomp = Math.sin(p);

    // 粗壮双腿踏步
    ctx.fillStyle = '#334155';
    ctx.fillRect(-13, 10 + Math.sin(p) * 4, 9, 13);
    ctx.fillRect(4, 10 - Math.sin(p) * 4, 9, 13);

    ctx.translate(0, -Math.abs(stomp) * 3);
    ctx.rotate(stomp * 0.06);

    // 双巨臂交替摆动
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(-r - 6, -8 - stomp * 6, 11, 22, 4);
    ctx.roundRect(r - 5, -8 + stomp * 6, 11, 22, 4);
    ctx.fill();

    // 八边形厚重躯体
    ctx.fillStyle = col;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 胸口旋转晶石核
    ctx.save();
    ctx.rotate(t * 2.4);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-8, -8, 16, 16);
    ctx.restore();
  }

  /** 终焉双刃魔王 Boss */
  private drawTwinBladeBoss(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string, t: number): void {
    // 脚下双层旋转魔阵
    ctx.save();
    ctx.rotate(t * 1.1);
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 9]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    const p = e.walkPhase * 0.7;
    // 双腿
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, 14);
    ctx.lineTo(-12 + Math.sin(p) * 10, r + 4);
    ctx.moveTo(10, 14);
    ctx.lineTo(12 - Math.sin(p) * 10, r + 4);
    ctx.stroke();

    // 双手持巨型霓虹魔刃交替挥舞
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(s * (r - 2), 0);
      ctx.rotate(s * (Math.sin(t * 5 + s) * 0.65 + (e.attackSwing > 0 ? 0.9 : 0)));
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(s * 42, -10);
      ctx.lineTo(s * 34, 6);
      ctx.lineTo(0, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 魔王身躯 + 皇冠 + 三魔眼
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(-20, -24);
    ctx.lineTo(-26, -44);
    ctx.lineTo(-8, -32);
    ctx.lineTo(0, -48);
    ctx.lineTo(8, -32);
    ctx.lineTo(26, -44);
    ctx.lineTo(20, -24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(-9, -4, 4.5, 0, Math.PI * 2);
    ctx.arc(9, -4, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 纸伞妖灵（周期开伞护盾） */
  private drawParasolSpirit(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string, t: number): void {
    const bob = Math.sin(t * 7 + e.id) * 3;
    const shielded = e.aiState === 'action';
    ctx.translate(0, bob);

    // 伞柄 + 灵体小身躯
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.roundRect(-6, -2, 12, 14, 5);
    ctx.fill();
    // 绯红和风纸伞盖
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, -4, r * 1.05, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fecdd3';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // 单眼妖瞳
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(3, 2, 3.2, 0, Math.PI * 2);
    ctx.fill();
    // 开伞护盾光环
    if (shielded) {
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.32, -0.9, 0.9);
      ctx.stroke();
    }
  }

  /** 鬼火自爆灯（靠近红圈爆燃） */
  private drawLanternBomber(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string, t: number): void {
    const pulse = e.aiState === 'charge' ? 1 + Math.sin(t * 28) * 0.16 : 1;
    ctx.translate(0, Math.sin(t * 8 + e.id) * 4);
    ctx.scale(pulse, pulse);

    ctx.fillStyle = e.aiState === 'charge' ? '#ef4444' : col;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.86, r * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // 顶部与底部木框
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(-7, -r - 2, 14, 4);
    ctx.fillRect(-6, r - 2, 12, 4);
    // 鬼火笑眼
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-4, -2, 2.5, 0, Math.PI * 2);
    ctx.arc(4, -2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 脉冲激光塔（蓄力三连极光） */
  private drawLaserTurret(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string, t: number): void {
    ctx.translate(0, Math.sin(t * 5 + e.id) * 3);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rx = Math.cos(a) * r;
      const ry = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = e.aiState === 'charge' ? '#f43f5e' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(4, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 分裂数据体（死亡裂变两只小史莱姆） */
  private drawDataSplitter(ctx: CanvasRenderingContext2D, _e: EnemyEntity, r: number, col: string, t: number): void {
    ctx.rotate(t * 2.2);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 虚空瞬影刺客（隐身蓄力→闪现侧翼突袭） */
  private drawShadowAssassin(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string, t: number): void {
    ctx.globalAlpha = e.cloakAlpha ?? 1;
    ctx.translate(0, Math.sin(t * 9 + e.id) * 2.5);
    // 暗影披风三角轮廓
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.moveTo(0, -r - 2);
    ctx.lineTo(r * 0.95, r * 0.85);
    ctx.lineTo(0, r * 0.45);
    ctx.lineTo(-r * 0.95, r * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.stroke();
    // 猩红双目 + 暗影短刃
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(1, -6, 3.5, 2.4);
    ctx.fillRect(6, -6, 3.5, 2.4);
    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(6, 2);
    ctx.lineTo(18, -4);
    ctx.stroke();
  }

  /** 霜缚游侠（中距风筝走位 + 寒冰减速双矢） */
  private drawFrostArcher(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string, t: number): void {
    ctx.translate(0, Math.sin(t * 6 + e.id) * 2);
    // 冰晶兜帽与躯干
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, -4, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.stroke();
    // 冰蓝亮眼
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(4, -5, 2.4, 0, Math.PI * 2);
    ctx.fill();
    // 手持寒霜光弓
    ctx.strokeStyle = e.aiState === 'charge' ? '#ffffff' : '#67e8f9';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(8, 0, 10, -1.1, 1.1);
    ctx.stroke();
  }

  /** 第二章 Boss：九尾炎魔狐 */
  private drawNineTailBoss(ctx: CanvasRenderingContext2D, _e: EnemyEntity, r: number, col: string, t: number): void {
    ctx.translate(0, Math.sin(t * 4.5) * 4);
    // 5 条舞动烈焰狐尾扇形展开
    for (let i = -2; i <= 2; i++) {
      const ang = -Math.PI * 0.5 + i * 0.42 + Math.sin(t * 5 + i) * 0.14;
      ctx.strokeStyle = i % 2 === 0 ? '#fb923c' : '#fbbf24';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.quadraticCurveTo(
        Math.cos(ang) * (r * 1.15),
        Math.sin(ang) * (r * 1.15),
        Math.cos(ang) * (r * 1.85),
        Math.sin(ang) * (r * 1.85),
      );
      ctx.stroke();
    }
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // 狐耳 + 金色炎瞳
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.moveTo(s * 10, -24);
      ctx.lineTo(s * 26, -46);
      ctx.lineTo(s * 24, -14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-10, -4, 4.5, 0, Math.PI * 2);
    ctx.arc(10, -4, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 第三章 Boss：零号机械猫神 */
  private drawCatGodBoss(ctx: CanvasRenderingContext2D, _e: EnemyEntity, r: number, col: string, t: number): void {
    ctx.translate(0, Math.sin(t * 4) * 5);
    // 背后旋转机械光环
    ctx.save();
    ctx.rotate(t * 1.8);
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 机甲躯干与猫神头盔
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.roundRect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7, 14);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.stroke();

    // 双机甲猫耳
    for (const s of [-1, 1]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(s * 12, -r * 0.85);
      ctx.lineTo(s * 28, -r * 1.45);
      ctx.lineTo(s * 30, -r * 0.55);
      ctx.closePath();
      ctx.fill();
    }

    // 巨型全息护目镜
    ctx.fillStyle = '#67e8f9';
    ctx.beginPath();
    ctx.roundRect(-22, -12, 44, 12, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-8, -10, 16, 4);
  }

  private drawPickups(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const t = engine.elapsedSec;
    const minX = this.camX - 36;
    const maxX = this.camX + this.viewW + 36;
    const minY = this.camY - 36;
    const maxY = this.camY + this.viewH + 36;
    for (const pk of engine.pickups) {
      if (pk.x < minX || pk.x > maxX || pk.y < minY || pk.y > maxY) continue;
      const bob = Math.sin(t * 6 + pk.id) * 2.5;
      ctx.save();
      ctx.translate(pk.x, pk.y + bob);
      if (pk.kind === 'chest') {
        // 金冠精英掉落的发光星辰宝箱
        const pulse = 1 + Math.sin(t * 8) * 0.1;
        ctx.fillStyle = 'rgba(251, 191, 36, 0.32)';
        ctx.beginPath();
        ctx.arc(0, 0, 22 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#92400e';
        ctx.beginPath();
        ctx.roundRect(-12, -9, 24, 18, 4);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-12, -2, 24, 4);
        ctx.fillStyle = '#67e8f9';
        ctx.beginPath();
        ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (pk.kind === 'gold') {
        if (pk.value >= 35) {
          // 3 档：巨额聚宝大星晶（溢出/高价值聚合，视觉超亮眼！）
          const pulse = 1 + Math.sin(t * 9 + pk.id) * 0.12;
          ctx.fillStyle = 'rgba(249, 115, 22, 0.34)';
          ctx.beginPath();
          ctx.arc(0, 0, 17 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fb923c';
          ctx.beginPath();
          ctx.moveTo(0, -11.5);
          ctx.lineTo(9, 0);
          ctx.lineTo(0, 11.5);
          ctx.lineTo(-9, 0);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(0, -6.5);
          ctx.lineTo(2.2, -2.2);
          ctx.lineTo(6.5, 0);
          ctx.lineTo(2.2, 2.2);
          ctx.lineTo(0, 6.5);
          ctx.lineTo(-2.2, 2.2);
          ctx.lineTo(-6.5, 0);
          ctx.lineTo(-2.2, -2.2);
          ctx.closePath();
          ctx.fill();
        } else if (pk.value >= 12) {
          // 2 档：高额亮金锭（合并后的中号金晶）
          ctx.fillStyle = 'rgba(250, 204, 21, 0.36)';
          ctx.beginPath();
          ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.moveTo(0, -9.2);
          ctx.lineTo(7.2, 0);
          ctx.lineTo(0, 9.2);
          ctx.lineTo(-7.2, 0);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = '#fef9c3';
          ctx.beginPath();
          ctx.moveTo(0, -4.8);
          ctx.lineTo(3.4, 0);
          ctx.lineTo(0, 4.8);
          ctx.lineTo(-3.4, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          // 1 档：经典小金晶
          ctx.fillStyle = 'rgba(251, 191, 36, 0.32)';
          ctx.beginPath();
          ctx.arc(0, 0, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.moveTo(0, -7);
          ctx.lineTo(5.5, 0);
          ctx.lineTo(0, 7);
          ctx.lineTo(-5.5, 0);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fef9c3';
          ctx.beginPath();
          ctx.moveTo(0, -3.5);
          ctx.lineTo(2.5, 0);
          ctx.lineTo(0, 3.5);
          ctx.lineTo(-2.5, 0);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        drawHealPickupOrb(ctx, t, pk.id);
      }
      ctx.restore();
      // 星涡磁铁脉冲期间：为被吸附飞来的掉落物绘制青蓝引力流光丝带
      if (pk.magnetized && engine.playerMagnetPulseTimer > 0) {
        const dx = engine.playerX - pk.x;
        const dy = engine.playerY - pk.y;
        const d = Math.hypot(dx, dy);
        if (d > 26) {
          const tail = Math.min(24, d * 0.35);
          ctx.save();
          ctx.strokeStyle = pk.kind === 'heal' ? 'rgba(52, 211, 153, 0.65)' : 'rgba(56, 189, 248, 0.65)';
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(pk.x, pk.y + bob);
          ctx.lineTo(pk.x - (dx / d) * tail, pk.y + bob - (dy / d) * tail);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  private drawAfterimages(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const isClassicVfx = getVisualProfile().vfxPack === 'classic_v1';
    // 路线 B：星刃灵猫 / 影皇灵猫瞬步连线赛博速度残影带
    if (!isClassicVfx && engine.afterimages.length >= 2) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 1; i < engine.afterimages.length; i++) {
        const prev = engine.afterimages[i - 1];
        const curr = engine.afterimages[i];
        const dist = Math.hypot(curr.x - prev.x, curr.y - prev.y);
        if (dist > 95) continue;
        const a = Math.min(prev.life / prev.maxLife, curr.life / curr.maxLife);
        ctx.strokeStyle = curr.color;
        ctx.lineWidth = 4.2 * a;
        ctx.globalAlpha = a * 0.42;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y - 6);
        ctx.lineTo(curr.x, curr.y - 6);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6 * a;
        ctx.globalAlpha = a * 0.55;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y - 12);
        ctx.lineTo(curr.x, curr.y - 12);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const tr of engine.afterimages) {
      const a = Math.max(0, tr.life / tr.maxLife);
      ctx.save();
      ctx.translate(tr.x, tr.y);
      ctx.scale(tr.facingX, 1);
      if (!isClassicVfx) {
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.globalAlpha = a * (isClassicVfx ? 0.36 : 0.44);
      ctx.fillStyle = tr.color;
      // 猫侠全息残影轮廓（猫耳 + 头部 + 战甲 + 发光护目镜条）
      ctx.beginPath();
      ctx.arc(0, -11, 12.5, 0, Math.PI * 2);
      ctx.roundRect(-10, -3, 20, 16, 5);
      ctx.moveTo(-4, -20);
      ctx.lineTo(-13, -31);
      ctx.lineTo(-13, -16);
      ctx.moveTo(4, -20);
      ctx.lineTo(13, -31);
      ctx.lineTo(13, -16);
      ctx.fill();
      if (!isClassicVfx) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.globalAlpha = a * 0.52;
        ctx.stroke();
      }
      ctx.globalAlpha = a * (isClassicVfx ? 0.36 : 0.72);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-7, -14, 17, 4.5);
      ctx.restore();
    }
  }

  /** 渲染大招与特色武器冲击波/法阵/冰星/火龙卷/血月环 */
  private drawShockwaves(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const customVfx = getActiveCustomVfxRenderer();
    const isClassicVfx = getVisualProfile().vfxPack === 'classic_v1';
    for (const sw of engine.shockwaves) {
      if (customVfx?.drawShockwave?.(ctx, sw)) continue;
      const p = 1 - sw.life / sw.maxLife;
      const alpha = Math.max(0, 1 - p);
      const r = Math.max(10, sw.maxRadius * (0.22 + 0.78 * (1 - Math.pow(1 - p, 2.2))));
      ctx.save();
      ctx.translate(sw.x, sw.y);
      ctx.rotate(
        sw.rotation +
          p * (sw.kind === 'flame_vortex' ? 2.4 : sw.kind === 'arcane_hex' ? 1.1 : sw.kind === 'void_rift' ? 0.08 : 0.4),
      );

      if (sw.kind === 'frost_star' && !isClassicVfx && this.ultFrostDomainSprite) {
        // 路线 B：霜月剑猫冰域开启与终焉碎冰核爆（预烘焙霜月冰莲贴图 + 炽白绽放闪核，告别细棍雪花）
        ctx.globalCompositeOperation = 'lighter';
        const size = r * 2.18;
        ctx.globalAlpha = Math.pow(alpha, 1.05) * 0.96;
        ctx.drawImage(this.ultFrostDomainSprite, -size * 0.5, -size * 0.5, size, size);
        if (p < 0.65) {
          const echoSize = r * 1.54;
          ctx.save();
          ctx.rotate(-p * 1.4 + Math.PI / 6);
          ctx.globalAlpha = (1 - p / 0.65) * 0.72;
          ctx.drawImage(this.ultFrostDomainSprite, -echoSize * 0.5, -echoSize * 0.5, echoSize, echoSize);
          ctx.restore();
        }
      } else if (sw.kind === 'frost_star' || (sw.kind === 'react_maglock' && isClassicVfx)) {
        // 现网原版（main）：6 瓣冰晶新星法阵
        ctx.globalAlpha = alpha * 0.22;
        ctx.fillStyle = sw.color;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 4.5 * (1 - p * 0.5);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          // 冰晶侧枝
          const bx = Math.cos(a) * r * 0.62;
          const by = Math.sin(a) * r * 0.62;
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a + 0.6) * r * 0.22, by + Math.sin(a + 0.6) * r * 0.22);
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a - 0.6) * r * 0.22, by + Math.sin(a - 0.6) * r * 0.22);
          ctx.stroke();
        }
      } else if (sw.kind === 'flame_vortex' || (sw.kind === 'react_quench' && isClassicVfx)) {
        // 3 弧段高速旋转烈焰风暴（现网原版 3 圆头弧贴图 vs 路线 B 3 硬边弯刃贴图 + 炽白点火核心）
        ctx.globalAlpha = alpha * 0.92;
        const sprite = isClassicVfx ? this.classicFlameVortexSprite : this.flameVortexSprite;
        if (sprite) {
          const size = r * 2.25;
          ctx.drawImage(sprite, -size * 0.5, -size * 0.5, size, size);
        } else {
          ctx.lineCap = 'round';
          for (let k = 0; k < 3; k++) {
            const baseA = (k / 3) * Math.PI * 2;
            ctx.strokeStyle = sw.color;
            ctx.lineWidth = 10 * (1 - p * 0.45);
            ctx.beginPath();
            ctx.arc(0, 0, r, baseA, baseA + 1.35);
            ctx.stroke();
          }
        }
        if (!isClassicVfx && p < 0.65) {
          const coreFade = (1 - p / 0.65) * alpha;
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.2 * coreFade;
          ctx.globalAlpha = coreFade * 0.82;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
          ctx.stroke();

          const star = Math.min(22, r * 0.34) * coreFade;
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = coreFade * 0.95;
          ctx.beginPath();
          ctx.moveTo(0, -star);
          ctx.lineTo(star * 0.22, -star * 0.22);
          ctx.lineTo(star, 0);
          ctx.lineTo(star * 0.22, star * 0.22);
          ctx.lineTo(0, star);
          ctx.lineTo(-star * 0.22, star * 0.22);
          ctx.lineTo(-star, 0);
          ctx.lineTo(-star * 0.22, -star * 0.22);
          ctx.closePath();
          ctx.fill();
        }
      } else if (sw.kind === 'arcane_hex' && isClassicVfx) {
        // 现网原版：虚空奥术六芒星阵
        ctx.globalAlpha = alpha * 0.2;
        ctx.fillStyle = sw.color;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = sw.accentColor;
        ctx.lineWidth = 2.2;
        for (let tri = 0; tri < 2; tri++) {
          ctx.beginPath();
          for (let v = 0; v < 3; v++) {
            const a = (v / 3) * Math.PI * 2 + (tri * Math.PI) / 3;
            const px = Math.cos(a) * r * 0.9;
            const py = Math.sin(a) * r * 0.9;
            if (v === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
      } else if (sw.kind === 'arcane_hex') {
        // 路线 B：紫晶法杖双环奥术六芒星法阵（双同心魔法阵环 + 六角星顶点辉芒 + 内旋转晶菱）
        ctx.globalAlpha = alpha * 0.22;
        ctx.fillStyle = sw.color;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalCompositeOperation = 'lighter';
        // 外环 + 内环法阵圈
        ctx.globalAlpha = alpha * 0.94;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.72;
        ctx.strokeStyle = sw.accentColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
        ctx.stroke();

        // 双交错等边三角形构成奥术六芒星 + 6 顶点晶辉星芒
        ctx.globalAlpha = alpha * 0.95;
        ctx.strokeStyle = sw.accentColor;
        ctx.lineWidth = 2.1;
        for (let tri = 0; tri < 2; tri++) {
          ctx.beginPath();
          for (let v = 0; v < 3; v++) {
            const a = (v / 3) * Math.PI * 2 + (tri * Math.PI) / 3;
            const px = Math.cos(a) * r * 0.92;
            const py = Math.sin(a) * r * 0.92;
            if (v === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }

        const vStar = Math.max(3.5, Math.min(8, r * 0.12)) * alpha;
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = alpha * 0.95;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const vx = Math.cos(a) * r * 0.92;
          const vy = Math.sin(a) * r * 0.92;
          ctx.beginPath();
          ctx.moveTo(vx, vy - vStar);
          ctx.lineTo(vx + vStar * 0.28, vy);
          ctx.lineTo(vx, vy + vStar);
          ctx.lineTo(vx - vStar * 0.28, vy);
          ctx.closePath();
          ctx.fill();
        }

        // 中心反向旋转纯白星晶核
        const innerR = r * 0.28 * (1 - p * 0.25);
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = alpha * 0.88;
        ctx.beginPath();
        ctx.moveTo(0, -innerR);
        ctx.lineTo(innerR * 0.36, 0);
        ctx.lineTo(0, innerR);
        ctx.lineTo(-innerR * 0.36, 0);
        ctx.closePath();
        ctx.fill();
      } else if (sw.kind === 'void_rift') {
        // 影皇灵猫「影界绝狱」次元裂隙绝斩（保持原版 3 道纤细尺寸不变，仅温和增强刃芒净度与微光锐度）
        const riftR = sw.maxRadius * (0.86 + p * 0.16);
        const snapAlpha = Math.pow(alpha, 0.72);

        // 1) 向内坍缩的极细虚空引力震环
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const collapseR = Math.max(18, sw.maxRadius * (1.02 - p * 0.72));
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 2.4 * alpha;
        ctx.globalAlpha = snapAlpha * 0.74;
        ctx.beginPath();
        ctx.arc(0, 0, collapseR, 0, Math.PI * 2);
        ctx.stroke();

        // 2) 原尺寸 3 道交错穿刺的次元空间裂斩（保持 8.5 / 7.2 / 5.8 纤细尺寸，仅加一层贴身微辉光与更清亮的刀锋芯）
        const slashSpecs = [
          { ang: -0.58, offX: 0, offY: -riftR * 0.12, len: riftR * 1.06, thick: 8.5, gold: false },
          { ang: 0.68, offX: riftR * 0.06, offY: riftR * 0.1, len: riftR * 0.96, thick: 7.2, gold: true },
          { ang: 2.25, offX: -riftR * 0.08, offY: 0, len: riftR * 0.82, thick: 5.8, gold: false },
        ];
        for (const s of slashSpecs) {
          ctx.save();
          ctx.translate(s.offX, s.offY);
          ctx.rotate(s.ang);
          const halfL = s.len * Math.min(1, 0.48 + p * 1.65);
          const halfW = s.thick * Math.max(0.22, 1 - p * 0.74);

          // 贴身极克制柔辉光（仅 1.24× 宽，让刀光更清透但不膨胀）
          ctx.fillStyle = s.gold ? '#f59e0b' : '#9333ea';
          ctx.globalAlpha = snapAlpha * 0.24;
          ctx.beginPath();
          ctx.moveTo(-halfL * 1.02, 0);
          ctx.quadraticCurveTo(0, -halfW * 1.24, halfL * 1.02, 0);
          ctx.quadraticCurveTo(0, halfW * 1.24, -halfL * 1.02, 0);
          ctx.closePath();
          ctx.fill();

          // 紫/金主斩芒（净度微增至 0.92）
          ctx.fillStyle = s.gold ? '#fde047' : '#c084fc';
          ctx.globalAlpha = snapAlpha * 0.92;
          ctx.beginPath();
          ctx.moveTo(-halfL, 0);
          ctx.quadraticCurveTo(0, -halfW, halfL, 0);
          ctx.quadraticCurveTo(0, halfW, -halfL, 0);
          ctx.closePath();
          ctx.fill();

          // 空间撕裂纯白极细刀锋芯（比例 0.44，更锐利明显）
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = snapAlpha * 0.98;
          ctx.beginPath();
          ctx.moveTo(-halfL * 0.93, 0);
          ctx.quadraticCurveTo(0, -halfW * 0.44, halfL * 0.93, 0);
          ctx.quadraticCurveTo(0, halfW * 0.44, -halfL * 0.93, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // 3) 极克制的交点小星闪（仅前 38% 生命周期、半径 12%，点睛不喧宾夺主）
        if (p < 0.38) {
          const glFade = (1 - p / 0.38) * snapAlpha;
          const glR = riftR * 0.13;
          ctx.save();
          ctx.translate(riftR * 0.02, -riftR * 0.02);
          ctx.rotate(0.28);
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = glFade * 0.85;
          ctx.beginPath();
          ctx.moveTo(0, -glR);
          ctx.lineTo(glR * 0.16, -glR * 0.16);
          ctx.lineTo(glR, 0);
          ctx.lineTo(glR * 0.16, glR * 0.16);
          ctx.lineTo(0, glR);
          ctx.lineTo(-glR * 0.16, glR * 0.16);
          ctx.lineTo(-glR, 0);
          ctx.lineTo(-glR * 0.16, -glR * 0.16);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();

        // 4) 主斩居中深渊黑空间裂痕暗芯
        ctx.save();
        ctx.translate(0, -riftR * 0.12);
        ctx.rotate(-0.58);
        ctx.fillStyle = 'rgba(6, 2, 18, 0.86)';
        ctx.globalAlpha = alpha * 0.8;
        const darkL = riftR * 0.68;
        const darkW = 2.2 * (1 - p * 0.6);
        ctx.beginPath();
        ctx.moveTo(-darkL, 0);
        ctx.quadraticCurveTo(0, -darkW, darkL, 0);
        ctx.quadraticCurveTo(0, darkW, -darkL, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (sw.kind === 'crimson_moon' && isClassicVfx) {
        // 现网原版（main）：360° 绯月镰刀收割环
        ctx.globalAlpha = alpha * 0.9;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 8 * (1 - p * 0.55);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = sw.accentColor;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.92, -1.2, 1.2);
        ctx.stroke();
      } else if (sw.kind === 'crimson_moon') {
        // 路线 B：360° 双弯月绯红镰刀收割环（暗血内潮 + 两道对称收尖血月弧 + 双刃尖四芒星闪）
        ctx.globalAlpha = alpha * 0.42;
        ctx.strokeStyle = '#4c0519';
        ctx.lineWidth = Math.max(4, 14 * (1 - p * 0.5));
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(8, r - 9), 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.96;
        const steps = 16;
        for (let half = 0; half < 2; half++) {
          const base = half * Math.PI;
          const span = Math.PI * 0.92;
          ctx.fillStyle = '#4c0519';
          ctx.beginPath();
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const a = base + span * u;
            if (i === 0) ctx.moveTo(Math.cos(a) * (r + 3.5), Math.sin(a) * (r + 3.5));
            else ctx.lineTo(Math.cos(a) * (r + 3.5), Math.sin(a) * (r + 3.5));
          }
          for (let i = steps; i >= 0; i--) {
            const u = i / steps;
            const a = base + span * u;
            const taper = Math.pow(Math.sin(Math.PI * Math.pow(u, 1.2)), 0.72);
            const rr = Math.max(8, r - (20 * (1 - p * 0.4)) * taper);
            ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = sw.color;
          ctx.beginPath();
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const a = base + span * u;
            if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          for (let i = steps; i >= 0; i--) {
            const u = i / steps;
            const a = base + span * u;
            const taper = Math.pow(Math.sin(Math.PI * Math.pow(u, 1.2)), 0.72);
            const rr = Math.max(10, r - (14 * (1 - p * 0.45)) * taper);
            ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = sw.accentColor;
          ctx.beginPath();
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const a = base + span * u;
            if (i === 0) ctx.moveTo(Math.cos(a) * (r - 1), Math.sin(a) * (r - 1));
            else ctx.lineTo(Math.cos(a) * (r - 1), Math.sin(a) * (r - 1));
          }
          for (let i = steps; i >= 0; i--) {
            const u = i / steps;
            const a = base + span * u;
            const taper = Math.pow(Math.sin(Math.PI * Math.pow(u, 1.2)), 0.72);
            const rr = Math.max(11, r - (5.5 * (1 - p * 0.45)) * taper);
            ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath();
          ctx.fill();

          // 双镰刀刃尖纯白十字星闪
          const tipA = base + span * 0.96;
          const tx = Math.cos(tipA) * r;
          const ty = Math.sin(tipA) * r;
          const st = Math.min(18, r * 0.16) * alpha;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.translate(tx, ty);
          ctx.rotate(tipA + 0.4);
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = alpha * 0.96;
          ctx.beginPath();
          ctx.moveTo(0, -st);
          ctx.lineTo(st * 0.2, -st * 0.2);
          ctx.lineTo(st * 1.25, 0);
          ctx.lineTo(st * 0.2, st * 0.2);
          ctx.lineTo(0, st);
          ctx.lineTo(-st * 0.2, st * 0.2);
          ctx.lineTo(-st * 1.25, 0);
          ctx.lineTo(-st * 0.2, -st * 0.2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      } else if (sw.kind === 'react_overload' && !isClassicVfx && this.reactOverloadSprite) {
        // 路线 B：⚡ 电浆爆（火 + 雷）专属预烘焙炽金超载核爆贴图（2 次 drawImage，丝滑无刺零卡顿）
        ctx.globalCompositeOperation = 'lighter';
        const size = r * 2.26;
        ctx.save();
        ctx.rotate(p * 0.9);
        ctx.globalAlpha = Math.pow(alpha, 1.08) * 0.96;
        ctx.drawImage(this.reactOverloadSprite, -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
        if (p < 0.72) {
          const innerSize = r * 1.48;
          ctx.save();
          ctx.rotate(-sw.rotation - p * 1.5);
          ctx.globalAlpha = (1 - p / 0.72) * 0.62;
          ctx.drawImage(this.reactOverloadSprite, -innerSize * 0.5, -innerSize * 0.5, innerSize, innerSize);
          ctx.restore();
        }
      } else if (sw.kind === 'react_quench' && !isClassicVfx && this.reactQuenchSprite) {
        // 路线 B：🔥 淬裂（火 + 冰）专属预烘焙冰火双色热震裂晶贴图（双向对转切面冰火绽放）
        ctx.globalCompositeOperation = 'lighter';
        const size = r * 2.34;
        ctx.save();
        ctx.rotate(p * 1.25);
        ctx.globalAlpha = Math.pow(alpha, 1.05) * 0.98;
        ctx.drawImage(this.reactQuenchSprite, -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
        if (p < 0.65) {
          const echoSize = r * 1.62;
          ctx.save();
          ctx.rotate(-p * 1.6 + Math.PI / 6);
          ctx.globalAlpha = (1 - p / 0.65) * 0.65;
          ctx.drawImage(this.reactQuenchSprite, -echoSize * 0.5, -echoSize * 0.5, echoSize, echoSize);
          ctx.restore();
        }
      } else if (sw.kind === 'react_maglock' && !isClassicVfx && this.reactMaglockSprite) {
        // 路线 B：❄️ 磁锁（冰 + 雷）专属预烘焙青金六角赛博电磁定身力场
        ctx.globalCompositeOperation = 'lighter';
        const size = r * 2.24;
        ctx.save();
        ctx.rotate(p * 0.7);
        ctx.globalAlpha = Math.pow(alpha, 1.06) * 0.96;
        ctx.drawImage(this.reactMaglockSprite, -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
        if (p < 0.75) {
          const lockSize = r * (1.75 - p * 0.45);
          ctx.save();
          ctx.rotate(-p * 1.1 + Math.PI / 6);
          ctx.globalAlpha = (1 - p / 0.75) * 0.58;
          ctx.drawImage(this.reactMaglockSprite, -lockSize * 0.5, -lockSize * 0.5, lockSize, lockSize);
          ctx.restore();
        }
      } else if (sw.kind === 'emp_blast' && !isClassicVfx) {
        // 路线 B：雷鸣手雷预烘焙双贴图无刺高压 EMP 爆裂（仅 2~3 次 drawImage 加法叠光，彻底无毛刺、满 6 槽齐炸 0 卡顿！）
        ctx.globalCompositeOperation = 'lighter';

        // 1. 前 65% 帧：柔和连贯的高压电浆火球穹顶快速膨胀消散
        if (p < 0.65 && this.empBlastCoreSprite) {
          const u = p / 0.65;
          const ease = 1 - Math.pow(1 - u, 2.2);
          const coreAlpha = Math.pow(1 - u, 1.35);
          const coreSize = r * (1.28 + ease * 0.92);
          ctx.globalAlpha = coreAlpha * 0.94;
          ctx.drawImage(this.empBlastCoreSprite, -coreSize * 0.5, -coreSize * 0.5, coreSize, coreSize);
        }

        // 2. 主层丝滑双色电离冲击波（顺时针缓慢旋动，零锯齿、零尖刺）
        if (this.empBlastRingSprite) {
          const ringSize = r * 2.24;
          ctx.save();
          ctx.rotate(p * 0.85);
          ctx.globalAlpha = Math.pow(alpha, 1.1) * 0.96;
          ctx.drawImage(this.empBlastRingSprite, -ringSize * 0.5, -ringSize * 0.5, ringSize, ringSize);
          ctx.restore();

          // 3. 内层反向旋转谐波电浆副环（1 次 drawImage 造出丰富 3D 能量层次）
          if (p < 0.82) {
            const subAlpha = (1 - p / 0.82) * alpha * 0.55;
            const subSize = r * 1.56;
            ctx.save();
            ctx.rotate(-sw.rotation * 1.4 - p * 1.6);
            ctx.globalAlpha = subAlpha;
            ctx.drawImage(this.empBlastRingSprite, -subSize * 0.5, -subSize * 0.5, subSize, subSize);
            ctx.restore();
          }
        }
      } else {
        // 等离子/电磁双层冲击波环（优先走预烘焙 128×128 贴图单次 drawImage，路线 B 追加 EMP 爆发星刺与外电离环）
        const plasmaSprite = this.getPlasmaRingSprite(sw.color, sw.accentColor);
        if (plasmaSprite) {
          ctx.globalAlpha = alpha;
          const size = r * 2.28;
          ctx.drawImage(plasmaSprite, -size * 0.5, -size * 0.5, size, size);
        } else {
          ctx.globalAlpha = alpha * 0.2;
          ctx.fillStyle = sw.color;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = alpha;
          ctx.strokeStyle = sw.color;
          ctx.lineWidth = 6 * (1 - p * 0.5);
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = sw.accentColor;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (!isClassicVfx && p < 0.72) {
          const burstA = (1 - p / 0.72) * alpha;
          ctx.globalCompositeOperation = 'lighter';
          // 6 道径向收尖等离子爆发锐芒（雷鸣手雷 / 雷枪落雷瞬间炸裂感）
          ctx.fillStyle = sw.accentColor;
          ctx.globalAlpha = burstA * 0.9;
          const spikeIn = r * 0.42;
          const spikeOut = r * 1.04;
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2 + p * 0.45;
            const perpA = a + Math.PI * 0.5;
            const hw = Math.max(1.8, r * 0.055 * burstA);
            const sx = Math.cos(a) * spikeIn;
            const sy = Math.sin(a) * spikeIn;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * spikeOut, Math.sin(a) * spikeOut);
            ctx.lineTo(sx + Math.cos(perpA) * hw, sy + Math.sin(perpA) * hw);
            ctx.lineTo(Math.cos(a) * (spikeIn * 0.7), Math.sin(a) * (spikeIn * 0.7));
            ctx.lineTo(sx - Math.cos(perpA) * hw, sy - Math.sin(perpA) * hw);
            ctx.closePath();
            ctx.fill();
          }
          // 高亮外缘电离细环
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2 * burstA;
          ctx.globalAlpha = burstA * 0.88;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  /** 渲染瞬发贯穿激光光柱（棱镜激光炮 / 星刃与影皇次元裂隙斩 / 弹幕过载射线） */
  private drawBeams(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const isClassicVfx = getVisualProfile().vfxPack === 'classic_v1';
    for (const b of engine.beams) {
      const alpha = Math.max(0, b.life / b.maxLife);
      const w = b.width * (0.45 + 0.55 * alpha);
      this.drawLaserBeamSprite(ctx, b.x1, b.y1, b.x2, b.y2, w, b.color, b.color, b.coreColor, alpha, 1.15, 0.75);

      // 路线 B：大招宽幅次元裂隙斩追加两侧空间裂纹回波 + 首尾双端四芒星闪
      if (!isClassicVfx && b.width >= 14) {
        const dx = b.x2 - b.x1;
        const dy = b.y2 - b.y1;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const ang = Math.atan2(dy, dx);
        const spread = w * (0.68 + (1 - alpha) * 0.55);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = b.color;
        ctx.lineWidth = Math.max(1.4, w * 0.14);
        ctx.globalAlpha = alpha * 0.72;
        ctx.beginPath();
        ctx.moveTo(b.x1 + nx * spread, b.y1 + ny * spread);
        ctx.lineTo(b.x2 + nx * spread, b.y2 + ny * spread);
        ctx.moveTo(b.x1 - nx * spread, b.y1 - ny * spread);
        ctx.lineTo(b.x2 - nx * spread, b.y2 - ny * spread);
        ctx.stroke();

        // 起止双端次元十字星闪
        const star = Math.min(30, b.width * 0.85) * alpha;
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = alpha * 0.96;
        for (const pt of [
          { x: b.x1, y: b.y1 },
          { x: b.x2, y: b.y2 },
        ]) {
          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.rotate(ang + 0.4);
          ctx.beginPath();
          ctx.moveTo(0, -star);
          ctx.lineTo(star * 0.18, -star * 0.18);
          ctx.lineTo(star * 1.35, 0);
          ctx.lineTo(star * 0.18, star * 0.18);
          ctx.lineTo(0, star);
          ctx.lineTo(-star * 0.18, star * 0.18);
          ctx.lineTo(-star * 1.35, 0);
          ctx.lineTo(-star * 0.18, -star * 0.18);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    }
  }

  /** 渲染持续扫射型聚能激光柱（预烘焙单次贴图电浆死光 + 路线 B 棱镜色散、炮口晶芒与高速压能脉冲环） */
  private drawContinuousWeaponLasers(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const t = engine.elapsedSec;
    const isClassicVfx = getVisualProfile().vfxPack === 'classic_v1';
    for (let wi = 0; wi < engine.weapons.length; wi++) {
      const w = engine.weapons[wi];
      if (w.defId !== 'laser_prism' || !w.laserActiveTimer || w.laserActiveTimer <= 0) continue;
      const def = WEAPONS[w.defId];
      const maxDur = w.laserMaxDuration ?? 1.25;
      const elapsed = maxDur - w.laserActiveTimer;
      const rampIn = Math.min(1, elapsed / 0.08);
      const rampOut = Math.min(1, w.laserActiveTimer / 0.14);
      const intensity = Math.max(0.15, Math.min(rampIn, rampOut));
      const pulse = 1 + Math.sin(t * 42 + wi * 2.1) * 0.13;

      const baseAngle = w.laserBeamAngle ?? w.aimAngle;
      const muzzleX = w.mountX + Math.cos(baseAngle) * (def.visualLength + 4);
      const muzzleY = w.mountY + Math.sin(baseAngle) * (def.visualLength + 4);
      const beamCount = w.laserBeamCount ?? (w.tier >= 4 ? 3 : w.tier >= 3 ? 2 : 1);
      const beamLen = w.laserBeamLen ?? def.range * 1.15;
      const baseWidth = (6.5 + w.tier * 1.35) * intensity * pulse;

      for (let b = 0; b < beamCount; b++) {
        const frac = beamCount === 1 ? 0 : b / (beamCount - 1) - 0.5;
        const ang = baseAngle + frac * (beamCount === 2 ? 0.16 : 0.28);
        const end = clipRayToArena(muzzleX, muzzleY, ang, beamLen, engine.arenaW, engine.arenaH);
        const isCenterMain = beamCount >= 3 && Math.abs(frac) < 0.05;
        const bw = isCenterMain ? baseWidth * 1.25 : baseWidth;
        const outerCol = isClassicVfx
          ? isCenterMain
            ? def.accentColor
            : def.color
          : isCenterMain
            ? '#67e8f9'
            : frac < 0
              ? '#c084fc'
              : def.color;
        const midCol = !isClassicVfx && isCenterMain && w.tier >= 4 ? '#fde047' : def.color;
        this.drawLaserBeamSprite(
          ctx,
          muzzleX,
          muzzleY,
          end.x,
          end.y,
          bw,
          outerCol,
          midCol,
          '#ffffff',
          intensity,
          b === 0 ? 1.45 : 0,
          1.05,
          def.accentColor,
        );

        // 路线 B 专属：沿光束奔涌的 3 道高速压能椭圆脉冲环 + 末端灼烧十字星芒
        if (!isClassicVfx) {
          const dx = end.x - muzzleX;
          const dy = end.y - muzzleY;
          const dist = Math.hypot(dx, dy);
          if (dist > 36) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const ringCount = isCenterMain || beamCount === 1 ? 3 : 2;
            const ringCol = isCenterMain && w.tier >= 4 ? '#fef08a' : outerCol;
            for (let ri = 0; ri < ringCount; ri++) {
              const u = (t * 2.75 + ri / ringCount + wi * 0.23 + b * 0.19) % 1;
              if (u < 0.05 || u > 0.96) continue;
              const rx = muzzleX + dx * u;
              const ry = muzzleY + dy * u;
              const ringFade = Math.sin(u * Math.PI) * intensity;
              ctx.save();
              ctx.translate(rx, ry);
              ctx.rotate(ang);
              ctx.strokeStyle = ringCol;
              ctx.lineWidth = 2.0;
              ctx.globalAlpha = 0.85 * ringFade;
              ctx.beginPath();
              ctx.ellipse(0, 0, bw * 0.34, bw * 1.12, 0, 0, Math.PI * 2);
              ctx.stroke();

              ctx.fillStyle = '#ffffff';
              ctx.globalAlpha = 0.72 * ringFade;
              ctx.beginPath();
              ctx.ellipse(0, 0, bw * 0.62, bw * 0.28, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }

            // 末端灼烧星芒
            const endStar = (9 + w.tier * 1.8) * intensity * pulse;
            ctx.save();
            ctx.translate(end.x, end.y);
            ctx.rotate(t * 7 + b * 1.2);
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = 0.92 * intensity;
            ctx.beginPath();
            ctx.moveTo(0, -endStar);
            ctx.lineTo(endStar * 0.22, -endStar * 0.22);
            ctx.lineTo(endStar, 0);
            ctx.lineTo(endStar * 0.22, endStar * 0.22);
            ctx.lineTo(0, endStar);
            ctx.lineTo(-endStar * 0.22, endStar * 0.22);
            ctx.lineTo(-endStar, 0);
            ctx.lineTo(-endStar * 0.22, -endStar * 0.22);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
            ctx.restore();
          }
        }
      }

      // 路线 B 专属：炮口棱镜折射十字光斑 + 垂直光学镜头横闪
      if (!isClassicVfx) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(muzzleX, muzzleY);
        ctx.rotate(baseAngle);
        const flareW = (18 + w.tier * 4) * intensity * pulse;
        ctx.fillStyle = w.tier >= 4 ? '#fde047' : '#67e8f9';
        ctx.globalAlpha = 0.72 * intensity;
        ctx.beginPath();
        ctx.moveTo(0, -flareW);
        ctx.lineTo(3.2, 0);
        ctx.lineTo(0, flareW);
        ctx.lineTo(-3.2, 0);
        ctx.closePath();
        ctx.fill();

        const starR = (10 + w.tier * 2) * intensity;
        ctx.rotate(t * 6);
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.96 * intensity;
        ctx.beginPath();
        ctx.moveTo(0, -starR);
        ctx.lineTo(starR * 0.24, -starR * 0.24);
        ctx.lineTo(starR, 0);
        ctx.lineTo(starR * 0.24, starR * 0.24);
        ctx.lineTo(0, starR);
        ctx.lineTo(-starR * 0.24, starR * 0.24);
        ctx.lineTo(-starR, 0);
        ctx.lineTo(-starR * 0.24, -starR * 0.24);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  /** 渲染 Boss 扫场旋刃/炎柱/轨道激光束（预热阶段为双轨收束锁定线，激活后走预烘焙单次贴图 + 主题锋端耀斑） */
  private drawRotatingLasers(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const lz of engine.rotatingLasers) {
      const isWarmup = lz.warmupSec > 0;
      if (isWarmup) {
        // 预热阶段（FFXIV / Hades 级单轨渐进充能光带，告别多条纹铁轨感）
        const pinch = Math.max(4, Math.min(20, lz.warmupSec * 22));
        const prog = Math.max(0, Math.min(1, 1 - lz.warmupSec / 0.85));
        const imminent = prog > 0.76;
        ctx.save();
        ctx.translate(lz.x, lz.y);
        for (let k = 0; k < lz.count; k++) {
          const a = lz.angle + (k / lz.count) * Math.PI * 2;
          ctx.save();
          ctx.rotate(a);

          // 1) 柔和羽化危险光带（中心向两侧自然渐隐，单层不杂乱）
          const bandGrad = ctx.createLinearGradient(0, -pinch, 0, pinch);
          bandGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
          bandGrad.addColorStop(0.5, lz.color);
          bandGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = bandGrad;
          ctx.globalAlpha = 0.14 + prog * 0.22;
          ctx.fillRect(0, -pinch, lz.length, pinch * 2);

          // 2) 随蓄力收紧的炽亮单束瞄准丝线（临爆高频微闪提示精准躲避拍点）
          const pulse = imminent ? 0.72 + Math.sin(engine.elapsedSec * 42) * 0.26 : 0.45 + prog * 0.4;
          ctx.strokeStyle = imminent ? '#ffffff' : lz.color;
          ctx.lineWidth = 1.2 + prog * 1.4;
          ctx.globalAlpha = pulse;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(lz.length, 0);
          ctx.stroke();

          // 3) 2 枚顺射线滑行的方向预警箭头（清晰传达发射方向）
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.4;
          ctx.globalAlpha = 0.45 + prog * 0.45;
          for (let c = 0; c < 2; c++) {
            const cx = ((engine.elapsedSec * 280 + c * 180) % Math.max(120, lz.length - 40)) + 28;
            ctx.beginPath();
            ctx.moveTo(cx - 7, -5);
            ctx.lineTo(cx, 0);
            ctx.lineTo(cx - 7, 5);
            ctx.stroke();
          }
          ctx.restore();
        }
        // 发射源充能聚光核
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = imminent ? '#ffffff' : lz.color;
        ctx.globalAlpha = 0.45 + prog * 0.45;
        ctx.beginPath();
        ctx.arc(0, 0, 6 + prog * 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        for (let k = 0; k < lz.count; k++) {
          const a = lz.angle + (k / lz.count) * Math.PI * 2;
          const end = clipRayToArena(lz.x, lz.y, a, lz.length, engine.arenaW, engine.arenaH);
          this.drawLaserBeamSprite(
            ctx,
            lz.x,
            lz.y,
            end.x,
            end.y,
            9.2,
            lz.color,
            lz.color,
            '#ffffff',
            0.96,
            k === 0 ? 1.35 : 0,
            0.95,
          );
          // 主题光束末端菱形锋芒（竹刃/炎柱/天基炮视觉差异化）
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.translate(end.x, end.y);
          ctx.rotate(a);
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = 0.9;
          ctx.beginPath();
          ctx.moveTo(14, 0);
          ctx.lineTo(0, -6.5);
          ctx.lineTo(-10, 0);
          ctx.lineTo(0, 6.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  /** 渲染首领护盾充能塔牵引线、护卫副官战术连线与破防易伤光环 */
  private drawBossShieldTethers(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const boss = engine.getActiveBoss();
    if (!boss) return;

    // 1. 首领破防易伤金色光环（击破护卫副官触发 5s +22% 易伤）
    if (boss.bossBreakTimer && boss.bossBreakTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.5 + Math.sin(engine.elapsedSec * 14) * 0.2;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.arc(boss.x, boss.y, boss.radius + 19, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 2. 护卫副官 ↔ 首领品红战术连线（提示玩家副官隶属首领，优先击破可破防回血）
    const lieutenants = engine.enemies.filter((e) => e.isBossLieutenant && e.hp > 0);
    if (lieutenants.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#e879f9';
      ctx.globalAlpha = 0.52;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 7]);
      for (const lt of lieutenants) {
        ctx.beginPath();
        ctx.moveTo(lt.x, lt.y);
        ctx.lineTo(boss.x, boss.y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 3. 零号机械猫神与两侧护盾充能塔之间的能量牵引线 + 能量护盾罩
    if (boss.kind !== 'boss_catgod') return;
    const pylons = engine.enemies.filter((e) => e.bossPylon && e.hp > 0);
    if (pylons.length === 0) return;

    ctx.save();
    for (const p of pylons) {
      ctx.strokeStyle = '#38bdf8';
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(boss.x, boss.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // 猫神周身青蓝护盾穹顶
    ctx.globalAlpha = 0.25 + Math.sin(engine.elapsedSec * 8) * 0.08;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(boss.x, boss.y, boss.radius + 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(boss.x, boss.y, boss.radius + 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawSlashBursts(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const profile = getVisualProfile();
    const customVfx = getActiveCustomVfxRenderer();
    const steps = 16;
    for (const s of engine.slashBursts) {
      if (customVfx?.drawSlashBurst?.(ctx, s)) continue;

      if (profile.vfxPack === 'classic_v1') {
        const p = 1 - s.life / s.maxLife;
        const a = 1 - p;
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle + p * 0.25);
        ctx.globalAlpha = a;
        const rOut = s.radius * (0.8 + p * 0.25);
        const rIn = Math.max(12, rOut - 24 * (1 - p * 0.5));
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(0, 0, rOut, -s.spread / 2, s.spread / 2);
        ctx.arc(0, 0, rIn, s.spread / 2, -s.spread / 2, true);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.restore();
        continue;
      }

      const p = 1 - s.life / s.maxLife;
      const fade = Math.max(0, 1 - p * p);
      // 路线 B：2K 硬边尖尾番剧弯月刀光（两头锋利收尖 + 深色外切边 + 纯白刃核 + 内弧速度线 + 刀尖星芒）
      const head = Math.min(1, p / 0.28);
      const easeHead = 1 - Math.pow(1 - head, 3);
      const tail = Math.max(0, (p - 0.16) / 0.84);
      if (tail >= 0.98) continue;

      const a0 = -s.spread * 0.56 + s.spread * 1.12 * tail;
      const a1 = -s.spread * 0.56 + s.spread * 1.12 * easeHead;
      const rOut = s.radius * (0.86 + easeHead * 0.2);
      const thickMax = Math.min(34, s.radius * 0.34) * (1 - tail * 0.45);

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle + p * 0.18);
      ctx.globalAlpha = fade;

      // 1. 深色赛博外切描边层（暗场高对比锐度）
      ctx.fillStyle = '#090e1a';
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        const a = a0 + (a1 - a0) * k;
        const r = rOut + 3.2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let i = steps; i >= 0; i--) {
        const k = i / steps;
        const a = a0 + (a1 - a0) * k;
        const taper = Math.pow(Math.sin(Math.PI * Math.pow(k, 1.3)), 0.72);
        const r = Math.max(10, rOut - (thickMax + 5) * taper);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();

      // 2. 主元素亮色弯月本体
      ctx.fillStyle = s.color;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        const a = a0 + (a1 - a0) * k;
        const x = Math.cos(a) * rOut;
        const y = Math.sin(a) * rOut;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let i = steps; i >= 0; i--) {
        const k = i / steps;
        const a = a0 + (a1 - a0) * k;
        const taper = Math.pow(Math.sin(Math.PI * Math.pow(k, 1.3)), 0.72);
        const r = Math.max(12, rOut - thickMax * taper);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();

      // 3. 纯白炽热锋利刃核
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        const a = a0 + (a1 - a0) * k;
        const r = rOut - 0.8;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let i = steps; i >= 0; i--) {
        const k = i / steps;
        const a = a0 + (a1 - a0) * k;
        const taper = Math.pow(Math.sin(Math.PI * Math.pow(k, 1.3)), 0.72);
        const r = Math.max(14, rOut - thickMax * 0.42 * taper);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();

      // 4. 内侧细锐速度余波弧（大招级巨型弧斩额外追加 X 型错角余晖弧）
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * fade;
      ctx.beginPath();
      const echoStart = a0 + (a1 - a0) * 0.22;
      const echoEnd = a0 + (a1 - a0) * 0.94;
      ctx.arc(0, 0, Math.max(12, rOut - thickMax * 0.95), echoStart, echoEnd);
      ctx.stroke();

      if (s.radius >= 110) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.rotate(0.46);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 5.5 * fade;
        ctx.globalAlpha = fade * 0.65;
        ctx.beginPath();
        ctx.arc(0, 0, rOut * 0.88, echoStart, echoEnd);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.0 * fade;
        ctx.globalAlpha = fade * 0.9;
        ctx.beginPath();
        ctx.arc(0, 0, rOut * 0.88, echoStart + 0.12, echoEnd);
        ctx.stroke();
        ctx.restore();
      }

      // 5. 刀锋前端四芒星闪光
      if (p < 0.62) {
        const tipX = Math.cos(a1) * rOut;
        const tipY = Math.sin(a1) * rOut;
        const star = (1 - p / 0.62) * Math.min(24, s.radius * 0.22);
        ctx.translate(tipX, tipY);
        ctx.rotate(a1 + 0.35);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, -star);
        ctx.lineTo(star * 0.18, -star * 0.18);
        ctx.lineTo(star * 1.15, 0);
        ctx.lineTo(star * 0.18, star * 0.18);
        ctx.lineTo(0, star);
        ctx.lineTo(-star * 0.18, star * 0.18);
        ctx.lineTo(-star * 1.15, 0);
        ctx.lineTo(-star * 0.18, -star * 0.18);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * 渲染候补神话首领的可破坏战术子节点（日月星珠 / 彩灯傀儡茧），零 shadowBlur / 零 setLineDash
   */
  private drawBossTacticalNode(
    ctx: CanvasRenderingContext2D,
    e: EnemyEntity,
    r: number,
    bodyCol: string,
    t: number,
  ): void {
    const isHit = bodyCol === '#ffffff';
    const ink = isHit ? '#ffffff' : '#0f172a';
    if (e.bossNodeKind === 'moon_twin') {
      const owner = this.lastRenderedEngine?.enemies.find((en) => en.id === e.bossNodeOwnerId);
      drawMoonTwinRig(ctx, e, r, bodyCol, t, owner?.twinShieldSide === 'moon');
      return;
    }
    if (e.bossNodeKind === 'mech_bird') {
      // 墨家脉冲机关鸟（振翅冲锋鎏金机械木鸢！）
      const flap = Math.sin(e.walkPhase * 1.8) * 9;
      ctx.save();
      ctx.fillStyle = isHit ? '#ffffff' : '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-8, -7);
      ctx.lineTo(-14, 0);
      ctx.lineTo(-8, 7);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.fillStyle = isHit ? '#ffffff' : '#34d399';
        ctx.beginPath();
        ctx.moveTo(4, side * 3);
        ctx.lineTo(-6, side * (16 + flap * 0.6));
        ctx.lineTo(-12, side * 5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    const pulse = 1 + Math.sin(t * 7.5 + e.id) * 0.08;
    const pct =
      e.bossNodeTimer !== undefined && e.bossNodeMaxTimer
        ? Math.max(0, Math.min(1, e.bossNodeTimer / e.bossNodeMaxTimer))
        : 1;

    ctx.save();
    ctx.scale(pulse, pulse);
    if (e.bossNodeKind === 'sun_orb') {
      // 日月星珠：外层旋转金青星环 + 中心炽金太极星珠（提醒玩家抢先打碎！）
      ctx.save();
      ctx.rotate(t * 2.4);
      ctx.strokeStyle = isHit ? '#ffffff' : '#38bdf8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.18, 0, Math.PI * 1.45);
      ctx.stroke();
      ctx.strokeStyle = isHit ? '#ffffff' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.18, Math.PI, Math.PI * 1.85);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = isHit ? '#ffffff' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      if (!isHit) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(-r * 0.22, -r * 0.22, r * 0.36, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 彩灯傀儡茧：外圈孵化倒计时警报弧 + 绯红灯笼晶茧（4s 内不打爆会孵化！）
      ctx.strokeStyle = isHit ? '#ffffff' : pct < 0.35 ? '#fde047' : '#f43f5e';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.24, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * pct);
      ctx.stroke();

      ctx.fillStyle = isHit ? '#ffffff' : '#be123c';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.78, r * 0.96, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      if (!isHit) {
        ctx.fillStyle = '#fbcfe8';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.36, r * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-r * 0.42, -r * 1.02, r * 0.84, r * 0.24);
        ctx.fillRect(-r * 0.42, r * 0.78, r * 0.84, r * 0.24);
      }
    }
    ctx.restore();
  }

  /**
   * 渲染霓虹乐伎「金弦护佑连线」（清晰可见的金绿波动琴弦 + 音符星芒，一眼锁定优先集火目标！）
   */
  private drawHealerLinks(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const t = engine.elapsedSec;
    for (const src of engine.enemies) {
      if (src.hp <= 0 || !src.healerLinkTargetIds || src.healerLinkTargetIds.length === 0) continue;
      for (const tid of src.healerLinkTargetIds) {
        const ally = engine.enemies.find((en) => en.id === tid && en.hp > 0);
        if (!ally) continue;
        const dx = ally.x - src.x;
        const dy = ally.y - src.y;
        const len = Math.hypot(dx, dy);
        if (len < 6) continue;
        const nx = -dy / len;
        const ny = dx / len;
        const midX = (src.x + ally.x) * 0.5 + nx * Math.sin(t * 9 + tid) * 14;
        const midY = (src.y + ally.y) * 0.5 + ny * Math.sin(t * 9 + tid) * 14;

        ctx.save();
        ctx.strokeStyle = '#fbbf24';
        ctx.globalAlpha = 0.78;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(src.x, src.y);
        ctx.quadraticCurveTo(midX, midY, ally.x, ally.y);
        ctx.stroke();

        ctx.strokeStyle = '#34d399';
        ctx.globalAlpha = 0.92;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(src.x, src.y);
        ctx.quadraticCurveTo(midX, midY, ally.x, ally.y);
        ctx.stroke();

        // 友军脚下翠金护盾光环
        ctx.strokeStyle = '#34d399';
        ctx.globalAlpha = 0.72;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(ally.x, ally.y, ally.radius + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  /**
   * 渲染日月双灵「曦和 ↔ 望舒」之间的量子日月蚀能连线（靠太近时变粗炽亮提示玩家拆散！）
   */
  private drawTwinEclipseBeams(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const sun = engine.enemies.find((en) => en.kind === 'boss_twins' && en.hp > 0);
    if (!sun) return;
    const moon = engine.enemies.find((en) => en.bossNodeKind === 'moon_twin' && en.bossNodeOwnerId === sun.id && en.hp > 0);
    if (!moon) return;
    const t = engine.elapsedSec;
    const synergy = Boolean(sun.twinSynergyActive);
    const dx = moon.x - sun.x;
    const dy = moon.y - sun.y;
    const len = Math.hypot(dx, dy);
    if (len < 6) return;
    const nx = -dy / len;
    const ny = dx / len;

    ctx.save();
    // 金线（曦和）与青线（望舒）双螺旋交织连线
    for (const dir of [-1, 1]) {
      const amp = (synergy ? 16 : 9) * dir;
      const mx = (sun.x + moon.x) * 0.5 + nx * Math.sin(t * 8.5) * amp;
      const my = (sun.y + moon.y) * 0.5 + ny * Math.sin(t * 8.5) * amp;
      ctx.strokeStyle = dir > 0 ? '#fbbf24' : '#38bdf8';
      ctx.globalAlpha = synergy ? 0.9 : 0.58;
      ctx.lineWidth = synergy ? 3.8 : 2.1;
      ctx.beginPath();
      ctx.moveTo(sun.x, sun.y);
      ctx.quadraticCurveTo(mx, my, moon.x, moon.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 渲染浑天星仪「十二星辰 · 浑天裁决」全屏 12 宫星盘（11 宫炽红天罚 + 1 个超清晰翡翠生门！）
   */
  private drawAstrolabeZones(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    if (engine.astrolabeZones.length === 0) return;
    const t = engine.elapsedSec;
    for (const z of engine.astrolabeZones) {
      ctx.save();
      ctx.translate(z.x, z.y);

      if (!z.detonated) {
        const prog = Math.max(0, Math.min(1, 1 - z.warmupSec / Math.max(0.1, z.maxWarmupSec)));
        const imminent = prog > 0.78;

        // 1. 11 宫炽红天罚扇区底面（留出 safeAngle ± safeHalfAngle 翡翠生门缺口）
        const penStart = z.safeAngle + z.safeHalfAngle;
        const penEnd = z.safeAngle - z.safeHalfAngle + Math.PI * 2;
        ctx.fillStyle = imminent ? 'rgba(251, 113, 133, 0.28)' : 'rgba(244, 63, 94, 0.16)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, z.radius, penStart, penEnd);
        ctx.closePath();
        ctx.fill();

        // 天罚由内向外扩张的读秒充能层（扩满圆周瞬间引爆！）
        const chargeR = Math.max(18, z.radius * prog);
        ctx.fillStyle = imminent ? 'rgba(254, 240, 138, 0.34)' : 'rgba(244, 63, 94, 0.22)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, chargeR, penStart, penEnd);
        ctx.closePath();
        ctx.fill();

        // 2. 唯一的「翡翠生门扇区」（高亮翠绿 + 呼吸脉冲 + 指引星标！）
        ctx.fillStyle = 'rgba(16, 185, 129, 0.26)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, z.radius, z.safeAngle - z.safeHalfAngle, z.safeAngle + z.safeHalfAngle);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, z.radius, z.safeAngle - z.safeHalfAngle, z.safeAngle + z.safeHalfAngle);
        ctx.closePath();
        ctx.stroke();

        // 生门中心清晰导引菱星 + 脉动圆标
        const bx = Math.cos(z.safeAngle) * (z.radius * 0.48);
        const by = Math.sin(z.safeAngle) * (z.radius * 0.48);
        const bp = 1 + Math.sin(t * 14) * 0.14;
        ctx.save();
        ctx.translate(bx, by);
        ctx.scale(bp, bp);
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.moveTo(0, -18);
        ctx.lineTo(13, 0);
        ctx.lineTo(0, 18);
        ctx.lineTo(-13, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();

        // 3. 十二宫星盘刻度骨架
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.52)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, z.radius * 0.52, 0, Math.PI * 2);
        ctx.stroke();
        for (let s = 0; s < z.sectorCount; s++) {
          const a = z.rotation + (s / z.sectorCount) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 32, Math.sin(a) * 32);
          ctx.lineTo(Math.cos(a) * z.radius, Math.sin(a) * z.radius);
          ctx.stroke();
        }
      } else {
        // 裁决爆发瞬间：11 宫白金天罚闪光，生门清澈翠光守护！
        const fade = Math.max(0, z.detonateLife / Math.max(0.08, z.maxDetonateLife));
        const penStart = z.safeAngle + z.safeHalfAngle;
        const penEnd = z.safeAngle - z.safeHalfAngle + Math.PI * 2;
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#f43f5e';
        ctx.globalAlpha = fade * 0.56;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, z.radius, penStart, penEnd);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fde047';
        ctx.globalAlpha = fade * 0.42;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, z.radius * 0.85, penStart, penEnd);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#34d399';
        ctx.globalAlpha = fade * 0.48;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, z.radius, z.safeAngle - z.safeHalfAngle, z.safeAngle + z.safeHalfAngle);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * 渲染首领终极大招专属全屏级线状演出：
   * - dimensional_cut：竹林影武者「千竹次元斩」/ 机皇 X 裂隙（延迟斩痕蓄力线 -> 同步白金爆裂斩！）
   * - orbital_grid：零号机械猫神「天基歼星网格与扫射主炮」（双轨收束预警 -> 贯屏青金天基光柱！）
   * - phantom_sword：终焉双刃机皇「万刃星陨」（悬浮实体巨型绯金幻影星剑瞄准 -> 穿刺光痕！）
   */
  private drawBossLines(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    if (engine.bossLines.length === 0) return;

    for (const l of engine.bossLines) {
      const dx = l.x2 - l.x1;
      const dy = l.y2 - l.y1;
      const len = Math.hypot(dx, dy);
      if (len < 4) continue;
      const ang = Math.atan2(dy, dx);

      ctx.save();
      ctx.translate(l.x1, l.y1);
      ctx.rotate(ang);

      if (!l.detonated) {
        const prog = Math.max(0, Math.min(1, 1 - l.warmupSec / Math.max(0.08, l.maxWarmupSec)));
        const hw = l.halfWidth;
        const imminent = prog > 0.78;
        const capFade = Math.min(0.14, 34 / Math.max(60, len));

        // 1. FFXIV / Lost Ark 级单一柔光危险区域带（两端羽化消散 + 精准判定宽度，彻底告别 5 道平行铁轨条纹！）
        const baseGrad = ctx.createLinearGradient(0, 0, len, 0);
        baseGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        baseGrad.addColorStop(capFade, l.color);
        baseGrad.addColorStop(1 - capFade, l.color);
        baseGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = baseGrad;
        ctx.globalAlpha = 0.09 + prog * 0.11;
        ctx.fillRect(0, -hw, len, hw * 2);

        // 2. 从中心平滑向外扩张的充能进度填满层（填满即爆，直观读秒无多线噪点！）
        const fillHalf = Math.max(2, hw * prog);
        const fillGrad = ctx.createLinearGradient(0, -fillHalf, 0, fillHalf);
        fillGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        fillGrad.addColorStop(0.25, imminent ? '#ffffff' : l.accentColor);
        fillGrad.addColorStop(0.5, imminent ? '#ffffff' : l.accentColor);
        fillGrad.addColorStop(0.75, imminent ? '#ffffff' : l.accentColor);
        fillGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = fillGrad;
        ctx.globalAlpha = (imminent ? 0.28 + Math.sin(engine.elapsedSec * 44) * 0.12 : 0.1 + prog * 0.18);
        ctx.fillRect(len * capFade * 0.35, -fillHalf, len * (1 - capFade * 0.7), fillHalf * 2);

        // 3. 仅保留 1 对极细渐隐精准边界线（1.1px 清晰交代安全区边界，零“多车道”视觉污染）
        const edgeGrad = ctx.createLinearGradient(0, 0, len, 0);
        edgeGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        edgeGrad.addColorStop(capFade, imminent ? '#ffffff' : l.color);
        edgeGrad.addColorStop(1 - capFade, imminent ? '#ffffff' : l.color);
        edgeGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.strokeStyle = edgeGrad;
        ctx.lineWidth = imminent ? 1.7 : 1.15;
        ctx.globalAlpha = 0.45 + prog * 0.48;
        ctx.beginPath();
        ctx.moveTo(0, -hw);
        ctx.lineTo(len, -hw);
        ctx.moveTo(0, hw);
        ctx.lineTo(len, hw);
        ctx.stroke();

        // 4. 分主题精致动态引导纹（替代呆板粗中线：刀锋居合微丝 / 天基流向箭头 / 幻影穿刺）
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (l.style === 'dimensional_cut') {
          // 居合次元斩：两端针尖收束的一道极细白金剑气引导丝 + 沿线滑动的高速刀锋微光
          const slashHalfW = 0.9 + prog * 1.4;
          ctx.fillStyle = imminent ? '#ffffff' : l.accentColor;
          ctx.globalAlpha = 0.42 + prog * 0.48;
          ctx.beginPath();
          ctx.moveTo(len * 0.04, 0);
          ctx.quadraticCurveTo(len * 0.5, -slashHalfW, len * 0.96, 0);
          ctx.quadraticCurveTo(len * 0.5, slashHalfW, len * 0.04, 0);
          ctx.closePath();
          ctx.fill();

          // 2 道沿斩向高速掠过的轻盈刀锋流光点
          for (let g = 0; g < 2; g++) {
            const u = (engine.elapsedSec * 1.85 + g * 0.5) % 1;
            const gx = len * (0.08 + u * 0.84);
            const glintAlpha = Math.sin(u * Math.PI) * (0.45 + prog * 0.5);
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = glintAlpha;
            ctx.beginPath();
            ctx.moveTo(gx - 18, 0);
            ctx.quadraticCurveTo(gx, -2.6, gx + 18, 0);
            ctx.quadraticCurveTo(gx, 2.6, gx - 18, 0);
            ctx.closePath();
            ctx.fill();
          }
        } else {
          // 天基网格 / 幻影穿刺：顺攻击方向平滑滑行的 3 枚轻盈全息流向箭头（>>>）
          const chevronCount = Math.max(2, Math.min(5, Math.floor(len / 190)));
          const chevSize = Math.min(hw * 0.52, 9.5);
          ctx.strokeStyle = imminent ? '#ffffff' : l.accentColor;
          ctx.lineWidth = 1.5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (let c = 0; c < chevronCount; c++) {
            const u = (engine.elapsedSec * 1.35 + c / chevronCount) % 1;
            const cx = len * (0.08 + u * 0.84);
            ctx.globalAlpha = Math.sin(u * Math.PI) * (0.42 + prog * 0.48);
            ctx.beginPath();
            ctx.moveTo(cx - chevSize * 0.85, -chevSize);
            ctx.lineTo(cx + chevSize * 0.35, 0);
            ctx.lineTo(cx - chevSize * 0.85, chevSize);
            ctx.stroke();
          }
        }
        ctx.restore();

        // 3. 终焉双刃机皇专属：起点悬浮实体巨型绯金幻影星剑（蓄力微后拉准备穿刺！）
        if (l.style === 'phantom_sword') {
          const pullBack = -14 * prog;
          ctx.save();
          ctx.translate(pullBack, 0);
          ctx.globalAlpha = 0.96;
          ctx.fillStyle = l.color;
          ctx.beginPath();
          ctx.moveTo(-18, -4);
          ctx.lineTo(28, -7);
          ctx.lineTo(46, 0);
          ctx.lineTo(28, 7);
          ctx.lineTo(-18, 4);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.2;
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(-10, -1.6);
          ctx.lineTo(28, -2.5);
          ctx.lineTo(40, 0);
          ctx.lineTo(28, 2.5);
          ctx.lineTo(-10, 1.6);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(-16, -12, 5, 24);
          ctx.restore();
        }
      } else {
        // 爆裂瞬间：贯屏白炽刀芒 / 天基光柱 + 沿线四芒星闪！
        const fade = Math.max(0, l.detonateLife / Math.max(0.08, l.maxDetonateLife));
        const hw = l.halfWidth * (0.55 + fade * 0.75);
        ctx.globalCompositeOperation = 'lighter';

        ctx.fillStyle = l.color;
        ctx.globalAlpha = fade * 0.78;
        ctx.fillRect(0, -hw, len, hw * 2);

        ctx.fillStyle = l.accentColor;
        ctx.globalAlpha = fade * 0.88;
        ctx.fillRect(0, -hw * 0.52, len, hw * 1.04);

        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = fade;
        ctx.fillRect(0, -hw * 0.24, len, hw * 0.48);

        // 沿线 3 枚炫彩四芒星斩光
        for (let k = 1; k <= 3; k++) {
          const sx = len * (k / 4);
          const st = (16 + hw * 0.55) * fade;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(sx, -st);
          ctx.lineTo(sx + st * 0.2, -st * 0.2);
          ctx.lineTo(sx + st * 1.3, 0);
          ctx.lineTo(sx + st * 0.2, st * 0.2);
          ctx.lineTo(sx, st);
          ctx.lineTo(sx - st * 0.2, st * 0.2);
          ctx.lineTo(sx - st * 1.3, 0);
          ctx.lineTo(sx - st * 0.2, -st * 0.2);
          ctx.closePath();
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  /**
   * 史诗级首领击败多段核心崩解 & 超新星演出（零 shadowBlur、零卡顿）：
   * - 0.00s ~ 0.96s：首领骨骼剧烈震颤 + 白炽过载闪烁 + 6 道从胸核裂开的强光裂纹射线 + 失稳收束环
   * - 0.96s ~ 1.65s：核心超新星大爆发（12 道大教堂旋转光柱射线 + 纯白炽金中心耀斑 + 外扩光环）
   * - 1.15s ~ 2.15s：14 枚主题色灵晶余烬缓缓升空消散！
   */
  private drawBossDeathEffects(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    if (engine.bossDeathEffects.length === 0) return;
    const t = engine.elapsedSec;

    for (const d of engine.bossDeathEffects) {
      const elapsed = d.maxLife - d.life;
      ctx.save();
      ctx.translate(d.x, d.y);

      // 阶段 1 (0 ~ 0.96s)：震颤溶解中的首领骨骼 + 内部裂隙强光！
      if (elapsed < 0.96) {
        const p = elapsed / 0.96;
        const shakeAmp = 2.5 + p * 8.5;
        const sx = Math.sin(t * 78 + d.id) * shakeAmp;
        const sy = Math.cos(t * 92 + d.id) * shakeAmp * 0.7;

        const ghost: EnemyEntity = {
          id: d.id,
          kind: d.kind,
          x: d.x,
          y: d.y,
          vx: 0,
          vy: 0,
          hp: 1,
          maxHp: 1,
          speed: 0,
          damage: 0,
          radius: d.radius,
          goldDrop: 0,
          facingX: d.facingX,
          walkPhase: t * 3,
          flashTimer: 0,
          hitSquash: 0,
          knockVx: 0,
          knockVy: 0,
          aiState: 'chase',
          aiTimer: 9,
          aimAngle: 0,
          attackSwing: 0,
          isBoss: true,
          bossPhase: 3,
          bossAnim: 'cast',
          bossAnimTimer: 0.25,
          bossAnimMax: 0.5,
        };

        const flashWhite = Math.floor(elapsed * 22) % 2 === 0 || p > 0.72;
        ctx.save();
        ctx.translate(sx, sy);
        const swell = 1 + p * 0.14;
        ctx.scale(d.facingX * swell, swell);
        ctx.globalAlpha = Math.max(0.2, 1 - p * 0.25);
        drawLiveBossRig(ctx, ghost, d.radius, flashWhite ? '#ffffff' : d.color, t);
        ctx.restore();

        // V1.40 四大首领定制化阶段 1 崩解异象：剑豪次元居合交叉斩 / 妖狐九尾炎涡 / 机械猫神高压短路电弧 / 猫王皇权星裂！
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (d.kind === 'boss_samurai') {
          // 翠金交叉居合裂刃撕裂身躯
          const cuts = 5;
          for (let k = 0; k < cuts; k++) {
            const a = -0.8 + k * 0.62 + d.id * 0.2;
            const len = 54 + p * 145;
            const thick = (2.6 + p * 5.2) * (k % 2 === 0 ? 1.1 : 0.75);
            ctx.save();
            ctx.rotate(a);
            ctx.fillStyle = k % 2 === 0 ? '#ffffff' : '#34d399';
            ctx.globalAlpha = 0.55 + p * 0.45;
            ctx.beginPath();
            ctx.moveTo(-len, 0);
            ctx.lineTo(0, -thick);
            ctx.lineTo(len, 0);
            ctx.lineTo(0, thick);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 2.4 + p * 2.6;
          ctx.globalAlpha = 0.8;
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(10, (1 - p) * 118), -Math.PI * 0.7 + p * 4, Math.PI * 0.9 + p * 4);
          ctx.stroke();
        } else if (d.kind === 'boss_fox') {
          // 九尾红莲灵火螺旋失控盘旋收束
          for (let k = 0; k < 9; k++) {
            const a = (k / 9) * Math.PI * 2 + p * 4.2;
            const rOuter = 44 + p * 98;
            ctx.strokeStyle = k % 2 === 0 ? '#fb923c' : '#f43f5e';
            ctx.lineWidth = 3 + p * 4;
            ctx.globalAlpha = 0.55 + p * 0.45;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(
              Math.cos(a + 0.55) * rOuter * 0.62,
              Math.sin(a + 0.55) * rOuter * 0.62,
              Math.cos(a) * rOuter,
              Math.sin(a) * rOuter,
            );
            ctx.stroke();
          }
          ctx.fillStyle = '#fde047';
          ctx.globalAlpha = 0.45 + p * 0.5;
          ctx.beginPath();
          ctx.arc(0, 0, 14 + p * 26, 0, Math.PI * 2);
          ctx.fill();
        } else if (d.kind === 'boss_catgod') {
          // 零号机械猫神：蓝紫高压短路闪电锯齿弧 + 赛博故障扫描条
          for (let k = 0; k < 7; k++) {
            const a = (k / 7) * Math.PI * 2 + Math.floor(elapsed * 18) * 0.7;
            const len = 48 + p * 112;
            ctx.strokeStyle = k % 2 === 0 ? '#38bdf8' : '#c084fc';
            ctx.lineWidth = 2.2 + p * 2.4;
            ctx.globalAlpha = 0.65 + p * 0.35;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            for (let s = 1; s <= 4; s++) {
              const frac = s / 4;
              const jitter = (Math.sin(elapsed * 95 + k * 7 + s * 13) * 18) * (1 - frac * 0.3);
              const px = Math.cos(a) * len * frac - Math.sin(a) * jitter;
              const py = Math.sin(a) * len * frac + Math.cos(a) * jitter;
              ctx.lineTo(px, py);
            }
            ctx.stroke();
          }
          // 赛博全息故障扫描横纹
          for (let g = 0; g < 5; g++) {
            const gy = Math.sin(elapsed * 42 + g * 2.1) * d.radius * 1.1;
            const gw = 38 + ((g * 29) % 58) + p * 30;
            ctx.fillStyle = g % 2 === 0 ? '#67e8f9' : '#fde047';
            ctx.globalAlpha = 0.48;
            ctx.fillRect(-gw * 0.5, gy, gw, 2.5);
          }
        } else if (d.kind === 'boss_zhulong') {
          // 烛龙星虺：昼金与青玉双色太极龙息螺旋崩解
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 + p * 5.2;
            const rOut = 48 + p * 112;
            ctx.strokeStyle = k % 2 === 0 ? '#fbbf24' : '#06b6d4';
            ctx.lineWidth = 3.2 + p * 3.8;
            ctx.globalAlpha = 0.6 + p * 0.4;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(
              Math.cos(a + 0.65) * rOut * 0.6,
              Math.sin(a + 0.65) * rOut * 0.6,
              Math.cos(a) * rOut,
              Math.sin(a) * rOut,
            );
            ctx.stroke();
          }
        } else if (d.kind === 'boss_spider') {
          // 盘丝织命姬：八荒绯金晶丝星网震裂
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 + p * 0.45;
            const len = 58 + p * 126;
            ctx.strokeStyle = k % 2 === 0 ? '#f43f5e' : '#fbcfe8';
            ctx.lineWidth = 2.4 + p * 2.6;
            ctx.globalAlpha = 0.65 + p * 0.35;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
            ctx.stroke();
          }
          ctx.strokeStyle = '#f472b6';
          ctx.lineWidth = 2.4;
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.arc(0, 0, 32 + p * 78, 0, Math.PI * 2);
          ctx.stroke();
        } else if (d.kind === 'boss_astrolabe') {
          // 浑天星仪：十二宫黄金星盘震荡碎裂
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2 - p * 2.1;
            const len = 52 + p * 135;
            ctx.strokeStyle = k % 3 === 0 ? '#fde047' : '#38bdf8';
            ctx.lineWidth = k % 3 === 0 ? 3.4 : 2.0;
            ctx.globalAlpha = 0.62 + p * 0.38;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
            ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
            ctx.stroke();
          }
        } else if (d.kind === 'boss_taotie') {
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2 + p * 1.8;
            const len = 54 + p * 124;
            ctx.strokeStyle = k % 2 === 0 ? '#10b981' : '#fbbf24';
            ctx.lineWidth = 3.5 + p * 3.2;
            ctx.globalAlpha = 0.65 + p * 0.35;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
            ctx.stroke();
          }
        } else if (d.kind === 'boss_twins') {
          for (let k = 0; k < 10; k++) {
            const a = (k / 10) * Math.PI * 2 + p * 4.5;
            const rOut = 44 + p * 116;
            ctx.strokeStyle = k % 2 === 0 ? '#fbbf24' : '#38bdf8';
            ctx.lineWidth = 3.0 + p * 3.4;
            ctx.globalAlpha = 0.62 + p * 0.38;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
            ctx.stroke();
          }
        } else if (d.kind === 'boss_xuanwu') {
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 - p * 1.6;
            const len = 56 + p * 128;
            ctx.strokeStyle = k % 2 === 0 ? '#38bdf8' : '#fb923c';
            ctx.lineWidth = 3.2 + p * 3.2;
            ctx.globalAlpha = 0.65 + p * 0.35;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * 16, Math.sin(a) * 16);
            ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
            ctx.stroke();
          }
        } else {
          // 终焉赛博猫王：绯金皇权 6 道大教堂过载裂隙 + 收束星环
          const rayCount = 6;
          for (let k = 0; k < rayCount; k++) {
            const a = (k / rayCount) * Math.PI * 2 + d.id * 0.5 + p * 0.6;
            const len = (36 + p * 125) * (k % 2 === 0 ? 1.15 : 0.82);
            const w = 3 + p * 7;
            ctx.save();
            ctx.rotate(a);
            ctx.fillStyle = k % 2 === 0 ? '#ffffff' : d.accentColor;
            ctx.globalAlpha = 0.5 + p * 0.5;
            ctx.beginPath();
            ctx.moveTo(0, -w * 0.5);
            ctx.lineTo(len, 0);
            ctx.lineTo(0, w * 0.5);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.6 + p * 3;
          ctx.globalAlpha = 0.75;
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(8, (1 - p) * 115), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 阶段 2 (0.92s ~ 1.72s)：四大首领专属终结大爆发视觉形态！
      if (elapsed >= 0.92 && elapsed < 1.72) {
        const sp = (elapsed - 0.92) / 0.8;
        const fade = Math.pow(Math.max(0, 1 - sp), 1.35);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        if (d.kind === 'boss_samurai') {
          // 8 道翠金弯月居合斩弧放射绽裂
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 + sp * 1.15;
            const distR = 45 + sp * 205;
            ctx.save();
            ctx.rotate(a);
            ctx.strokeStyle = k % 2 === 0 ? '#34d399' : '#fde047';
            ctx.lineWidth = (9 - sp * 6) * fade;
            ctx.globalAlpha = fade * 0.92;
            ctx.beginPath();
            ctx.arc(0, 0, distR, -0.28, 0.28);
            ctx.stroke();
            ctx.restore();
          }
        } else if (d.kind === 'boss_fox') {
          // 九瓣红莲烈焰花轮绽放
          for (let k = 0; k < 9; k++) {
            const a = (k / 9) * Math.PI * 2 + sp * 0.7;
            const len = 105 + sp * 195;
            const petalW = (24 + sp * 14) * fade;
            ctx.save();
            ctx.rotate(a);
            ctx.fillStyle = k % 2 === 0 ? '#fb923c' : '#f43f5e';
            ctx.globalAlpha = fade * 0.78;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(len * 0.55, -petalW, len, 0);
            ctx.quadraticCurveTo(len * 0.55, petalW, 0, 0);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        } else if (d.kind === 'boss_catgod') {
          // 六芒星天基轨道矩阵网格过载爆裂
          const hexR = 68 + sp * 225;
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 4.2 * fade;
          ctx.globalAlpha = fade * 0.9;
          for (const rotOff of [0, Math.PI / 6]) {
            ctx.beginPath();
            for (let k = 0; k <= 6; k++) {
              const a = (k / 6) * Math.PI * 2 + rotOff + sp * 0.45;
              const px = Math.cos(a) * hexR;
              const py = Math.sin(a) * hexR;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
          }
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2 + sp * 0.45;
            ctx.strokeStyle = k % 2 === 0 ? '#ffffff' : '#c084fc';
            ctx.lineWidth = 6 * fade;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * (hexR * 1.25), Math.sin(a) * (hexR * 1.25));
            ctx.stroke();
          }
        } else {
          // 12 道绯金大教堂辐射超新星长锋光柱
          const rays = 12;
          for (let k = 0; k < rays; k++) {
            const a = (k / rays) * Math.PI * 2 + sp * 0.55 + d.id;
            const len = (115 + sp * 225) * (k % 2 === 0 ? 1.15 : 0.75);
            const halfW = (k % 2 === 0 ? 16 : 9) * fade;
            ctx.save();
            ctx.rotate(a);
            ctx.fillStyle = k % 3 === 0 ? '#ffffff' : k % 3 === 1 ? d.accentColor : d.color;
            ctx.globalAlpha = fade * (k % 3 === 0 ? 0.92 : 0.72);
            ctx.beginPath();
            ctx.moveTo(0, -halfW);
            ctx.lineTo(len, 0);
            ctx.lineTo(0, halfW);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        }

        // 中心强光星核耀斑
        const coreR = (52 + sp * 78) * (1 - sp * 0.35);
        const coreGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, Math.max(12, coreR));
        coreGrad.addColorStop(0, `rgba(255, 255, 255, ${fade})`);
        coreGrad.addColorStop(0.42, d.accentColor);
        coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.globalAlpha = fade;
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(12, coreR), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 阶段 3 (1.05s ~ 2.15s)：四大首领专属余烬消散（翠竹樱瓣 / 狐火灵珠 / 赛博数据方块 / 皇权星钻）
      if (elapsed >= 1.05) {
        const ep = (elapsed - 1.05) / Math.max(0.1, d.maxLife - 1.05);
        const emberFade = Math.max(0, 1 - ep);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 16; k++) {
          const seed = d.id * 3.1 + k * 2.37;
          const baseX = Math.cos(seed) * (24 + (k % 5) * 26);
          const driftX = baseX + Math.sin(t * 3.2 + seed) * 16;
          const riseY = Math.sin(seed * 1.4) * 24 - ep * (74 + (k % 4) * 32);
          const sz = (4.2 + (k % 3) * 2.4) * (0.4 + emberFade * 0.8);
          ctx.fillStyle = k % 3 === 0 ? '#ffffff' : k % 2 === 0 ? d.accentColor : d.color;
          ctx.globalAlpha = emberFade * 0.9;
          ctx.save();
          ctx.translate(driftX, riseY);
          if (d.kind === 'boss_samurai') {
            // 翠竹叶/樱瓣随风旋落
            ctx.rotate(t * 3.5 + seed);
            ctx.beginPath();
            ctx.ellipse(0, 0, sz * 1.5, sz * 0.52, 0, 0, Math.PI * 2);
            ctx.fill();
          } else if (d.kind === 'boss_fox') {
            // 妖狐灵火球袅袅升空
            ctx.beginPath();
            ctx.arc(0, 0, sz * 0.9, 0, Math.PI * 2);
            ctx.fill();
          } else if (d.kind === 'boss_catgod') {
            // 旋转赛博全息数据方块
            ctx.rotate(t * 5 + seed);
            ctx.fillRect(-sz * 0.75, -sz * 0.75, sz * 1.5, sz * 1.5);
          } else {
            // 星钻菱晶
            ctx.beginPath();
            ctx.moveTo(0, -sz);
            ctx.lineTo(sz * 0.65, 0);
            ctx.lineTo(0, sz);
            ctx.lineTo(-sz * 0.65, 0);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }
        ctx.restore();
      }

      ctx.restore();
    }
  }

  /**
   * 渲染持续放电型「磁暴电弧圈」实时高压电流束：
   * - 彻底摒弃“带刺树枝”式死胡同短叉！改用真实高压特斯拉线圈的「高密液态分形主束 + 闭合分流再汇聚子电弧 + 沿弧奔流的长尾电荷彗芒」
   * - T1 → T2 → T3 → T4 阶数视觉进化：
   *   · T1 一阶：高密 10 段细腻青蓝液态电弧 + 沿束流光电荷
   *   · T2 二阶：青蓝主束 + 1 道首尾闭合分流副电弧（从主束分叉后再丝滑汇入，绝无毛刺！）
   *   · T3 三阶：青蓝 + 霓虹电紫(#c084fc) 双色交织闭合超载电弧 + 目标脚下脉动电离接地环
   *   · T4 神阶：炽金(#fde047) + 极光青 双股闭合高压麻花电弧 + 流动金白电荷彗芒 + 主目标旋转黄金接地雷阵
   */
  private drawContinuousArcStreams(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    let anyActive = false;
    for (let i = 0; i < engine.weapons.length; i++) {
      const w = engine.weapons[i];
      if (w.arcActive && w.arcChainPoints && w.arcChainPoints.length >= 2) {
        anyActive = true;
        break;
      }
    }
    if (!anyActive) return;

    const t = engine.elapsedSec;
    const stepTick = Math.floor(t * 22);
    const isClassicVfx = getVisualProfile().vfxPack === 'classic_v1';

    ctx.save();
    ctx.globalCompositeOperation = isClassicVfx ? 'source-over' : 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let wi = 0; wi < engine.weapons.length; wi++) {
      const w = engine.weapons[wi];
      const pts = w.arcChainPoints;
      if (!w.arcActive || !pts || pts.length < 2) continue;

      const tier = w.tier;
      const seed = w.uid * 13.7;
      const primaryColor = '#38bdf8';
      const accentColor = tier >= 4 ? '#fde047' : tier >= 3 ? '#c084fc' : '#7dd3fc';
      const baseWidth = tier >= 4 ? 4.2 : tier >= 3 ? 3.6 : tier >= 2 ? 3.1 : 2.6;

      // 1. 绘制每段连接（主束最粗最亮，后续连锁逐级收细；高密细折角 + 闭合分流子弧，零“带刺”突兀短枝！）
      for (let si = 1; si < pts.length; si++) {
        const a = pts[si - 1];
        const b = pts[si];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const isPrimary = si === 1;
        const decay = isPrimary ? 1.0 : Math.max(0.58, 0.88 - (si - 1) * 0.065);
        const segW = baseWidth * decay;
        const steps = isPrimary ? 12 : 8;

        const mainCoords: number[] = [a.x, a.y];
        const loopCoordsA: number[] = [];
        const loopCoordsB: number[] = [];

        // 闭合分流电弧起止区间（从主束自然分出，再平滑汇回主束或目标，像真实高压电浆拉弧！）
        const loopStartK = 1;
        const loopEndK = steps - 1;

        for (let k = 1; k < steps; k++) {
          const u = k / steps;
          const env = Math.sin(u * Math.PI) * (isPrimary ? 0.32 + u * 0.68 : 1.0);
          // 双谐波平滑蠕动 + 细腻高频电噪（自然电流质感，不生硬折角）
          const wave1 = Math.sin(u * Math.PI * 3.4 - t * 24 + seed + si * 2.1) * (isPrimary ? 6.2 : 5.0);
          const wave2 = Math.sin(u * Math.PI * 7.2 + t * 34 + seed * 1.3 + si) * (isPrimary ? 2.4 : 2.2);
          const hRaw = Math.sin((stepTick * 19 + wi * 37 + si * 29 + k * 13) * 12.9898) * 43758.5453;
          const jitter = (hRaw - Math.floor(hRaw) - 0.5) * 2 * (isPrimary ? 5.8 : 7.2);
          const offset = (wave1 * 0.52 + wave2 * 0.23 + jitter * 0.45) * env * (0.85 + tier * 0.1);

          const px = a.x + dx * u + nx * offset;
          const py = a.y + dy * u + ny * offset;
          mainCoords.push(px, py);

          // T2+ 第 1 条闭合分流子电弧（从主束平滑分出，拱起一段高频电弧后再汇回目标/主束！）
          if (tier >= 2 && !isClassicVfx && k >= loopStartK && k <= loopEndK) {
            const lu = (k - loopStartK) / Math.max(1, loopEndK - loopStartK);
            const lEnv = Math.sin(lu * Math.PI);
            const sideSign = (si + wi) % 2 === 0 ? 1 : -1;
            const arch = sideSign * (isPrimary ? 13 : 9.5) * lEnv * (tier >= 4 ? 1.15 : 0.85);
            const lWave = Math.sin(lu * Math.PI * 4.5 - t * 30 + seed + si) * 4.5 * lEnv;
            const h2Raw = Math.sin((stepTick * 23 + wi * 41 + si * 17 + k * 29) * 12.9898) * 43758.5453;
            const lJit = (h2Raw - Math.floor(h2Raw) - 0.5) * 2 * 4.8 * lEnv;
            const lx = a.x + dx * u + nx * (offset * 0.35 + arch + lWave + lJit);
            const ly = a.y + dy * u + ny * (offset * 0.35 + arch + lWave + lJit);
            if (k === loopStartK) loopCoordsA.push(px, py);
            else if (k === loopEndK) loopCoordsA.push(px, py);
            else loopCoordsA.push(lx, ly);
          }

          // T4 神阶专属第 2 条反向对称闭合电弧（金蓝双弧交缠，极具电浆张力且零毛刺！）
          if (tier >= 4 && !isClassicVfx && isPrimary && k >= loopStartK && k <= loopEndK) {
            const lu = (k - loopStartK) / Math.max(1, loopEndK - loopStartK);
            const lEnv = Math.sin(lu * Math.PI);
            const sideSign = (si + wi) % 2 === 0 ? -1 : 1;
            const arch = sideSign * 14 * lEnv;
            const lWave = Math.cos(lu * Math.PI * 5.0 - t * 28 + seed) * 4.2 * lEnv;
            const lx = a.x + dx * u + nx * (offset * 0.3 + arch + lWave);
            const ly = a.y + dy * u + ny * (offset * 0.3 + arch + lWave);
            if (k === loopStartK) loopCoordsB.push(px, py);
            else if (k === loopEndK) loopCoordsB.push(px, py);
            else loopCoordsB.push(lx, ly);
          }
        }
        mainCoords.push(b.x, b.y);

        // 绘制主束 3 层结构（宽电离辉光 + 饱和青蓝主体 + 极锐纯白液态电芯）
        ctx.beginPath();
        ctx.moveTo(mainCoords[0], mainCoords[1]);
        for (let m = 2; m < mainCoords.length; m += 2) ctx.lineTo(mainCoords[m], mainCoords[m + 1]);

        ctx.strokeStyle = primaryColor;
        ctx.lineWidth = segW * 3.0;
        ctx.globalAlpha = (isPrimary ? 0.25 : 0.17) * decay;
        ctx.stroke();

        ctx.lineWidth = segW * 1.28;
        ctx.globalAlpha = (isPrimary ? 0.88 : 0.75) * decay;
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.25, segW * 0.52);
        ctx.globalAlpha = isPrimary ? 0.98 : 0.88;
        ctx.stroke();

        // T2+ 绘制第 1 条首尾闭合分流子电弧（T2 冰青 / T3 霓虹紫电 / T4 炽金高压弧！）
        if (loopCoordsA.length >= 6) {
          ctx.beginPath();
          ctx.moveTo(loopCoordsA[0], loopCoordsA[1]);
          for (let m = 2; m < loopCoordsA.length; m += 2) ctx.lineTo(loopCoordsA[m], loopCoordsA[m + 1]);

          ctx.strokeStyle = accentColor;
          ctx.lineWidth = Math.max(2.4, segW * 1.45);
          ctx.globalAlpha = (isPrimary ? 0.28 : 0.2) * decay;
          ctx.stroke();

          ctx.lineWidth = Math.max(1.3, segW * (tier >= 4 ? 0.72 : 0.56));
          ctx.globalAlpha = (isPrimary ? 0.9 : 0.72) * decay;
          ctx.stroke();

          if (tier >= 3) {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 0.95;
            ctx.globalAlpha = isPrimary ? 0.86 : 0.65;
            ctx.stroke();
          }
        }

        // T4 神阶主束第 2 条反向青白闭合副电弧
        if (loopCoordsB.length >= 6) {
          ctx.beginPath();
          ctx.moveTo(loopCoordsB[0], loopCoordsB[1]);
          for (let m = 2; m < loopCoordsB.length; m += 2) ctx.lineTo(loopCoordsB[m], loopCoordsB[m + 1]);
          ctx.strokeStyle = '#67e8f9';
          ctx.lineWidth = Math.max(1.3, segW * 0.52);
          ctx.globalAlpha = 0.78;
          ctx.stroke();
        }

        // 2. 沿主束真实路径高速奔流的「电荷流光彗芒」（紧贴电流路径滑动，持续输电感爆棚！）
        if (!isClassicVfx) {
          const pulseCount = isPrimary ? (tier >= 4 ? 3 : tier >= 2 ? 2 : 1) : 1;
          const pulseSpeed = 2.8 + tier * 0.45;
          const pulseColor = tier >= 4 ? '#fde047' : tier >= 3 ? '#c084fc' : '#7dd3fc';
          const pulseOrb = this.getLaserOrbSprite(pulseColor, '#ffffff');
          const segCount = mainCoords.length / 2 - 1;
          if (pulseOrb && segCount >= 1) {
            for (let pi = 0; pi < pulseCount; pi++) {
              const pu = (t * pulseSpeed + pi / pulseCount + si * 0.27 + seed * 0.13) % 1;
              const fIdx = pu * segCount;
              const idx = Math.min(segCount - 1, Math.floor(fIdx));
              const frac = fIdx - idx;
              const px = mainCoords[idx * 2] + (mainCoords[(idx + 1) * 2] - mainCoords[idx * 2]) * frac;
              const py = mainCoords[idx * 2 + 1] + (mainCoords[(idx + 1) * 2 + 1] - mainCoords[idx * 2 + 1]) * frac;
              const pr = (isPrimary ? 7.2 : 5.2) + tier * 0.95;
              ctx.globalAlpha = 0.92 * Math.sin(pu * Math.PI);
              ctx.drawImage(pulseOrb, px - pr, py - pr, pr * 2, pr * 2);
            }
          }
        }
      }

      // 3. 发射球尖端 + 每个持续受击目标身上的「接地电离爆闪与阶数专属法阵」
      for (let ni = 0; ni < pts.length; ni++) {
        const pt = pts[ni];
        const isEmitter = ni === 0;
        const isPrimaryTarget = ni === 1;
        const pulse = 0.84 + 0.22 * Math.sin(t * 28 + ni * 1.7 + seed);
        const nodeCol = isPrimaryTarget && tier >= 4 ? '#fde047' : tier >= 3 && !isEmitter ? '#c084fc' : primaryColor;
        const orb = this.getLaserOrbSprite(nodeCol, '#ffffff');
        const orbR = (isEmitter ? 9 : isPrimaryTarget ? 15 : 10.5) * (0.85 + tier * 0.1) * pulse;
        if (orb) {
          ctx.globalAlpha = isPrimaryTarget ? 0.9 : 0.72;
          ctx.drawImage(orb, pt.x - orbR, pt.y - orbR, orbR * 2, orbR * 2);
        }

        if (!isEmitter) {
          const sr = (isPrimaryTarget ? 11 : 7.5) * pulse;
          const ir = sr * 0.24;
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = isPrimaryTarget ? 0.95 : 0.78;
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y - sr);
          ctx.lineTo(pt.x + ir, pt.y - ir);
          ctx.lineTo(pt.x + sr, pt.y);
          ctx.lineTo(pt.x + ir, pt.y + ir);
          ctx.lineTo(pt.x, pt.y + sr);
          ctx.lineTo(pt.x - ir, pt.y + ir);
          ctx.lineTo(pt.x - sr, pt.y);
          ctx.lineTo(pt.x - ir, pt.y - ir);
          ctx.closePath();
          ctx.fill();
        }

        if (tier >= 3 && !isEmitter && !isClassicVfx) {
          const ringR = (isPrimaryTarget ? 21 : 15) * (0.9 + 0.14 * Math.sin(t * 16 + ni));
          ctx.strokeStyle = tier >= 4 && isPrimaryTarget ? '#fde047' : '#c084fc';
          ctx.lineWidth = isPrimaryTarget ? 2.2 : 1.5;
          ctx.globalAlpha = isPrimaryTarget ? 0.82 : 0.55;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, ringR, 0, Math.PI * 2);
          ctx.stroke();

          if (tier >= 4 && isPrimaryTarget) {
            const rot = t * 5.2 + seed;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.globalAlpha = 0.88;
            ctx.beginPath();
            for (let k = 0; k < 4; k++) {
              const a = rot + (k * Math.PI) / 2;
              ctx.moveTo(pt.x + Math.cos(a) * (ringR - 4), pt.y + Math.sin(a) * (ringR - 4));
              ctx.lineTo(pt.x + Math.cos(a) * (ringR + 6), pt.y + Math.sin(a) * (ringR + 6));
            }
            ctx.stroke();
          }
        }
      }
    }

    ctx.restore();
  }

  /**
   * 渲染连锁闪电与落雷锯齿电弧：
   * - classic_v1（现网原版）：保留单中点经典合批描边
   * - route_b_2k（路线 B 升级版）：借鉴《哈迪斯》宙斯 &《流放之路》Arc——
   *   4 段分形锯齿主电弧 + 死胡同分支小电叉 + 3 层 Additive 霓虹电离光晕 + 节点白炽爆闪星芒！
   */
  private drawLightningBolts(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    if (engine.lightningBolts.length === 0) return;
    const minX = this.camX - 180;
    const maxX = this.camX + this.viewW + 180;
    const minY = this.camY - 180;
    const maxY = this.camY + this.viewH + 180;
    const isClassicVfx = getVisualProfile().vfxPack === 'classic_v1';

    if (isClassicVfx) {
      const t90 = engine.elapsedSec * 90;
      const byColor = new Map<string, Array<{ coords: number[]; width: number }>>();
      const allCores: number[][] = [];
      let maxCoreW = 2.4;
      let avgAlphaSum = 0;
      let visibleCount = 0;

      for (let bi = 0; bi < engine.lightningBolts.length; bi++) {
        const bolt = engine.lightningBolts[bi];
        const pts = bolt.points;
        if (pts.length < 2) continue;
        let inView = false;
        for (let i = 0; i < pts.length; i++) {
          const pt = pts[i];
          if (pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY) {
            inView = true;
            break;
          }
        }
        if (!inView) continue;

        const coords: number[] = [pts[0].x, pts[0].y];
        for (let i = 1; i < pts.length; i++) {
          const prev = pts[i - 1];
          const curr = pts[i];
          const mx = (prev.x + curr.x) * 0.5 + Math.sin(i * 19 + t90) * 11;
          const my = (prev.y + curr.y) * 0.5 + Math.cos(i * 23 + t90) * 11;
          coords.push(mx, my, curr.x, curr.y);
        }
        const bucket = byColor.get(bolt.color);
        if (bucket) bucket.push({ coords, width: bolt.width });
        else byColor.set(bolt.color, [{ coords, width: bolt.width }]);
        allCores.push(coords);
        if (bolt.width > maxCoreW) maxCoreW = bolt.width;
        avgAlphaSum += Math.max(0.25, bolt.life / bolt.maxLife);
        visibleCount += 1;
      }

      if (visibleCount === 0) return;
      const batchAlpha = Math.min(1, avgAlphaSum / visibleCount);

      ctx.save();
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'bevel';
      for (const [color, list] of byColor) {
        let maxW = 3;
        ctx.beginPath();
        for (let j = 0; j < list.length; j++) {
          const { coords, width } = list[j];
          if (width > maxW) maxW = width;
          ctx.moveTo(coords[0], coords[1]);
          for (let k = 2; k < coords.length; k += 2) ctx.lineTo(coords[k], coords[k + 1]);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = maxW * 2.2;
        ctx.globalAlpha = batchAlpha * 0.44;
        ctx.stroke();
      }
      ctx.beginPath();
      for (let j = 0; j < allCores.length; j++) {
        const coords = allCores[j];
        ctx.moveTo(coords[0], coords[1]);
        for (let k = 2; k < coords.length; k += 2) ctx.lineTo(coords[k], coords[k + 1]);
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.min(3.6, maxCoreW * 0.92);
      ctx.globalAlpha = batchAlpha;
      ctx.stroke();
      ctx.restore();
      return;
    }

    // ===== 路线 B：AAA 分形闪电链（4 段分形锯齿 + 分支小电叉 + 3 层 Additive 辉光 + 命中节点星爆！） =====
    const stepTick = Math.floor(engine.elapsedSec * 20);
    const byColor = new Map<string, Array<{ coords: number[]; forks: number[][]; width: number; alpha: number }>>();
    const allCores: Array<{ coords: number[]; width: number; alpha: number }> = [];
    const impactNodes: Array<{ x: number; y: number; color: string; r: number; alpha: number }> = [];

    for (let bi = 0; bi < engine.lightningBolts.length; bi++) {
      const bolt = engine.lightningBolts[bi];
      const pts = bolt.points;
      if (pts.length < 2) continue;

      let inView = false;
      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        if (pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY) {
          inView = true;
          break;
        }
      }
      if (!inView) continue;

      const lifeRatio = Math.max(0, bolt.life / bolt.maxLife);
      // 末段高频微闪烁（像真高压放电衰减！）
      const flicker = lifeRatio > 0.35 ? 1 : (stepTick + bi) % 2 === 0 ? 0.95 : 0.42;
      const alpha = Math.max(0.18, Math.pow(lifeRatio, 0.72) * flicker);

      const coords: number[] = [pts[0].x, pts[0].y];
      const forks: number[][] = [];

      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const jitterAmp = Math.min(24, Math.max(9, len * 0.16));

        // 4 段分形锯齿中点位移（A -> P1 -> P2 -> P3 -> B）
        const segs = len > 95 ? 4 : 3;
        for (let s = 1; s < segs; s++) {
          const u = s / segs;
          const hashSeed = (stepTick * 17 + bi * 31 + i * 53 + s * 19) * 12.9898;
          const r1 = Math.sin(hashSeed) * 43758.5453;
          const n = (r1 - Math.floor(r1) - 0.5) * 2;
          const env = Math.sin(u * Math.PI);
          const px = a.x + dx * u + nx * n * jitterAmp * env;
          const py = a.y + dy * u + ny * n * jitterAmp * env;
          coords.push(px, py);

          // 去除“带刺”式死胡同短枝：改为闭合分流电弧（从 25% 处分出、75% 处自然汇回主链！）
          if (s === 1 && segs >= 4 && len > 80) {
            const side = n >= 0 ? 1 : -1;
            const arch = Math.min(22, len * 0.18) * side;
            const p1x = a.x + dx * 0.25 + nx * n * jitterAmp * 0.7;
            const p1y = a.y + dy * 0.25 + ny * n * jitterAmp * 0.7;
            const p2x = a.x + dx * 0.5 + nx * (arch + n * 6);
            const p2y = a.y + dy * 0.5 + ny * (arch + n * 6);
            const p3x = a.x + dx * 0.75 + nx * n * jitterAmp * 0.6;
            const p3y = a.y + dy * 0.75 + ny * n * jitterAmp * 0.6;
            forks.push([p1x, p1y, p2x, p2y, p3x, p3y]);
          }
        }
        coords.push(b.x, b.y);
      }

      // 收集命中节点爆闪（起点 + 每个弹跳命中点）
      for (let i = 0; i < pts.length; i++) {
        const isFirst = i === 0;
        impactNodes.push({
          x: pts[i].x,
          y: pts[i].y,
          color: bolt.color,
          r: (isFirst ? 10 : 15) * (0.65 + lifeRatio * 0.5),
          alpha,
        });
      }

      const bucket = byColor.get(bolt.color);
      if (bucket) bucket.push({ coords, forks, width: bolt.width, alpha });
      else byColor.set(bolt.color, [{ coords, forks, width: bolt.width, alpha }]);
      allCores.push({ coords, width: bolt.width, alpha });
    }

    if (allCores.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';

    // 1. 按颜色合批绘制 3 层电离外辉 + 主电弧 + 分支细电叉
    for (const [color, list] of byColor) {
      let maxW = 3.2;
      let sumA = 0;
      ctx.beginPath();
      for (let j = 0; j < list.length; j++) {
        const item = list[j];
        if (item.width > maxW) maxW = item.width;
        sumA += item.alpha;
        const c = item.coords;
        ctx.moveTo(c[0], c[1]);
        for (let k = 2; k < c.length; k += 2) ctx.lineTo(c[k], c[k + 1]);
      }
      const avgA = sumA / list.length;

      // 层 1：宽电离外辉
      ctx.strokeStyle = color;
      ctx.lineWidth = maxW * 3.1;
      ctx.globalAlpha = avgA * 0.26;
      ctx.stroke();

      // 层 2：高饱和中层霓虹电弧
      ctx.lineWidth = maxW * 1.38;
      ctx.globalAlpha = avgA * 0.86;
      ctx.stroke();

      // 分支小电叉（单次合批描边，零性能压力！）
      let hasFork = false;
      ctx.beginPath();
      for (let j = 0; j < list.length; j++) {
        const fList = list[j].forks;
        for (let fi = 0; fi < fList.length; fi++) {
          const f = fList[fi];
          ctx.moveTo(f[0], f[1]);
          ctx.lineTo(f[2], f[3]);
          ctx.lineTo(f[4], f[5]);
          hasFork = true;
        }
      }
      if (hasFork) {
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.8, maxW * 0.65);
        ctx.globalAlpha = avgA * 0.85;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.globalAlpha = avgA * 0.92;
        ctx.stroke();
      }
    }

    // 2. 层 3：所有主干极锐利纯白白炽电芯（单次合批描边！）
    let maxCoreW = 2.6;
    let coreAlphaSum = 0;
    ctx.beginPath();
    for (let j = 0; j < allCores.length; j++) {
      const item = allCores[j];
      if (item.width > maxCoreW) maxCoreW = item.width;
      coreAlphaSum += item.alpha;
      const c = item.coords;
      ctx.moveTo(c[0], c[1]);
      for (let k = 2; k < c.length; k += 2) ctx.lineTo(c[k], c[k + 1]);
    }
    const avgCoreA = coreAlphaSum / allCores.length;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.min(3.4, maxCoreW * 0.68);
    ctx.globalAlpha = Math.min(1, avgCoreA * 1.05);
    ctx.stroke();

    // 3. 命中节点高压电浆星爆（零 shadowBlur，用预烘焙光球 + 4 芒交叉星闪！）
    for (let ni = 0; ni < impactNodes.length; ni++) {
      const nd = impactNodes[ni];
      const orb = this.getLaserOrbSprite(nd.color, '#ffffff');
      if (orb) {
        ctx.globalAlpha = nd.alpha * 0.85;
        ctx.drawImage(orb, nd.x - nd.r, nd.y - nd.r, nd.r * 2, nd.r * 2);
      }
      // 锐利电击十字星芒
      const sr = nd.r * 0.95;
      const ir = sr * 0.22;
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = nd.alpha;
      ctx.beginPath();
      ctx.moveTo(nd.x, nd.y - sr);
      ctx.lineTo(nd.x + ir, nd.y - ir);
      ctx.lineTo(nd.x + sr, nd.y);
      ctx.lineTo(nd.x + ir, nd.y + ir);
      ctx.lineTo(nd.x, nd.y + sr);
      ctx.lineTo(nd.x - ir, nd.y + ir);
      ctx.lineTo(nd.x - sr, nd.y);
      ctx.lineTo(nd.x - ir, nd.y - ir);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const t = engine.elapsedSec;
    const profile = getVisualProfile();
    const customVfx = getActiveCustomVfxRenderer();
    const isClassicVfx = profile.vfxPack === 'classic_v1';
    for (const p of engine.projectiles) {
      if (customVfx?.drawProjectile?.(ctx, p, t)) continue;
      ctx.save();
      if (isClassicVfx) {
        // 现网原版（main 分支 7855b60 100% 原汁原味弹道特效，每把武器各自独立还原）
        if (p.shape === 'wave') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(-8, 0, 18, -0.85, 0.85);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(-6, 0, 18, -0.7, 0.7);
          ctx.stroke();
        } else if (p.shape === 'chakram') {
          ctx.translate(p.x, p.y);
          ctx.rotate(t * 22 + p.id);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.6;
          for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * (p.radius - 2), Math.sin(a) * (p.radius - 2));
            ctx.lineTo(Math.cos(a) * (p.radius + 3.5), Math.sin(a) * (p.radius + 3.5));
            ctx.stroke();
          }
        } else if (p.shape === 'beam') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 7;
          ctx.lineCap = 'round';
          ctx.globalAlpha = 0.65;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.8;
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
          ctx.stroke();
        } else if (!p.fromEnemy && p.sourceWeaponDefId === 'wand') {
          ctx.strokeStyle = '#c084fc';
          ctx.globalAlpha = 0.6;
          ctx.lineWidth = p.radius * 1.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.055, p.y - p.vy * 0.055);
          ctx.stroke();

          ctx.translate(p.x, p.y);
          ctx.rotate(t * 14 + p.id);
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 2;
            ctx.lineTo(Math.cos(a) * (p.radius + 3), Math.sin(a) * (p.radius + 3));
            ctx.lineTo(Math.cos(a + Math.PI / 4) * (p.radius * 0.45), Math.sin(a + Math.PI / 4) * (p.radius * 0.45));
          }
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#e879f9';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        } else if (!p.fromEnemy && p.sourceWeaponDefId === 'smg') {
          ctx.strokeStyle = p.id % 2 === 0 ? '#22d3ee' : '#f472b6';
          ctx.lineWidth = 4.2;
          ctx.lineCap = 'round';
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.038, p.y - p.vy * 0.038);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.8;
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.02, p.y - p.vy * 0.02);
          ctx.stroke();
        } else if (!p.fromEnemy && p.sourceWeaponDefId === 'shotgun') {
          if (this.classicShotgunPelletSprite) {
            ctx.translate(p.x, p.y);
            ctx.rotate(p.angle);
            ctx.drawImage(this.classicShotgunPelletSprite, -23, -5);
          } else {
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius + 0.6, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (!p.fromEnemy && p.sourceWeaponDefId === 'thunder_bomb') {
          ctx.translate(p.x, p.y);
          ctx.rotate(t * 16 + p.id);
          ctx.fillStyle = '#fb923c';
          ctx.globalAlpha = 0.4;
          ctx.beginPath();
          ctx.arc(0, 0, p.radius + 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, p.radius + 2.5, 0, Math.PI * 1.2);
          ctx.stroke();
        } else if (!p.fromEnemy && p.shape === 'bolt') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          ctx.globalAlpha = 0.65;
          ctx.beginPath();
          ctx.moveTo(-18, 0);
          ctx.lineTo(8, 0);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(10, 0);
          ctx.lineTo(2, -4);
          ctx.lineTo(4, 0);
          ctx.lineTo(2, 4);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = p.radius * 1.1;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.032, p.y - p.vy * 0.032);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.fillStyle = p.fromEnemy ? '#f0abfc' : '#ffffff';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }
      if (p.shape === 'wave') {
        // 路线 B：星钢太刀 / 6 剑刃多层次极光弯月剑气（双尾风切残影 + 深色外切 + 炽白锋缘 + 顶点星芒）
        const isGodWave = (p.tier ?? 1) >= 4;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);

        // 1. 后方双道半透冰蓝风切尾浪
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = isGodWave ? '#fde047' : '#67e8f9';
        ctx.lineWidth = 2.2;
        ctx.globalAlpha = 0.48;
        ctx.beginPath();
        ctx.moveTo(-2, -16);
        ctx.quadraticCurveTo(-16, -12, -26, -22);
        ctx.moveTo(-2, 16);
        ctx.quadraticCurveTo(-16, 12, -26, 22);
        ctx.stroke();

        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3.2;
        ctx.globalAlpha = 0.34;
        ctx.beginPath();
        ctx.moveTo(-1, -18);
        ctx.quadraticCurveTo(-10, 0, -1, 18);
        ctx.stroke();
        ctx.restore();

        // 2. 深暗对比外切
        ctx.fillStyle = '#090e1a';
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.quadraticCurveTo(7, -19, -13, -24);
        ctx.quadraticCurveTo(2, -7, 0, 0);
        ctx.quadraticCurveTo(2, 7, -13, 24);
        ctx.quadraticCurveTo(7, 19, 16, 0);
        ctx.closePath();
        ctx.fill();

        // 3. 主元素极光弯月
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.quadraticCurveTo(6, -17, -11, -21);
        ctx.quadraticCurveTo(3, -5, 2, 0);
        ctx.quadraticCurveTo(3, 5, -11, 21);
        ctx.quadraticCurveTo(6, 17, 14, 0);
        ctx.closePath();
        ctx.fill();

        // 4. 炽白前锋刃脊 + 顶点四芒寒星闪
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(13, 0);
        ctx.quadraticCurveTo(7, -13, -5, -16);
        ctx.quadraticCurveTo(6, -4, 6, 0);
        ctx.quadraticCurveTo(6, 4, -5, 16);
        ctx.quadraticCurveTo(7, 13, 13, 0);
        ctx.closePath();
        ctx.fill();

        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = isGodWave ? '#fef08a' : '#ffffff';
        const st = isGodWave ? 9.5 : 7.5;
        ctx.beginPath();
        ctx.moveTo(12, -st);
        ctx.lineTo(12 + st * 0.22, -st * 0.22);
        ctx.lineTo(12 + st * 1.15, 0);
        ctx.lineTo(12 + st * 0.22, st * 0.22);
        ctx.lineTo(12, st);
        ctx.lineTo(12 - st * 0.22, st * 0.22);
        ctx.lineTo(12 - st * 0.9, 0);
        ctx.lineTo(12 - st * 0.22, -st * 0.22);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'thunder_lance') {
        // 路线 B：雷霆长枪 T3/T4 贯穿雷霆枪芒/神罚雷矛（流光双股闭合电尾 + 双音爆压缩环 + 炽金雷矛头 + 尖端星闪）
        const isGodLance = (p.tier ?? 3) >= 4;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);

        // 1. 光滑双股闭合高压电浆拖尾（绝无毛刺）
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const w1 = Math.sin(t * 36 + p.id) * 4.5;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = isGodLance ? 4.4 : 3.4;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.quadraticCurveTo(-14, w1, -44, 0);
        ctx.stroke();

        ctx.strokeStyle = isGodLance ? '#fde047' : '#7dd3fc';
        ctx.lineWidth = isGodLance ? 2.6 : 2.0;
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.quadraticCurveTo(-12, -w1 * 0.9, -38, 0);
        ctx.stroke();

        // 2. 沿矛身跟随的双倾斜音爆环
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        ctx.ellipse(-6, 0, 3.2, isGodLance ? 11.5 : 9, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = isGodLance ? '#fde047' : '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.66;
        ctx.beginPath();
        ctx.ellipse(-20, 0, 4.0, isGodLance ? 14 : 11, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // 3. 深海蓝硬边对比轮廓 + 炽金雷霆矛身 + 纯白核心矛脊
        ctx.fillStyle = '#0c1836';
        ctx.beginPath();
        ctx.moveTo(24, 0);
        ctx.lineTo(1, -8.5);
        ctx.lineTo(-32, 0);
        ctx.lineTo(1, 8.5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = isGodLance ? '#fde047' : '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(22, 0);
        ctx.lineTo(2, -6.5);
        ctx.lineTo(-27, 0);
        ctx.lineTo(2, 6.5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(20, 0);
        ctx.lineTo(4, -2.8);
        ctx.lineTo(-16, 0);
        ctx.lineTo(4, 2.8);
        ctx.closePath();
        ctx.fill();

        // 矛尖十字电星闪
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const st = isGodLance ? 10 : 7.5;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(20, -st);
        ctx.lineTo(20 + st * 0.22, -st * 0.22);
        ctx.lineTo(20 + st * 1.25, 0);
        ctx.lineTo(20 + st * 0.22, st * 0.22);
        ctx.lineTo(20, st);
        ctx.lineTo(20 - st * 0.22, st * 0.22);
        ctx.lineTo(20 - st * 0.9, 0);
        ctx.lineTo(20 - st * 0.22, -st * 0.22);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.shape === 'flame_dagger') {
        // 路线 B：疾风双刃 T4 交叉炽焰飞刃（高速火焰尾流 + 碧金双色双刃苦无轮廓 + 炽白刃脊）
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#f97316';
        ctx.globalAlpha = 0.56;
        ctx.beginPath();
        ctx.moveTo(6, -4.5);
        ctx.quadraticCurveTo(-12, -3.2, -30, 0);
        ctx.quadraticCurveTo(-12, 3.2, 6, 4.5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fde047';
        ctx.globalAlpha = 0.84;
        ctx.beginPath();
        ctx.moveTo(8, -2.2);
        ctx.quadraticCurveTo(-8, -1.6, -20, 0);
        ctx.quadraticCurveTo(-8, 1.6, 8, 2.2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // 锐利飞刃本体
        ctx.fillStyle = '#090e1a';
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(2, -6.2);
        ctx.lineTo(-10, -2);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-10, 2);
        ctx.lineTo(2, 6.2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.moveTo(14.5, 0);
        ctx.lineTo(2.5, -4.6);
        ctx.lineTo(-7, -1.3);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-7, 1.3);
        ctx.lineTo(2.5, 4.6);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(13.5, 0);
        ctx.lineTo(4, -2.1);
        ctx.lineTo(-3, 0);
        ctx.lineTo(4, 2.1);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'crimson_wave') {
        // 路线 B：绯月镰刀 T4 厚重推进血月炎浪（宽幅 ±34px 暗血外切 + 炽红炎月 + 双翼尖四芒星闪 + 尾焰拖弧）
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);

        // 1. 后方暗血残影与炽橙尾焰流
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 3.2;
        ctx.globalAlpha = 0.62;
        ctx.beginPath();
        ctx.moveTo(-2, -26);
        ctx.quadraticCurveTo(-20, -18, -34, -32);
        ctx.moveTo(-2, 26);
        ctx.quadraticCurveTo(-20, 18, -34, 32);
        ctx.stroke();

        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 4.6;
        ctx.globalAlpha = 0.42;
        ctx.beginPath();
        ctx.moveTo(-4, -28);
        ctx.quadraticCurveTo(-18, 0, -4, 28);
        ctx.stroke();
        ctx.restore();

        // 2. 深暗血红厚重外切轮廓
        ctx.fillStyle = '#4c0519';
        ctx.beginPath();
        ctx.moveTo(22, 0);
        ctx.quadraticCurveTo(10, -30, -18, -37);
        ctx.quadraticCurveTo(0, -13, -4, 0);
        ctx.quadraticCurveTo(0, 13, -18, 37);
        ctx.quadraticCurveTo(10, 30, 22, 0);
        ctx.closePath();
        ctx.fill();

        // 3. 绯红血月主弧
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.moveTo(19, 0);
        ctx.quadraticCurveTo(8, -26, -15, -33);
        ctx.quadraticCurveTo(2, -10, 0, 0);
        ctx.quadraticCurveTo(2, 10, -15, 33);
        ctx.quadraticCurveTo(8, 26, 19, 0);
        ctx.closePath();
        ctx.fill();

        // 4. 炽橙烈焰内刃 + 纯白锋缘
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.moveTo(17.5, 0);
        ctx.quadraticCurveTo(8, -21, -8, -26);
        ctx.quadraticCurveTo(6, -8, 5, 0);
        ctx.quadraticCurveTo(6, 8, -8, 26);
        ctx.quadraticCurveTo(8, 21, 17.5, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(17, 0);
        ctx.quadraticCurveTo(10, -15, -2, -19);
        ctx.quadraticCurveTo(9, -6, 9, 0);
        ctx.quadraticCurveTo(9, 6, -2, 19);
        ctx.quadraticCurveTo(10, 15, 17, 0);
        ctx.closePath();
        ctx.fill();

        // 双翼尖四芒血月星闪
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#fef08a';
        for (const ty of [-32, 32]) {
          const st = 7.2;
          ctx.beginPath();
          ctx.moveTo(-14, ty - st);
          ctx.lineTo(-14 + st * 0.24, ty - st * 0.24);
          ctx.lineTo(-14 + st, ty);
          ctx.lineTo(-14 + st * 0.24, ty + st * 0.24);
          ctx.lineTo(-14, ty + st);
          ctx.lineTo(-14 - st * 0.24, ty + st * 0.24);
          ctx.lineTo(-14 - st, ty);
          ctx.lineTo(-14 - st * 0.24, ty - st * 0.24);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else if (p.shape === 'chakram') {
        // 路线 B：星环飞刃高速破空双色尾流 + 霓虹旋风残影光环 + 6 齿高速旋转锯刃（与 chakram.png 外观 100% 统一）
        const rr = p.radius + 2.5;
        ctx.translate(p.x, p.y);

        // 1. 沿飞行方向拖曳的洋红+青蓝双层回旋风切尾流
        ctx.save();
        ctx.rotate(p.angle);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#e879f9';
        ctx.globalAlpha = 0.36;
        ctx.beginPath();
        ctx.moveTo(4, -rr * 0.92);
        ctx.quadraticCurveTo(-14, -rr * 0.6, -38, 0);
        ctx.quadraticCurveTo(-14, rr * 0.6, 4, rr * 0.92);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 2.1;
        ctx.globalAlpha = 0.68;
        ctx.beginPath();
        ctx.moveTo(2, -rr * 0.68);
        ctx.quadraticCurveTo(-14, -rr * 0.34, -32, -2);
        ctx.moveTo(2, rr * 0.68);
        ctx.quadraticCurveTo(-14, rr * 0.34, -32, 2);
        ctx.stroke();
        ctx.restore();

        // 2. 高转速动态残影风环 + 6 齿星环本体
        ctx.rotate(t * 28 + p.id);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 3.2;
        ctx.globalAlpha = 0.42;
        ctx.beginPath();
        ctx.arc(0, 0, rr + 5.5, 0, Math.PI * 1.45);
        ctx.stroke();
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 2.0;
        ctx.globalAlpha = 0.62;
        ctx.beginPath();
        ctx.arc(0, 0, rr + 3.8, Math.PI * 0.8, Math.PI * 2.1);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#090e1a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          ctx.moveTo(Math.cos(a) * (rr - 2), Math.sin(a) * (rr - 2));
          ctx.lineTo(Math.cos(a + 0.32) * (rr + 6.2), Math.sin(a + 0.32) * (rr + 6.2));
          ctx.lineTo(Math.cos(a + 0.62) * (rr - 1), Math.sin(a + 0.62) * (rr - 1));
        }
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, rr - 1, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, rr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(3, rr - 4), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'beam') {
        // 路线 B：聚能极光尖尾穿透光矛
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-28, -4.5);
        ctx.lineTo(-38, 0);
        ctx.lineTo(-28, 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(-20, -2);
        ctx.lineTo(-26, 0);
        ctx.lineTo(-20, 2);
        ctx.closePath();
        ctx.fill();
      } else if (!p.fromEnemy && p.sourceWeaponDefId === 'wand') {
        // 路线 B：紫晶法杖正弦流动星云缎带彗星 + 星尘微粒 + 切面四芒星晶核
        const isGodWand = (p.tier ?? 1) >= 4;
        ctx.translate(p.x, p.y);
        ctx.save();
        ctx.rotate(p.angle);
        ctx.globalCompositeOperation = 'lighter';

        const wave1 = Math.sin(t * 22 + p.id * 1.7) * 5.2;
        const wave2 = Math.sin(t * 22 + p.id * 1.7 - 1.6) * 6.5;

        // 流动紫晶外缎带
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = p.radius * 1.35;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.52;
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.bezierCurveTo(-10, wave1, -24, -wave2, -40, wave1 * 0.45);
        ctx.stroke();

        // 高亮粉紫内丝带
        ctx.strokeStyle = isGodWand ? '#67e8f9' : '#f0abfc';
        ctx.lineWidth = p.radius * 0.68;
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        ctx.moveTo(5, 0);
        ctx.bezierCurveTo(-9, wave1 * 0.72, -21, -wave2 * 0.65, -32, wave1 * 0.25);
        ctx.stroke();

        // 2 颗伴飞星尘菱晶
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.88;
        const motes = [
          { x: -16, y: wave1 * 0.9 + 4, s: 2.8 },
          { x: -28, y: -wave2 * 0.7 - 3, s: 2.2 },
        ];
        for (const m of motes) {
          ctx.beginPath();
          ctx.moveTo(m.x, m.y - m.s);
          ctx.lineTo(m.x + m.s, m.y);
          ctx.lineTo(m.x, m.y + m.s);
          ctx.lineTo(m.x - m.s, m.y);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // 切面四芒奥术星晶核
        ctx.rotate(t * 15 + p.id);
        ctx.globalAlpha = 1;
        ctx.fillStyle = isGodWand ? '#fef08a' : '#ffffff';
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          ctx.lineTo(Math.cos(a) * (p.radius + 5), Math.sin(a) * (p.radius + 5));
          ctx.lineTo(Math.cos(a + Math.PI / 4) * (p.radius * 0.42), Math.sin(a + Math.PI / 4) * (p.radius * 0.42));
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = isGodWand ? '#67e8f9' : '#c084fc';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      } else if (!p.fromEnemy && p.sourceWeaponDefId === 'smg') {
        // 路线 B：赛博微冲超高速双色霓虹脉冲光针曳光弹（加法外辉光套 + 锐利霓虹弹针 + 炽白弹尖）
        const tier = p.tier ?? 1;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        const boltCol =
          tier >= 4
            ? p.id % 3 === 0
              ? '#fde047'
              : p.id % 2 === 0
                ? '#22d3ee'
                : '#f472b6'
            : p.id % 2 === 0
              ? '#22d3ee'
              : '#34d399';
        const tailLen = tier >= 3 ? 30 : 24;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = boltCol;
        ctx.globalAlpha = 0.38;
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.lineTo(-14, -4.6);
        ctx.lineTo(-tailLen - 4, 0);
        ctx.lineTo(-14, 4.6);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = 0.96;
        ctx.fillStyle = boltCol;
        ctx.beginPath();
        ctx.moveTo(13, 0);
        ctx.lineTo(-15, -2.5);
        ctx.lineTo(-tailLen, 0);
        ctx.lineTo(-15, 2.5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(-6, -1.2);
        ctx.lineTo(-12, 0);
        ctx.lineTo(-6, 1.2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (!p.fromEnemy && p.sourceWeaponDefId === 'shotgun') {
        // 路线 B：预烘焙 36×10 高速紧致钢珠/曳光霰弹贴图（单次 drawImage，零胡萝卜感）
        if (this.shotgunPelletSprite) {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.drawImage(this.shotgunPelletSprite, -30, -5);
        } else {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius + 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (!p.fromEnemy && p.sourceWeaponDefId === 'thunder_bomb') {
        // 路线 B：雷鸣手雷高压 EMP 电浆雷弹（流光雷电彗尾 + 旋转双金属约束爪 + 闭合环绕电浆环 + 脉冲核心）
        const r = p.radius;
        ctx.translate(p.x, p.y);

        // 1. 沿飞行方向拖曳的雷电彗尾（光滑无刺！）
        ctx.save();
        ctx.rotate(p.angle);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#38bdf8';
        ctx.globalAlpha = 0.42;
        ctx.beginPath();
        ctx.moveTo(2, -r * 0.72);
        ctx.quadraticCurveTo(-14, -r * 0.42, -32, 0);
        ctx.quadraticCurveTo(-14, r * 0.42, 2, r * 0.72);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.8;
        ctx.globalAlpha = 0.84;
        const wob = Math.sin(t * 28 + p.id) * 3.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-11, wob, -24, 0);
        ctx.stroke();
        ctx.restore();

        // 2. 旋转金属约束弧爪 + 高压电浆核 + 闭合脉动电环
        ctx.rotate(t * 18 + p.id);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#38bdf8';
        ctx.globalAlpha = 0.36;
        ctx.beginPath();
        ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.1;
        ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.ellipse(0, 0, r + 4.5, r * 0.72, 0.55, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // 主电浆球 + 白热核
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(0, 0, r + 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
        ctx.fill();

        // 对称钛金约束环扣
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, r + 1.8, -0.55, 0.55);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r + 1.8, Math.PI - 0.55, Math.PI + 0.55);
        ctx.stroke();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, r + 1.8, -0.5, 0.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r + 1.8, Math.PI - 0.5, Math.PI + 0.5);
        ctx.stroke();
      } else if (!p.fromEnemy && p.shape === 'bolt') {
        // 路线 B：青光灵弩切面寒晶穿甲箭（双寒雾尾迹带 + V 形破风寒流切口 + 切面冰晶矛头 + 炽白棱脊）
        const isGodBolt = (p.tier ?? 1) >= 4;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);

        // 1. 双道半透寒气凝结尾流 + V 形破风寒流纹
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.56;
        ctx.beginPath();
        ctx.moveTo(-2, -4.4);
        ctx.lineTo(-28, -2.2);
        ctx.moveTo(-2, 4.4);
        ctx.lineTo(-28, 2.2);
        ctx.stroke();

        // 破风人字形寒气尾羽
        ctx.strokeStyle = isGodBolt ? '#fef08a' : '#e0f2fe';
        ctx.lineWidth = 1.4;
        ctx.globalAlpha = 0.76;
        ctx.beginPath();
        ctx.moveTo(-10, -5.2);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-10, 5.2);
        ctx.moveTo(-18, -4.0);
        ctx.lineTo(-14, 0);
        ctx.lineTo(-18, 4.0);
        ctx.stroke();
        ctx.restore();

        // 2. 深海蓝外切描边
        ctx.fillStyle = '#0c4a6e';
        ctx.beginPath();
        ctx.moveTo(17, 0);
        ctx.lineTo(1, -6.4);
        ctx.lineTo(-25, 0);
        ctx.lineTo(1, 6.4);
        ctx.closePath();
        ctx.fill();

        // 3. 切面寒晶主体
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(15.5, 0);
        ctx.lineTo(1.5, -5.0);
        ctx.lineTo(-22, 0);
        ctx.lineTo(1.5, 5.0);
        ctx.closePath();
        ctx.fill();

        // 4. 上半高光切面 + 纯白晶脊
        ctx.fillStyle = isGodBolt ? '#fef08a' : '#a5f3fc';
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.lineTo(2.5, -4.2);
        ctx.lineTo(-12, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(14.5, 0);
        ctx.lineTo(3.5, -2.1);
        ctx.lineTo(-12, 0);
        ctx.lineTo(3.5, 2.1);
        ctx.closePath();
        ctx.fill();
      } else {
        // 经典流光尾迹 + 核心球
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = p.radius * 1.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.032, p.y - p.vy * 0.032);
        ctx.stroke();

        ctx.globalAlpha = 1;
        ctx.fillStyle = p.fromEnemy ? '#f0abfc' : '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawDustAndRings(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const minX = this.camX - 120;
    const maxX = this.camX + this.viewW + 120;
    const minY = this.camY - 120;
    const maxY = this.camY + this.viewH + 120;
    const isClassicVfx = getVisualProfile().vfxPack === 'classic_v1';
    for (const pt of engine.particles) {
      if (pt.shape !== 'dust' && pt.shape !== 'ring') continue;
      if (pt.x < minX || pt.x > maxX || pt.y < minY || pt.y > maxY) continue;
      const p = 1 - pt.life / pt.maxLife;
      ctx.globalAlpha = Math.max(0, 1 - p);
      if (pt.shape === 'dust') {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (1 + p * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else {
        const rr = Math.max(4, pt.size * p);
        if (isClassicVfx) {
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = 3 * (1 - p * 0.6);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, rr, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          // 路线 B：加法叠光双环能量涟漪（击杀爆裂与暴击环通透明亮）
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = 3.8 * (1 - p * 0.58);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, rr, 0, Math.PI * 2);
          ctx.stroke();
          if (rr > 10) {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5 * (1 - p * 0.62);
            ctx.globalAlpha = Math.max(0, 1 - p) * 0.85;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, rr * 0.8, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawSparks(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const minX = this.camX - 40;
    const maxX = this.camX + this.viewW + 40;
    const minY = this.camY - 40;
    const maxY = this.camY + this.viewH + 40;
    const vfxPack = getVisualProfile().vfxPack;
    for (const pt of engine.particles) {
      if (pt.shape !== 'spark' && pt.shape !== 'circle') continue;
      if (pt.x < minX || pt.x > maxX || pt.y < minY || pt.y > maxY) continue;
      const lifeRatio = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = lifeRatio;
      ctx.fillStyle = pt.color;
      if (pt.shape === 'spark' && vfxPack === 'pixelfx_dev') {
        const s = Math.max(3, Math.round(pt.size * 1.6));
        ctx.fillRect(Math.round(pt.x - s * 0.5), Math.round(pt.y - s * 0.5), s, s);
      } else if (pt.shape === 'spark' && vfxPack !== 'classic_v1') {
        // 路线 B：沿速度方向拉伸的 2K 硬边菱形碎芒（零 save/restore 开销，告别普通小圆点）
        const speed = Math.hypot(pt.vx, pt.vy);
        const dx = speed > 1 ? pt.vx / speed : 1;
        const dy = speed > 1 ? pt.vy / speed : 0;
        const len = Math.max(pt.size * 2.3, Math.min(14, speed * 0.032)) * (0.45 + lifeRatio * 0.55);
        const halfW = Math.max(1.3, pt.size * 0.55);
        const px = -dy * halfW;
        const py = dx * halfW;
        ctx.beginPath();
        ctx.moveTo(pt.x + dx * len, pt.y + dy * len);
        ctx.lineTo(pt.x + px, pt.y + py);
        ctx.lineTo(pt.x - dx * len * 0.75, pt.y - dy * len * 0.75);
        ctx.lineTo(pt.x - px, pt.y - py);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    if (engine.floatingTexts.length === 0) return;
    const minX = this.camX - 80;
    const maxX = this.camX + this.viewW + 80;
    const minY = this.camY - 60;
    const maxY = this.camY + this.viewH + 60;

    for (const ft of engine.floatingTexts) {
      if (ft.x < minX || ft.x > maxX || ft.y < minY || ft.y > maxY) continue;
      const fontSize = ft.crit ? 19 : 14;
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.globalAlpha = alpha;

      // 优先走预渲染离屏数字位图图集（零 strokeText，整数像素对齐极速贴图）
      const atlas = this.digitAtlases.get(`${fontSize}:${ft.color}`);
      if (atlas) {
        let allMatched = true;
        let totalAdv = 0;
        for (let i = 0; i < ft.text.length; i++) {
          const g = atlas.get(ft.text[i]);
          if (!g) {
            allMatched = false;
            break;
          }
          totalAdv += g.adv;
        }
        if (allMatched && totalAdv > 0) {
          let cursorX = Math.round(ft.x - totalAdv * 0.5);
          const baseY = Math.round(ft.y);
          for (let i = 0; i < ft.text.length; i++) {
            const g = atlas.get(ft.text[i])!;
            ctx.drawImage(g.canvas, Math.round(cursorX + g.adv * 0.5 - g.w * 0.5), Math.round(baseY - g.h * 0.5));
            cursorX += g.adv;
          }
          continue;
        }
      }

      // 非纯数字状态文案走 LRU 离屏位图缓存（首帧烘焙一次，后续同样零 strokeText）
      const bmp = this.getOrBakeTextBitmap(ft.text, fontSize, ft.color);
      if (bmp) {
        ctx.drawImage(bmp.canvas, Math.round(ft.x - bmp.w * 0.5), Math.round(ft.y - bmp.h * 0.5));
      } else {
        ctx.font = `800 ${fontSize}px system-ui, "Microsoft YaHei", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
      }
    }
    ctx.globalAlpha = 1;
  }
}

// ============================================================================
// 4 大英雄专属悬浮程序化绘制库（同时驱动实战舞台与大厅 60fps 实时动画卡片）
// ============================================================================

interface HeroBodyRenderOpts {
  t: number;
  moving: boolean;
  flairBright: boolean;
  aimLocalX: number;
  aimLocalY: number;
}

/** 1. 脚下英雄专属悬浮星阵（双环赛博星阵 / 烈焰狐火阵 / 六边形电磁环 / 影皇星芒阵） */
function drawHeroHoverRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  heroId: HeroId,
  skin: HeroSkinDef,
  t: number,
  dashing: boolean,
): void {
  const pal = skin.palette;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.45);
  ctx.rotate(t * (dashing ? 5.2 : 1.55));

  ctx.strokeStyle = dashing ? 'rgba(253, 224, 71, 0.9)' : pal.ringPrimary;
  ctx.lineWidth = dashing ? 2.8 : 2;

  if (heroId === 'mecha_cat') {
    // 六边形重装电磁悬浮环
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rx = Math.cos(a) * 27;
      const ry = Math.sin(a) * 27;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = pal.ringSecondary;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pal.ringSecondary;
    ctx.setLineDash(heroId === 'shadow_king' ? [10, 5] : [6, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 赤焰狐忍：4 颗环绕狐火珠；影皇灵猫：4 颗星芒；霜月剑猫：6 枚冰晶节点
    if (heroId === 'flame_fox' || heroId === 'shadow_king' || heroId === 'frost_blade') {
      const orbCount = heroId === 'frost_blade' ? 6 : 4;
      ctx.fillStyle = pal.skillSecondary;
      for (let i = 0; i < orbCount; i++) {
        const a = (i * Math.PI * 2) / orbCount;
        const ox = Math.cos(a) * 32;
        const oy = Math.sin(a) * 32;
        ctx.beginPath();
        if (heroId === 'flame_fox') {
          ctx.arc(ox, oy, 3.6, 0, Math.PI * 2);
        } else {
          ctx.moveTo(ox, oy - 4.5);
          ctx.lineTo(ox + 4, oy);
          ctx.lineTo(ox, oy + 4.5);
          ctx.lineTo(ox - 4, oy);
          ctx.closePath();
        }
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

/** 2. 英雄专属尾巴（灵动猫尾 / 蓬松白尖狐尾 / 雷霆分段机械尾 / 影皇星芒尾） */
function drawHeroTail(
  ctx: CanvasRenderingContext2D,
  bodyX: number,
  bodyY: number,
  facing: 1 | -1,
  heroId: HeroId,
  skin: HeroSkinDef,
  t: number,
  moving: boolean,
): void {
  const pal = skin.palette;
  const wag = Math.sin(t * (moving ? 14 : 5.5)) * 5.8;

  ctx.save();
  if (heroId === 'flame_fox') {
    // 蓬松大狐尾 + 亮色尾尖
    const bx = bodyX - facing * 5;
    const by = bodyY + 6;
    const tx = bodyX - facing * 28;
    const ty = bodyY - 8 + wag * 1.2;
    ctx.fillStyle = pal.tail;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bodyX - facing * 22, bodyY + 14 + wag * 0.6, tx, ty);
    ctx.quadraticCurveTo(bodyX - facing * 22, bodyY - 12 + wag * 0.9, bx, by - 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 标志性蓬松浅色狐尾尖
    ctx.fillStyle = pal.tailTip;
    ctx.beginPath();
    ctx.ellipse(tx + facing * 3.5, ty + 2, 6.2, 4.2, -facing * 0.45, 0, Math.PI * 2);
    ctx.fill();
  } else if (heroId === 'mecha_cat') {
    // 分段机甲电弧尾 + 能量球尾端
    const p1x = bodyX - facing * 14;
    const p1y = bodyY + 9 + wag * 0.5;
    const p2x = bodyX - facing * 24;
    const p2y = bodyY - 3 + wag;
    ctx.strokeStyle = pal.tail;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(bodyX - facing * 6, bodyY + 6);
    ctx.lineTo(p1x, p1y);
    ctx.lineTo(p2x, p2y);
    ctx.stroke();

    ctx.fillStyle = pal.tailTip;
    ctx.beginPath();
    ctx.arc(p2x, p2y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else if (heroId === 'cyber_rabbit') {
    // 星穹双枪兔：蓬松发光绒球能量尾
    const bob = Math.sin(t * (moving ? 14 : 6)) * 2.5;
    ctx.fillStyle = pal.tail;
    ctx.beginPath();
    ctx.arc(bodyX - facing * 13, bodyY + 6 + bob, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.tailTip;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else {
    // 星刃猫侠 / 霜月剑猫 / 影皇灵猫：流线灵动猫尾
    const tipX = bodyX - facing * 23;
    const tipY = bodyY - 4 + wag * 1.15;
    ctx.strokeStyle = pal.tail;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bodyX - facing * 6, bodyY + 6);
    ctx.quadraticCurveTo(bodyX - facing * 19, bodyY + 8 + wag, tipX, tipY);
    ctx.stroke();
    if (heroId === 'shadow_king') {
      ctx.fillStyle = pal.tailTip;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** 3. 英雄躯干、头部、双耳、护目镜与皮肤专属头饰（局部坐标系，默认朝右） */
function drawHeroBodyAndHead(
  ctx: CanvasRenderingContext2D,
  heroId: HeroId,
  skin: HeroSkinDef,
  opts: HeroBodyRenderOpts,
): void {
  const { t, moving, flairBright, aimLocalX, aimLocalY } = opts;
  const pal = skin.palette;
  const r = 18;
  const earTwitch = moving ? Math.sin(t * 16) * 1.4 : Math.sin(t * 3.5) * 0.5;

  // === 霜月剑猫专属：背后悬浮双枚冰晶莲瓣 ===
  if (heroId === 'frost_blade') {
    const floatA = Math.sin(t * 5) * 3;
    for (const sign of [-1, 1]) {
      ctx.save();
      ctx.fillStyle = pal.skillPrimary;
      ctx.globalAlpha = 0.58;
      ctx.beginPath();
      ctx.moveTo(sign * 10, -4 + floatA);
      ctx.lineTo(sign * 24, -14 - floatA);
      ctx.lineTo(sign * 20, 4 + floatA);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
  }

  // === 影皇灵猫专属：背后双翼能量飘带 ===
  if (heroId === 'shadow_king') {
    const flap = Math.sin(t * 6.5) * 4.5;
    for (const sign of [-1, 1]) {
      ctx.save();
      ctx.fillStyle = pal.skillPrimary;
      ctx.globalAlpha = 0.52;
      ctx.beginPath();
      ctx.moveTo(sign * 4, -2);
      ctx.quadraticCurveTo(sign * 22, -16 + flap, sign * 29, -4 - flap * 0.6);
      ctx.quadraticCurveTo(sign * 20, 6 + flap * 0.3, sign * 6, 7);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.skillSecondary;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
    }
  }

  // === 躯干战甲 ===
  if (heroId === 'mecha_cat') {
    // 雷霆机甲猫：重装倒梯形机甲胸甲 + 悬浮双肩甲
    ctx.fillStyle = pal.armor;
    ctx.beginPath();
    ctx.moveTo(-13, -3);
    ctx.lineTo(13, -3);
    ctx.lineTo(10, 14);
    ctx.lineTo(-10, 14);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.armorStroke;
    ctx.lineWidth = 1.7;
    ctx.stroke();

    // 两侧独立悬浮肩甲（微幅浮动）
    const pBob = Math.sin(t * 7) * 1.6;
    for (const sign of [-1, 1]) {
      ctx.fillStyle = pal.head;
      ctx.beginPath();
      ctx.roundRect(sign * 13 - 4.5, -5 + pBob, 9, 8, 2.5);
      ctx.fill();
      ctx.strokeStyle = pal.armorStroke;
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    // 圆形能量反应堆胸核
    ctx.fillStyle = pal.chestCore;
    ctx.beginPath();
    ctx.arc(0, 5.5, 4.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else {
    // 经典精致战甲（星刃猫侠 / 赤焰狐忍 / 影皇灵猫）
    ctx.fillStyle = pal.armor;
    ctx.beginPath();
    ctx.roundRect(-r * 0.62, -2, r * 1.24, r * 0.9, 6);
    ctx.fill();
    ctx.strokeStyle = pal.armorStroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (heroId === 'flame_fox') {
      // 狐忍交叉忍服领带
      ctx.strokeStyle = pal.chestCore;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(4, 12);
      ctx.moveTo(7, 0);
      ctx.lineTo(-4, 12);
      ctx.stroke();
    } else if (heroId === 'shadow_king') {
      // 影皇星芒胸徽
      ctx.fillStyle = pal.chestCore;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(2.4, 4.4);
      ctx.lineTo(6.8, 5.6);
      ctx.lineTo(2.4, 6.8);
      ctx.lineTo(0, 11.2);
      ctx.lineTo(-2.4, 6.8);
      ctx.lineTo(-6.8, 5.6);
      ctx.lineTo(-2.4, 4.4);
      ctx.closePath();
      ctx.fill();
    } else {
      // 第一版星刃猫侠标志性菱形胸核
      ctx.fillStyle = pal.chestCore;
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.lineTo(4.4, 5.6);
      ctx.lineTo(0, 10.2);
      ctx.lineTo(-4.4, 5.6);
      ctx.closePath();
      ctx.fill();
    }
  }

  // === 头部基础造型 ===
  ctx.fillStyle = pal.head;
  ctx.beginPath();
  if (heroId === 'mecha_cat') {
    // 机甲猫：微棱角战术头盔
    ctx.roundRect(-13.5, -21.5, 27, 22, 8);
  } else {
    ctx.arc(0, -r * 0.5, r * 0.72, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.7;
  ctx.stroke();

  // === 额头专属纹章 ===
  ctx.strokeStyle = pal.foreheadMark;
  ctx.fillStyle = pal.foreheadMark;
  ctx.lineWidth = 1.3;
  if (heroId === 'flame_fox') {
    // 狐火三叉额印
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.15);
    ctx.lineTo(2.6, -r * 0.85);
    ctx.lineTo(0, -r * 0.74);
    ctx.lineTo(-2.6, -r * 0.85);
    ctx.closePath();
    ctx.fill();
  } else if (heroId === 'shadow_king') {
    // 影皇菱星印
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.16);
    ctx.lineTo(2.4, -r * 0.94);
    ctx.lineTo(0, -r * 0.74);
    ctx.lineTo(-2.4, -r * 0.94);
    ctx.closePath();
    ctx.fill();
  } else {
    // 星刃猫侠 / 机甲猫赛博电路微纹
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.14);
    ctx.lineTo(0, -r * 0.8);
    ctx.stroke();
  }

  // === 双耳轮廓（按角色区分：猫耳 / 修长狐耳 / 机甲天线耳） ===
  for (const sign of [-1, 1]) {
    ctx.fillStyle = pal.head;
    ctx.beginPath();
    if (heroId === 'flame_fox') {
      // 修长外展狐狸尖耳
      ctx.moveTo(sign * r * 0.16, -r * 1.06);
      ctx.lineTo(sign * r * 0.98, -r * 1.88 + earTwitch);
      ctx.lineTo(sign * r * 0.82, -r * 0.78);
    } else if (heroId === 'cyber_rabbit') {
      // 星穹双枪兔：修长灵动赛博兔耳（右耳轻微俏皮折角）
      const tilt = sign > 0 ? 4 : -2;
      ctx.moveTo(sign * r * 0.16, -r * 1.05);
      ctx.lineTo(sign * r * 0.42 + tilt, -r * 2.25 + earTwitch);
      ctx.lineTo(sign * r * 0.78 + tilt * 0.6, -r * 2.02 + earTwitch);
      ctx.lineTo(sign * r * 0.64, -r * 0.92);
    } else if (heroId === 'mecha_cat') {
      // 棱角机甲猫耳 + 天线切角
      ctx.moveTo(sign * r * 0.22, -r * 1.12);
      ctx.lineTo(sign * r * 0.68, -r * 1.74 + earTwitch * 0.6);
      ctx.lineTo(sign * r * 0.86, -r * 1.48);
      ctx.lineTo(sign * r * 0.76, -r * 0.86);
    } else {
      // 经典第一版尖猫耳
      ctx.moveTo(sign * r * 0.2, -r * 1.06);
      ctx.lineTo(sign * r * 0.76, -r * 1.66 + earTwitch);
      ctx.lineTo(sign * r * 0.78, -r * 0.78);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 内耳亮色
    ctx.fillStyle = pal.earInner;
    ctx.beginPath();
    if (heroId === 'flame_fox') {
      ctx.moveTo(sign * r * 0.32, -r * 1.04);
      ctx.lineTo(sign * r * 0.82, -r * 1.62 + earTwitch);
      ctx.lineTo(sign * r * 0.68, -r * 0.9);
    } else {
      ctx.moveTo(sign * r * 0.34, -r * 1.03);
      ctx.lineTo(sign * r * 0.66, -r * 1.42 + earTwitch);
      ctx.lineTo(sign * r * 0.66, -r * 0.88);
    }
    ctx.closePath();
    ctx.fill();
  }

  // === 护目镜 / 灵眸（保留第一版标志性渐变发光护目镜质感，并按角色微调造型） ===
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-r * 0.54 + aimLocalX * 0.5, -r * 0.76 + aimLocalY * 0.4, r * 1.24, r * 0.44, 4);
  ctx.fill();

  const visorGrad = ctx.createLinearGradient(-r * 0.5, 0, r * 0.65, 0);
  if (flairBright) {
    visorGrad.addColorStop(0, pal.visorStart);
    visorGrad.addColorStop(0.5, '#ffffff');
    visorGrad.addColorStop(1, pal.visorEnd);
  } else {
    visorGrad.addColorStop(0, pal.visorStart);
    visorGrad.addColorStop(0.5, pal.visorMid);
    visorGrad.addColorStop(1, pal.visorEnd);
  }
  ctx.fillStyle = visorGrad;

  if (heroId === 'flame_fox') {
    // 狐忍锐利上挑眼眸光带
    ctx.beginPath();
    ctx.moveTo(-r * 0.42 + aimLocalX * 0.5, -r * 0.64 + aimLocalY * 0.4);
    ctx.lineTo(r * 0.62 + aimLocalX * 0.5, -r * 0.72 + aimLocalY * 0.4);
    ctx.lineTo(r * 0.5 + aimLocalX * 0.5, -r * 0.4 + aimLocalY * 0.4);
    ctx.lineTo(-r * 0.36 + aimLocalX * 0.5, -r * 0.42 + aimLocalY * 0.4);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.roundRect(-r * 0.44 + aimLocalX * 0.5, -r * 0.68 + aimLocalY * 0.4, r * 1.05, r * 0.28, 3);
    ctx.fill();
  }

  // 标志性白色斜反光条
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath();
  ctx.moveTo(1.5 + aimLocalX * 0.6, -r * 0.67 + aimLocalY * 0.4);
  ctx.lineTo(6 + aimLocalX * 0.6, -r * 0.67 + aimLocalY * 0.4);
  ctx.lineTo(2.5 + aimLocalX * 0.6, -r * 0.41 + aimLocalY * 0.4);
  ctx.lineTo(-2 + aimLocalX * 0.6, -r * 0.41 + aimLocalY * 0.4);
  ctx.closePath();
  ctx.fill();

  // 围巾领结
  ctx.fillStyle = pal.scarfCollar;
  ctx.beginPath();
  ctx.roundRect(-r * 0.62, -r * 0.1, r * 1.24, r * 0.26, 4);
  ctx.fill();

  // === 皮肤专属头饰配件（纯代码高颜值辨识点） ===
  drawSkinAccessory(ctx, skin.accessory, pal.skillPrimary, pal.skillSecondary, t);
}

/** 4. 皮肤专属悬浮头饰配件 */
function drawSkinAccessory(
  ctx: CanvasRenderingContext2D,
  accessory: SkinAccessory,
  primary: string,
  secondary: string,
  t: number,
): void {
  if (accessory === 'none') return;
  const floatY = Math.sin(t * 5) * 1.5;
  ctx.save();
  if (accessory === 'gold_crown') {
    // 悬浮星皇金冠
    ctx.translate(0, -29 + floatY);
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-7.5, 4);
    ctx.lineTo(-9, -4);
    ctx.lineTo(-3.5, 0);
    ctx.lineTo(0, -6.5);
    ctx.lineTo(3.5, 0);
    ctx.lineTo(9, -4);
    ctx.lineTo(7.5, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.arc(0, 1, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (accessory === 'sakura_ribbon') {
    // 耳畔绯樱蝴蝶结
    ctx.translate(-9, -22);
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.ellipse(-4, -1, 4.5, 2.8, -0.4, 0, Math.PI * 2);
    ctx.ellipse(3.5, 1, 4.5, 2.8, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (accessory === 'snow_crystal') {
    // 悬浮冰晶六芒星
    ctx.translate(0, -31 + floatY);
    ctx.rotate(t * 1.4);
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(-Math.cos(a) * 6, -Math.sin(a) * 6);
      ctx.lineTo(Math.cos(a) * 6, Math.sin(a) * 6);
      ctx.stroke();
    }
  } else if (accessory === 'shrine_bell') {
    // 神乐金铃 + 红穗
    ctx.translate(0, -29 + floatY);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9f1239';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(4, 0);
    ctx.stroke();
  } else if (accessory === 'volt_horns') {
    // 雷帝能量双角
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (const sign of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sign * 5, -22);
      ctx.lineTo(sign * 10, -29 + floatY * 0.5);
      ctx.lineTo(sign * 7, -34 + floatY * 0.5);
      ctx.stroke();
    }
  } else if (accessory === 'astral_halo') {
    // 星穹圣辉光环
    ctx.translate(0, -31 + floatY);
    ctx.scale(1, 0.36);
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.stroke();
  } else if (accessory === 'crimson_moon') {
    // 绯红新月悬饰
    ctx.translate(0, -31 + floatY);
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(0, 0, 6.2, 0.3, Math.PI * 1.9);
    ctx.arc(2.5, -1, 4.8, Math.PI * 1.85, 0.35, true);
    ctx.closePath();
    ctx.fill();
  } else if (accessory === 'frost_lotus') {
    // 霜月冰莲额冠
    ctx.translate(0, -29 + floatY);
    ctx.fillStyle = primary;
    for (const ang of [-0.5, 0, 0.5]) {
      ctx.save();
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, -3, 2.6, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (accessory === 'cyber_visor_ear') {
    // 赛博兔耳发光环套
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(6, -28);
    ctx.lineTo(13, -26);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 供大厅英雄卡与皮肤卡调用的 60fps 独立实时动画头像/全身预览渲染器
 */
export function renderHeroPortrait(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  heroId: HeroId,
  skinId: string,
  t: number,
  scale = 1.25,
): void {
  const skin = resolveHeroSkin(heroId, skinId);
  const pal = skin.palette;

  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height * 0.58);
  ctx.scale(scale, scale);

  // 柔和背景氛围光晕
  const glow = ctx.createRadialGradient(0, -4, 2, 0, -4, 34);
  glow.addColorStop(0, pal.glowInner);
  glow.addColorStop(0.65, pal.glowOuter);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -4, 34, 0, Math.PI * 2);
  ctx.fill();

  // 脚下悬浮星阵
  drawHeroHoverRing(ctx, 0, 14, heroId, skin, t, false);

  const bob = Math.sin(t * 4.4) * 2.1;

  // 静态预览披风波浪
  const wave = Math.sin(t * 6.2) * 3.5;
  ctx.fillStyle = pal.cape;
  ctx.beginPath();
  ctx.moveTo(-4, bob);
  ctx.quadraticCurveTo(-24, bob - 3 + wave, -30, bob + 5 + wave * 1.1);
  ctx.quadraticCurveTo(-20, bob + 12 + wave * 0.5, -2, bob + 10);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = pal.capeStroke;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // 尾巴
  drawHeroTail(ctx, 0, bob, 1, heroId, skin, t, true);

  // 躯干头部 + 皮肤头饰
  ctx.save();
  ctx.translate(0, bob);
  drawHeroBodyAndHead(ctx, heroId, skin, {
    t,
    moving: true,
    flairBright: false,
    aimLocalX: 1.5,
    aimLocalY: 0,
  });
  ctx.restore();

  ctx.restore();
}

/**
 * 12 把武器的共享几何绘制内核（同时驱动局内手持与黑市/武器槽实绘缩略图）
 */
function drawWeaponGeometry(
  ctx: CanvasRenderingContext2D,
  defId: string,
  tierColor: string,
  color: string,
  accentColor: string,
  visualLength: number,
  isStrike: boolean,
): void {
  if (defId === 'katana') {
    ctx.fillStyle = tierColor;
    ctx.fillRect(4, -7, 3.5, 14);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(7, -3);
    ctx.quadraticCurveTo(26, -4.5, visualLength + 6, -1);
    ctx.lineTo(visualLength, 3);
    ctx.lineTo(7, 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else if (defId === 'spear') {
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(visualLength - 14, 0);
    ctx.stroke();
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(visualLength - 15, 3, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(visualLength + 8, 0);
    ctx.lineTo(visualLength - 14, -6);
    ctx.lineTo(visualLength - 10, 0);
    ctx.lineTo(visualLength - 14, 6);
    ctx.closePath();
    ctx.fill();
    if (isStrike) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(visualLength + 8, 0);
      ctx.lineTo(visualLength + 34, 0);
      ctx.stroke();
    }
  } else if (defId === 'dagger') {
    ctx.fillStyle = tierColor;
    ctx.fillRect(3, -5, 3, 10);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(6, -3);
    ctx.lineTo(visualLength + 4, 0);
    ctx.lineTo(6, 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else if (defId === 'scythe') {
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(visualLength - 6, 0);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(visualLength - 10, -2);
    ctx.quadraticCurveTo(visualLength + 12, -2, visualLength + 4, 22);
    ctx.quadraticCurveTo(visualLength - 2, 8, visualLength - 14, 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.3;
    ctx.stroke();
  } else if (defId === 'arc_coil') {
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(visualLength - 6, 0);
    ctx.stroke();
    ctx.strokeStyle = tierColor;
    ctx.lineWidth = 2;
    for (const rx of [12, 20, 28]) {
      ctx.beginPath();
      ctx.moveTo(rx, -6.5);
      ctx.lineTo(rx, 6.5);
      ctx.stroke();
    }
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(visualLength - 2, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (defId === 'crossbow') {
    ctx.fillStyle = '#475569';
    ctx.fillRect(-4, -3, 22, 6);
    ctx.strokeStyle = tierColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(12, -13);
    ctx.quadraticCurveTo(22, 0, 12, 13);
    ctx.stroke();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(26, 0);
    ctx.stroke();
  } else if (defId === 'shotgun') {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-6, -5.5, 30, 11, 3);
    ctx.fill();
    ctx.strokeStyle = tierColor;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(14, -4, 10, 3);
    ctx.fillRect(14, 1, 10, 3);
  } else if (defId === 'smg') {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-5, -4, 24, 8, 2);
    ctx.fill();
    ctx.strokeStyle = tierColor;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#475569';
    ctx.fillRect(4, 3, 5, 8);
    ctx.fillStyle = color;
    ctx.fillRect(2, -3.5, 19, 2.2);
  } else if (defId === 'thunder_bomb') {
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(14, 0, 9.5, -Math.PI * 0.7, Math.PI * 0.7);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(14, 0, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else if (defId === 'chakram') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(14, 0, 9.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(14, 0, 6.2, 0, Math.PI * 2);
    ctx.stroke();
  } else if (defId === 'laser_prism') {
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-4, -5);
    ctx.lineTo(28, -4);
    ctx.moveTo(-4, 5);
    ctx.lineTo(28, 4);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(28, 0);
    ctx.lineTo(18, -4.5);
    ctx.lineTo(10, 0);
    ctx.lineTo(18, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(22, 0);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(31, 0);
    ctx.lineTo(24, -6);
    ctx.lineTo(18, 0);
    ctx.lineTo(24, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

/**
 * 供黑市商品卡与 6 槽武器栏调用的武器高清实绘缩略图
 */
export function renderWeaponThumb(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  defId: string,
  tier: WeaponTier,
): void {
  const def = WEAPONS[defId];
  if (!def) return;
  const tierColor = TIER_META[tier].color;

  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);

  // 柔和稀有度放射光底
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, Math.min(width, height) * 0.56);
  glow.addColorStop(0, `${def.color}44`);
  glow.addColorStop(0.65, `${tierColor}18`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, Math.min(width, height) * 0.56, 0, Math.PI * 2);
  ctx.fill();

  // 按当前 weaponPack 决定绘制高清赛博武器 PNG 还是初版矢量几何
  const useHdThumb = getVisualProfile().weaponPack === 'route_b_hd';
  if (!useHdThumb || !drawHdWeaponInThumb(ctx, defId, width, height)) {
    if (useHdThumb) {
      onHdWeaponSpriteReady(defId, () => {
        renderWeaponThumb(ctx, width, height, defId, tier);
      });
    }
    // 斜 32° 展陈角度，按武器长度自动居中缩放（初版或加载中回退）
    const scale = Math.min(width / (def.visualLength + 30), height / 38) * 0.96;
    ctx.rotate(-0.56);
    ctx.scale(scale, scale);
    ctx.translate(-def.visualLength * 0.42, defId === 'scythe' ? -4 : 0);

    drawWeaponGeometry(ctx, defId, tierColor, def.color, def.accentColor, def.visualLength, false);
  }
  ctx.restore();
}
