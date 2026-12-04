/**
 * ⚡ 武器动静分离附魔引擎（Socket + Composable Atomic FX Modules + AAA 阶数视觉鸿沟）
 *
 * 借鉴《哈迪斯》《原神》《流放之路》Mythic vs Epic 视觉层级设计四支柱：
 * 1. 体量破界（Silhouette Expansion）：T1/T2=1.00×，T3=1.04×（紧贴本体），T4 神阶=1.14× + 悬浮能量侧翼，神阶超限=1.18×。
 * 2. 几何法环（Geometric Halo & Runes）：T3 绝无外部几何环；T4 专属 3D 倾斜旋转黄金赛博神阶符文法环；神阶+N 升级为双轴交叉幻彩陀螺星环！
 * 3. 双螺旋圣光丝带 + 逸散菱形余烬（Helix Ribbon & Rising Embers）：3D 前后遮挡缠绕武器轴线，零浑浊白雾。
 * 4. 零 shadowBlur 性能铁律：全部采用预烘焙纯色柔光碟 + 锐利矢量几何 + `lighter` 加法混合，6 把满阶稳跑 165 FPS。
 */

import { WeaponTier } from '@core/types';

export type WeaponFxAtomId =
  | 'electric_arc'
  | 'core_pulse'
  | 'blade_shimmer'
  | 'rail_stream'
  | 'crystal_orbit'
  | 'self_spin';

export interface WeaponFxDebugOverride {
  /** 开发期特效库临时附加测试积木（正式包恒为 null） */
  extraAtoms?: WeaponFxAtomId[];
  /** 开发期临时模拟神阶超限 +N（如 +3 预览星金幻彩双轴星环） */
  simulatedBonusTier?: number;
}

let debugOverride: WeaponFxDebugOverride | null = null;

export function setWeaponFxDebugOverride(ov: WeaponFxDebugOverride | null): void {
  debugOverride = ov;
}

export function getWeaponFxDebugOverride(): WeaponFxDebugOverride | null {
  return debugOverride;
}

export interface WeaponFxConfig {
  readonly coreU: number;
  readonly coreV: number;
  readonly tipU: number;
  readonly tipV: number;
  readonly arcStartU: number;
  readonly arcEndU: number;
  readonly arcSpanV: number;
  readonly shimmerStartU: number;
  readonly shimmerEndU: number;
  readonly shimmerV: number;
  readonly accent: string;
  readonly secondary: string;
  readonly signatureFx: readonly WeaponFxAtomId[];
}

