/**
 * ⚡ 武器动静分离附魔引擎（Socket + Composable Atomic FX Modules）
 *
 * 架构原则：
 * 1. 动静分离：静态 PNG 只保留高明度金属材质与常驻底光；所有跳动电弧、流光扫芒、晶屑公转、神阶星轨均挂在局部 Socket 实时渲染。
 * 2. 零 shadowBlur 性能铁律：全部采用预烘焙 48×48 柔光碟 + `globalCompositeOperation = 'lighter'` 加法混合，6 把 T4 神阶满载依然稳跑 165 FPS。
 * 3. 双轨驱动：
 *    - 每把武器拥有专属招牌动效组合（如磁暴电弧圈/雷鸣手雷 T1 即带 14Hz 实时跳跃电弧，星环飞刃待机自转，聚能激光柱双轨充能流）
 *    - 全武器共享 T1 → T2 → T3 → T4 神阶 → 神阶超限(+N) 逐阶觉醒视觉进化（含 3D 前后景深环绕星珠！）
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
  /** 开发期临时模拟神阶超限 +N（如 +3 预览星金幻彩流光） */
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
  /** 能量核心归一化挂点 (0..1) */
  readonly coreU: number;
  readonly coreV: number;
  /** 锋尖/枪口归一化挂点 (0..1) */
  readonly tipU: number;
  readonly tipV: number;
  /** 电弧跳跃归一化区间 (startU..endU) 与纵向振幅 */
  readonly arcStartU: number;
  readonly arcEndU: number;
  readonly arcSpanV: number;
  /** 扫光归一化区间 */
  readonly shimmerStartU: number;
  readonly shimmerEndU: number;
  readonly shimmerV: number;
  /** 主能量发光色 */
  readonly accent: string;
  /** 次级高光色 */
  readonly secondary: string;
  /** 专属招牌动效（T1 即生效） */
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
    coreU: 0.80, coreV: 0.50, tipU: 0.96, tipV: 0.50,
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
    coreU: 0.60, coreV: 0.50, tipU: 0.94, tipV: 0.50,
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
    coreU: 0.50, coreV: 0.32, tipU: 0.95, tipV: 0.44,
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

// 预烘焙 48×48 Additive 柔光碟缓存（替代昂贵的 shadowBlur）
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
  // 纯彩色柔和辉光碟（去白芯过曝，叠加时绝不糊掉武器金属轮廓）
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

/** 轻量确定性伪随机（0..1），用于 14Hz 阶跃跳跃电弧，零 GC 分配 */
function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/** 绘制锐利四芒星闪 */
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

/** 依据时间返回神阶超限（神阶+N）的星金幻彩色 */
function getPrismaticColor(timeSec: number, phase = 0): string {
  const palette = ['#fde047', '#38bdf8', '#e879f9', '#fb7185'];
  const idx = Math.floor((timeSec * 2.6 + phase) % palette.length);
  return palette[(idx + palette.length) % palette.length];
}

function resolveEffectiveBonusTier(bonusTier: number): number {
  const sim = debugOverride?.simulatedBonusTier ?? 0;
  return Math.max(bonusTier, sim);
}

function hasAtom(cfg: WeaponFxConfig, atom: WeaponFxAtomId, tier: WeaponTier): boolean {
  if (cfg.signatureFx.includes(atom)) return true;
  if (debugOverride?.extraAtoms?.includes(atom)) return true;
  if (atom === 'core_pulse' && tier >= 2) return true;
  if (atom === 'blade_shimmer' && tier >= 3) return true;
  return false;
}

/** 供 weaponSprites 判断该武器本体是否需要待机自转（如星环飞刃） */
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
 * 武器本体**后景层**动态附魔（在 drawImage 武器之前绘制：T4 神阶外辉光环 + 3D 环绕星珠后半段）
 */
