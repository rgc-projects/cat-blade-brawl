/**
 * ⚡ 武器动静分离附魔引擎（Silhouette-First Luxury · AAA 阶数视觉层级）
 *
 * 借鉴《哈迪斯 (Hades)》《死亡细胞 (Dead Cells)》高阶神兵附魔铁律——「剪影优先、绝不糊身」：
 * 1. 本体绝对清晰（Core vs. Aura Split）：彻底移除横穿武器正面的杂乱螺旋金带、大号绕身金球与粗重法环；
 *    T4 神阶的核心尊贵标识（鎏金星轨法环 + 锋锐微光翼）严格绘制于武器**后景层**，让武器主体 100% 锐利立于最前！
 * 2. 紧贴轴线的精奢前景点缀：仅保留沿刀脊/导轨滑过的极细流光扫芒、武器锋尖/枪口的珠宝级四芒星闪，以及 2 枚自锋尖轻逸的极细金芒余烬。
 * 3. 清晰阶数阶梯：
 *    - T1/T2：原生武器特征动态（电弧/导轨/晶核脉冲）
 *    - T3 史诗：1.04× 体量 + 紫韵核心微脉 + 锋尖细紫芒
 *    - T4 神阶：1.12× 体量 + 背后鎏金星轨法环 & 锋锐微翼 + 流金扫芒 + 锋尖鎏金白钻星闪 + 2 枚逸散微芒
 *    - 神阶+N 超限：1.16× 体量 + 背后双轴幻彩星轨法环 + 幻彩扫芒
 * 4. 零 shadowBlur、零运行时 setLineDash：6 把满阶同屏稳跑 < 0.5ms。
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
    arcStartU: 0.28, arcEndU: 0.92, arcSpanV: 0.24,
    shimmerStartU: 0.26, shimmerEndU: 0.95, shimmerV: 0.48,
    accent: '#38bdf8', secondary: '#e0f2fe',
    signatureFx: ['blade_shimmer'],
  },
  spear: {
    coreU: 0.78, coreV: 0.50, tipU: 0.96, tipV: 0.50,
    arcStartU: 0.68, arcEndU: 0.94, arcSpanV: 0.22,
    shimmerStartU: 0.65, shimmerEndU: 0.96, shimmerV: 0.50,
    accent: '#facc15', secondary: '#fef9c3',
    signatureFx: ['blade_shimmer', 'electric_arc'],
  },
  dagger: {
    coreU: 0.34, coreV: 0.50, tipU: 0.95, tipV: 0.50,
    arcStartU: 0.34, arcEndU: 0.92, arcSpanV: 0.22,
    shimmerStartU: 0.34, shimmerEndU: 0.95, shimmerV: 0.50,
    accent: '#34d399', secondary: '#d1fae5',
    signatureFx: ['blade_shimmer'],
  },
  scythe: {
    coreU: 0.74, coreV: 0.26, tipU: 0.92, tipV: 0.90,
    arcStartU: 0.68, arcEndU: 0.90, arcSpanV: 0.28,
    shimmerStartU: 0.66, shimmerEndU: 0.94, shimmerV: 0.58,
    accent: '#fb7185', secondary: '#fecdd3',
    signatureFx: ['core_pulse', 'blade_shimmer'],
  },
  arc_coil: {
    coreU: 0.88, coreV: 0.50, tipU: 0.94, tipV: 0.50,
    arcStartU: 0.34, arcEndU: 0.86, arcSpanV: 0.28,
    shimmerStartU: 0.32, shimmerEndU: 0.90, shimmerV: 0.50,
    accent: '#38bdf8', secondary: '#fde047',
    signatureFx: ['electric_arc', 'core_pulse'],
  },
  crossbow: {
    coreU: 0.58, coreV: 0.50, tipU: 0.94, tipV: 0.50,
    arcStartU: 0.36, arcEndU: 0.90, arcSpanV: 0.24,
    shimmerStartU: 0.32, shimmerEndU: 0.94, shimmerV: 0.50,
    accent: '#22d3ee', secondary: '#e0f2fe',
    signatureFx: ['core_pulse', 'rail_stream'],
  },
  shotgun: {
    coreU: 0.42, coreV: 0.46, tipU: 0.94, tipV: 0.42,
    arcStartU: 0.60, arcEndU: 0.94, arcSpanV: 0.22,
    shimmerStartU: 0.30, shimmerEndU: 0.94, shimmerV: 0.44,
    accent: '#fb923c', secondary: '#fef08a',
    signatureFx: ['core_pulse'],
  },
  smg: {
    coreU: 0.50, coreV: 0.34, tipU: 0.95, tipV: 0.44,
    arcStartU: 0.24, arcEndU: 0.84, arcSpanV: 0.18,
    shimmerStartU: 0.22, shimmerEndU: 0.84, shimmerV: 0.30,
    accent: '#22d3ee', secondary: '#f472b6',
    signatureFx: ['rail_stream'],
  },
  thunder_bomb: {
    coreU: 0.68, coreV: 0.50, tipU: 0.94, tipV: 0.50,
    arcStartU: 0.78, arcEndU: 0.95, arcSpanV: 0.30,
    shimmerStartU: 0.44, shimmerEndU: 0.88, shimmerV: 0.50,
    accent: '#facc15', secondary: '#38bdf8',
    signatureFx: ['electric_arc', 'core_pulse'],
  },
  wand: {
    coreU: 0.82, coreV: 0.50, tipU: 0.96, tipV: 0.50,
    arcStartU: 0.64, arcEndU: 0.94, arcSpanV: 0.24,
    shimmerStartU: 0.66, shimmerEndU: 0.95, shimmerV: 0.50,
    accent: '#c084fc', secondary: '#f5d0fe',
    signatureFx: ['crystal_orbit', 'core_pulse'],
  },
  chakram: {
    coreU: 0.50, coreV: 0.50, tipU: 0.92, tipV: 0.50,
    arcStartU: 0.18, arcEndU: 0.82, arcSpanV: 0.26,
    shimmerStartU: 0.18, shimmerEndU: 0.82, shimmerV: 0.50,
    accent: '#e879f9', secondary: '#67e8f9',
    signatureFx: ['self_spin', 'core_pulse'],
  },
  laser_prism: {
    coreU: 0.56, coreV: 0.50, tipU: 0.95, tipV: 0.50,
    arcStartU: 0.24, arcEndU: 0.88, arcSpanV: 0.24,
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
  const ir = r * 0.22;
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
  const idx = Math.floor((timeSec * 2.4 + phase) % palette.length);
  return palette[(idx + palette.length) % palette.length];
}

export function resolveEffectiveBonusTier(bonusTier: number): number {
  const sim = debugOverride?.simulatedBonusTier ?? 0;
  return Math.max(bonusTier, sim);
}

/**
 * 阶数体量缩放（Silhouette Expansion）：
 * - T1/T2: 1.00× 标准尺寸
 * - T3 史诗: 1.04× 精炼强化
 * - T4 神阶: 1.12× 神兵体量（不过度挤占相邻槽位）
 * - 神阶超限 (+N): 1.16× 终极霸气体量
 */