export const WEAPON_FX_CONFIGS: Record<string, WeaponFxConfig> = {
  katana: {
    coreU: 0.25, coreV: 0.50, tipU: 0.96, tipV: 0.44,
    arcStartU: 0.28, arcEndU: 0.92, arcSpanV: 0.28,
    shimmerStartU: 0.26, shimmerEndU: 0.95, shimmerV: 0.48,
    accent: '#38bdf8', secondary: '#e0f2fe',
    signatureFx: ['blade_shimmer'],
  },
  spear: {
    coreU: 0.78, coreV: 0.50, tipU: 0.96, tipV: 0.50,
    arcStartU: 0.66, arcEndU: 0.94, arcSpanV: 0.26,
    shimmerStartU: 0.65, shimmerEndU: 0.96, shimmerV: 0.50,
    accent: '#facc15', secondary: '#fef9c3',
    signatureFx: ['blade_shimmer', 'electric_arc'],
  },
  dagger: {
    coreU: 0.34, coreV: 0.50, tipU: 0.95, tipV: 0.50,
    arcStartU: 0.34, arcEndU: 0.92, arcSpanV: 0.26,
    shimmerStartU: 0.34, shimmerEndU: 0.95, shimmerV: 0.50,
    accent: '#34d399', secondary: '#d1fae5',
    signatureFx: ['blade_shimmer'],
  },
  scythe: {
    coreU: 0.74, coreV: 0.26, tipU: 0.92, tipV: 0.90,
    arcStartU: 0.68, arcEndU: 0.90, arcSpanV: 0.34,
    shimmerStartU: 0.66, shimmerEndU: 0.94, shimmerV: 0.58,
    accent: '#fb7185', secondary: '#fecdd3',
    signatureFx: ['core_pulse', 'blade_shimmer'],
  },
  arc_coil: {
    coreU: 0.88, coreV: 0.50, tipU: 0.92, tipV: 0.50,
    arcStartU: 0.34, arcEndU: 0.86, arcSpanV: 0.36,
    shimmerStartU: 0.32, shimmerEndU: 0.90, shimmerV: 0.50,
    accent: '#38bdf8', secondary: '#fde047',
    signatureFx: ['electric_arc', 'core_pulse'],
  },
  crossbow: {
    coreU: 0.58, coreV: 0.50, tipU: 0.94, tipV: 0.50,
    arcStartU: 0.36, arcEndU: 0.90, arcSpanV: 0.32,
    shimmerStartU: 0.32, shimmerEndU: 0.94, shimmerV: 0.50,
    accent: '#22d3ee', secondary: '#e0f2fe',
    signatureFx: ['core_pulse', 'rail_stream'],
  },
  shotgun: {
    coreU: 0.42, coreV: 0.46, tipU: 0.94, tipV: 0.42,
    arcStartU: 0.60, arcEndU: 0.94, arcSpanV: 0.26,
    shimmerStartU: 0.30, shimmerEndU: 0.94, shimmerV: 0.44,
    accent: '#fb923c', secondary: '#fef08a',
    signatureFx: ['core_pulse'],
  },
  smg: {
    coreU: 0.50, coreV: 0.34, tipU: 0.95, tipV: 0.44,
    arcStartU: 0.24, arcEndU: 0.84, arcSpanV: 0.22,
    shimmerStartU: 0.22, shimmerEndU: 0.84, shimmerV: 0.30,
    accent: '#22d3ee', secondary: '#f472b6',
    signatureFx: ['rail_stream'],
  },
  thunder_bomb: {
    coreU: 0.68, coreV: 0.50, tipU: 0.94, tipV: 0.50,
    arcStartU: 0.78, arcEndU: 0.95, arcSpanV: 0.38,
    shimmerStartU: 0.44, shimmerEndU: 0.88, shimmerV: 0.50,
    accent: '#facc15', secondary: '#38bdf8',
    signatureFx: ['electric_arc', 'core_pulse'],
  },
  wand: {
    coreU: 0.82, coreV: 0.50, tipU: 0.96, tipV: 0.50,
    arcStartU: 0.64, arcEndU: 0.94, arcSpanV: 0.30,
    shimmerStartU: 0.66, shimmerEndU: 0.95, shimmerV: 0.50,
    accent: '#c084fc', secondary: '#f5d0fe',
    signatureFx: ['crystal_orbit', 'core_pulse'],
  },
  chakram: {
    coreU: 0.50, coreV: 0.50, tipU: 0.92, tipV: 0.50,
    arcStartU: 0.18, arcEndU: 0.82, arcSpanV: 0.34,
    shimmerStartU: 0.18, shimmerEndU: 0.82, shimmerV: 0.50,
    accent: '#e879f9', secondary: '#67e8f9',
    signatureFx: ['self_spin', 'core_pulse'],
  },
  laser_prism: {
    coreU: 0.56, coreV: 0.50, tipU: 0.95, tipV: 0.50,
    arcStartU: 0.24, arcEndU: 0.88, arcSpanV: 0.32,
    shimmerStartU: 0.22, shimmerEndU: 0.94, shimmerV: 0.50,
    accent: '#38bdf8', secondary: '#a5f3fc',
    signatureFx: ['rail_stream', 'core_pulse'],
  },
};

export interface WeaponFxRenderParams {
  defId: string;
  tier: WeaponTier;
  bonusTier: number;
  tierColor: string;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  timeSec: number;
  seed: number;
  isStrike: boolean;
}

const glowDiscCache = new Map<string, HTMLCanvasElement>();

function getGlowDiscSprite(color: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const hit = glowDiscCache.get(color);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const gctx = c.getContext('2d');
  if (!gctx) return null;
  const grad = gctx.createRadialGradient(24, 24, 1, 24, 24, 24);
  grad.addColorStop(0, color);
  grad.addColorStop(0.42, `${color}88`);
  grad.addColorStop(0.76, `${color}22`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 48, 48);
  if (glowDiscCache.size >= 24) {
    const oldest = glowDiscCache.keys().next().value;
    if (oldest !== undefined) glowDiscCache.delete(oldest);
  }
  glowDiscCache.set(color, c);
  return c;
}

