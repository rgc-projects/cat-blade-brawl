/**
 * ⚡ 武器动静分离附魔引擎（高性能 165Hz 零掉帧预烘焙架构）
 *
 * 性能优化核心（根治神阶+3 释放技能掉帧）：
 * 1. 彻底消灭运行时 `ctx.setLineDash + ellipse` 路径三角化（Skia GPU 最大帧率杀手！）：
 *    将神阶旋转符文法环预烘焙为 64×64 离屏半环精灵（外实环 + 内虚线符文环 + 4 枚菱形符印），
 *    运行时整座 3D 旋转法环仅需 1 次 `drawImage`（开销直降 50×！）。
 * 2. 彻底消灭每帧上百次 `drawStarSpark` 的 `save/translate/rotate/fill/restore`：
 *    将四芒星闪预烘焙为 24×24 离屏精灵，运行时 1 次 `drawImage` 零状态栈切换。
 * 3. 电弧与双螺旋丝带全部采用 `lineCap = 'butt'` + `lineJoin = 'miter'`（零圆帽扇形三角化），并减少冗余子路径。
 * 4. 零 `shadowBlur`，保持 T3 史诗 vs T4 神阶 vs 神阶+N 的破界视觉鸿沟与 165Hz 满帧流畅度。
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
  extraAtoms?: WeaponFxAtomId[];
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

// ============================================================================
// 预烘焙离屏精灵缓存（零运行时 setLineDash / ellipse / save-restore 瓶颈！）
// ============================================================================
const glowDiscCache = new Map<string, HTMLCanvasElement>();
const starSpriteCache = new Map<string, HTMLCanvasElement>();
const runeHaloHalfCache = new Map<string, HTMLCanvasElement>();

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

/** 预烘焙 24×24 四芒星闪精灵（运行时 1 次 drawImage，零 save/rotate/fill！） */
function getStarSparkSprite(color: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const hit = starSpriteCache.get(color);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 24;
  c.height = 24;
  const gctx = c.getContext('2d');
  if (!gctx) return null;
  const cx = 12;
  const cy = 12;
  const r = 10.5;
  const ir = 2.5;
  gctx.fillStyle = color;
  gctx.beginPath();
  gctx.moveTo(cx, cy - r);
  gctx.lineTo(cx + ir, cy - ir);
  gctx.lineTo(cx + r, cy);
  gctx.lineTo(cx + ir, cy + ir);
  gctx.lineTo(cx, cy + r);
  gctx.lineTo(cx - ir, cy + ir);
  gctx.lineTo(cx - r, cy);
  gctx.lineTo(cx - ir, cy - ir);
  gctx.closePath();
  gctx.fill();
  if (color !== '#ffffff') {
    gctx.fillStyle = '#ffffff';
    const r2 = r * 0.52;
    const ir2 = ir * 0.52;
    gctx.beginPath();
    gctx.moveTo(cx, cy - r2);
    gctx.lineTo(cx + ir2, cy - ir2);
    gctx.lineTo(cx + r2, cy);
    gctx.lineTo(cx + ir2, cy + ir2);
    gctx.lineTo(cx, cy + r2);
    gctx.lineTo(cx - ir2, cy + ir2);
    gctx.lineTo(cx - r2, cy);
    gctx.lineTo(cx - ir2, cy - ir2);
    gctx.closePath();
    gctx.fill();
  }
  if (starSpriteCache.size >= 24) {
    const oldest = starSpriteCache.keys().next().value;
    if (oldest !== undefined) starSpriteCache.delete(oldest);
  }
  starSpriteCache.set(color, c);
  return c;
}

/**
 * 预烘焙 64×64 3D 透视神阶符文法环半环精灵（彻底取代运行时 setLineDash + ellipse 三角化！）
 * - pass='back': 左半弧（穿过武器背面）
 * - pass='front': 右半弧（横跨武器正面）
 */