export function drawWeaponFxBack(ctx: CanvasRenderingContext2D, p: WeaponFxRenderParams): void {
  const cfg = WEAPON_FX_CONFIGS[p.defId];
  if (!cfg) return;
  const effBonus = resolveEffectiveBonusTier(p.bonusTier);
  const forceOrbs = Boolean(debugOverride?.extraAtoms?.includes('crystal_orbit'));
  const hasTier4 = p.tier >= 4 || effBonus > 0;
  if (!hasTier4 && !forceOrbs && !cfg.signatureFx.includes('crystal_orbit')) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 1. T4 神阶 / 超限神阶：克制优雅的流金/幻彩背光晕（清晰衬托金属轮廓，绝不发白过曝）
  if (hasTier4) {
    const auraColor = effBonus > 0 ? getPrismaticColor(p.timeSec, p.seed) : '#f59e0b';
    const disc = getGlowDiscSprite(auraColor);
    if (disc) {
      const pulse = 0.9 + Math.sin(p.timeSec * 4.8 + p.seed) * 0.1;
      const cx = p.dx + p.dw * cfg.coreU;
      const cy = p.dy + p.dh * cfg.coreV;
      const rx = Math.max(p.dw * 0.44, 18) * pulse;
      const ry = Math.max(p.dh * 0.68, 15) * pulse;
      ctx.globalAlpha = effBonus > 0 ? 0.30 : 0.24;
      ctx.drawImage(disc, cx - rx, cy - ry, rx * 2, ry * 2);
    }
  }

  // 2. 3D 环绕星珠/晶屑（后半轨道：sin(angle) < 0 时穿过武器背面，产生真实立体遮挡！）
  drawOrbitingOrbsPass(ctx, p, cfg, 'back', effBonus);

  ctx.restore();
}

/**
 * 武器本体**前景层**动态附魔（在 drawImage 武器之后绘制：实时跳动电弧、导轨能量流、流光扫芒、能量芯呼吸、3D 星珠前半段）
 */
export function drawWeaponFxFront(ctx: CanvasRenderingContext2D, p: WeaponFxRenderParams): void {
  const cfg = WEAPON_FX_CONFIGS[p.defId];
  if (!cfg) return;
  const effBonus = resolveEffectiveBonusTier(p.bonusTier);
  const t = p.timeSec;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 1. ⚡ 实时 14Hz 程序化跳跃电弧（磁暴电弧圈 / 雷鸣手雷 / 雷霆长枪 T1 即活，升阶增粗增枝！）
  if (hasAtom(cfg, 'electric_arc', p.tier)) {
    drawProceduralElectricArc(ctx, p, cfg, effBonus);
  }

  // 2. 💎 能量芯呼吸光晕 + 晶面锐利闪烁（T1 特征武器 + 全武器 T2+ 激活，克制不糊水晶切面）
  if (hasAtom(cfg, 'core_pulse', p.tier)) {
    const cx = p.dx + p.dw * cfg.coreU;
    const cy = p.dy + p.dh * cfg.coreV;
    const wave = 0.5 + 0.5 * Math.sin(t * (4.6 + p.tier * 0.8) + p.seed * 2.1);
    const pulseColor = effBonus > 0 ? getPrismaticColor(t, p.seed + 0.4) : cfg.accent;
    const disc = getGlowDiscSprite(pulseColor);
    if (disc) {
      const r = (4.2 + p.tier * 1.15 + (p.isStrike ? 3.2 : 0)) * (0.82 + wave * 0.28);
      ctx.globalAlpha = (p.tier >= 3 ? 0.34 : 0.24) * (0.65 + wave * 0.35);
      ctx.drawImage(disc, cx - r, cy - r, r * 2, r * 2);
    }
    if (p.tier >= 2 || p.defId === 'laser_prism' || p.defId === 'wand') {
      drawStarSpark(
        ctx,
        cx,
        cy,
        (2.4 + p.tier * 0.75) * (0.68 + wave * 0.42),
        '#ffffff',
        0.5 + wave * 0.38,
        t * 1.4,
      );
    }
  }

  // 3. 🌊 双轨/能量槽充能光粒流（聚能激光柱 / 赛博微冲 / 青光灵弩 T1 即活！）
  if (hasAtom(cfg, 'rail_stream', p.tier)) {
    drawRailEnergyStream(ctx, p, cfg, effBonus);
  }

  // 4. ✨ 刃身/枪身周期性流光扫芒 + 锋尖星闪（近战刀剑 T1 微光，全武器 T3+ 史诗质变明显增强！）
  if (hasAtom(cfg, 'blade_shimmer', p.tier)) {
    drawBladeShimmer(ctx, p, cfg, effBonus);
  }

  // 5. 🪐 3D 环绕星珠/紫晶晶屑（前半轨道：sin(angle) >= 0，穿过武器正面！）
  drawOrbitingOrbsPass(ctx, p, cfg, 'front', effBonus);

  ctx.restore();
}