export function getWeaponTierScale(tier: WeaponTier, bonusTier: number): number {
  const effBonus = resolveEffectiveBonusTier(bonusTier);
  if (effBonus > 0) return 1.16;
  if (tier >= 4) return 1.12;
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
 * 武器本体**后景层**动态附魔（严格在 drawImage 武器之前绘制，永不遮挡武器本体轮廓与细节！）
 * - T4 专属：紧致暖金背托柔光 + 护手/核心后方精准鎏金星轨小法环 + 锋锐细长黄金微光翼
 * - 神阶+N：升级为双轴逆向旋转幻彩星轨法环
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
    // 1. 极克制的紧致背托光（低透明小半径，仅作暗底分离，绝不糊成一团黄雾）
    const auraColor = effBonus > 0 ? getPrismaticColor(p.timeSec, p.seed) : '#f59e0b';
    const disc = getGlowDiscSprite(auraColor);
    if (disc) {
      const pulse = 0.92 + Math.sin(p.timeSec * 4.2 + p.seed) * 0.08;
      const cx = p.dx + p.dw * (p.defId === 'chakram' ? 0.5 : Math.min(0.55, cfg.coreU));
      const cy = p.dy + p.dh * cfg.coreV;
      const rx = Math.max(p.dw * 0.28, 12) * pulse;
      const ry = Math.max(p.dh * 0.52, 10) * pulse;
      ctx.globalAlpha = effBonus > 0 ? 0.18 : 0.13;
      ctx.drawImage(disc, cx - rx, cy - ry, rx * 2, ry * 2);
    }

    // 2. T4 后景精致鎏金微翼（修长锋利、紧贴护手后侧，不与其他槽位打架）
    drawGodTierBackVanes(ctx, p, cfg, effBonus);

    // 3. T4 后景鎏金星轨法环（完整优雅地托在武器正后方，绝不横切遮住武器正面！）
    drawGodTierBackAstrolabe(ctx, p, cfg, effBonus);
  }

  // 4. 仅法杖专属（或调试勾选）：晶石绕核背面弧
  drawWandOrbitPass(ctx, p, cfg, 'back', effBonus);

  ctx.restore();
}