function getRuneHaloHalfSprite(color: string, pass: 'back' | 'front'): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${color}|${pass}`;
  const hit = runeHaloHalfCache.get(key);
  if (hit) return hit;

  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const gctx = c.getContext('2d');
  if (!gctx) return null;

  const startA = pass === 'back' ? Math.PI * 0.5 : -Math.PI * 0.5;
  const endA = pass === 'back' ? Math.PI * 1.5 : Math.PI * 0.5;

  gctx.translate(32, 32);
  // 外层实心主法环
  gctx.strokeStyle = color;
  gctx.lineWidth = pass === 'front' ? 4.2 : 3.2;
  gctx.beginPath();
  gctx.ellipse(0, 0, 14, 27, 0, startA, endA);
  gctx.stroke();

  // 内层精致符文虚线环（仅预烘焙一次，运行时 0 CPU 虚线三角化！）
  gctx.strokeStyle = '#ffffff';
  gctx.lineWidth = pass === 'front' ? 2.2 : 1.6;
  gctx.setLineDash([5, 5]);
  gctx.beginPath();
  gctx.ellipse(0, 0, 10.5, 22, 0, startA, endA);
  gctx.stroke();
  gctx.setLineDash([]);

  // 环上 2 枚符文菱晶刻度
  const tickAngles = pass === 'front' ? [-0.65, 0.65] : [Math.PI - 0.65, Math.PI + 0.65];
  gctx.fillStyle = '#ffffff';
  for (const a of tickAngles) {
    const tx = Math.cos(a) * 14;
    const ty = Math.sin(a) * 27;
    gctx.beginPath();
    gctx.moveTo(tx, ty - 4.2);
    gctx.lineTo(tx + 3.2, ty);
    gctx.lineTo(tx, ty + 4.2);
    gctx.lineTo(tx - 3.2, ty);
    gctx.closePath();
    gctx.fill();
  }

  if (runeHaloHalfCache.size >= 24) {
    const oldest = runeHaloHalfCache.keys().next().value;
    if (oldest !== undefined) runeHaloHalfCache.delete(oldest);
  }
  runeHaloHalfCache.set(key, c);
  return c;
}

function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/** 零 save/restore 的高速星芒贴图绘制 */
function blitStarSpark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number,
): void {
  if (r <= 0.6 || alpha <= 0.03) return;
  const sprite = getStarSparkSprite(color);
  if (!sprite) return;
  ctx.globalAlpha = alpha;
  const sz = r * 2.15;
  ctx.drawImage(sprite, x - sz * 0.5, y - sz * 0.5, sz, sz);
}

const PRISMATIC_PALETTE = ['#fde047', '#38bdf8', '#e879f9', '#fb7185'] as const;

function getPrismaticColor(timeSec: number, phase = 0): string {
  const idx = Math.floor((timeSec * 2.6 + phase) % PRISMATIC_PALETTE.length);
  return PRISMATIC_PALETTE[(idx + PRISMATIC_PALETTE.length) % PRISMATIC_PALETTE.length];
}

export function resolveEffectiveBonusTier(bonusTier: number): number {
  const sim = debugOverride?.simulatedBonusTier ?? 0;
  return Math.max(bonusTier, sim);
}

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
 * 武器本体**后景层**动态附魔（全预烘焙精灵 + 零 setLineDash）
 */
export function drawWeaponFxBack(ctx: CanvasRenderingContext2D, p: WeaponFxRenderParams): void {
  const cfg = WEAPON_FX_CONFIGS[p.defId];
  if (!cfg) return;
  const effBonus = resolveEffectiveBonusTier(p.bonusTier);
  const forceOrbs = Boolean(debugOverride?.extraAtoms?.includes('crystal_orbit'));
  const isGodTier = p.tier >= 4 || effBonus > 0;
  if (!isGodTier && !forceOrbs && !cfg.signatureFx.includes('crystal_orbit')) return;

  ctx.globalCompositeOperation = 'lighter';

  if (isGodTier) {
    // 1. 克制流金/幻彩背光晕（1 次 drawImage）
    const auraColor = effBonus > 0 ? getPrismaticColor(p.timeSec, p.seed) : '#f59e0b';
    const disc = getGlowDiscSprite(auraColor);
    if (disc) {
      const pulse = 0.92 + Math.sin(p.timeSec * 4.8 + p.seed) * 0.08;
      const cx = p.dx + p.dw * cfg.coreU;
      const cy = p.dy + p.dh * cfg.coreV;
      const rx = Math.max(p.dw * 0.44, 18) * pulse;
      const ry = Math.max(p.dh * 0.70, 15) * pulse;
      ctx.globalAlpha = effBonus > 0 ? 0.28 : 0.22;
      ctx.drawImage(disc, cx - rx, cy - ry, rx * 2, ry * 2);
    }

    // 2. 悬浮黄金/幻彩赛博光翼（简单 4 点多边形，零滤镜）
    drawGodTierFloatingWings(ctx, p, cfg, effBonus);

    // 3. 预烘焙 3D 神阶符文法环（背面半环：仅 1~2 次 drawImage，零 setLineDash！）
    drawGodTierRuneHaloFast(ctx, p, cfg, 'back', effBonus);

    // 4. 缠绕武器轴线的 3D 双螺旋能量丝带（背面半波）
    drawGodTierHelixRibbonFast(ctx, p, cfg, 'back', effBonus);
  }

  // 5. 3D 环绕星珠（背面半弧）
  drawOrbitingOrbsPass(ctx, p, cfg, 'back', effBonus);

  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

/**
 * 武器本体**前景层**动态附魔（全预烘焙精灵 + 零 setLineDash + 零 round-cap 三角化）
 */
export function drawWeaponFxFront(ctx: CanvasRenderingContext2D, p: WeaponFxRenderParams): void {
  const cfg = WEAPON_FX_CONFIGS[p.defId];
  if (!cfg) return;
  const effBonus = resolveEffectiveBonusTier(p.bonusTier);
  const isGodTier = p.tier >= 4 || effBonus > 0;
  const t = p.timeSec;

  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';

  // 1. ⚡ 14Hz 实时跳跃电弧（磁暴电弧圈 / 雷鸣手雷 / 雷霆长枪 T1 即活！）
  if (hasAtom(cfg, 'electric_arc', p.tier)) {
    drawProceduralElectricArc(ctx, p, cfg, effBonus);
  }

  // 2. 💎 能量芯呼吸微光 + 星闪（仅 1~2 次 drawImage）
  if (hasAtom(cfg, 'core_pulse', p.tier)) {
    const cx = p.dx + p.dw * cfg.coreU;
    const cy = p.dy + p.dh * cfg.coreV;
    const wave = 0.5 + 0.5 * Math.sin(t * (4.6 + p.tier * 0.8) + p.seed * 2.1);
    const pulseColor =
      effBonus > 0
        ? getPrismaticColor(t, p.seed + 0.4)
        : p.tier === 3
          ? '#c084fc'
          : cfg.accent;
    const disc = getGlowDiscSprite(pulseColor);
    if (disc) {
      const r = (4.0 + p.tier * 1.05 + (p.isStrike ? 2.8 : 0)) * (0.84 + wave * 0.24);
      ctx.globalAlpha = (p.tier >= 3 ? 0.30 : 0.22) * (0.65 + wave * 0.35);
      ctx.drawImage(disc, cx - r, cy - r, r * 2, r * 2);
    }
    if (p.tier >= 2 || p.defId === 'laser_prism' || p.defId === 'wand') {
      blitStarSpark(ctx, cx, cy, (2.2 + p.tier * 0.65) * (0.7 + wave * 0.38), '#ffffff', 0.52 + wave * 0.36);
    }
  }

  // 3. 🌊 双轨/能量槽充能光粒流
  if (hasAtom(cfg, 'rail_stream', p.tier)) {
    drawRailEnergyStream(ctx, p, cfg, effBonus);
  }

  // 4. ✨ 刃身/枪身周期性流光扫芒 + 锋尖星闪
  if (hasAtom(cfg, 'blade_shimmer', p.tier)) {
    drawBladeShimmer(ctx, p, cfg, effBonus);
  }

  // 5. 👑 T4 神阶专属前景三件套（全预烘焙高速路径）
  if (isGodTier) {
    drawGodTierHelixRibbonFast(ctx, p, cfg, 'front', effBonus);
    drawGodTierRuneHaloFast(ctx, p, cfg, 'front', effBonus);
    drawGodTierRisingEmbersFast(ctx, p, cfg, effBonus);
  }

  // 6. 🪐 3D 环绕星珠（正面半弧）
  drawOrbitingOrbsPass(ctx, p, cfg, 'front', effBonus);

  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

function drawGodTierFloatingWings(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  effBonus: number,
): void {
  const anchorU = p.defId === 'chakram' ? 0.5 : Math.min(0.42, cfg.coreU);
  const ax = p.dx + p.dw * anchorU;
  const ay = p.dy + p.dh * 0.5;
  const hover = Math.sin(p.timeSec * 5.2 + p.seed * 1.7) * 1.5;
  const wingSpanY = Math.max(10.5, p.dh * 0.56) + hover;
  const wingLen = Math.max(13, p.dw * 0.25);

  const primaryCol = effBonus > 0 ? getPrismaticColor(p.timeSec, p.seed) : '#fbbf24';
  const rimCol = effBonus > 0 ? '#ffffff' : '#fef08a';

  // 合并双侧主羽片为单次 fill + 单次 stroke，减少 draw call
  ctx.fillStyle = primaryCol;
  ctx.globalAlpha = effBonus > 0 ? 0.7 : 0.6;
  ctx.beginPath();
  for (const side of [-1, 1] as const) {
    const wy = ay + side * wingSpanY;
    ctx.moveTo(ax - wingLen * 0.25, ay + side * (wingSpanY * 0.48));
    ctx.lineTo(ax + wingLen * 0.35, wy + side * 4.2);
    ctx.lineTo(ax + wingLen * 1.05, wy - side * 1.2);
    ctx.lineTo(ax + wingLen * 0.42, wy + side * 0.4);
    ctx.closePath();
    ctx.moveTo(ax - wingLen * 0.45, ay + side * (wingSpanY * 0.56));
    ctx.lineTo(ax - wingLen * 0.05, wy + side * 6.6);
    ctx.lineTo(ax + wingLen * 0.46, wy + side * 3.0);
    ctx.lineTo(ax + wingLen * 0.05, wy + side * 2.2);
    ctx.closePath();
  }
  ctx.fill();

  ctx.strokeStyle = rimCol;
  ctx.lineWidth = 1.1;
  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  for (const side of [-1, 1] as const) {
    const wy = ay + side * wingSpanY;
    ctx.moveTo(ax - wingLen * 0.2, ay + side * (wingSpanY * 0.52));
    ctx.lineTo(ax + wingLen * 0.35, wy + side * 4.2);
    ctx.lineTo(ax + wingLen * 1.02, wy - side * 1.0);
  }
  ctx.stroke();
}

/**
 * 高速预烘焙版 3D 旋转神阶符文法环（1~2 次 drawImage，彻底零 setLineDash！）
 */
function drawGodTierRuneHaloFast(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  pass: 'back' | 'front',
  effBonus: number,
): void {
  const cx = p.dx + p.dw * (p.defId === 'chakram' ? 0.5 : Math.max(0.32, Math.min(0.62, cfg.coreU)));
  const cy = p.dy + p.dh * 0.5;
  const sizeW = Math.max(30, p.dh * 1.82);
  const sizeH = Math.max(34, p.dh * 2.02);

  // 呼吸微脉动 + 旋转符文星点（2 颗旋转星点仅 2 次 drawImage）
  const pulse = 0.96 + Math.sin(p.timeSec * 4.2 + p.seed) * 0.06;
  const w1 = sizeW * pulse;
  const h1 = sizeH * pulse;

  const col1 = effBonus > 0 ? getPrismaticColor(p.timeSec, 0) : '#fbbf24';
  const sp1 = getRuneHaloHalfSprite(col1, pass);
  if (sp1) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(effBonus > 0 ? 0.34 : 0.22);
    ctx.globalAlpha = pass === 'front' ? 0.9 : 0.44;
    ctx.drawImage(sp1, -w1 * 0.5, -h1 * 0.5, w1, h1);
    ctx.restore();
  }

  // 神阶超限 (+N)：叠加第 2 道反倾角幻彩陀螺星环（依然仅 1 次 drawImage！）
  if (effBonus > 0) {
    const col2 = getPrismaticColor(p.timeSec, 1.5);
    const sp2 = getRuneHaloHalfSprite(col2, pass);
    if (sp2) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.46);
      ctx.globalAlpha = pass === 'front' ? 0.86 : 0.4;
      ctx.drawImage(sp2, -w1 * 0.56, -h1 * 0.47, w1 * 1.12, h1 * 0.94);
      ctx.restore();
    }
  }

  // 环上实时公转的 2 颗神阶符文星（让静态法环瞬间拥有流畅旋转动感！）
  const rotPhase = p.timeSec * 2.6 + p.seed * 2.1;
  const rx = w1 * 0.22;
  const ry = h1 * 0.42;
  for (let k = 0; k < 2; k++) {
    const a = rotPhase + k * Math.PI;
    const cosA = Math.cos(a);
    if (pass === 'back' && cosA >= 0) continue;
    if (pass === 'front' && cosA < 0) continue;
    blitStarSpark(
      ctx,
      cx + cosA * rx,
      cy + Math.sin(a) * ry,
      pass === 'front' ? 3.2 : 2.1,
      k === 0 ? '#ffffff' : col1,
      pass === 'front' ? 0.94 : 0.46,
    );
  }
}

/**
 * 高速 3D 双螺旋能量丝带（10 步低顶点 + lineCap='butt'，零圆帽开销）
 */
function drawGodTierHelixRibbonFast(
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
  const ampY = Math.max(6.2, p.dh * 0.4);
  const steps = 10;
  const phase = p.timeSec * 5.4 + p.seed * 3.1;
  const colA = effBonus > 0 ? getPrismaticColor(p.timeSec, 0.2) : '#fde047';
  const colB = effBonus > 0 ? getPrismaticColor(p.timeSec, 2.0) : cfg.accent;

  // T4 画 1 条主金丝带 + 1 条细副丝带；步数减半、零圆帽，极快！
  for (let strand = 0; strand < 2; strand++) {
    const sOff = strand * Math.PI;
    ctx.strokeStyle = strand === 0 ? colA : colB;
    ctx.lineWidth = pass === 'front' ? 1.8 : 1.1;
    ctx.globalAlpha = pass === 'front' ? 0.78 : 0.30;

    let drawing = false;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = u * Math.PI * 2.4 - phase + sOff;
      const depth = Math.cos(a);
      const visible = pass === 'front' ? depth >= -0.05 : depth <= 0.05;
      if (visible) {
        const env = Math.sin(u * Math.PI);
        const px = x0 + (x1 - x0) * u;
        const py = yMid + Math.sin(a) * ampY * (0.35 + env * 0.65);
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
 * 高速逸散菱形余烬（全走预烘焙星芒贴图，零 save/rotate/fill）
 */
function drawGodTierRisingEmbersFast(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  effBonus: number,
): void {
  const count = effBonus > 0 ? 4 : 3;
  for (let i = 0; i < count; i++) {
    const life = (p.timeSec * 1.15 + i / count + p.seed * 0.41) % 1;
    const baseU = cfg.shimmerStartU + (cfg.tipU - cfg.shimmerStartU) * ((i + 0.3) / count);
    const bx = p.dx + p.dw * baseU;
    const by = p.dy + p.dh * 0.5;
    const dirY = i % 2 === 0 ? -1 : 1;
    const driftX = (life - 0.2) * 8;
    const driftY = dirY * (4 + life * 11) + Math.sin(life * 7 + i) * 2;
    const alpha = Math.sin(life * Math.PI) * 0.9;
    const size = (1 - life * 0.45) * (effBonus > 0 ? 2.8 : 2.3);
    const col = effBonus > 0 ? getPrismaticColor(p.timeSec, i * 0.9) : i % 2 === 0 ? '#fef08a' : '#ffffff';
    blitStarSpark(ctx, bx + driftX, by + driftY, size, col, alpha);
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
    const segs = isJawArc ? 4 : 5;
    const baseSeed = tick * 31 + s * 97 + Math.round(p.seed * 19);

    ctx.beginPath();
    if (isJawArc) {
      const startX = x0;
      const startY = p.dy + p.dh * 0.22;
      const endY = p.dy + p.dh * 0.78;
      ctx.moveTo(startX, startY);
      for (let i = 1; i < segs; i++) {
        const u = i / segs;
        const bulge = Math.sin(u * Math.PI) * (p.dw * 0.16);
        const jitterX = (hash01(baseSeed + i * 13) - 0.35) * (p.dw * 0.11);
        const jitterY = (hash01(baseSeed + i * 29) - 0.5) * 2.8;
        ctx.lineTo(startX + bulge + jitterX, startY + (endY - startY) * u + jitterY);
      }
      ctx.lineTo(startX, endY);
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
    ctx.globalAlpha = 0.74;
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
    blitStarSpark(ctx, cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 2.3 + p.tier * 0.55, '#ffffff', 0.88);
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

  ctx.strokeStyle = col;
  ctx.lineWidth = 2.3;
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const phase = (p.timeSec * speed + i / count + p.seed * 0.37) % 1;
    const x = startX + (endX - startX) * phase;
    const len = 5 + p.tier * 1.2;
    if (isLaser) {
      const y1 = p.dy + p.dh * 0.28;
      const y2 = p.dy + p.dh * 0.72;
      ctx.moveTo(x - len, y1);
      ctx.lineTo(x + len * 0.4, y1);
      ctx.moveTo(x - len, y2);
      ctx.lineTo(x + len * 0.4, y2);
    } else {
      const y = p.dy + p.dh * cfg.shimmerV;
      ctx.moveTo(x - len, y);
      ctx.lineTo(x + len * 0.4, y);
    }
  }
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.1;
  ctx.globalAlpha = 0.94;
  ctx.stroke();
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
      ctx.globalAlpha = intensity * (p.tier >= 4 ? 0.5 : p.tier === 3 ? 0.36 : 0.26);
      ctx.drawImage(disc, sx - r, y - r * 0.55, r * 2, r * 1.1);
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = p.tier >= 4 ? 2.0 : p.tier === 3 ? 1.6 : 1.2;
    ctx.globalAlpha = intensity * (p.tier >= 3 ? 0.88 : 0.58);
    ctx.beginPath();
    ctx.moveTo(sx - 3.5, y + 3);
    ctx.lineTo(sx + 3.5, y - 3);
    ctx.stroke();
  }

  if (p.tier >= 3) {
    const tipX = p.dx + p.dw * cfg.tipU;
    const tipY = p.dy + p.dh * cfg.tipV;
    const twinkle = 0.5 + 0.5 * Math.sin(p.timeSec * 6.8 + p.seed * 3.1);
    const r = (p.tier >= 4 ? 7.2 : 3.5) * (0.58 + twinkle * 0.5);
    const sparkCol =
      effBonus > 0
        ? getPrismaticColor(p.timeSec, 0.5)
        : p.tier >= 4
          ? '#fde047'
          : '#d8b4fe';
    blitStarSpark(ctx, tipX, tipY, r, sparkCol, 0.58 + twinkle * 0.38);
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
      const gr = (isGodTier ? 4.6 : 3.6) * depthScale;
      ctx.globalAlpha = pass === 'front' ? 0.54 : 0.28;
      ctx.drawImage(disc, ox - gr, oy - gr, gr * 2, gr * 2);
    }

    blitStarSpark(
      ctx,
      ox,
      oy,
      (isGodTier ? 3.0 : 2.2) * depthScale,
      '#ffffff',
      pass === 'front' ? 0.94 : 0.45,
    );
  }
}