function drawProceduralElectricArc(
  ctx: CanvasRenderingContext2D,
  p: WeaponFxRenderParams,
  cfg: WeaponFxConfig,
  effBonus: number,
): void {
  // 14Hz 阶跃时钟（每 ~70ms 跳变一次锐利锯齿折线，清楚露出下方黄金线圈又能明显看到活电流！）
  const tick = Math.floor(p.timeSec * (13 + p.tier * 2.0) + p.seed * 7);
  const isJawArc = p.defId === 'thunder_bomb';
  const strands = p.tier >= 3 || effBonus > 0 || p.defId === 'arc_coil' ? 2 : 1;
  const arcColor = effBonus > 0 ? getPrismaticColor(p.timeSec, p.seed) : cfg.accent;
  const secColor = cfg.secondary;

  const x0 = p.dx + p.dw * cfg.arcStartU;
  const x1 = p.dx + p.dw * cfg.arcEndU;
  const spanY = Math.max(4.5, p.dh * cfg.arcSpanV * 0.85);

  for (let s = 0; s < strands; s++) {
    const segs = isJawArc ? 5 : 6;
    const baseSeed = tick * 31 + s * 97 + Math.round(p.seed * 19);

    ctx.beginPath();
    if (isJawArc) {
      // 雷鸣手雷：沿 C 形夹爪开口上下拉弧（弧形跳动）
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
      // 磁暴电弧圈 & 通用附魔：沿武器轴线在上下线圈之间噼啪跳跃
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

    // 外层主色电辉（精细锐利，不遮挡线圈）
    ctx.strokeStyle = s % 2 === 0 ? arcColor : secColor;
    ctx.lineWidth = (p.tier >= 4 ? 2.2 : 1.7) + (p.isStrike ? 0.7 : 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.72;
    ctx.stroke();

    // 内层纯白白炽电芯
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = p.tier >= 4 ? 1.0 : 0.8;
    ctx.globalAlpha = 0.94;
    ctx.stroke();
  }

  // 磁暴电弧圈顶部电浆球追加随机微弧星点
  if (p.defId === 'arc_coil' || p.tier >= 3) {
    const cx = p.dx + p.dw * cfg.coreU;
    const cy = p.dy + p.dh * cfg.coreV;
    const ang = hash01(tick * 53) * Math.PI * 2;
    const rad = Math.max(4, p.dh * 0.24);
    drawStarSpark(
      ctx,
      cx + Math.cos(ang) * rad,
      cy + Math.sin(ang) * rad,
      2.6 + p.tier * 0.7,
      '#ffffff',
      0.9,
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
      // 聚能激光柱：上下两条导轨同步流向前端的充能光脉！
      for (const railV of [0.28, 0.72]) {
        const y = p.dy + p.dh * railV;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.globalAlpha = alpha * 0.85;
        ctx.beginPath();
        ctx.moveTo(x - len, y);
        ctx.lineTo(x + len * 0.4, y);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(x - len * 0.6, y);
        ctx.lineTo(x + len * 0.4, y);
        ctx.stroke();
      }
    } else {
      const y = p.dy + p.dh * cfg.shimmerV;
      ctx.strokeStyle = i % 2 === 0 ? col : cfg.secondary;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.globalAlpha = alpha * 0.9;
      ctx.beginPath();
      ctx.moveTo(x - len, y);
      ctx.lineTo(x + len * 0.4, y);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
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
  // 周期性流光斜扫（T1 轻柔慢扫，T3/T4 加快加亮！）
  const period = p.tier >= 4 ? 1.15 : p.tier >= 3 ? 1.55 : 2.3;
  const cycle = ((p.timeSec + p.seed * 0.73) % period) / period;
  const startX = p.dx + p.dw * cfg.shimmerStartU;
  const endX = p.dx + p.dw * cfg.shimmerEndU;
  const y = p.dy + p.dh * cfg.shimmerV;

  if (cycle < 0.52) {
    const u = cycle / 0.52;
    const sx = startX + (endX - startX) * u;
    const intensity = Math.sin(u * Math.PI);
    const col = effBonus > 0 ? getPrismaticColor(p.timeSec, u) : p.tier >= 4 ? '#fef08a' : cfg.secondary;
    const disc = getGlowDiscSprite(col);
    if (disc) {
      const r = 5.5 + p.tier * 1.5;
      ctx.globalAlpha = intensity * (p.tier >= 3 ? 0.72 : 0.45);
      ctx.drawImage(disc, sx - r, y - r * 0.55, r * 2, r * 1.1);
    }
    // 斜切锋利高光条
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = p.tier >= 3 ? 2.1 : 1.4;
    ctx.lineCap = 'round';
    ctx.globalAlpha = intensity * (p.tier >= 3 ? 0.92 : 0.65);
    ctx.beginPath();
    ctx.moveTo(sx - 4, y + 3.5);
    ctx.lineTo(sx + 4, y - 3.5);
    ctx.stroke();
  }

  // T3+ 史诗质变 / T4 神阶：锋尖/枪口定时四芒星爆闪！
  if (p.tier >= 3) {
    const tipX = p.dx + p.dw * cfg.tipU;
    const tipY = p.dy + p.dh * cfg.tipV;
    const twinkle = 0.5 + 0.5 * Math.sin(p.timeSec * 6.8 + p.seed * 3.1);
    const r = (p.tier >= 4 ? 6.8 : 4.8) * (0.55 + twinkle * 0.6);
    const sparkCol = effBonus > 0 ? getPrismaticColor(p.timeSec, 0.5) : p.tier >= 4 ? '#fef08a' : '#ffffff';
    drawStarSpark(ctx, tipX, tipY, r, sparkCol, 0.5 + twinkle * 0.48, p.timeSec * 1.8);
    drawStarSpark(ctx, tipX, tipY, r * 0.58, '#ffffff', 0.85, p.timeSec * 1.8);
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

  // 紫晶法杖 T1~T3 绕杖首紫水晶公转；T4 神阶升级为环绕整把武器的黄金/幻彩双星珠（超限+N 升至 3 颗！）
  const count = effBonus > 0 ? 3 : isGodTier ? 2 : 2;
  const cx = isGodTier && !isWandCrystal ? p.dx + p.dw * 0.56 : p.dx + p.dw * cfg.coreU;
  const cy = isGodTier && !isWandCrystal ? p.dy + p.dh * 0.5 : p.dy + p.dh * cfg.coreV;
  const orbitRx = isGodTier && !isWandCrystal ? Math.max(14, p.dw * 0.34) : Math.max(9, p.dh * 0.42);
  const orbitRy = isGodTier && !isWandCrystal ? Math.max(8, p.dh * 0.55) : Math.max(5.5, p.dh * 0.28);
  const speed = (isGodTier ? 3.8 : 2.8) + (p.isStrike ? 2.5 : 0);

  for (let i = 0; i < count; i++) {
    const ang = p.timeSec * speed + (i / count) * Math.PI * 2 + p.seed * 1.9;
    const depthSin = Math.sin(ang);
    if (pass === 'back' && depthSin >= 0) continue;
    if (pass === 'front' && depthSin < 0) continue;

    const ox = cx + Math.cos(ang) * orbitRx;
    const oy = cy + depthSin * orbitRy;
    const depthScale = 0.72 + (depthSin + 1) * 0.28; // 前景大、背景小，真实 3D 感
    const orbCol =
      effBonus > 0
        ? getPrismaticColor(p.timeSec, i * 1.1)
        : isGodTier
          ? '#fde047'
          : cfg.accent;

    const disc = getGlowDiscSprite(orbCol);
    if (disc) {
      const gr = (isGodTier ? 4.8 : 3.8) * depthScale;
      ctx.globalAlpha = pass === 'front' ? 0.58 : 0.32;
      ctx.drawImage(disc, ox - gr, oy - gr, gr * 2, gr * 2);
    }

    // 紧跟星珠的微型拖尾弧点
    const prevAng = ang - 0.24;
    const tx = cx + Math.cos(prevAng) * orbitRx;
    const ty = cy + Math.sin(prevAng) * orbitRy;
    ctx.strokeStyle = orbCol;
    ctx.lineWidth = (isGodTier ? 1.5 : 1.2) * depthScale;
    ctx.lineCap = 'round';
    ctx.globalAlpha = pass === 'front' ? 0.55 : 0.26;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(ox, oy);
    ctx.stroke();

    // 纯白星珠核（精致璀璨，绝不遮挡本体）
    drawStarSpark(
      ctx,
      ox,
      oy,
      (isGodTier ? 2.8 : 2.2) * depthScale,
      '#ffffff',
      pass === 'front' ? 0.92 : 0.45,
      ang * 0.5,
    );
  }
}