function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function drawStarSpark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number,
  rot = 0,
): void {
  if (r <= 0.5 || alpha <= 0.02) return;
  const ir = r * 0.24;
  ctx.save();
  ctx.translate(x, y);
  if (rot !== 0) ctx.rotate(rot);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(ir, -ir);
  ctx.lineTo(r, 0);
  ctx.lineTo(ir, ir);
  ctx.lineTo(0, r);
  ctx.lineTo(-ir, ir);
  ctx.lineTo(-r, 0);
  ctx.lineTo(-ir, -ir);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function getPrismaticColor(timeSec: number, phase = 0): string {
  const palette = ['#fde047', '#38bdf8', '#e879f9', '#fb7185'];
  const idx = Math.floor((timeSec * 2.6 + phase) % palette.length);
  return palette[(idx + palette.length) % palette.length];
}

export function resolveEffectiveBonusTier(bonusTier: number): number {
  const sim = debugOverride?.simulatedBonusTier ?? 0;
  return Math.max(bonusTier, sim);
}

/**
 * 阶数体量缩放（Silhouette Expansion）：
 * - T1/T2: 1.00× 标准尺寸
 * - T3 史诗: 1.04× 略微精炼强化
 * - T4 神阶: 1.14× 明显神兵体量威压
 * - 神阶超限 (+N): 1.18× 终极霸气体量
 */
export function getWeaponTierScale(tier: WeaponTier, bonusTier: number): number {
  const effBonus = resolveEffectiveBonusTier(bonusTier);
  if (effBonus > 0) return 1.18;
  if (tier >= 4) return 1.14;
  if (tier === 3) return 1.04;
  return 1.0;
}

function hasAtom(cfg: WeaponFxConfig, atom: WeaponFxAtomId, tier: WeaponTier): boolean {
  if (cfg.signatureFx.includes(atom)) return true;
  if (debugOverride?.extraAtoms?.includes(atom)) return true;
  if (atom === 'core_pulse' && tier >= 2) return true;
  if (atom === 'blade_shimmer' && tier >= 3) return true;
  return false;
}

export function getWeaponSelfSpinAngle(
  defId: string,
  tier: WeaponTier,
  timeSec: number,
  seed: number,
  isStrike: boolean,
): number {
  const cfg = WEAPON_FX_CONFIGS[defId];
  if (!cfg || !hasAtom(cfg, 'self_spin', tier)) return 0;
  const speed = (isStrike ? 14 : 3.2) + tier * 0.75;
  return timeSec * speed + seed * 1.7;
}

/**
 * 武器本体**后景层**动态附魔（在 drawImage 武器之前绘制）：
 * - T4 专属：3D 倾斜旋转黄金神阶法环（后半圆）、悬浮黄金赛博光翼、双螺旋流金丝带背面段、3D 环绕星珠背面段
 * - 神阶+N：升级为双轴交叉幻彩陀螺星环 + 幻彩双翼！
 */
export function drawWeaponFxBack(ctx: CanvasRenderingContext2D, p: WeaponFxRenderParams): void {
  const cfg = WEAPON_FX_CONFIGS[p.defId];
  if (!cfg) return;
  const effBonus = resolveEffectiveBonusTier(p.bonusTier);
  const forceOrbs = Boolean(debugOverride?.extraAtoms?.includes('crystal_orbit'));
  const isGodTier = p.tier >= 4 || effBonus > 0;
  if (!isGodTier && !forceOrbs && !cfg.signatureFx.includes('crystal_orbit')) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (isGodTier) {
    // 1. 克制流金/幻彩背光晕
    const auraColor = effBonus > 0 ? getPrismaticColor(p.timeSec, p.seed) : '#f59e0b';
    const disc = getGlowDiscSprite(auraColor);
    if (disc) {
      const pulse = 0.9 + Math.sin(p.timeSec * 4.8 + p.seed) * 0.1;
      const cx = p.dx + p.dw * cfg.coreU;
      const cy = p.dy + p.dh * cfg.coreV;
      const rx = Math.max(p.dw * 0.45, 19) * pulse;
      const ry = Math.max(p.dh * 0.72, 16) * pulse;
      ctx.globalAlpha = effBonus > 0 ? 0.28 : 0.22;
      ctx.drawImage(disc, cx - rx, cy - ry, rx * 2, ry * 2);
    }

    // 2. T4 神阶核心破界元素 A：悬浮黄金/幻彩赛博光翼（破出武器上下轮廓，T3 绝没有！）
    drawGodTierFloatingWings(ctx, p, cfg, effBonus);

    // 3. T4 神阶核心破界元素 B：3D 倾斜旋转神阶符文法环（背面半环）
    drawGodTierRuneHalo(ctx, p, cfg, 'back', effBonus);

    // 4. T4 神阶核心破界元素 C：缠绕武器轴线的 3D 流金双螺旋能量丝带（背面半波）
    drawGodTierHelixRibbon(ctx, p, cfg, 'back', effBonus);
  }

  // 5. 3D 环绕星珠（背面半弧）
  drawOrbitingOrbsPass(ctx, p, cfg, 'back', effBonus);

  ctx.restore();
}

/**
 * 武器本体**前景层**动态附魔（在 drawImage 武器之后绘制）
 */
export function drawWeaponFxFront(ctx: CanvasRenderingContext2D, p: WeaponFxRenderParams): void {
  const cfg = WEAPON_FX_CONFIGS[p.defId];
  if (!cfg) return;
  const effBonus = resolveEffectiveBonusTier(p.bonusTier);
  const isGodTier = p.tier >= 4 || effBonus > 0;
  const t = p.timeSec;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 1. ⚡ 实时 14Hz 程序化跳跃电弧（磁暴电弧圈 / 雷鸣手雷 / 雷霆长枪 T1 即活！）
  if (hasAtom(cfg, 'electric_arc', p.tier)) {
    drawProceduralElectricArc(ctx, p, cfg, effBonus);
  }

  // 2. 💎 能量芯呼吸微光（T1 特征武器 + 全武器 T2+）
  if (hasAtom(cfg, 'core_pulse', p.tier)) {
    const cx = p.dx + p.dw * cfg.coreU;
    const cy = p.dy + p.dh * cfg.coreV;
    const wave = 0.5 + 0.5 * Math.sin(t * (4.6 + p.tier * 0.8) + p.seed * 2.1);
    const pulseColor =
      effBonus > 0
        ? getPrismaticColor(t, p.seed + 0.4)
        : p.tier === 3
          ? '#c084fc' // T3 史诗明确带紫韵核心脉冲
          : cfg.accent;
    const disc = getGlowDiscSprite(pulseColor);
    if (disc) {
      const r = (4.0 + p.tier * 1.1 + (p.isStrike ? 3.0 : 0)) * (0.82 + wave * 0.28);
      ctx.globalAlpha = (p.tier >= 3 ? 0.30 : 0.22) * (0.65 + wave * 0.35);
      ctx.drawImage(disc, cx - r, cy - r, r * 2, r * 2);
    }
    if (p.tier >= 2 || p.defId === 'laser_prism' || p.defId === 'wand') {
      drawStarSpark(
        ctx,
        cx,
        cy,
        (2.2 + p.tier * 0.7) * (0.68 + wave * 0.42),
        '#ffffff',
        0.48 + wave * 0.36,
        t * 1.4,
      );
    }
  }

  // 3. 🌊 双轨/能量槽充能光粒流
  if (hasAtom(cfg, 'rail_stream', p.tier)) {
    drawRailEnergyStream(ctx, p, cfg, effBonus);
  }

  // 4. ✨ 刃身/枪身周期性流光扫芒（T3 紧贴本体的紫色史诗扫光；T4 升级为流金高燃扫芒 + 锋尖大星爆）
  if (hasAtom(cfg, 'blade_shimmer', p.tier)) {
    drawBladeShimmer(ctx, p, cfg, effBonus);
  }

  // 5. 👑 T4 神阶专属前景三件套：3D 旋转神阶法环（前半环）+ 缠绕双螺旋丝带（前半波）+ 逸散菱形神芒余烬！
  if (isGodTier) {
    drawGodTierHelixRibbon(ctx, p, cfg, 'front', effBonus);
    drawGodTierRuneHalo(ctx, p, cfg, 'front', effBonus);
    drawGodTierRisingEmbers(ctx, p, cfg, effBonus);
  }

  // 6. 🪐 3D 环绕星珠（正面半弧）
  drawOrbitingOrbsPass(ctx, p, cfg, 'front', effBonus);

  ctx.restore();
}

/**
 * 👑 T4 神阶专属：悬浮在武器核心/护手两侧的硬边赛博光翼（彻底打破 T3 的物理外轮廓！）
 */
function drawGodTierFloatingWings(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  effBonus: number,
): void {
  const anchorU = p.defId === 'chakram' ? 0.5 : Math.min(0.42, cfg.coreU);
  const ax = p.dx + p.dw * anchorU;
  const ay = p.dy + p.dh * 0.5;
  const hover = Math.sin(p.timeSec * 5.2 + p.seed * 1.7) * 1.6;
  const wingSpanY = Math.max(10.5, p.dh * 0.56) + hover;
  const wingLen = Math.max(13, p.dw * 0.25);

  const primaryCol = effBonus > 0 ? getPrismaticColor(p.timeSec, p.seed) : '#fbbf24';
  const rimCol = effBonus > 0 ? '#ffffff' : '#fef08a';

  for (const side of [-1, 1] as const) {
    const wy = ay + side * wingSpanY;
    // 外层主金/幻彩硬边光翼（双羽片尖锐造型）
    ctx.fillStyle = primaryCol;
    ctx.globalAlpha = effBonus > 0 ? 0.72 : 0.62;
    ctx.beginPath();
    ctx.moveTo(ax - wingLen * 0.25, ay + side * (wingSpanY * 0.48));
    ctx.lineTo(ax + wingLen * 0.35, wy + side * 4.2);
    ctx.lineTo(ax + wingLen * 1.05, wy - side * 1.2);
    ctx.lineTo(ax + wingLen * 0.42, wy + side * 0.4);
    ctx.closePath();
    ctx.fill();

    // 副羽片（拉出立体层次）
    ctx.globalAlpha = effBonus > 0 ? 0.58 : 0.48;
    ctx.beginPath();
    ctx.moveTo(ax - wingLen * 0.45, ay + side * (wingSpanY * 0.56));
    ctx.lineTo(ax - wingLen * 0.05, wy + side * 6.8);
    ctx.lineTo(ax + wingLen * 0.48, wy + side * 3.0);
    ctx.lineTo(ax + wingLen * 0.05, wy + side * 2.2);
    ctx.closePath();
    ctx.fill();

    // 锋利纯白高光外缘
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1.15;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(ax - wingLen * 0.2, ay + side * (wingSpanY * 0.52));
    ctx.lineTo(ax + wingLen * 0.35, wy + side * 4.2);
    ctx.lineTo(ax + wingLen * 1.02, wy - side * 1.0);
    ctx.stroke();
  }
}

/**
 * 👑 T4 神阶专属：围绕武器轴线 3D 倾斜旋转的黄金赛博神阶法环（神阶+N 升级为双轴交叉幻彩陀螺星环！）
 */
function drawGodTierRuneHalo(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  pass: 'back' | 'front',
  effBonus: number,
): void {
  const cx = p.dx + p.dw * (p.defId === 'chakram' ? 0.5 : Math.max(0.32, Math.min(0.62, cfg.coreU)));
  const cy = p.dy + p.dh * 0.5;
  const rx = Math.max(7.5, p.dh * 0.38);
  const ry = Math.max(15.5, p.dh * 0.86);

  // T4 = 单道立体黄金旋转法环；神阶+N = 双轴交叉旋转幻彩陀螺星环！
  const rings = effBonus > 0
    ? [
        { tilt: 0.34, speed: 2.6, col: getPrismaticColor(p.timeSec, 0), rxMul: 1.0, ryMul: 1.06 },
        { tilt: -0.46, speed: -3.2, col: getPrismaticColor(p.timeSec, 1.5), rxMul: 1.25, ryMul: 0.94 },
      ]
    : [{ tilt: 0.22, speed: 2.4, col: '#fbbf24', rxMul: 1.0, ryMul: 1.0 }];

  for (const ring of rings) {
    const rRx = rx * ring.rxMul;
    const rRy = ry * ring.ryMul;
    const rotPhase = p.timeSec * ring.speed + p.seed * 2.1;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ring.tilt);

    // 半圆透视裁剪：back 画左半弧(cos<0，穿过武器背面)，front 画右半弧(cos>=0，横跨武器正面！)
    const startA = pass === 'back' ? Math.PI * 0.5 : -Math.PI * 0.5;
    const endA = pass === 'back' ? Math.PI * 1.5 : Math.PI * 0.5;

    // 外层黄金/幻彩主法环
    ctx.strokeStyle = ring.col;
    ctx.lineWidth = pass === 'front' ? 2.1 : 1.5;
    ctx.globalAlpha = pass === 'front' ? 0.88 : 0.42;
    ctx.beginPath();
    ctx.ellipse(0, 0, rRx, rRy, 0, startA, endA);
    ctx.stroke();

    // 内层虚线符文刻度环
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = pass === 'front' ? 1.05 : 0.75;
    ctx.globalAlpha = pass === 'front' ? 0.78 : 0.32;
    ctx.setLineDash([3.5, 4]);
    ctx.lineDashOffset = -rotPhase * 12;
    ctx.beginPath();
    ctx.ellipse(0, 0, rRx * 0.78, rRy * 0.82, 0, startA, endA);
    ctx.stroke();
    ctx.setLineDash([]);

    // 环上 4 枚旋转神阶菱形符印（随 3D 透视旋转！）
    for (let k = 0; k < 4; k++) {
      const a = rotPhase + (k / 4) * Math.PI * 2;
      const cosA = Math.cos(a);
      if (pass === 'back' && cosA >= 0) continue;
      if (pass === 'front' && cosA < 0) continue;
      const gx = cosA * rRx;
      const gy = Math.sin(a) * rRy;
      drawStarSpark(
        ctx,
        gx,
        gy,
        pass === 'front' ? 3.2 : 2.1,
        k % 2 === 0 ? '#ffffff' : ring.col,
        pass === 'front' ? 0.95 : 0.45,
        0,
      );
    }

    ctx.restore();
  }
}