/**
 * 武器本体**前景层**动态附魔（严格克制，只做沿刃/导轨的精准细节点缀，100% 保留武器辨识度！）
 */
export function drawWeaponFxFront(ctx: CanvasRenderingContext2D, p: WeaponFxRenderParams): void {
  const cfg = WEAPON_FX_CONFIGS[p.defId];
  if (!cfg) return;
  const effBonus = resolveEffectiveBonusTier(p.bonusTier);
  const isGodTier = p.tier >= 4 || effBonus > 0;
  const t = p.timeSec;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 1. ⚡ 实时紧贴电弧（磁暴电弧圈 / 雷鸣手雷 / 雷霆长枪专属）
  if (hasAtom(cfg, 'electric_arc', p.tier)) {
    drawProceduralElectricArc(ctx, p, cfg, effBonus);
  }

  // 2. 💎 能量芯呼吸微光（克制小光点，绝不遮盖本体细节）
  if (hasAtom(cfg, 'core_pulse', p.tier)) {
    const cx = p.dx + p.dw * cfg.coreU;
    const cy = p.dy + p.dh * cfg.coreV;
    const wave = 0.5 + 0.5 * Math.sin(t * (4.4 + p.tier * 0.6) + p.seed * 2.1);
    const pulseColor =
      effBonus > 0
        ? getPrismaticColor(t, p.seed + 0.4)
        : p.tier === 3
          ? '#c084fc'
          : cfg.accent;
    const disc = getGlowDiscSprite(pulseColor);
    if (disc) {
      const r = (3.2 + p.tier * 0.65 + (p.isStrike ? 2.2 : 0)) * (0.85 + wave * 0.22);
      ctx.globalAlpha = (p.tier >= 3 ? 0.22 : 0.16) * (0.65 + wave * 0.35);
      ctx.drawImage(disc, cx - r, cy - r, r * 2, r * 2);
    }
    if (p.defId === 'laser_prism' || p.defId === 'wand') {
      drawStarSpark(
        ctx,
        cx,
        cy,
        (2.0 + p.tier * 0.35) * (0.72 + wave * 0.32),
        '#ffffff',
        0.52 + wave * 0.34,
        t * 1.3,
      );
    }
  }

  // 3. 🌊 双轨/能量槽充能光粒流（聚能激光柱 / 赛博微冲 / 青光灵弩）
  if (hasAtom(cfg, 'rail_stream', p.tier)) {
    drawRailEnergyStream(ctx, p, cfg, effBonus);
  }

  // 4. ✨ 极细刃身扫芒 + 锋尖珠宝级星闪（不糊武器，一秒立显 T3 紫韵 vs T4 鎏金钻闪！）
  if (hasAtom(cfg, 'blade_shimmer', p.tier)) {
    drawBladeShimmer(ctx, p, cfg, effBonus);
  }

  // 5. 👑 T4 专属：仅 2 枚自锋尖边缘轻飘的极细金芒微粒（Hades 级精奢留白，绝不乱飞糊屏）
  if (isGodTier) {
    drawGodTierTipMotes(ctx, p, cfg, effBonus);
  }

  // 6. 仅法杖专属（或调试勾选）：晶石绕核正面弧
  drawWandOrbitPass(ctx, p, cfg, 'front', effBonus);

  ctx.restore();
}

/**
 * 👑 T4 后景：紧贴护手/机匣后侧的锋利细长黄金微翼（只做背托剪影强化，绝不遮挡武器本体）
 */
