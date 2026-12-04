/**
 * 路线 B：全 12 把赛博武侠武器高清 PNG 贴图管理器
 * - 零像素锯齿透明贴图（420px / 2× 超采样抗锯齿），全套 12 把仅 ~393 KB
 * - 按精确握柄锚点 (pivotU, pivotV) 挂载到猫爪骨骼，同步覆盖局内挥砍/后坐力、6 槽武器栏、商店、图鉴与详情大预览
 * - Node / Vitest 无 DOM 环境下安全回退为矢量几何
 */

import { WeaponTier } from '@core/types';
import {
  drawWeaponFxBack,
  drawWeaponFxFront,
  getWeaponSelfSpinAngle,
  getWeaponTierScale,
  WeaponFxRenderParams,
} from './weaponFx';

export interface HdWeaponSpriteSpec {
  readonly url: string;
  /** 贴图原始宽高比（w / h），用于保持精确比例 */
  readonly aspect: number;
  /** 局内手持时贴图总宽度（逻辑像素） */
  readonly combatWidth: number;
  /** 握柄在贴图中的归一化锚点（0..1），对齐猫爪中心 (0, 0) */
  readonly pivotU: number;
  readonly pivotV: number;
  /** 缩略图展陈角度（弧度）与缩放微调 */
  readonly thumbAngle: number;
  readonly thumbScale: number;
  /** 突刺类武器在 strike 瞬间是否触发 2K 硬边破风枪尖锥光 */
  readonly thrustFlareColor?: string;
}

export const HD_WEAPON_SPRITE_SPECS: Record<string, HdWeaponSpriteSpec> = {
  katana: {
    url: './weapons/katana.png',
    aspect: 420 / 63,
    combatWidth: 68,
    pivotU: 0.17,
    pivotV: 0.50,
    thumbAngle: -0.34,
    thumbScale: 1.06,
  },
  spear: {
    url: './weapons/spear.png',
    aspect: 420 / 100,
    combatWidth: 82,
    pivotU: 0.30,
    pivotV: 0.48,
    thumbAngle: -0.32,
    thumbScale: 1.06,
    thrustFlareColor: '#fbbf24',
  },
  dagger: {
    url: './weapons/dagger.png',
    aspect: 380 / 76,
    combatWidth: 50,
    pivotU: 0.23,
    pivotV: 0.50,
    thumbAngle: -0.38,
    thumbScale: 1.05,
  },
  scythe: {
    url: './weapons/scythe.png',
    aspect: 420 / 180,
    combatWidth: 74,
    pivotU: 0.30,
    pivotV: 0.38,
    thumbAngle: -0.26,
    thumbScale: 1.04,
  },
  arc_coil: {
    url: './weapons/arc_coil.png',
    aspect: 410 / 118,
    combatWidth: 68,
    pivotU: 0.18,
    pivotV: 0.50,
    thumbAngle: -0.32,
    thumbScale: 1.06,
    thrustFlareColor: '#38bdf8',
  },
  crossbow: {
    url: './weapons/crossbow.png',
    aspect: 380 / 192,
    combatWidth: 50,
    pivotU: 0.28,
    pivotV: 0.50,
    thumbAngle: -0.26,
    thumbScale: 1.05,
  },
  shotgun: {
    url: './weapons/shotgun.png',
    aspect: 400 / 108,
    combatWidth: 54,
    pivotU: 0.28,
    pivotV: 0.56,
    thumbAngle: -0.28,
    thumbScale: 1.06,
  },
  smg: {
    url: './weapons/smg.png',
    aspect: 380 / 147,
    combatWidth: 48,
    pivotU: 0.30,
    pivotV: 0.54,
    thumbAngle: -0.28,
    thumbScale: 1.05,
  },
  thunder_bomb: {
    url: './weapons/thunder_bomb.png',
    aspect: 300 / 205,
    combatWidth: 42,
    pivotU: 0.22,
    pivotV: 0.50,
    thumbAngle: -0.20,
    thumbScale: 1.02,
  },
  wand: {
    url: './weapons/wand.png',
    aspect: 410 / 100,
    combatWidth: 60,
    pivotU: 0.24,
    pivotV: 0.50,
    thumbAngle: -0.32,
    thumbScale: 1.06,
  },
  chakram: {
    url: './weapons/chakram.png',
    aspect: 280 / 252,
    combatWidth: 34,
    pivotU: 0.16,
    pivotV: 0.50,
    thumbAngle: 0,
    thumbScale: 0.96,
  },
  laser_prism: {
    url: './weapons/laser_prism.png',
    aspect: 410 / 117,
    combatWidth: 56,
    pivotU: 0.15,
    pivotV: 0.50,
    thumbAngle: -0.26,
    thumbScale: 1.06,
  },
};