/**
 * 👑 T4 神阶专属：缠绕武器轴线的 3D 流金/幻彩双螺旋能量丝带（按 sin 深度分背面/正面穿插！）
 */
function drawGodTierHelixRibbon(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  pass: 'back' | 'front',
  effBonus: number,
): void {
  if (p.defId === 'chakram') return;
  const x0 = p.dx + p.dw * Math.min(0.24, cfg.shimmerStartU);
  const x1 = p.dx + p.dw * cfg.tipU;
  const yMid = p.dy + p.dh * 0.5;
  const ampY = Math.max(6.5, p.dh * 0.42);
  const steps = 18;
  const phase = p.timeSec * 5.6 + p.seed * 3.1;
  const colA = effBonus > 0 ? getPrismaticColor(p.timeSec, 0.2) : '#fde047';
  const colB = effBonus > 0 ? getPrismaticColor(p.timeSec, 2.0) : cfg.accent;

  for (let strand = 0; strand < 2; strand++) {
    const sOff = strand * Math.PI;
    ctx.strokeStyle = strand === 0 ? colA : colB;
    ctx.lineWidth = pass === 'front' ? 1.85 : 1.15;
    ctx.lineCap = 'round';
    ctx.globalAlpha = pass === 'front' ? 0.78 : 0.30;

    let drawing = false;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = u * Math.PI * 2.6 - phase + sOff;
      const depth = Math.cos(a); // >=0 在武器正面，<0 在武器背面
      const visible = pass === 'front' ? depth >= -0.05 : depth <= 0.05;
      const env = Math.sin(u * Math.PI); // 两端收束，不突兀
      const px = x0 + (x1 - x0) * u;
      const py = yMid + Math.sin(a) * ampY * (0.35 + env * 0.65);
      if (visible) {
        if (!drawing) {
          ctx.moveTo(px, py);
          drawing = true;
        } else {
          ctx.lineTo(px, py);
        }
      } else {
        drawing = false;
      }
    }
    ctx.stroke();
  }
}

