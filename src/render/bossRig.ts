/**
 * 4 大关底首领「与主角 100% 同源技术」实时多关节程序化悬浮骨骼渲染器（V2 史诗重构版）
 *
 * 核心升级：
 * 1. 全首领 3 阶段自然招式动画状态机（windup 蓄力后仰 -> slash/tail_whip/cannon/cast 爆发挥砍/甩尾/齐射 + 刀光残影带 -> recover 平滑收招），
 *    彻底告别僵硬快速抖刀与纯平移！
 * 2. 戏剧化降临入场演出（地面主题召唤法阵 + 升腾光柱 + 从天降落 easeOutBack 落地冲击）。
 * 3. 九尾炎灵狐彻底重构：9 条超大号书法 S 曲线双层烈焰灵尾（占剪影 60%+，背 5 巍峨 + 侧 4 拂曳），
 *    并在释放「九尾烈焰横扫」时实体前伸 1.48× 甩尾鞭击并拖出炽金绯红火焰残影！
 * 4. 零号机械猫神最终 Boss 威压重构：宏大体格 + 6 枚浮游炽天使等离子机械光翼（施法/齐射全展充能）+ 悬空神圣金青光环冠 +
 *    可展开六角零号反应堆胸核 + 带后坐力回弹与炮口充能环的双独立重型轨道炮拳！
 * 5. 零 shadowBlur、零运行时 setLineDash，原生 2K 下单首领渲染仍 <= 0.25ms！
 */

import { EnemyEntity } from '@core/types';

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeOutQuart(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u * u;
}

function easeInOutQuad(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

interface BossAnimPose {
  state: NonNullable<EnemyEntity['bossAnim']>;
  p: number; // 0..1 normalized progress within current anim state
  slashDir: 1 | -1;
  bodyX: number;
  bodyY: number;
  bodyTilt: number;
  sx: number;
  sy: number;
}

function evalBossAnim(e: EnemyEntity, t: number): BossAnimPose {
  const state = e.bossAnim ?? 'idle';
  const max = Math.max(0.08, e.bossAnimMax ?? 0.32);
  const rem = clamp01((e.bossAnimTimer ?? 0) / max);
  const p = state === 'idle' ? 0 : 1 - rem;
  const slashDir: 1 | -1 = e.bossSlashDir === -1 ? -1 : 1;

  // 零号机械猫神专属「神格威严稳态」：取消前后晃动、倾斜与颤抖，仅以沉稳的磁悬浮升降展现最终 Boss 压迫感！
  if (e.kind === 'boss_catgod') {
    let bodyY = 0;
    if (state === 'windup') {
      bodyY = -4.5 * easeInOutQuad(p);
    } else if (state === 'cannon') {
      bodyY = -3.2 * Math.exp(-p * 5.2);
    } else if (state === 'cast') {
      bodyY = -8.5 * Math.sin(p * Math.PI);
    } else if (state === 'ult_charge') {
      bodyY = -12 * easeOutCubic(p);
    } else if (state === 'ult_active') {
      bodyY = -12 + Math.sin(t * 4) * 1.5;
    } else if (state === 'exhaust') {
      bodyY = 4.5 * Math.sin(p * Math.PI);
    } else if (state === 'recover') {
      bodyY = -2.0 * (1 - easeOutCubic(p));
    }
    return { state, p, slashDir, bodyX: 0, bodyY, bodyTilt: 0, sx: 1, sy: 1 };
  }

  let bodyX = 0;
  let bodyY = 0;
  let bodyTilt = Math.sin(e.walkPhase * 0.85) * 0.045;
  let sx = 1;
  let sy = 1;

  if (state === 'windup') {
    const w = easeInOutQuad(p);
    bodyX = -9 * w + Math.sin(t * 58 + e.id) * 1.8 * w;
    bodyY = 3.5 * w;
    bodyTilt = -0.15 * w;
    sx = 1 + 0.06 * w;
    sy = 1 - 0.06 * w;
  } else if (state === 'ult_charge') {
    const w = easeInOutQuad(p);
    if (e.kind === 'boss_samurai') {
      // 影武者居合下蹲按鞘蓄势！
      bodyY = 7.5 * w;
      bodyTilt = -0.1 * w;
      sx = 1 + 0.08 * w;
      sy = 1 - 0.08 * w;
    } else {
      // 九尾炎灵狐 / 终焉双刃机皇：奥义神格升空！
      bodyY = -15 * w;
      bodyTilt = 0;
      sx = 1 - 0.03 * w;
      sy = 1 + 0.05 * w;
    }
  } else if (state === 'ult_active') {
    bodyY = e.kind === 'boss_samurai' ? -2 : -15 + Math.sin(t * 6) * 2.5;
    bodyTilt = e.kind === 'boss_samurai' ? 0.16 : 0;
  } else if (state === 'exhaust') {
    // 大招释放后的喘息散热破绽姿态！
    const ex = Math.sin(p * Math.PI);
    bodyY = 5.5 * ex;
    bodyTilt = 0.06 * ex + Math.sin(t * 8) * 0.025;
    sx = 1 + 0.04 * ex;
    sy = 1 - 0.04 * ex;
  } else if (state === 'slash' || state === 'tail_whip') {
    const snap = easeOutQuart(p);
    const punch = Math.sin(p * Math.PI);
    bodyX = -4 + 18 * snap;
    bodyY = -4 * punch;
    bodyTilt = -0.06 + 0.28 * snap;
    sx = 1 + 0.09 * punch;
    sy = 1 - 0.06 * punch;
  } else if (state === 'cannon') {
    const kick = Math.exp(-p * 5.2);
    bodyX = -11 * kick + Math.sin(t * 68) * 1.4 * kick;
    bodyY = -3 * kick;
    bodyTilt = -0.12 * kick;
    sx = 1 - 0.05 * kick;
    sy = 1 + 0.07 * kick;
  } else if (state === 'cast') {
    const rise = Math.sin(p * Math.PI);
    bodyY = -12 * rise;
    bodyTilt = Math.sin(t * 9) * 0.04 * rise;
    sx = 1 - 0.04 * rise;
    sy = 1 + 0.06 * rise;
  } else if (state === 'recover') {
    const rec = 1 - easeOutCubic(p);
    bodyX = 8 * rec;
    bodyTilt = 0.14 * rec;
  }

  return { state, p, slashDir, bodyX, bodyY, bodyTilt, sx, sy };
}

function drawVisorWithSlash(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c0: string,
  c1: string,
  c2: string,
  slantedFox = false,
): void {
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(x - 2, y - 2, w + 4, h + 4, Math.max(4, h * 0.42));
  ctx.fill();

  const vg = ctx.createLinearGradient(x, y, x + w, y);
  vg.addColorStop(0, c0);
  vg.addColorStop(0.5, c1);
  vg.addColorStop(1, c2);
  ctx.fillStyle = vg;

  if (slantedFox) {
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.14);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w * 0.88, y + h);
    ctx.lineTo(x + w * 0.08, y + h * 0.94);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, Math.max(3, h * 0.38));
    ctx.fill();
  }

  // 主角标志性白色斜反光条
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  const sx = x + w * 0.54;
  ctx.beginPath();
  ctx.moveTo(sx, y + 1);
  ctx.lineTo(sx + Math.max(5, w * 0.17), y + 1);
  ctx.lineTo(sx + Math.max(1, w * 0.04), y + h - 1);
  ctx.lineTo(sx - Math.max(4, w * 0.12), y + h - 1);
  ctx.closePath();
  ctx.fill();
}

function drawBossHoverRing(
  ctx: CanvasRenderingContext2D,
  y: number,
  radius: number,
  primaryCol: string,
  secondaryCol: string,
  t: number,
  phase: number,
  hexMode = false,
): void {
  ctx.save();
  ctx.translate(0, y);
  ctx.scale(1, 0.44);

  ctx.save();
  ctx.rotate(t * (1.2 + phase * 0.45));
  ctx.strokeStyle = primaryCol;
  ctx.lineWidth = phase >= 3 ? 2.8 : 2.2;
  if (hexMode) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  } else {
    for (let k = 0; k < 3; k++) {
      const a0 = (k * Math.PI * 2) / 3 + 0.14;
      ctx.beginPath();
      ctx.arc(0, 0, radius, a0, a0 + (Math.PI * 2) / 3 - 0.28);
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.save();
  ctx.rotate(-t * (1.6 + phase * 0.4));
  ctx.strokeStyle = secondaryCol;
  ctx.lineWidth = 1.6;
  ctx.globalAlpha = 0.78;
  for (let k = 0; k < 4; k++) {
    const a0 = (k * Math.PI) / 2 + 0.18;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.72, a0, a0 + Math.PI / 2 - 0.36);
    ctx.stroke();
  }
  ctx.restore();

  ctx.restore();
}