interface LoadedSpriteEntry {
  img: HTMLImageElement;
  loaded: boolean;
  failed: boolean;
  listeners: Array<() => void>;
}

const spriteCache = new Map<string, LoadedSpriteEntry>();

function ensureSpriteEntry(defId: string): LoadedSpriteEntry | null {
  const spec = HD_WEAPON_SPRITE_SPECS[defId];
  if (!spec || typeof Image === 'undefined') return null;

  const existing = spriteCache.get(defId);
  if (existing) return existing;

  const img = new Image();
  const entry: LoadedSpriteEntry = {
    img,
    loaded: false,
    failed: false,
    listeners: [],
  };
  img.onload = () => {
    entry.loaded = true;
    const cbs = entry.listeners.splice(0, entry.listeners.length);
    for (const cb of cbs) cb();
  };
  img.onerror = () => {
    entry.failed = true;
    entry.listeners.length = 0;
  };
  img.src = spec.url;
  spriteCache.set(defId, entry);
  return entry;
}

/** 预热全部 12 把高清赛博武器贴图（仅在浏览器端执行） */
export function preloadHdWeaponSprites(): void {
  if (typeof Image === 'undefined') return;
  for (const defId of Object.keys(HD_WEAPON_SPRITE_SPECS)) {
    ensureSpriteEntry(defId);
  }
}

/** 供一次性缩略图画布注册解码完成后的自动重绘回调 */
export function onHdWeaponSpriteReady(defId: string, onReady: () => void): void {
  const entry = ensureSpriteEntry(defId);
  if (!entry || entry.loaded || entry.failed) return;
  if (entry.listeners.length < 96) {
    entry.listeners.push(onReady);
  }
}

export interface HdWeaponLiveFxContext {
  tier: WeaponTier;
  overclockLevel: number;
  timeSec: number;
  seed: number;
  enableFx: boolean;
}

/**
 * 绘制局内手持高清武器 PNG（以握柄锚点为原点，+X 水平朝前，支持动静分离实时附魔与 T1~T4 神阶觉醒）
 * @returns 是否成功绘制高清贴图（返回 false 时由调用方回退到矢量几何）
 */