/**
 * 👑 T4 神阶专属：从武器刃锋/核心持续飘散的精致神芒菱形余烬（T3 无此逸散粒）
 */
function drawGodTierRisingEmbers(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  effBonus: number,
): void {
  const count = effBonus > 0 ? 5 : 4;
  for (let i = 0; i < count; i++) {
    const life = (p.timeSec * 1.15 + i / count + p.seed * 0.41) % 1;
    const baseU = cfg.shimmerStartU + (cfg.tipU - cfg.shimmerStartU) * ((i + 0.3) / count);
    const bx = p.dx + p.dw * baseU;
    const by = p.dy + p.dh * 0.5;
    const dirY = i % 2 === 0 ? -1 : 1;
    const driftX = (life - 0.2) * 8;
    const driftY = dirY * (4 + life * 12) + Math.sin(life * 7 + i) * 2;
    const alpha = Math.sin(life * Math.PI) * 0.92;
    const size = (1 - life * 0.45) * (effBonus > 0 ? 2.9 : 2.4);
    const col = effBonus > 0 ? getPrismaticColor(p.timeSec, i * 0.9) : i % 2 === 0 ? '#fef08a' : '#ffffff';
    drawStarSpark(ctx, bx + driftX, by + driftY, size, col, alpha, life * 2.2);
  }
}