function drawGodTierBackVanes(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  effBonus: number,
): void {
  if (p.defId === 'chakram') return;
  const anchorU = Math.max(0.22, Math.min(0.42, cfg.coreU));
  const ax = p.dx + p.dw * anchorU;
  const ay = p.dy + p.dh * 0.5;
  const hover = Math.sin(p.timeSec * 4.6 + p.seed * 1.7) * 1.0;
  const offsetY = Math.max(7.5, p.dh * 0.44) + hover;
  const vaneLen = Math.max(9, p.dw * 0.17);

  const primaryCol = effBonus > 0 ? getPrismaticColor(p.timeSec, p.seed) : '#fbbf24';
  const rimCol = effBonus > 0 ? '#ffffff' : '#fef08a';

  for (const side of [-1, 1] as const) {
    const wy = ay + side * offsetY;
    ctx.fillStyle = primaryCol;
    ctx.globalAlpha = effBonus > 0 ? 0.54 : 0.44;
    ctx.beginPath();
    ctx.moveTo(ax - vaneLen * 0.25, ay + side * (offsetY * 0.62));
    ctx.lineTo(ax + vaneLen * 0.28, wy + side * 3.0);
    ctx.lineTo(ax + vaneLen * 0.95, wy - side * 0.6);
    ctx.lineTo(ax + vaneLen * 0.36, wy + side * 0.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 0.95;
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.moveTo(ax - vaneLen * 0.2, ay + side * (offsetY * 0.64));
    ctx.lineTo(ax + vaneLen * 0.28, wy + side * 3.0);
    ctx.lineTo(ax + vaneLen * 0.92, wy - side * 0.5);
    ctx.stroke();
  }
}

/**
 * 👑 T4 后景：严格位于武器背后的精致鎏金星轨法环（零 setLineDash、零正面遮挡！）
 * - T4 神阶：单环双对称断弧 + 2 枚旋转细钻节点，托衬武器如神兵出鞘
 * - 神阶+N：双轴逆向旋转幻彩星轨法环
 */
function drawGodTierBackAstrolabe(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  effBonus: number,
): void {
  const isRound = p.defId === 'chakram' || p.defId === 'thunder_bomb';
  const anchorU = isRound ? 0.5 : Math.max(0.28, Math.min(0.52, cfg.coreU));
  const cx = p.dx + p.dw * anchorU;
  const cy = p.dy + p.dh * 0.5;
  const baseR = isRound ? Math.max(13, p.dw * 0.48) : Math.max(10.5, Math.min(14.5, p.dh * 0.66));

  const rings =
    effBonus > 0
      ? [
          { r: baseR, speed: 1.9, col: getPrismaticColor(p.timeSec, 0), tilt: 0.26, squeeze: 0.72 },
          { r: baseR * 1.12, speed: -2.4, col: getPrismaticColor(p.timeSec, 1.5), tilt: -0.34, squeeze: 0.66 },
        ]
      : [{ r: baseR, speed: 1.8, col: '#fbbf24', tilt: 0.18, squeeze: isRound ? 1.0 : 0.74 }];

  for (const ring of rings) {
    const rot = p.timeSec * ring.speed + p.seed * 2.1;
    const rx = ring.r * ring.squeeze;
    const ry = ring.r;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ring.tilt);

    // 精致细双弧星轨（分段画弧替代 setLineDash，更丝滑且零性能开销）
    ctx.strokeStyle = ring.col;
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    ctx.globalAlpha = effBonus > 0 ? 0.62 : 0.54;
    for (let k = 0; k < 2; k++) {
      const a0 = rot + k * Math.PI + 0.22;
      const a1 = rot + k * Math.PI + Math.PI - 0.22;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, a0, a1);
      ctx.stroke();
    }

    // 2 枚精致对称星轨节点
    for (let k = 0; k < 2; k++) {
      const a = rot + k * Math.PI;
      drawStarSpark(ctx, Math.cos(a) * rx, Math.sin(a) * ry, 2.2, '#fef9c3', 0.78, 0);
    }
    ctx.restore();
  }
}

/**
 * 👑 T4 专属：仅 2 枚自锋尖边缘轻飘的极细鎏金菱芒（绝不挡武器主体）
 */
function drawGodTierTipMotes(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  effBonus: number,
): void {
  const count = effBonus > 0 ? 3 : 2;
  const tipX = p.dx + p.dw * cfg.tipU;
  const tipY = p.dy + p.dh * cfg.tipV;
  for (let i = 0; i < count; i++) {
    const life = (p.timeSec * 0.95 + i / count + p.seed * 0.41) % 1;
    const dirY = i % 2 === 0 ? -1 : 1;
    const ox = tipX - life * 10 + Math.sin(life * 5 + i) * 1.5;
    const oy = tipY + dirY * (3.5 + life * 7.5);
    const alpha = Math.sin(life * Math.PI) * 0.78;
    const size = (1 - life * 0.4) * (effBonus > 0 ? 2.1 : 1.75);
    const col = effBonus > 0 ? getPrismaticColor(p.timeSec, i * 0.9) : i % 2 === 0 ? '#fde047' : '#ffffff';
    drawStarSpark(ctx, ox, oy, size, col, alpha, life * 1.8);
  }
}