export function drawHdWeaponInHand(
  ctx: CanvasRenderingContext2D,
  defId: string,
  tierColor: string,
  isStrike: boolean,
  fxCtx?: HdWeaponLiveFxContext,
): boolean {
  const spec = HD_WEAPON_SPRITE_SPECS[defId];
  if (!spec) return false;
  const entry = ensureSpriteEntry(defId);
  if (!entry || !entry.loaded || entry.img.naturalWidth <= 0) return false;

  // 阶数体量威压放大（T1/T2=1.00×，T3=1.04×，T4 神阶=1.14×，神阶超限=1.18×）
  const tierScale =
    fxCtx && fxCtx.enableFx ? getWeaponTierScale(fxCtx.tier, fxCtx.overclockLevel) : 1.0;
  const dw = spec.combatWidth * tierScale;
  const dh = dw / spec.aspect;
  const dx = -dw * spec.pivotU;
  const dy = -dh * spec.pivotV;

  const fxParams: WeaponFxRenderParams | null =
    fxCtx && fxCtx.enableFx
      ? {
          defId,
          tier: fxCtx.tier,
          bonusTier: fxCtx.overclockLevel,
          tierColor,
          dx,
          dy,
          dw,
          dh,
          timeSec: fxCtx.timeSec,
          seed: fxCtx.seed,
          isStrike,
        }
      : null;

  ctx.save();
  // 1. 后景动态附魔层（T4 神阶外辉光晕 + 3D 环绕星珠背面弧段）
  if (fxParams) {
    drawWeaponFxBack(ctx, fxParams);
  }

  // 2. 武器静态高光底图（星环飞刃等支持自转积木的武器绕中心平滑旋转）
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) {
    ctx.imageSmoothingQuality = 'high';
  }
  const spinAngle = fxParams
    ? getWeaponSelfSpinAngle(defId, fxParams.tier, fxParams.timeSec, fxParams.seed, isStrike)
    : 0;
  if (spinAngle !== 0) {
    const cx = dx + dw * 0.5;
    const cy = dy + dh * 0.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(spinAngle);
    ctx.drawImage(entry.img, -dw * 0.5, -dh * 0.5, dw, dh);
    ctx.restore();
  } else {
    ctx.drawImage(entry.img, dx, dy, dw, dh);
  }

  // 高阶品级护手/核心能量点缀（T1~T4 阶数一眼可辨）
  ctx.fillStyle = tierColor;
  ctx.globalAlpha = isStrike ? 0.95 : 0.72;
  ctx.beginPath();
  ctx.arc(dw * (0.34 - spec.pivotU), 0, isStrike ? 3.2 : 2.2, 0, Math.PI * 2);
  ctx.fill();

  // 3. 前景动态附魔层（14Hz 实时跳跃电弧、双轨充能流、流光扫芒、能量芯呼吸、3D 星珠正面弧段）
  if (fxParams) {
    drawWeaponFxFront(ctx, fxParams);
  }

  // 突刺类武器（雷霆长枪 / 磁暴电弧圈）在突刺爆发帧追加 2K 硬边破风枪尖锥光与音爆环
  if (isStrike && spec.thrustFlareColor) {
    const tipX = dw * (1 - spec.pivotU) + 2;
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = spec.thrustFlareColor;
    ctx.beginPath();
    ctx.moveTo(tipX + 34, 0);
    ctx.lineTo(tipX - 8, -11);
    ctx.lineTo(tipX - 2, 0);
    ctx.lineTo(tipX - 8, 11);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(tipX + 28, 0);
    ctx.lineTo(tipX - 2, -4.5);
    ctx.lineTo(tipX + 2, 0);
    ctx.lineTo(tipX - 2, 4.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(tipX + 2, 0, 4.5, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
  return true;
}

/**
 * 绘制黑市 / 图鉴 / 详情弹窗中的高清武器缩略图（居中自适应缩放）
 */
export function drawHdWeaponInThumb(
  ctx: CanvasRenderingContext2D,
  defId: string,
  boxW: number,
  boxH: number,
): boolean {
  const spec = HD_WEAPON_SPRITE_SPECS[defId];
  if (!spec) return false;
  const entry = ensureSpriteEntry(defId);
  if (!entry || !entry.loaded || entry.img.naturalWidth <= 0) return false;

  const nw = entry.img.naturalWidth;
  const nh = entry.img.naturalHeight;
  const scale = Math.min((boxW * 0.92) / nw, (boxH * 0.84) / nh) * spec.thumbScale;
  const dw = nw * scale;
  const dh = nh * scale;

  ctx.save();
  if (spec.thumbAngle !== 0) {
    ctx.rotate(spec.thumbAngle);
  }
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) {
    ctx.imageSmoothingQuality = 'high';
  }
  ctx.drawImage(entry.img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
  return true;
}