/** 戏剧化首领降临入场地面召唤法阵 + 冲天召唤光柱 */
function drawBossEntranceSeal(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  t: number,
  introP: number,
): void {
  const primary =
    e.kind === 'boss_samurai'
      ? '#34d399'
      : e.kind === 'boss_fox'
        ? '#fb923c'
        : e.kind === 'boss_catgod'
          ? '#38bdf8'
          : '#f43f5e';
  const accent =
    e.kind === 'boss_catgod' ? '#c084fc' : '#fde047';

  const sealAlpha = introP < 0.78 ? Math.min(1, introP * 2.8) : Math.max(0, (1 - introP) / 0.22);
  const sealR = r * (1.1 + easeOutCubic(Math.min(1, introP * 1.45)) * 1.15);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = sealAlpha * 0.88;

  // 1. 地面透视召唤星阵
  ctx.save();
  ctx.translate(0, r * 0.84);
  ctx.scale(1, 0.45);

  ctx.strokeStyle = primary;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, sealR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.rotate(t * 2.8);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.2;
  const sides = e.kind === 'boss_catgod' ? 6 : e.kind === 'boss_fox' ? 5 : 4;
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const px = Math.cos(a) * sealR * 0.88;
    const py = Math.sin(a) * sealR * 0.88;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = primary;
  ctx.globalAlpha = sealAlpha * 0.2;
  ctx.beginPath();
  ctx.arc(0, 0, sealR * 0.82, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. 降临光幕光柱（落地瞬间达到最亮后消散）
  const beamFade = introP < 0.68 ? 0.55 + introP * 0.55 : Math.max(0, (1 - introP) / 0.32);
  const beamW = r * (0.95 + (1 - beamFade) * 0.65);
  const beamGrad = ctx.createLinearGradient(0, r * 0.8, 0, -240);
  beamGrad.addColorStop(0, primary);
  beamGrad.addColorStop(0.55, accent);
  beamGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = beamGrad;
  ctx.globalAlpha = beamFade * 0.32;
  ctx.fillRect(-beamW * 0.5, -240, beamW, 240 + r * 0.8);

  // 中央纯白降临核心射线
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = beamFade * 0.52;
  ctx.fillRect(-beamW * 0.14, -220, beamW * 0.28, 220 + r * 0.8);

  ctx.restore();
}

/** 挥砍/甩尾实时跟随刀锋的炫彩硬边残影弧带（无 shadowBlur！） */
function drawLocalSmearArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  startAng: number,
  endAng: number,
  outerColor: string,
  innerColor: string,
  thickness: number,
  alpha: number,
): void {
  if (alpha <= 0.03) return;
  const steps = 12;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';

  // 外层炫彩渐细弧带
  ctx.fillStyle = outerColor;
  ctx.globalAlpha = alpha * 0.72;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = startAng + (endAng - startAng) * u;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const u = i / steps;
    const a = startAng + (endAng - startAng) * u;
    const taper = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 0.7);
    const rr = Math.max(8, radius - thickness * taper);
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();

  // 内层高亮白金核心弧
  ctx.fillStyle = innerColor;
  ctx.globalAlpha = alpha * 0.94;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = startAng + (endAng - startAng) * (0.18 + u * 0.82);
    const x = Math.cos(a) * (radius - 1);
    const y = Math.sin(a) * (radius - 1);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const u = i / steps;
    const a = startAng + (endAng - startAng) * (0.18 + u * 0.82);
    const taper = Math.sin(Math.PI * u);
    const rr = Math.max(8, radius - thickness * 0.36 * taper);
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFloatingPaw(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pawR: number,
  fillCol: string,
  cuffCol: string,
  strokeCol: string,
): void {
  ctx.fillStyle = fillCol;
  ctx.beginPath();
  ctx.arc(x, y, pawR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.strokeStyle = cuffCol;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x, y, pawR * 0.56, 0, Math.PI * 2);
  ctx.stroke();
}

/**
 * 统一入口：绘制全部 4 位主角级实时多关节程序化首领
 */
export function drawLiveBossRig(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  bodyCol: string,
  t: number,
): boolean {
  const isHit = bodyCol === '#ffffff';
  const isSil = bodyCol === '#334155';
  const isChill = bodyCol === '#7dd3fc';
  const phase = e.bossPhase ?? 1;
  const anim = evalBossAnim(e, t);

  // 首领入场降临进度计算（从空中 y-175 落下，0.66 处着陆压扁回弹）
  const hasIntro = !isSil && Boolean(e.bossIntroTimer && e.bossIntroTimer > 0 && e.bossIntroMax);
  const introP = hasIntro ? clamp01(1 - (e.bossIntroTimer ?? 0) / Math.max(0.1, e.bossIntroMax ?? 1.25)) : 1;
  let dropY = 0;
  let introSx = 1;
  let introSy = 1;
  if (hasIntro) {
    if (introP < 0.66) {
      const fallU = easeOutCubic(introP / 0.66);
      dropY = -(1 - fallU) * 185;
      introSx = 0.88 + 0.12 * fallU;
      introSy = 1.14 - 0.14 * fallU;
    } else {
      const landU = (introP - 0.66) / 0.34;
      const squash = Math.sin(landU * Math.PI) * (1 - landU * 0.5);
      introSx = 1 + 0.16 * squash;
      introSy = 1 - 0.14 * squash;
    }
  }

  const hoverBob =
    hasIntro && introP < 0.66
      ? 0
      : e.kind === 'boss_catgod'
        ? Math.sin(t * 2.3 + e.id) * 1.6
        : Math.sin(t * 4.0 + e.id) * 3.5;

  ctx.save();

  // 0. 戏剧化降临入场地面召唤法阵 + 冲天光柱
  if (hasIntro && !isHit) {
    drawBossEntranceSeal(ctx, e, r, t, introP);
  }

  // 1. 脚下悬浮星阵（在本体悬浮前绘制，紧贴地面视角）
  if (!isHit && !isSil) {
    const ringScale = hasIntro ? easeOutBack(Math.min(1, introP * 1.5)) : 1;
    ctx.save();
    ctx.scale(ringScale, ringScale);
    if (e.kind === 'boss_samurai') {
      drawBossHoverRing(
        ctx,
        r * 0.82,
        r * 1.2,
        phase >= 3 ? '#fde047' : 'rgba(52, 211, 153, 0.84)',
        'rgba(251, 191, 36, 0.74)',
        t,
        phase,
        false,
      );
    } else if (e.kind === 'boss_fox') {
      drawBossHoverRing(
        ctx,
        r * 0.86,
        r * 1.28,
        'rgba(251, 146, 60, 0.86)',
        'rgba(244, 63, 94, 0.78)',
        t,
        phase,
        false,
      );
    } else if (e.kind === 'boss_catgod') {
      drawBossHoverRing(
        ctx,
        r * 0.92,
        r * 1.4,
        phase >= 3 ? 'rgba(192, 132, 252, 0.9)' : 'rgba(56, 189, 248, 0.88)',
        'rgba(253, 224, 71, 0.8)',
        t,
        phase,
        true,
      );
    } else if (e.kind === 'boss') {
      drawBossHoverRing(
        ctx,
        r * 0.84,
        r * 1.22,
        'rgba(244, 63, 94, 0.86)',
        'rgba(251, 191, 36, 0.78)',
        t,
        phase,
        false,
      );
    }
    ctx.restore();
  }

  // 2. 应用自然动作躯干位移 / 前倾 / 压伸形变 / 降临高度
  ctx.translate(anim.bodyX, hoverBob + anim.bodyY + dropY);
  ctx.rotate(anim.bodyTilt);
  ctx.scale(anim.sx * introSx, anim.sy * introSy);

  switch (e.kind) {
    case 'boss_samurai':
      drawSamuraiBossRig(ctx, e, r, t, phase, anim, isHit, isSil, isChill);
      break;
    case 'boss_fox':
      drawNineTailFoxBossRig(ctx, e, r, t, phase, anim, isHit, isSil, isChill);
      break;
    case 'boss_catgod':
      drawCatGodBossRig(ctx, e, r, t, phase, anim, isHit, isSil, isChill);
      break;
    case 'boss':
      drawTwinBladeEmperorRig(ctx, e, r, t, phase, anim, isHit, isSil, isChill);
      break;
    default:
      ctx.restore();
      return false;
  }

  ctx.restore();
  return true;
}