function drawProceduralElectricArc(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  effBonus: number,
): void {
  const tick = Math.floor(p.timeSec * (12 + p.tier * 1.6) + p.seed * 7);
  const isJawArc = p.defId === 'thunder_bomb';
  const strands = p.defId === 'arc_coil' && p.tier >= 3 ? 2 : 1;
  const arcColor = effBonus > 0 ? getPrismaticColor(p.timeSec, p.seed) : cfg.accent;
  const secColor = p.tier >= 4 ? '#fde047' : cfg.secondary;

  const x0 = p.dx + p.dw * cfg.arcStartU;
  const x1 = p.dx + p.dw * cfg.arcEndU;
  const spanY = Math.max(3.5, p.dh * cfg.arcSpanV * 0.72);

  for (let s = 0; s < strands; s++) {
    const segs = isJawArc ? 5 : 6;
    const baseSeed = tick * 31 + s * 97 + Math.round(p.seed * 19);

    ctx.beginPath();
    if (isJawArc) {
      const startX = x0;
      const startY = p.dy + p.dh * 0.24;
      const endX = x0;
      const endY = p.dy + p.dh * 0.76;
      ctx.moveTo(startX, startY);
      for (let i = 1; i < segs; i++) {
        const u = i / segs;
        const bulge = Math.sin(u * Math.PI) * (p.dw * 0.13);
        const jitterX = (hash01(baseSeed + i * 13) - 0.35) * (p.dw * 0.08);
        const jitterY = (hash01(baseSeed + i * 29) - 0.5) * 2.2;
        ctx.lineTo(startX + bulge + jitterX, startY + (endY - startY) * u + jitterY);
      }
      ctx.lineTo(endX, endY);
    } else {
      const laneOffset = strands === 1 ? 0 : (s === 0 ? -0.3 : 0.3) * spanY;
      const yMid = p.dy + p.dh * 0.5 + laneOffset;
      ctx.moveTo(x0, yMid);
      for (let i = 1; i < segs; i++) {
        const u = i / segs;
        const px = x0 + (x1 - x0) * u;
        const amp = spanY * (0.38 + (p.isStrike ? 0.22 : 0));
        const py = yMid + (hash01(baseSeed + i * 17) - 0.5) * 2 * amp;
        ctx.lineTo(px, py);
      }
      ctx.lineTo(x1, p.dy + p.dh * 0.5);
    }

    ctx.strokeStyle = s % 2 === 0 ? arcColor : secColor;
    ctx.lineWidth = (p.tier >= 4 ? 1.65 : 1.35) + (p.isStrike ? 0.5 : 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.65;
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.75;
    ctx.globalAlpha = 0.88;
    ctx.stroke();
  }
}

function drawRailEnergyStream(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  effBonus: number,
): void {
  const isLaser = p.defId === 'laser_prism';
  const count = p.tier >= 3 ? 2 : 1;
  const speed = 1.15 + p.tier * 0.22 + (p.isStrike ? 1.0 : 0);
  const startX = p.dx + p.dw * cfg.shimmerStartU;
  const endX = p.dx + p.dw * cfg.shimmerEndU;
  const col = effBonus > 0 ? getPrismaticColor(p.timeSec, p.seed) : cfg.accent;

  for (let i = 0; i < count; i++) {
    const phase = (p.timeSec * speed + i / count + p.seed * 0.37) % 1;
    const x = startX + (endX - startX) * phase;
    const alpha = Math.sin(phase * Math.PI);
    const len = 4.2 + p.tier * 1.0;

    if (isLaser) {
      for (const railV of [0.28, 0.72]) {
        const y = p.dy + p.dh * railV;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.9;
        ctx.lineCap = 'round';
        ctx.globalAlpha = alpha * 0.78;
        ctx.beginPath();
        ctx.moveTo(x - len, y);
        ctx.lineTo(x + len * 0.35, y);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.95;
        ctx.globalAlpha = alpha * 0.92;
        ctx.beginPath();
        ctx.moveTo(x - len * 0.5, y);
        ctx.lineTo(x + len * 0.35, y);
        ctx.stroke();
      }
    } else {
      const y = p.dy + p.dh * cfg.shimmerV;
      ctx.strokeStyle = i % 2 === 0 ? col : cfg.secondary;
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.globalAlpha = alpha * 0.8;
      ctx.beginPath();
      ctx.moveTo(x - len, y);
      ctx.lineTo(x + len * 0.35, y);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.95;
      ctx.globalAlpha = alpha * 0.92;
      ctx.beginPath();
      ctx.moveTo(x - len * 0.45, y);
      ctx.lineTo(x + len * 0.35, y);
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
  const period = p.tier >= 4 ? 1.35 : p.tier >= 3 ? 1.85 : 2.6;
  const cycle = ((p.timeSec + p.seed * 0.73) % period) / period;
  const startX = p.dx + p.dw * cfg.shimmerStartU;
  const endX = p.dx + p.dw * cfg.shimmerEndU;
  const y = p.dy + p.dh * cfg.shimmerV;

  // 极细斜切流光扫芒（绝不糊住刃面，只在滑过瞬间亮起一道精致金属折光）
  if (cycle < 0.42) {
    const u = cycle / 0.42;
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
    ctx.strokeStyle = col;
    ctx.lineWidth = p.tier >= 4 ? 2.4 : 1.7;
    ctx.lineCap = 'round';
    ctx.globalAlpha = intensity * (p.tier >= 4 ? 0.68 : 0.48);
    ctx.beginPath();
    ctx.moveTo(sx - 3.6, y + 3.0);
    ctx.lineTo(sx + 3.6, y - 3.0);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = intensity * 0.88;
    ctx.beginPath();
    ctx.moveTo(sx - 2.6, y + 2.2);
    ctx.lineTo(sx + 2.6, y - 2.2);
    ctx.stroke();
  }

  // T3：精致紫韵微闪；T4：珠宝级四芒鎏金钻闪（锚定在锋尖/枪口端点，让每把武器轮廓更锐利！）
  if (p.tier >= 3) {
    const tipX = p.dx + p.dw * cfg.tipU;
    const tipY = p.dy + p.dh * cfg.tipV;
    const twinkle = 0.5 + 0.5 * Math.sin(p.timeSec * 5.8 + p.seed * 3.1);
    const r = (p.tier >= 4 ? 4.8 : 2.8) * (0.7 + twinkle * 0.38);
    const sparkCol =
      effBonus > 0
        ? getPrismaticColor(p.timeSec, 0.5)
        : p.tier >= 4
          ? '#fde047'
          : '#d8b4fe';
    drawStarSpark(ctx, tipX, tipY, r, sparkCol, 0.62 + twinkle * 0.32, p.timeSec * 1.4);
    drawStarSpark(ctx, tipX, tipY, r * 0.52, '#ffffff', 0.92, p.timeSec * 1.4);
  }
}

/**
 * 仅紫晶法杖专属（或调试强制勾选）：2 枚迷你星晶绕法杖晶尖轻盈公转
 */
function drawWandOrbitPass(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  pass: 'back' | 'front',
  effBonus: number,
): void {
  const isWandCrystal = cfg.signatureFx.includes('crystal_orbit');
  const isForceOrbit = Boolean(debugOverride?.extraAtoms?.includes('crystal_orbit'));
  if (!isWandCrystal && !isForceOrbit) return;

  const count = effBonus > 0 ? 3 : 2;
  const cx = p.dx + p.dw * cfg.coreU;
  const cy = p.dy + p.dh * cfg.coreV;
  const orbitRx = Math.max(8, p.dh * 0.38);
  const orbitRy = Math.max(4.5, p.dh * 0.24);
  const speed = 2.8 + (p.isStrike ? 2.2 : 0);

  for (let i = 0; i < count; i++) {
    const ang = p.timeSec * speed + (i / count) * Math.PI * 2 + p.seed * 1.9;
    const depthSin = Math.sin(ang);
    if (pass === 'back' && depthSin >= 0) continue;
    if (pass === 'front' && depthSin < 0) continue;

    const ox = cx + Math.cos(ang) * orbitRx;
    const oy = cy + depthSin * orbitRy;
    const depthScale = 0.74 + (depthSin + 1) * 0.26;
    const orbCol = effBonus > 0 ? getPrismaticColor(p.timeSec, i * 1.1) : cfg.accent;

    drawStarSpark(
      ctx,
      ox,
      oy,
      2.1 * depthScale,
      pass === 'front' ? '#ffffff' : orbCol,
      pass === 'front' ? 0.9 : 0.45,
      ang * 0.5,
    );
  }
}