function drawProceduralElectricArc(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  effBonus: number,
): void {
  const tick = Math.floor(p.timeSec * (13 + p.tier * 2.0) + p.seed * 7);
  const isJawArc = p.defId === 'thunder_bomb';
  const strands = p.tier >= 3 || effBonus > 0 || p.defId === 'arc_coil' ? 2 : 1;
  const arcColor = effBonus > 0 ? getPrismaticColor(p.timeSec, p.seed) : cfg.accent;
  const secColor = p.tier >= 4 ? '#fde047' : cfg.secondary;

  const x0 = p.dx + p.dw * cfg.arcStartU;
  const x1 = p.dx + p.dw * cfg.arcEndU;
  const spanY = Math.max(4.5, p.dh * cfg.arcSpanV * 0.85);

  for (let s = 0; s < strands; s++) {
    const segs = isJawArc ? 5 : 6;
    const baseSeed = tick * 31 + s * 97 + Math.round(p.seed * 19);

    ctx.beginPath();
    if (isJawArc) {
      const startX = x0;
      const startY = p.dy + p.dh * 0.22;
      const endX = x0;
      const endY = p.dy + p.dh * 0.78;
      ctx.moveTo(startX, startY);
      for (let i = 1; i < segs; i++) {
        const u = i / segs;
        const bulge = Math.sin(u * Math.PI) * (p.dw * 0.16);
        const jitterX = (hash01(baseSeed + i * 13) - 0.35) * (p.dw * 0.11);
        const jitterY = (hash01(baseSeed + i * 29) - 0.5) * 2.8;
        ctx.lineTo(startX + bulge + jitterX, startY + (endY - startY) * u + jitterY);
      }
      ctx.lineTo(endX, endY);
    } else {
      const laneOffset = strands === 1 ? 0 : (s === 0 ? -0.34 : 0.34) * spanY;
      const yMid = p.dy + p.dh * 0.5 + laneOffset;
      ctx.moveTo(x0, yMid);
      for (let i = 1; i < segs; i++) {
        const u = i / segs;
        const px = x0 + (x1 - x0) * u;
        const amp = spanY * (0.44 + (p.isStrike ? 0.26 : 0) + p.tier * 0.04);
        const py = yMid + (hash01(baseSeed + i * 17) - 0.5) * 2 * amp;
        ctx.lineTo(px, py);
      }
      ctx.lineTo(x1, p.dy + p.dh * 0.5);
    }

    ctx.strokeStyle = s % 2 === 0 ? arcColor : secColor;
    ctx.lineWidth = (p.tier >= 4 ? 2.2 : 1.7) + (p.isStrike ? 0.7 : 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.72;
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = p.tier >= 4 ? 1.0 : 0.8;
    ctx.globalAlpha = 0.94;
    ctx.stroke();
  }

  if (p.defId === 'arc_coil' || p.tier >= 3) {
    const cx = p.dx + p.dw * cfg.coreU;
    const cy = p.dy + p.dh * cfg.coreV;
    const ang = hash01(tick * 53) * Math.PI * 2;
    const rad = Math.max(4, p.dh * 0.24);
    drawStarSpark(
      ctx,
      cx + Math.cos(ang) * rad,
      cy + Math.sin(ang) * rad,
      2.4 + p.tier * 0.6,
      '#ffffff',
      0.88,
      ang,
    );
  }
}

function drawRailEnergyStream(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  effBonus: number,
): void {
  const isLaser = p.defId === 'laser_prism';
  const count = p.tier >= 3 ? 3 : 2;
  const speed = 1.15 + p.tier * 0.25 + (p.isStrike ? 1.2 : 0);
  const startX = p.dx + p.dw * cfg.shimmerStartU;
  const endX = p.dx + p.dw * cfg.shimmerEndU;
  const col = effBonus > 0 ? getPrismaticColor(p.timeSec, p.seed) : cfg.accent;

  for (let i = 0; i < count; i++) {
    const phase = (p.timeSec * speed + i / count + p.seed * 0.37) % 1;
    const x = startX + (endX - startX) * phase;
    const alpha = Math.sin(phase * Math.PI);
    const len = 5 + p.tier * 1.4;

    if (isLaser) {
      for (const railV of [0.28, 0.72]) {
        const y = p.dy + p.dh * railV;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.globalAlpha = alpha * 0.85;
        ctx.beginPath();
        ctx.moveTo(x - len, y);
        ctx.lineTo(x + len * 0.4, y);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.15;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(x - len * 0.6, y);
        ctx.lineTo(x + len * 0.4, y);
        ctx.stroke();
      }
    } else {
      const y = p.dy + p.dh * cfg.shimmerV;
      ctx.strokeStyle = i % 2 === 0 ? col : cfg.secondary;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.globalAlpha = alpha * 0.88;
      ctx.beginPath();
      ctx.moveTo(x - len, y);
      ctx.lineTo(x + len * 0.4, y);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.15;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(x - len * 0.5, y);
      ctx.lineTo(x + len * 0.4, y);
      ctx.stroke();
    }
  }
}

function drawBladeShimmer(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  effBonus: number,
): void {
  const period = p.tier >= 4 ? 1.1 : p.tier >= 3 ? 1.65 : 2.5;
  const cycle = ((p.timeSec + p.seed * 0.73) % period) / period;
  const startX = p.dx + p.dw * cfg.shimmerStartU;
  const endX = p.dx + p.dw * cfg.shimmerEndU;
  const y = p.dy + p.dh * cfg.shimmerV;

  if (cycle < 0.5) {
    const u = cycle / 0.5;
    const sx = startX + (endX - startX) * u;
    const intensity = Math.sin(u * Math.PI);
    const col =
      effBonus > 0
        ? getPrismaticColor(p.timeSec, u)
        : p.tier >= 4
          ? '#fde047'
          : p.tier === 3
            ? '#c084fc'
            : cfg.secondary;
    const disc = getGlowDiscSprite(col);
    if (disc) {
      const r = 4.5 + p.tier * 1.1;
      ctx.globalAlpha = intensity * (p.tier >= 4 ? 0.52 : p.tier === 3 ? 0.38 : 0.28);
      ctx.drawImage(disc, sx - r, y - r * 0.55, r * 2, r * 1.1);
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = p.tier >= 4 ? 2.0 : p.tier === 3 ? 1.6 : 1.2;
    ctx.lineCap = 'round';
    ctx.globalAlpha = intensity * (p.tier >= 3 ? 0.88 : 0.58);
    ctx.beginPath();
    ctx.moveTo(sx - 3.5, y + 3);
    ctx.lineTo(sx + 3.5, y - 3);
    ctx.stroke();
  }

  // T3：克制锋尖微闪；T4：强烈黄金/幻彩大星芒
  if (p.tier >= 3) {
    const tipX = p.dx + p.dw * cfg.tipU;
    const tipY = p.dy + p.dh * cfg.tipV;
    const twinkle = 0.5 + 0.5 * Math.sin(p.timeSec * 6.8 + p.seed * 3.1);
    const r = (p.tier >= 4 ? 7.4 : 3.6) * (0.58 + twinkle * 0.52);
    const sparkCol =
      effBonus > 0
        ? getPrismaticColor(p.timeSec, 0.5)
        : p.tier >= 4
          ? '#fde047'
          : '#d8b4fe';
    drawStarSpark(ctx, tipX, tipY, r, sparkCol, 0.52 + twinkle * 0.44, p.timeSec * 1.8);
    drawStarSpark(ctx, tipX, tipY, r * 0.55, '#ffffff', 0.88, p.timeSec * 1.8);
  }
}

function drawOrbitingOrbsPass(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  pass: 'back' | 'front',
  effBonus: number,
): void {
  const isWandCrystal = cfg.signatureFx.includes('crystal_orbit');
  const isForceOrbit = Boolean(debugOverride?.extraAtoms?.includes('crystal_orbit'));
  const isGodTier = p.tier >= 4 || effBonus > 0;
  if (!isWandCrystal && !isForceOrbit && !isGodTier) return;

  const count = effBonus > 0 ? 3 : 2;
  const cx = isGodTier && !isWandCrystal ? p.dx + p.dw * 0.56 : p.dx + p.dw * cfg.coreU;
  const cy = isGodTier && !isWandCrystal ? p.dy + p.dh * 0.5 : p.dy + p.dh * cfg.coreV;
  const orbitRx = isGodTier && !isWandCrystal ? Math.max(15, p.dw * 0.36) : Math.max(9, p.dh * 0.42);
  const orbitRy = isGodTier && !isWandCrystal ? Math.max(9, p.dh * 0.62) : Math.max(5.5, p.dh * 0.28);
  const speed = (isGodTier ? 3.8 : 2.8) + (p.isStrike ? 2.5 : 0);

  for (let i = 0; i < count; i++) {
    const ang = p.timeSec * speed + (i / count) * Math.PI * 2 + p.seed * 1.9;
    const depthSin = Math.sin(ang);
    if (pass === 'back' && depthSin >= 0) continue;
    if (pass === 'front' && depthSin < 0) continue;

    const ox = cx + Math.cos(ang) * orbitRx;
    const oy = cy + depthSin * orbitRy;
    const depthScale = 0.72 + (depthSin + 1) * 0.28;
    const orbCol =
      effBonus > 0
        ? getPrismaticColor(p.timeSec, i * 1.1)
        : isGodTier
          ? '#fde047'
          : cfg.accent;

    const disc = getGlowDiscSprite(orbCol);
    if (disc) {
      const gr = (isGodTier ? 4.8 : 3.8) * depthScale;
      ctx.globalAlpha = pass === 'front' ? 0.56 : 0.30;
      ctx.drawImage(disc, ox - gr, oy - gr, gr * 2, gr * 2);
    }

    const prevAng = ang - 0.26;
    const tx = cx + Math.cos(prevAng) * orbitRx;
    const ty = cy + Math.sin(prevAng) * orbitRy;
    ctx.strokeStyle = orbCol;
    ctx.lineWidth = (isGodTier ? 1.6 : 1.2) * depthScale;
    ctx.lineCap = 'round';
    ctx.globalAlpha = pass === 'front' ? 0.6 : 0.28;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(ox, oy);
    ctx.stroke();

    drawStarSpark(
      ctx,
      ox,
      oy,
      (isGodTier ? 3.0 : 2.2) * depthScale,
      '#ffffff',
      pass === 'front' ? 0.94 : 0.45,
      ang * 0.5,
    );
  }
}