// ============================================================================
// 1. CH.01 夜竹幽林 · 竹林影武者（主角同源猫武士大将 + 3阶段自然拔刀挥劈 + 翡翠刀光拖影带）
// ============================================================================
function drawSamuraiBossRig(
  ctx: CanvasRenderingContext2D,
  _e: EnemyEntity,
  r: number,
  t: number,
  phase: number,
  anim: BossAnimPose,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 20;
  const ink = isHit ? '#ffffff' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);
  const earTwitch = Math.sin(t * 6.5) * 1.4;
  const capeWave = Math.sin(t * 7.8) * 5 * S + (anim.state === 'slash' ? -6 * S : 0);

  // 1. 背后物理飘动羽织长围巾
  ctx.fillStyle = fill('#0f766e');
  ctx.beginPath();
  ctx.moveTo(-6 * S, 1 * S);
  ctx.quadraticCurveTo(-20 * S, -4 * S + capeWave * 0.4, -31 * S, 4 * S + capeWave);
  ctx.quadraticCurveTo(-22 * S, 13 * S + capeWave * 0.6, -7 * S, 9 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#34d399');
  ctx.lineWidth = 2;
  ctx.stroke();

  // 2. 背后斜挂刀鞘/副太刀
  ctx.save();
  ctx.rotate(-0.62 + Math.sin(t * 3.5) * 0.04);
  ctx.fillStyle = fill('#1e293b');
  ctx.beginPath();
  ctx.roundRect(-27 * S, -2.2 * S, 54 * S, 4.4 * S, 2 * S);
  ctx.fill();
  ctx.strokeStyle = stroke('#34d399');
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = fill('#fbbf24');
  ctx.fillRect(-13 * S, -5.2 * S, 3.6 * S, 10.4 * S);
  ctx.restore();

  // 3. 躯干大将战甲 + 悬浮双肩叠甲
  ctx.fillStyle = fill('#132a2e');
  ctx.beginPath();
  ctx.roundRect(-12.5 * S, -1 * S, 25 * S, 18.5 * S, 7 * S);
  ctx.fill();
  ctx.strokeStyle = stroke('#34d399');
  ctx.lineWidth = 2.4;
  ctx.stroke();

  const pBob = Math.sin(t * 6.8) * 1.8 * S;
  for (const sign of [-1, 1]) {
    ctx.fillStyle = fill('#475569');
    ctx.beginPath();
    ctx.roundRect(sign * 13.5 * S - 5 * S, -2.5 * S + pBob, 10 * S, 9 * S, 3 * S);
    ctx.fill();
    ctx.strokeStyle = stroke('#34d399');
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  if (!isHit && !isSil) {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-8 * S, 2 * S);
    ctx.lineTo(8 * S, 14 * S);
    ctx.moveTo(8 * S, 2 * S);
    ctx.lineTo(-8 * S, 14 * S);
    ctx.stroke();
  }
  ctx.fillStyle = fill('#34d399');
  ctx.beginPath();
  ctx.moveTo(0, 2.5 * S);
  ctx.lineTo(5.2 * S, 8 * S);
  ctx.lineTo(0, 13.5 * S);
  ctx.lineTo(-5.2 * S, 8 * S);
  ctx.closePath();
  ctx.fill();
  if (!isHit && !isSil) {
    ctx.fillStyle = '#ecfdf5';
    ctx.beginPath();
    ctx.moveTo(0, 5 * S);
    ctx.lineTo(2.6 * S, 8 * S);
    ctx.lineTo(0, 11 * S);
    ctx.lineTo(-2.6 * S, 8 * S);
    ctx.closePath();
    ctx.fill();
  }

  // 4. 猫影武士头部 + 尖猫耳 + 绯红领巾 + 渐变护目镜
  ctx.fillStyle = fill('#475569');
  ctx.beginPath();
  ctx.arc(0, -10 * S, 13 * S, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  for (const sign of [-1, 1]) {
    ctx.fillStyle = fill('#475569');
    ctx.beginPath();
    ctx.moveTo(sign * 3.5 * S, -20 * S);
    ctx.lineTo(sign * 13 * S, -29 * S + earTwitch);
    ctx.lineTo(sign * 12.5 * S, -15 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = fill('#34d399');
    ctx.beginPath();
    ctx.moveTo(sign * 5.5 * S, -19.5 * S);
    ctx.lineTo(sign * 11 * S, -25.5 * S + earTwitch);
    ctx.lineTo(sign * 10.5 * S, -16.5 * S);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = fill('#e11d48');
  ctx.beginPath();
  ctx.roundRect(-11 * S, -2 * S, 22 * S, 4.4 * S, 2.2 * S);
  ctx.fill();
  ctx.strokeStyle = stroke('#fda4af');
  ctx.lineWidth = 1.4;
  ctx.stroke();

  if (!isHit && !isSil) {
    drawVisorWithSlash(
      ctx,
      -9 * S,
      -13.5 * S,
      20 * S,
      6.4 * S,
      phase >= 3 ? '#f43f5e' : '#10b981',
      phase >= 3 ? '#fef08a' : '#ecfdf5',
      phase >= 3 ? '#fbbf24' : '#34d399',
    );
  }

  // 5. 宽檐赛博竹笠
  ctx.fillStyle = fill('#334155');
  ctx.beginPath();
  ctx.moveTo(-27 * S, -16.5 * S);
  ctx.quadraticCurveTo(0, -33 * S, 27 * S, -16.5 * S);
  ctx.quadraticCurveTo(0, -11.5 * S, -27 * S, -16.5 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.strokeStyle = stroke('#34d399');
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-25.5 * S, -16.5 * S);
  ctx.quadraticCurveTo(0, -12 * S, 25.5 * S, -16.5 * S);
  ctx.stroke();

  ctx.fillStyle = fill('#fbbf24');
  ctx.beginPath();
  ctx.moveTo(0, -33 * S);
  ctx.lineTo(3.5 * S, -24.5 * S);
  ctx.lineTo(-3.5 * S, -24.5 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 6. 3 阶段自然挥砍居合太刀（慢蓄收刀 -> 175° 丝滑大弧挥劈 + 翡翠残影弧带 -> 柔和回防）
  const idleAng = -0.22 + Math.sin(t * 3.4) * 0.06;
  const dir = anim.slashDir;
  let bladeAng = idleAng;
  let handX = 13 * S;
  let handY = 6 * S + Math.sin(t * 4.5) * 1.4 * S;
  let smearAlpha = 0;
  let smearStart = 0;
  let smearEnd = 0;

  if (anim.state === 'windup') {
    const w = easeInOutQuad(anim.p);
    bladeAng = idleAng + (-1.52 * dir - idleAng) * w;
    handX = (13 - 9 * w) * S;
    handY = (6 + (dir > 0 ? -7 : 6) * w) * S;
  } else if (anim.state === 'ult_charge') {
    // 奥义「瞬狱·千竹次元斩」按鞘居合蓄势姿态！
    bladeAng = -0.05;
    handX = 2 * S;
    handY = 11 * S;
  } else if (anim.state === 'ult_active') {
    bladeAng = -0.85 + Math.sin(t * 32) * 0.45;
    handX = 16 * S;
    handY = 4 * S;
    smearAlpha = 0.85;
    smearStart = bladeAng - 1.35;
    smearEnd = bladeAng;
  } else if (anim.state === 'exhaust') {
    bladeAng = 0.82;
    handX = 11 * S;
    handY = 11 * S;
  } else if (anim.state === 'slash') {
    const s = easeOutQuart(anim.p);
    const fromA = -1.52 * dir;
    const toA = 1.48 * dir;
    bladeAng = fromA + (toA - fromA) * s;
    handX = (5 + 14 * s) * S;
    handY = (4 + 3 * dir * s) * S;
    smearAlpha = Math.sin(Math.min(1, anim.p * 1.15) * Math.PI);
    smearStart = bladeAng - dir * (1.25 * (1 - anim.p * 0.45));
    smearEnd = bladeAng;
  } else if (anim.state === 'cast') {
    const c = Math.sin(anim.p * Math.PI);
    bladeAng = -Math.PI * 0.5 + Math.sin(t * 14) * 0.05;
    handX = (12 - 4 * c) * S;
    handY = (5 - 12 * c) * S;
  } else if (anim.state === 'recover') {
    const rec = easeOutCubic(anim.p);
    const fromA = 1.48 * dir;
    bladeAng = fromA + (idleAng - fromA) * rec;
    handX = (18 - 5 * rec) * S;
    handY = (6 + 1 * (1 - rec)) * S;
  }

  // 挥砍瞬间实时刀锋弧光拖影带（压在刀身后侧，质感媲美《黑帝斯》/《死亡细胞》！）
  if (!isHit && !isSil && smearAlpha > 0.04) {
    drawLocalSmearArc(
      ctx,
      handX,
      handY,
      30 * S,
      smearStart,
      smearEnd,
      phase >= 3 ? '#fde047' : '#34d399',
      '#ecfdf5',
      11 * S,
      smearAlpha,
    );
  }

  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(bladeAng);
  ctx.fillStyle = fill('#e0f2fe');
  ctx.beginPath();
  ctx.moveTo(-2 * S, -2.2 * S);
  ctx.lineTo(27 * S, -1.8 * S);
  ctx.lineTo(32 * S, 0.5 * S);
  ctx.lineTo(25 * S, 2.4 * S);
  ctx.lineTo(-2 * S, 2.2 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#34d399');
  ctx.lineWidth = 2.1;
  ctx.stroke();

  ctx.fillStyle = fill('#fbbf24');
  ctx.fillRect(-3.6 * S, -5.2 * S, 3.2 * S, 10.4 * S);
  ctx.restore();

  drawFloatingPaw(ctx, handX, handY, 4.4 * S, fill('#475569'), stroke('#34d399'), ink);
  drawFloatingPaw(
    ctx,
    (-12 + (anim.state === 'slash' ? -3 : 0)) * S,
    9 * S - Math.sin(t * 4.8) * 1.4 * S,
    4.1 * S,
    fill('#475569'),
    stroke('#fbbf24'),
    ink,
  );

  // 7. 活体旋绕霓虹竹叶 + 蓄力拔刀十字金芒
  if (!isHit && !isSil) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const leafCount = phase >= 3 ? 6 : phase === 2 ? 4 : 3;
    for (let i = 0; i < leafCount; i++) {
      const a = t * (1.8 + phase * 0.45) + (i / leafCount) * Math.PI * 2;
      const lx = Math.cos(a) * (r * 1.38);
      const ly = Math.sin(a) * (r * 0.56) + 4;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(a + 0.7);
      ctx.fillStyle = phase >= 3 && i % 2 === 0 ? '#fde047' : '#34d399';
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.moveTo(6.5, 0);
      ctx.quadraticCurveTo(0, -3.2, -6.5, 0);
      ctx.quadraticCurveTo(0, 3.2, 6.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (anim.state === 'windup' || anim.state === 'ult_charge') {
      const chargeGlow = anim.state === 'ult_charge' ? 1.15 : 0.45 + anim.p * 0.55;
      const glint = (14 + Math.sin(t * 36) * 4) * S * 0.65 * chargeGlow;
      ctx.fillStyle = '#fef08a';
      ctx.globalAlpha = 0.96;
      ctx.beginPath();
      ctx.moveTo(handX, handY - glint);
      ctx.lineTo(handX + 3.2, handY - 3.2);
      ctx.lineTo(handX + glint * 1.55, handY);
      ctx.lineTo(handX + 3.2, handY + 3.2);
      ctx.lineTo(handX, handY + glint);
      ctx.lineTo(handX - 3.2, handY + 3.2);
      ctx.lineTo(handX - glint * 1.55, handY);
      ctx.lineTo(handX - 3.2, handY - 3.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

// ============================================================================
// 2. CH.02 霓虹神殿 · 九尾炎灵狐（9 条超大号书法 S 曲线烈焰灵尾 + 实体九尾甩尾横扫！）
// ============================================================================
/** 绘制单条丰盈流动的书法 S 曲线灵狐炎尾（三层色阶：绯红底 -> 炽橙主体 -> 尾尖金白火焰舌） */
function drawSculptedFoxTail(
  ctx: CanvasRenderingContext2D,
  rootX: number,
  rootY: number,
  angle: number,
  length: number,
  maxHalfW: number,
  curveBias: number,
  wavePhase: number,
  baseCol: string,
  midCol: string,
  tipCol: string,
  ink: string,
  isHit: boolean,
  isSil: boolean,
): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const px = -sin;
  const py = cos;

  // S 型双拐点控制骨（根部略收 -> 中腹宽阔丰盈 -> 尾尖优雅反卷收锋！）
  const bend1 = (curveBias + Math.sin(wavePhase) * 0.14) * length;
  const bend2 = (-curveBias * 0.72 + Math.cos(wavePhase * 0.85) * 0.16) * length;

  const p1x = rootX + cos * (length * 0.36) + px * bend1;
  const p1y = rootY + sin * (length * 0.36) + py * bend1;
  const p2x = rootX + cos * (length * 0.74) + px * bend2;
  const p2y = rootY + sin * (length * 0.74) + py * bend2;
  const tipX = rootX + cos * length + px * (bend2 * 0.65);
  const tipY = rootY + sin * length + py * (bend2 * 0.65);

  const w1 = maxHalfW * 0.86;
  const w2 = maxHalfW * 1.1;

  // 1. 丰盈灵尾外轮廓（实心底色 +  crisp 深墨细描边）
  ctx.fillStyle = baseCol;
  ctx.beginPath();
  ctx.moveTo(rootX + px * (maxHalfW * 0.28), rootY + py * (maxHalfW * 0.28));
  ctx.bezierCurveTo(
    p1x + px * w1,
    p1y + py * w1,
    p2x + px * w2,
    p2y + py * w2,
    tipX,
    tipY,
  );
  ctx.bezierCurveTo(
    p2x - px * w2,
    p2y - py * w2,
    p1x - px * w1,
    p1y - py * w1,
    rootX - px * (maxHalfW * 0.28),
    rootY - py * (maxHalfW * 0.28),
  );
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.0;
  ctx.stroke();

  if (isHit || isSil) return;

  // 2. 中段炽焰流光毛束（层次感拉满！）
  const midRootX = rootX + cos * (length * 0.24) + px * (bend1 * 0.45);
  const midRootY = rootY + sin * (length * 0.24) + py * (bend1 * 0.45);
  ctx.fillStyle = midCol;
  ctx.beginPath();
  ctx.moveTo(midRootX, midRootY);
  ctx.bezierCurveTo(
    p1x + px * (w1 * 0.56),
    p1y + py * (w1 * 0.56),
    p2x + px * (w2 * 0.74),
    p2y + py * (w2 * 0.74),
    tipX,
    tipY,
  );
  ctx.bezierCurveTo(
    p2x - px * (w2 * 0.74),
    p2y - py * (w2 * 0.74),
    p1x - px * (w1 * 0.56),
    p1y - py * (w1 * 0.56),
    midRootX,
    midRootY,
  );
  ctx.closePath();
  ctx.fill();

  // 3. 尾尖金白狐火尖瓣（经典神妖九尾特征）
  const tipStartX = rootX + cos * (length * 0.64) + px * (bend2 * 0.82);
  const tipStartY = rootY + sin * (length * 0.64) + py * (bend2 * 0.82);
  ctx.fillStyle = tipCol;
  ctx.beginPath();
  ctx.moveTo(tipStartX, tipStartY);
  ctx.quadraticCurveTo(p2x + px * (w2 * 0.42), p2y + py * (w2 * 0.42), tipX, tipY);
  ctx.quadraticCurveTo(p2x - px * (w2 * 0.42), p2y - py * (w2 * 0.42), tipStartX, tipStartY);
  ctx.closePath();
  ctx.fill();
}

function drawNineTailFoxBossRig(
  ctx: CanvasRenderingContext2D,
  _e: EnemyEntity,
  r: number,
  t: number,
  phase: number,
  anim: BossAnimPose,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 20;
  const ink = isHit ? '#ffffff' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);
  const earTwitch = Math.sin(t * 6.2) * 1.6;

  // 九尾动态状态：
  // - idle：9 条宏大灵尾（背 5 巍峨华盖 + 侧 4 飘逸拂袖，长度 48..66*S，占剪影 65%！）优雅流动
  // - windup：九尾盘聚蓄焰昂扬（微微后收聚力 + 尾尖金光爆燃）
  // - tail_whip：前排 5 条巨尾实体前伸 1.48× 猛烈向前弧形横扫，拖出炽焰鞭击残影带！
  // - cast：九尾向四周盛放成神圣烈焰光轮！
  const isWindup = anim.state === 'windup';
  const isWhip = anim.state === 'tail_whip';
  const isCast = anim.state === 'cast';
  const isUltBloom = anim.state === 'ult_charge' || anim.state === 'ult_active';
  const isExhaust = anim.state === 'exhaust';
  const whipEase = isWhip ? easeOutQuart(anim.p) : 0;
  const castPulse = isCast ? Math.sin(anim.p * Math.PI) : 0;
  const windEase = isWindup ? easeInOutQuad(anim.p) : 0;
  const dir = anim.slashDir;

  // 奥义「九尾显圣·红莲天幕」专属姿态：全部 9 条巨尾均匀绽放为 360° 旋转烈焰太阳轮！
  if (isUltBloom) {
    const spin = t * (anim.state === 'ult_active' ? 1.45 : 0.75);
    const bloomScale = anim.state === 'ult_charge' ? 0.95 + 0.28 * easeOutCubic(anim.p) : 1.22;
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2 + spin - Math.PI * 0.5;
      const len = 64 * S * bloomScale;
      drawSculptedFoxTail(
        ctx,
        Math.cos(ang) * 4 * S,
        Math.sin(ang) * 4 * S + 4 * S,
        ang,
        len,
        8.6 * S,
        (i % 2 === 0 ? 1 : -1) * 0.22,
        t * 6.0 + i * 0.9,
        fill(i % 2 === 0 ? '#e11d48' : '#be123c'),
        fill('#fb923c'),
        fill('#fef9c3'),
        ink,
        isHit,
        isSil,
      );
      if (!isHit && !isSil) {
        const tx = Math.cos(ang) * (len * 0.95);
        const ty = Math.sin(ang) * (len * 0.95) + 4 * S;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(tx, ty, 4.4 * S, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  } else {
  // 1A. 后排 5 条巍峨华盖巨尾（始终在角色背后高耸展开，勾勒出霸气绝美的九尾妖神轮廓！）
  const backAngles = [-2.22, -1.9, -Math.PI * 0.5, -1.24, -0.92];
  const backLengths = [54, 62, 68, 62, 54];
  const backWidths = [7.6, 8.6, 9.2, 8.6, 7.6];
  for (let i = 0; i < 5; i++) {
    const sideSign = i === 2 ? (Math.sin(t * 2.5) >= 0 ? 1 : -1) : i < 2 ? -1 : 1;
    let ang = backAngles[i] + Math.sin(t * 3.4 + i * 0.85) * 0.1;
    let len = backLengths[i] * S * (isExhaust ? 0.88 : 1);
    if (isWindup) {
      ang += -0.22 * windEase * (i < 2 ? 1 : -1);
      len *= 1 + 0.08 * windEase;
    } else if (isCast) {
      ang += (i - 2) * 0.14 * castPulse;
      len *= 1 + 0.16 * castPulse;
    } else if (isWhip && i >= 2) {
      // 后排右侧 3 尾协同甩向前方助威！
      const targetA = (dir > 0 ? 0.55 : -0.55) + (i - 3) * 0.24;
      ang = ang + (targetA - ang) * whipEase * 0.72;
      len *= 1 + 0.24 * Math.sin(anim.p * Math.PI);
    }

    drawSculptedFoxTail(
      ctx,
      (i - 2) * 2.8 * S,
      6 * S,
      ang,
      len,
      backWidths[i] * S,
      sideSign * 0.24,
      t * 4.2 + i * 1.1,
      fill(i === 2 ? '#e11d48' : '#be123c'),
      fill(i === 2 ? '#fb923c' : '#f97316'),
      fill('#fef08a'),
      ink,
      isHit,
      isSil,
    );
  }

  // 1B. 中/侧排 4 条宽阔拂袖灵尾（优雅向左右下方延展；释放「九尾烈焰横扫」时实体伸长 1.48× 前甩抽击！）
  const sideAngles = [-2.78, -2.52, -0.62, -0.36];
  const sideLengths = [48, 52, 52, 48];
  for (let i = 0; i < 4; i++) {
    const isLeft = i < 2;
    let ang = sideAngles[i] + Math.sin(t * 3.8 + i * 1.2 + 0.5) * 0.11;
    let len = sideLengths[i] * S;
    let curve = isLeft ? -0.28 : 0.28;

    if (isWindup) {
      // 蓄力：全部侧尾向后上方收拢卷曲蓄势！
      ang = isLeft ? -2.45 - i * 0.18 : -1.35 - (i - 2) * 0.22;
      ang += Math.sin(t * 28 + i) * 0.04;
      len *= 1 + 0.12 * windEase;
    } else if (isWhip) {
      // 爆发甩尾：侧尾化作漫天炎鞭横扫正前方 160°！
      const startA = -1.65 * dir - (i - 1.5) * 0.16;
      const endA = 1.25 * dir + (i - 1.5) * 0.14;
      ang = startA + (endA - startA) * whipEase;
      len *= 1 + 0.48 * Math.sin(Math.min(1, anim.p * 1.1) * Math.PI);
      curve = -0.34 * dir;
    } else if (isCast) {
      len *= 1 + 0.18 * castPulse;
    }

    drawSculptedFoxTail(
      ctx,
      (isLeft ? -7 : 7) * S,
      9 * S,
      ang,
      len,
      7.4 * S,
      curve,
      t * 4.8 + i * 1.4,
      fill('#e11d48'),
      fill('#fb923c'),
      fill('#fef9c3'),
      ink,
      isHit,
      isSil,
    );
  }

  // 甩尾横扫瞬间：跟随巨尾尾尖的炽焰烈风残影弧带！
  if (!isHit && !isSil && isWhip) {
    const smearA = Math.sin(Math.min(1, anim.p * 1.12) * Math.PI);
    const curA = -1.55 * dir + 2.75 * dir * whipEase;
    drawLocalSmearArc(
      ctx,
      4 * S,
      6 * S,
      68 * S,
      curA - dir * 1.45,
      curA,
      '#fb923c',
      '#fef08a',
      17 * S,
      smearA,
    );
  }
  }

  // 2. 神殿巫女广袖绯红战袍（主角精致战甲廓形 + 巫女白领 + 鎏金腰带）
  ctx.fillStyle = fill('#e11d48');
  ctx.beginPath();
  ctx.moveTo(-11 * S, -1 * S);
  ctx.lineTo(11 * S, -1 * S);
  ctx.lineTo(16 * S, 18.5 * S);
  ctx.lineTo(-16 * S, 18.5 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#fbbf24');
  ctx.lineWidth = 2.4;
  ctx.stroke();

  if (!isHit && !isSil) {
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-8 * S, 0);
    ctx.lineTo(4.5 * S, 12 * S);
    ctx.moveTo(8 * S, 0);
    ctx.lineTo(-4.5 * S, 12 * S);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-13.5 * S, 11.5 * S, 27 * S, 3.2 * S);
  }

  ctx.fillStyle = fill('#fb923c');
  ctx.beginPath();
  ctx.moveTo(0, 3.5 * S);
  ctx.lineTo(5.2 * S, 9 * S);
  ctx.lineTo(0, 14.5 * S);
  ctx.lineTo(-5.2 * S, 9 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#fef08a');
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 3. 赤焰狐忍同源银白狐首 + 修长微颤狐耳 + 鎏金微型鸟居神冠
  ctx.fillStyle = fill('#f1f5f9');
  ctx.beginPath();
  ctx.arc(0, -10.5 * S, 13.2 * S, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  for (const sign of [-1, 1]) {
    ctx.fillStyle = fill('#f1f5f9');
    ctx.beginPath();
    ctx.moveTo(sign * 3 * S, -21 * S);
    ctx.lineTo(sign * 18 * S, -34 * S + earTwitch);
    ctx.lineTo(sign * 14 * S, -14 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = fill('#f43f5e');
    ctx.beginPath();
    ctx.moveTo(sign * 5.8 * S, -20.5 * S);
    ctx.lineTo(sign * 14.8 * S, -29.5 * S + earTwitch);
    ctx.lineTo(sign * 11.5 * S, -16 * S);
    ctx.closePath();
    ctx.fill();
  }

  if (!isHit && !isSil) {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9.5 * S, -26.5 * S);
    ctx.quadraticCurveTo(0, -30.5 * S, 9.5 * S, -26.5 * S);
    ctx.stroke();
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-7.2 * S, -23.8 * S);
    ctx.lineTo(7.2 * S, -23.8 * S);
    ctx.stroke();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-4.6 * S, -26.8 * S);
    ctx.lineTo(-4.6 * S, -20.5 * S);
    ctx.moveTo(4.6 * S, -26.8 * S);
    ctx.lineTo(4.6 * S, -20.5 * S);
    ctx.stroke();

    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(0, -21 * S);
    ctx.lineTo(3.2 * S, -16.5 * S);
    ctx.lineTo(0, -14 * S);
    ctx.lineTo(-3.2 * S, -16.5 * S);
    ctx.closePath();
    ctx.fill();

    drawVisorWithSlash(ctx, -9 * S, -13.5 * S, 20 * S, 6.2 * S, '#ea580c', '#fef08a', '#fbbf24', true);

    ctx.strokeStyle = '#e11d48';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10 * S, -6 * S);
    ctx.lineTo(-6 * S, -4.5 * S);
    ctx.moveTo(10 * S, -6 * S);
    ctx.lineTo(6 * S, -4.5 * S);
    ctx.stroke();
  }

  // 4. 施法/甩尾联动悬浮双爪 + 阶段环绕灵狐火
  const pawLift = isCast ? -11 * castPulse * S : isWhip ? 4 * S : 0;
  const pawSpread = isCast ? 4 * castPulse * S : 0;
  const pawBob = Math.sin(t * 5.2) * 2.2 * S;
  drawFloatingPaw(
    ctx,
    (16.5 + (isWhip ? 5 * whipEase : 0)) * S + pawSpread,
    5 * S + pawBob + pawLift,
    4.1 * S,
    fill('#f1f5f9'),
    stroke('#fbbf24'),
    ink,
  );
  drawFloatingPaw(
    ctx,
    -16.5 * S - pawSpread,
    5 * S - pawBob + pawLift,
    4.1 * S,
    fill('#f1f5f9'),
    stroke('#fbbf24'),
    ink,
  );

  if (!isHit && !isSil) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const orbCount = phase >= 3 ? 7 : phase === 2 ? 5 : 3;
    for (let i = 0; i < orbCount; i++) {
      const a = t * (1.9 + phase * 0.35) + (i / orbCount) * Math.PI * 2;
      const ox = Math.cos(a) * (r * 1.56);
      const oy = Math.sin(a) * (r * 0.68) - 2;
      const orbR = 5.2 + Math.sin(t * 9 + i) * 1.2;
      ctx.fillStyle = i % 2 === 0 ? '#fb923c' : '#f43f5e';
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.arc(ox, oy, orbR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef9c3';
      ctx.globalAlpha = 0.96;
      ctx.beginPath();
      ctx.arc(ox, oy - 0.8, orbR * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ============================================================================
// 3. CH.03 赛博虚空 · 零号机械猫神（最终 Boss 史诗重构：六翼炽天使机械光翼 + 悬空神冠 + 可开合零号反应堆 + 后坐力轨道炮双拳！）
// ============================================================================
function drawCatGodBossRig(
  ctx: CanvasRenderingContext2D,
  _e: EnemyEntity,
  r: number,
  t: number,
  phase: number,
  anim: BossAnimPose,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 18.2; // 最终 Boss 宏大压迫体格！
  const ink = isHit ? '#ffffff' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);
  const earTwitch = Math.sin(t * 5.2) * 1.2;

  const isWindup = anim.state === 'windup';
  const isCannon = anim.state === 'cannon';
  const isCast = anim.state === 'cast';
  const isUlt = anim.state === 'ult_charge' || anim.state === 'ult_active';
  const isExhaust = anim.state === 'exhaust';
  const wingFlare = isUlt
    ? 0.95
    : isWindup
      ? 0.25 + 0.35 * easeInOutQuad(anim.p)
      : isCannon
        ? 0.65 * Math.exp(-anim.p * 2.5) + 0.15
        : isCast
          ? 0.55 * Math.sin(anim.p * Math.PI)
          : isExhaust
            ? -0.22
            : 0;
  const coreOpen = isUlt
    ? 1.35
    : isWindup
      ? easeInOutQuad(anim.p)
      : isCannon
        ? 1 - anim.p * 0.6
        : isCast
          ? Math.sin(anim.p * Math.PI)
          : 0;
  const cannonKick = isCannon ? Math.exp(-anim.p * 5.5) : 0;

  const wingPrimary = phase >= 3 ? '#c084fc' : '#38bdf8';
  const wingAccent = phase >= 3 ? '#fde047' : '#67e8f9';

  // 1. 背后宏大双层逆向旋转全息虚空神环（零 setLineDash！）
  if (!isHit && !isSil) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.rotate(t * (1.15 + phase * 0.4));
    ctx.strokeStyle = phase >= 3 ? 'rgba(192, 132, 252, 0.85)' : 'rgba(56, 189, 248, 0.78)';
    ctx.lineWidth = 3.2;
    for (let k = 0; k < 3; k++) {
      const a0 = (k * Math.PI * 2) / 3 + 0.16;
      ctx.beginPath();
      ctx.arc(0, -3 * S, 33 * S, a0, a0 + 1.48);
      ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.rotate(-t * (1.6 + phase * 0.35));
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
    ctx.lineWidth = 2.0;
    for (let k = 0; k < 6; k++) {
      const a0 = (k * Math.PI) / 3 + 0.16;
      ctx.beginPath();
      ctx.arc(0, -3 * S, 26.5 * S, a0, a0 + 0.66);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }

  // 2. 6 枚悬浮炽天使等离子机械光翼（左 3 + 右 3 分层翼刃：装甲骨架 + 极光青/紫金等离子刃缘 + 炮口充能辉点！）
  const wingSpecs = [
    { oy: -14, baseAng: -0.58, len: 35, w: 6.2 }, // 上主神翼
    { oy: -4, baseAng: -0.14, len: 31, w: 5.5 },  // 中副翼
    { oy: 7, baseAng: 0.28, len: 25, w: 4.8 },    // 下掠翼
  ];
  for (const sign of [-1, 1]) {
    wingSpecs.forEach((ws, idx) => {
      const breath = Math.sin(t * 3.6 + idx * 0.7) * 0.06;
      const spreadA = ws.baseAng - wingFlare * (0.42 - idx * 0.08) + breath;
      const scaleL = (1 + wingFlare * 0.28) * S;
      const wx = sign * (17 + idx * 2 + wingFlare * (isUlt ? 15 : 5)) * S;
      const wy = (ws.oy - (isUlt ? 6 : 0)) * S;

      ctx.save();
      ctx.translate(wx, wy);
      ctx.scale(sign, 1);
      ctx.rotate(spreadA);

      // 外层等离子能量羽刃
      ctx.fillStyle = fill(idx === 0 ? wingAccent : wingPrimary);
      ctx.beginPath();
      ctx.moveTo(0, -ws.w * 0.55 * S);
      ctx.lineTo(ws.len * scaleL, -ws.w * 0.2 * S);
      ctx.lineTo((ws.len + 7) * scaleL, 0);
      ctx.lineTo(ws.len * 0.82 * scaleL, ws.w * 0.72 * S);
      ctx.lineTo(3 * S, ws.w * 0.52 * S);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.0;
      ctx.stroke();

      // 内层重装钛合金骨架脊
      ctx.fillStyle = fill('#1e293b');
      ctx.beginPath();
      ctx.moveTo(1 * S, -ws.w * 0.36 * S);
      ctx.lineTo(ws.len * 0.68 * scaleL, -ws.w * 0.14 * S);
      ctx.lineTo(ws.len * 0.58 * scaleL, ws.w * 0.32 * S);
      ctx.lineTo(1 * S, ws.w * 0.26 * S);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = stroke('#94a3b8');
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // 翼根发光枢纽 + 充能/齐射时翼尖炽金发射星芒！
      if (!isHit && !isSil) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(3.5 * S, 0, 2.2 * S, 0, Math.PI * 2);
        ctx.fill();

        if (isWindup || isCannon || isUlt) {
          const tipX = (ws.len + 6) * scaleL;
          const star = (isUlt ? 14 : isCannon ? 11 : 7 * anim.p + 3) * S * 0.65;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(tipX, 0, star * 0.55, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(tipX, -star);
          ctx.lineTo(tipX + star * 0.24, -star * 0.24);
          ctx.lineTo(tipX + star * 1.4, 0);
          ctx.lineTo(tipX + star * 0.24, star * 0.24);
          ctx.lineTo(tipX, star);
          ctx.lineTo(tipX - star * 0.24, star * 0.24);
          ctx.lineTo(tipX - star * 1.4, 0);
          ctx.lineTo(tipX - star * 0.24, -star * 0.24);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    });
  }

  // 3. 重装倒梯形神级机甲胸甲 + 悬浮神殿重肩甲
  ctx.fillStyle = fill('#1e1b4b');
  ctx.beginPath();
  ctx.moveTo(-16.5 * S, -2.5 * S);
  ctx.lineTo(16.5 * S, -2.5 * S);
  ctx.lineTo(12.5 * S, 19.5 * S);
  ctx.lineTo(-12.5 * S, 19.5 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke(wingPrimary);
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // 双肩高耸金边重装机甲肩甲（沉稳磁悬浮，强化最终 Boss 倒三角压迫感！）
  const shBob = Math.sin(t * 2.2) * 0.55 * S;
  for (const sign of [-1, 1]) {
    ctx.fillStyle = fill('#475569');
    ctx.beginPath();
    ctx.moveTo(sign * 11 * S, -4 * S + shBob);
    ctx.lineTo(sign * 21.5 * S, -8.5 * S + shBob);
    ctx.lineTo(sign * 23 * S, 1.5 * S + shBob);
    ctx.lineTo(sign * 14 * S, 5.5 * S + shBob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    if (!isHit && !isSil) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(sign * 13 * S, -4.5 * S + shBob);
      ctx.lineTo(sign * 20.5 * S, -7.2 * S + shBob);
      ctx.stroke();
    }
  }

  // 4. 可开合六角零号能量反应堆胸核（蓄力/齐射时外瓣展开、白金神核炽烈闪耀！）
  const coreY = 8.4 * S;
  const coreR = (6.8 + coreOpen * 2.2) * S;
  ctx.fillStyle = fill(coreOpen > 0.3 ? '#fef08a' : phase >= 3 ? '#c084fc' : '#f59e0b');
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
    const hx = Math.cos(a) * coreR;
    const hy = coreY + Math.sin(a) * coreR;
    if (i === 0) ctx.moveTo(hx, hy);
    else ctx.lineTo(hx, hy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#fef08a');
  ctx.lineWidth = 2.1;
  ctx.stroke();
  if (!isHit && !isSil) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, coreY, (2.8 + coreOpen * 2.2) * S, 0, Math.PI * 2);
    ctx.fill();
    if (coreOpen > 0.15) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = wingAccent;
      ctx.lineWidth = 2.4;
      ctx.globalAlpha = coreOpen * 0.9;
      ctx.beginPath();
      ctx.arc(0, coreY, coreR * 1.38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 5. 棱角战术机械猫神头盔 + 双天线猫耳信标 + 悬空神圣光环冠！
  ctx.fillStyle = fill('#cbd5e1');
  ctx.beginPath();
  ctx.roundRect(-15 * S, -24 * S, 30 * S, 23 * S, 9 * S);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  for (const sign of [-1, 1]) {
    ctx.fillStyle = fill('#64748b');
    ctx.beginPath();
    ctx.moveTo(sign * 4 * S, -24 * S);
    ctx.lineTo(sign * 13.5 * S, -36.5 * S + earTwitch);
    ctx.lineTo(sign * 15.5 * S, -28.5 * S);
    ctx.lineTo(sign * 13.8 * S, -19.5 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = fill(wingPrimary);
    ctx.beginPath();
    ctx.arc(sign * 13.5 * S, -36.5 * S + earTwitch, 2.4 * S, 0, Math.PI * 2);
    ctx.fill();
  }

  // 悬空神圣金青光环冠（头顶飘浮，最终神格一目了然！）
  if (!isHit && !isSil) {
    const crownY = -36 * S + Math.sin(t * 4.4) * 1.8 * S;
    ctx.save();
    ctx.translate(0, crownY);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, 15.5 * S, 4.2 * S, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = phase >= 3 ? '#e879f9' : '#67e8f9';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -8.5 * S);
    ctx.lineTo(4.2 * S, -1.5 * S);
    ctx.lineTo(0, 3.5 * S);
    ctx.lineTo(-4.2 * S, -1.5 * S);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(-3.6 * S, -22 * S, 7.2 * S, 3.8 * S);
    ctx.fillStyle = '#67e8f9';
    ctx.fillRect(-1.8 * S, -20.8 * S, 3.6 * S, 1.6 * S);

    drawVisorWithSlash(
      ctx,
      -10.8 * S,
      -15.8 * S,
      23 * S,
      7.4 * S,
      phase >= 3 ? '#a855f7' : '#06b6d4',
      '#ffffff',
      phase >= 3 ? '#fde047' : '#38bdf8',
    );
  }

  // 6. 两侧独立悬浮重型轨道炮双臂（完全对称零摆动、零歪斜！仅保留极微磁浮稳态与齐射时笔直轴向微后坐，尽显最终神格威严！）
  const syncMagFloat = Math.sin(t * 2.2) * 0.6 * S;
  const axialRecoil = -2.0 * cannonKick * S;
  for (const sign of [-1, 1]) {
    const gx = sign * 26.8 * S;
    const gy = 3.2 * S + syncMagFloat + axialRecoil;

    // 磁悬浮力场锚定光束（将重装肩甲与悬浮炮臂稳固相连，视觉厚重不飘散）
    if (!isHit && !isSil) {
      ctx.strokeStyle = phase >= 3 ? 'rgba(192, 132, 252, 0.58)' : 'rgba(56, 189, 248, 0.58)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(sign * 19.5 * S, 0.5 * S + shBob);
      ctx.lineTo(gx - sign * 5.5 * S, gy - 2 * S);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(gx, gy);

    ctx.fillStyle = fill('#64748b');
    ctx.beginPath();
    ctx.roundRect(-6 * S, -12.5 * S, 12 * S, 25 * S, 4.2 * S);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = fill('#1e293b');
    ctx.beginPath();
    ctx.roundRect(-3.8 * S, -9 * S, 7.6 * S, 18 * S, 2.5 * S);
    ctx.fill();
    ctx.strokeStyle = stroke(wingPrimary);
    ctx.lineWidth = 1.8;
    ctx.stroke();

    if (!isHit && !isSil) {
      ctx.fillStyle = isWindup || isCannon ? '#fef08a' : phase >= 3 ? '#e879f9' : '#67e8f9';
      ctx.fillRect(-1.6 * S, -6.5 * S, 3.2 * S, 13 * S);

      // 蓄力炮口能量环 / 齐射炮口光锥
      if (isWindup) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 2.2;
        ctx.globalAlpha = 0.4 + anim.p * 0.6;
        ctx.beginPath();
        ctx.arc(0, 13.5 * S, (9 - anim.p * 4.5) * S, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (isCannon && cannonKick > 0.15) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#fef08a';
        ctx.globalAlpha = cannonKick * 0.92;
        ctx.beginPath();
        ctx.arc(0, 14 * S, 6.2 * S * cannonKick, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // 7. 底部反重力等离子推进光焰
  if (!isHit && !isSil) {
    const thrust = 0.72 + Math.sin(t * 24) * 0.28;
    ctx.fillStyle = phase >= 3 ? '#c084fc' : '#67e8f9';
    ctx.globalAlpha = 0.75 * thrust;
    ctx.beginPath();
    ctx.ellipse(0, 22.5 * S, 8.8 * S * thrust, 3.6 * S * thrust, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// ============================================================================
// 4. 终焉试炼 · 终焉双刃机皇（影皇灵猫帝王级进化体 + 3阶段双巨剑十字剪式劈斩 + 绯金双弧残影带）
// ============================================================================
function drawTwinBladeEmperorRig(
  ctx: CanvasRenderingContext2D,
  _e: EnemyEntity,
  r: number,
  t: number,
  phase: number,
  anim: BossAnimPose,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 20;
  const ink = isHit ? '#ffffff' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);
  const wingFlap = Math.sin(t * 5.8) * 4.5 * S + (anim.state === 'windup' ? -4 * S : 0);
  const earTwitch = Math.sin(t * 5.8) * 1.2;

  // 1. 背后物理飘动双翼帝皇绯红披风
  for (const sign of [-1, 1]) {
    ctx.fillStyle = fill('#e11d48');
    ctx.beginPath();
    ctx.moveTo(sign * 4 * S, 0);
    ctx.quadraticCurveTo(sign * 25 * S, -14 * S + wingFlap, sign * 33 * S, 2 * S - wingFlap * 0.5);
    ctx.quadraticCurveTo(sign * 22 * S, 15 * S + wingFlap * 0.4, sign * 6 * S, 14 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = stroke('#fda4af');
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // 2. 帝皇深靛战甲 + 皇权八芒星胸徽
  ctx.fillStyle = fill('#312e81');
  ctx.beginPath();
  ctx.roundRect(-13 * S, -1 * S, 26 * S, 19 * S, 7 * S);
  ctx.fill();
  ctx.strokeStyle = stroke('#fbbf24');
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.fillStyle = fill('#f43f5e');
  ctx.beginPath();
  ctx.moveTo(0, 2 * S);
  ctx.lineTo(3.4 * S, 6.6 * S);
  ctx.lineTo(8 * S, 9 * S);
  ctx.lineTo(3.4 * S, 11.4 * S);
  ctx.lineTo(0, 16 * S);
  ctx.lineTo(-3.4 * S, 11.4 * S);
  ctx.lineTo(-8 * S, 9 * S);
  ctx.lineTo(-3.4 * S, 6.6 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#fde047');
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 3. 帝皇猫首 + 尖猫耳 + 五尖鎏金帝皇冠
  ctx.fillStyle = fill('#475569');
  ctx.beginPath();
  ctx.arc(0, -10.5 * S, 13.4 * S, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  for (const sign of [-1, 1]) {
    ctx.fillStyle = fill('#475569');
    ctx.beginPath();
    ctx.moveTo(sign * 4 * S, -21 * S);
    ctx.lineTo(sign * 14.5 * S, -31 * S + earTwitch);
    ctx.lineTo(sign * 13 * S, -15 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = fill('#f43f5e');
    ctx.beginPath();
    ctx.moveTo(sign * 6 * S, -20.5 * S);
    ctx.lineTo(sign * 12 * S, -27 * S + earTwitch);
    ctx.lineTo(sign * 11 * S, -17 * S);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = fill('#fbbf24');
  ctx.beginPath();
  ctx.moveTo(-10 * S, -21.5 * S);
  ctx.lineTo(-12 * S, -31.5 * S);
  ctx.lineTo(-5 * S, -25.5 * S);
  ctx.lineTo(0, -34 * S);
  ctx.lineTo(5 * S, -25.5 * S);
  ctx.lineTo(12 * S, -31.5 * S);
  ctx.lineTo(10 * S, -21.5 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.stroke();

  if (!isHit && !isSil) {
    drawVisorWithSlash(
      ctx,
      -9.5 * S,
      -13.8 * S,
      21 * S,
      6.6 * S,
      '#e11d48',
      '#fef08a',
      phase >= 3 ? '#ffffff' : '#fbbf24',
    );
  }

  // 4. 3 阶段自然双巨剑剪式劈斩（慢蓄双翼后展 -> 爆发交叉 X-剪式大斩 + 绯金双弧拖影 -> 平滑收刀！）
  const idleSwing = Math.sin(t * 3.4) * 0.08;
  let swordSwing = idleSwing;
  let pawShiftX = 0;
  let pawShiftY = 0;
  let smearAlpha = 0;

  if (anim.state === 'windup') {
    const w = easeInOutQuad(anim.p);
    swordSwing = idleSwing + (-1.18 - idleSwing) * w;
    pawShiftX = -4 * w * S;
    pawShiftY = -5 * w * S;
  } else if (anim.state === 'ult_charge' || anim.state === 'ult_active') {
    // 奥义「终焉皇权·万刃星陨」双巨剑交叉高举成金色圣十字！
    swordSwing = -1.68;
    pawShiftX = -10 * S;
    pawShiftY = -14 * S;
  } else if (anim.state === 'exhaust') {
    swordSwing = 0.85;
    pawShiftX = 2 * S;
    pawShiftY = 6 * S;
  } else if (anim.state === 'slash') {
    const s = easeOutQuart(anim.p);
    swordSwing = -1.18 + 2.48 * s;
    pawShiftX = 6 * s * S;
    pawShiftY = 3 * s * S;
    smearAlpha = Math.sin(Math.min(1, anim.p * 1.15) * Math.PI);
  } else if (anim.state === 'cast') {
    const c = Math.sin(anim.p * Math.PI);
    swordSwing = -1.05 * c;
    pawShiftY = -10 * c * S;
  } else if (anim.state === 'recover') {
    const rec = easeOutCubic(anim.p);
    swordSwing = 1.3 + (idleSwing - 1.3) * rec;
    pawShiftX = 5 * (1 - rec) * S;
  }

  for (const sign of [-1, 1]) {
    const px = sign * 16.5 * S + sign * pawShiftX;
    const py = 7 * S + pawShiftY + Math.sin(t * 4.8 + (sign > 0 ? 0 : Math.PI)) * 1.6 * S;
    const rot = sign * (-0.35 + swordSwing);

    if (!isHit && !isSil && smearAlpha > 0.04) {
      const tipAngle = sign > 0 ? rot : Math.PI + rot;
      drawLocalSmearArc(
        ctx,
        px,
        py,
        29 * S,
        tipAngle - sign * 1.18,
        tipAngle,
        sign > 0 ? '#f43f5e' : '#fbbf24',
        '#fef08a',
        10 * S,
        smearAlpha,
      );
    }

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    ctx.fillStyle = fill('#f43f5e');
    ctx.beginPath();
    ctx.moveTo(0, -2.6 * S);
    ctx.lineTo(sign * 24 * S, -3.6 * S);
    ctx.lineTo(sign * 30 * S, 0);
    ctx.lineTo(sign * 24 * S, 3.6 * S);
    ctx.lineTo(0, 2.6 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = stroke('#fde047');
    ctx.lineWidth = 2.1;
    ctx.stroke();

    ctx.fillStyle = fill('#fbbf24');
    ctx.fillRect(-2.2 * S, -5.8 * S, 4.4 * S, 11.6 * S);
    ctx.restore();

    drawFloatingPaw(ctx, px, py, 4.3 * S, fill('#475569'), stroke('#fbbf24'), ink);
  }
}
