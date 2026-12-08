/**
 * 5 大独立小 Boss 级精英战将实时多关节程序化悬浮骨骼渲染器（与主角 / Boss 100% 同源技术！）
 *
 * 彻底告别「放大版小兵 + 小黄冠」，让 5 种精英词缀各自拥有一眼难忘的独立小 Boss 形象与 3 阶段专属动作：
 * 1. berserk      — 绯刃狂将：绯红鬼角武士 + 飘动血色战巾 + 斩舰太刀（3阶段蓄力挥劈 + 绯金刀光拖影带）
 * 2. frost_nova   — 霜冠冰姬：悬浮三尖冰晶王冠 + 3 枚环绕寒晶棱柱 + 极寒星杖（举杖聚冰 -> 爆裂齐射）
 * 3. inferno      — 炎狱战巫：双炽焰鬼角 + 背后悬浮烈焰火轮光环 + 双浮游熔炎战拳（蓄焰合击）
 * 4. storm_caller — 雷穹电磁尊：双肩特斯拉电弧塔 + 雷冠头盔 + 双浮游高压电炮无人机（充能回弹齐射）
 * 5. vanguard     — 紫晶重装骑将：重装圣骑肩甲 + 巨型六边形紫晶能量塔盾 + 紫晶破阵重锤（举锤重砸 + 护盾脉冲）
 *
 * 性能铁律：零 shadowBlur、零运行时 setLineDash，单精英渲染 <= 0.12ms！
 */

import { EliteAffix, EnemyEntity } from '@core/types';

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

interface EliteAnimPose {
  state: NonNullable<EnemyEntity['bossAnim']>;
  p: number;
  slashDir: 1 | -1;
  bodyX: number;
  bodyY: number;
  bodyTilt: number;
  sx: number;
  sy: number;
}

function evalEliteAnim(e: EnemyEntity, t: number): EliteAnimPose {
  const state = e.bossAnim ?? 'idle';
  const max = Math.max(0.08, e.bossAnimMax ?? 0.32);
  const rem = clamp01((e.bossAnimTimer ?? 0) / max);
  const p = state === 'idle' ? 0 : 1 - rem;
  const slashDir: 1 | -1 = e.bossSlashDir === -1 ? -1 : 1;

  let bodyX = 0;
  let bodyY = 0;
  let bodyTilt = Math.sin(e.walkPhase * 0.9) * 0.05;
  let sx = 1;
  let sy = 1;

  if (state === 'windup') {
    const w = easeInOutQuad(p);
    bodyX = -7 * w + Math.sin(t * 54 + e.id) * 1.4 * w;
    bodyY = 2.5 * w;
    bodyTilt = -0.14 * w;
    sx = 1 + 0.05 * w;
    sy = 1 - 0.05 * w;
  } else if (state === 'slash') {
    const snap = easeOutQuart(p);
    const punch = Math.sin(p * Math.PI);
    bodyX = -3 + 14 * snap;
    bodyY = -3 * punch;
    bodyTilt = -0.05 + 0.25 * snap;
    sx = 1 + 0.08 * punch;
    sy = 1 - 0.06 * punch;
  } else if (state === 'cannon') {
    const kick = Math.exp(-p * 5.2);
    bodyX = -8 * kick;
    bodyY = -2.5 * kick;
    bodyTilt = -0.1 * kick;
  } else if (state === 'cast') {
    const rise = Math.sin(p * Math.PI);
    bodyY = -9 * rise;
    sx = 1 - 0.03 * rise;
    sy = 1 + 0.05 * rise;
  } else if (state === 'recover') {
    const rec = 1 - easeOutCubic(p);
    bodyX = 6 * rec;
    bodyTilt = 0.12 * rec;
  }

  return { state, p, slashDir, bodyX, bodyY, bodyTilt, sx, sy };
}

function drawEliteVisor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c0: string,
  c1: string,
  c2: string,
): void {
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(x - 1.8, y - 1.8, w + 3.6, h + 3.6, Math.max(3, h * 0.42));
  ctx.fill();

  const vg = ctx.createLinearGradient(x, y, x + w, y);
  vg.addColorStop(0, c0);
  vg.addColorStop(0.5, c1);
  vg.addColorStop(1, c2);
  ctx.fillStyle = vg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(2.5, h * 0.38));
  ctx.fill();

  // 主角/Boss 同源白色斜反光条
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  const sx = x + w * 0.54;
  ctx.beginPath();
  ctx.moveTo(sx, y + 0.8);
  ctx.lineTo(sx + Math.max(4, w * 0.18), y + 0.8);
  ctx.lineTo(sx + Math.max(1, w * 0.04), y + h - 0.8);
  ctx.lineTo(sx - Math.max(3, w * 0.12), y + h - 0.8);
  ctx.closePath();
  ctx.fill();
}

function drawEliteHoverRing(
  ctx: CanvasRenderingContext2D,
  y: number,
  radius: number,
  primaryCol: string,
  secondaryCol: string,
  t: number,
  sides = 0,
): void {
  ctx.save();
  ctx.translate(0, y);
  ctx.scale(1, 0.44);

  ctx.save();
  ctx.rotate(t * 1.6);
  ctx.strokeStyle = primaryCol;
  ctx.lineWidth = 2.2;
  if (sides >= 6) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  } else {
    for (let k = 0; k < 3; k++) {
      const a0 = (k * Math.PI * 2) / 3 + 0.16;
      ctx.beginPath();
      ctx.arc(0, 0, radius, a0, a0 + (Math.PI * 2) / 3 - 0.32);
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.save();
  ctx.rotate(-t * 2.0);
  ctx.strokeStyle = secondaryCol;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.78;
  for (let k = 0; k < 4; k++) {
    const a0 = (k * Math.PI) / 2 + 0.2;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.7, a0, a0 + Math.PI / 2 - 0.4);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

function drawEliteSmearArc(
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
  if (alpha <= 0.04) return;
  const steps = 10;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';

  ctx.fillStyle = outerColor;
  ctx.globalAlpha = alpha * 0.74;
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
    const taper = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 0.72);
    const rr = Math.max(6, radius - thickness * taper);
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = innerColor;
  ctx.globalAlpha = alpha * 0.94;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = startAng + (endAng - startAng) * (0.2 + u * 0.8);
    const x = Math.cos(a) * (radius - 1);
    const y = Math.sin(a) * (radius - 1);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const u = i / steps;
    const a = startAng + (endAng - startAng) * (0.2 + u * 0.8);
    const taper = Math.sin(Math.PI * u);
    const rr = Math.max(6, radius - thickness * 0.36 * taper);
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawElitePaw(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pawR: number,
  fillCol: string,
  cuffCol: string,
  ink: string,
): void {
  ctx.fillStyle = fillCol;
  ctx.beginPath();
  ctx.arc(x, y, pawR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.strokeStyle = cuffCol;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y, pawR * 0.54, 0, Math.PI * 2);
  ctx.stroke();
}

/**
 * 统一入口：按精英战将词缀绘制 5 位完全独立的小 Boss 级实时骨骼！
 */
export function drawLiveEliteRig(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  bodyCol: string,
  t: number,
): boolean {
  const affix: EliteAffix | undefined = e.eliteAffix;
  if (!affix) return false;

  const isHit = bodyCol === '#ffffff';
  const isSil = bodyCol === '#334155';
  const isChill = bodyCol === '#7dd3fc';
  const anim = evalEliteAnim(e, t);
  const hoverBob = Math.sin(t * 4.6 + e.id) * 2.8;

  ctx.save();
  // 脚下主题悬浮星阵
  if (!isHit && !isSil) {
    if (affix === 'berserk') {
      drawEliteHoverRing(ctx, r * 0.84, r * 1.18, 'rgba(244, 63, 94, 0.86)', 'rgba(253, 224, 71, 0.72)', t);
    } else if (affix === 'frost_nova') {
      drawEliteHoverRing(ctx, r * 0.84, r * 1.2, 'rgba(56, 189, 248, 0.86)', 'rgba(224, 242, 254, 0.78)', t, 6);
    } else if (affix === 'inferno') {
      drawEliteHoverRing(ctx, r * 0.84, r * 1.2, 'rgba(251, 146, 60, 0.88)', 'rgba(253, 224, 71, 0.76)', t);
    } else if (affix === 'storm_caller') {
      drawEliteHoverRing(ctx, r * 0.84, r * 1.22, 'rgba(253, 224, 71, 0.88)', 'rgba(56, 189, 248, 0.78)', t, 6);
    } else if (affix === 'vanguard') {
      drawEliteHoverRing(ctx, r * 0.86, r * 1.24, 'rgba(192, 132, 252, 0.9)', 'rgba(253, 224, 71, 0.78)', t, 8);
    } else if (affix === 'star_jelly') {
      drawEliteHoverRing(ctx, r * 0.86, r * 1.24, 'rgba(56, 189, 248, 0.88)', 'rgba(192, 132, 252, 0.82)', t, 6);
    } else if (affix === 'neon_musician') {
      drawEliteHoverRing(ctx, r * 0.86, r * 1.24, 'rgba(251, 191, 36, 0.9)', 'rgba(52, 211, 153, 0.82)', t, 6);
    } else if (affix === 'mohist_box') {
      drawEliteHoverRing(ctx, r * 0.86, r * 1.24, 'rgba(245, 158, 11, 0.9)', 'rgba(52, 211, 153, 0.82)', t, 8);
    } else if (affix === 'qin_vanguard') {
      drawEliteHoverRing(ctx, r * 0.88, r * 1.26, 'rgba(217, 119, 6, 0.9)', 'rgba(56, 189, 248, 0.82)', t, 6);
    }
  }

  ctx.translate(anim.bodyX, hoverBob + anim.bodyY);
  ctx.rotate(anim.bodyTilt);
  ctx.scale(anim.sx, anim.sy);

  switch (affix) {
    case 'berserk':
      drawBerserkOniChampion(ctx, r, t, anim, isHit, isSil, isChill);
      break;
    case 'frost_nova':
      drawFrostQueenChampion(ctx, r, t, anim, isHit, isSil, isChill);
      break;
    case 'inferno':
      drawInfernoWarlockChampion(ctx, r, t, anim, isHit, isSil, isChill);
      break;
    case 'storm_caller':
      drawStormArchonChampion(ctx, r, t, anim, isHit, isSil, isChill);
      break;
    case 'vanguard':
      drawVanguardJuggernautChampion(ctx, e, r, t, anim, isHit, isSil, isChill);
      break;
    case 'star_jelly':
      drawStarJellyChampion(ctx, e, r, t, anim, isHit, isSil, isChill);
      break;
    case 'neon_musician':
      drawNeonMusicianChampion(ctx, r, t, anim, isHit, isSil, isChill);
      break;
    case 'mohist_box':
      drawMohistBoxChampion(ctx, r, t, anim, isHit, isSil, isChill);
      break;
    case 'qin_vanguard':
      drawQinVanguardChampion(ctx, e, r, t, anim, isHit, isSil, isChill);
      break;
  }

  ctx.restore();
  return true;
}

// ============================================================================
// 1. berserk — 绯刃狂将（赛博鬼角斩舰武士 + 狂舞战巾 + 巨型绯刃太刀 3 阶段大劈斩）
// ============================================================================
function drawBerserkOniChampion(
  ctx: CanvasRenderingContext2D,
  r: number,
  t: number,
  anim: EliteAnimPose,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 17.5;
  const ink = isHit ? '#ffffff' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);
  const scarfWave = Math.sin(t * 9.5) * 4.5 * S;

  // 1. 狂舞绯红破锋战巾
  ctx.fillStyle = fill('#e11d48');
  ctx.beginPath();
  ctx.moveTo(-5 * S, 0);
  ctx.quadraticCurveTo(-18 * S, -5 * S + scarfWave * 0.4, -27 * S, 2 * S + scarfWave);
  ctx.lineTo(-22 * S, 8 * S + scarfWave * 0.6);
  ctx.quadraticCurveTo(-15 * S, 11 * S, -6 * S, 8 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#fda4af');
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 2. 暗绯重装武士躯干 + 锐利双肩狂刺甲
  ctx.fillStyle = fill('#3b0a1a');
  ctx.beginPath();
  ctx.roundRect(-11.5 * S, -1 * S, 23 * S, 17 * S, 6 * S);
  ctx.fill();
  ctx.strokeStyle = stroke('#f43f5e');
  ctx.lineWidth = 2.2;
  ctx.stroke();

  for (const sign of [-1, 1]) {
    ctx.fillStyle = fill('#475569');
    ctx.beginPath();
    ctx.moveTo(sign * 9 * S, -2 * S);
    ctx.lineTo(sign * 19 * S, -7 * S);
    ctx.lineTo(sign * 17 * S, 4 * S);
    ctx.lineTo(sign * 11 * S, 5 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  // 胸口炽金交叉裂核
  if (!isHit && !isSil) {
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.moveTo(0, 2.5 * S);
    ctx.lineTo(5 * S, 7.5 * S);
    ctx.lineTo(0, 12.5 * S);
    ctx.lineTo(-5 * S, 7.5 * S);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 7.5 * S, 2.1 * S, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. 赛博鬼角战盔 + 弧形双鬼角 + 炽红护目镜
  ctx.fillStyle = fill('#334155');
  ctx.beginPath();
  ctx.arc(0, -9.5 * S, 11.8 * S, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  for (const sign of [-1, 1]) {
    ctx.fillStyle = fill('#f43f5e');
    ctx.beginPath();
    ctx.moveTo(sign * 4 * S, -18.5 * S);
    ctx.quadraticCurveTo(sign * 16 * S, -24 * S, sign * 15 * S, -31 * S);
    ctx.quadraticCurveTo(sign * 10 * S, -25 * S, sign * 9 * S, -16 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  if (!isHit && !isSil) {
    drawEliteVisor(ctx, -8.2 * S, -12.8 * S, 18 * S, 5.6 * S, '#be123c', '#fef08a', '#f43f5e');
  }

  // 4. 3 阶段绯刃斩舰太刀（慢蓄收刀 -> 170° 狂刃大斩 + 实时绯金残影弧带 -> 回防）
  const idleA = -0.35 + Math.sin(t * 4.2) * 0.07;
  const dir = anim.slashDir;
  let bladeA = idleA;
  let hx = 12 * S;
  let hy = 5 * S;
  let smearA = 0;

  if (anim.state === 'windup') {
    const w = easeInOutQuad(anim.p);
    bladeA = idleA + (-1.58 * dir - idleA) * w;
    hx = (12 - 8 * w) * S;
    hy = (5 - 6 * dir * w) * S;
  } else if (anim.state === 'slash') {
    const s = easeOutQuart(anim.p);
    bladeA = -1.58 * dir + 3.05 * dir * s;
    hx = (5 + 12 * s) * S;
    hy = (3 + 3 * dir * s) * S;
    smearA = Math.sin(Math.min(1, anim.p * 1.15) * Math.PI);
  } else if (anim.state === 'recover') {
    const rec = easeOutCubic(anim.p);
    bladeA = 1.47 * dir + (idleA - 1.47 * dir) * rec;
    hx = (16 - 4 * rec) * S;
  }

  if (!isHit && !isSil && smearA > 0.04) {
    drawEliteSmearArc(ctx, hx, hy, 28 * S, bladeA - dir * 1.25, bladeA, '#f43f5e', '#fef08a', 10 * S, smearA);
  }

  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(bladeA);
  ctx.fillStyle = fill('#f43f5e');
  ctx.beginPath();
  ctx.moveTo(-2 * S, -2.8 * S);
  ctx.lineTo(24 * S, -3.4 * S);
  ctx.lineTo(30 * S, 0.5 * S);
  ctx.lineTo(23 * S, 2.8 * S);
  ctx.lineTo(-2 * S, 2.4 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#fde047');
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = fill('#fbbf24');
  ctx.fillRect(-3.4 * S, -5.2 * S, 3 * S, 10.4 * S);
  ctx.restore();

  drawElitePaw(ctx, hx, hy, 3.8 * S, fill('#475569'), stroke('#f43f5e'), ink);
  drawElitePaw(ctx, -11 * S, 7 * S, 3.6 * S, fill('#475569'), stroke('#fbbf24'), ink);

  // 蓄力刀柄四芒金闪
  if (!isHit && !isSil && anim.state === 'windup') {
    const gl = (10 + anim.p * 8) * S * 0.65;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(hx, hy - gl);
    ctx.lineTo(hx + 2.5, hy - 2.5);
    ctx.lineTo(hx + gl * 1.4, hy);
    ctx.lineTo(hx + 2.5, hy + 2.5);
    ctx.lineTo(hx, hy + gl);
    ctx.lineTo(hx - 2.5, hy + 2.5);
    ctx.lineTo(hx - gl * 1.4, hy);
    ctx.lineTo(hx - 2.5, hy - 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// ============================================================================
// 2. frost_nova — 霜冠冰姬（悬浮三尖冰晶皇冠 + 3 枚环绕寒晶棱柱 + 极寒星杖）
// ============================================================================
function drawFrostQueenChampion(
  ctx: CanvasRenderingContext2D,
  r: number,
  t: number,
  anim: EliteAnimPose,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 17.5;
  const ink = isHit ? '#ffffff' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);

  const isWindup = anim.state === 'windup';
  const isCast = anim.state === 'cast';
  const castPulse = isCast ? Math.sin(anim.p * Math.PI) : isWindup ? anim.p * 0.7 : 0;

  // 1. 飘逸冰蓝霜晶披风
  const cloakWave = Math.sin(t * 4.5) * 3 * S;
  ctx.fillStyle = fill('#0c4a6e');
  ctx.beginPath();
  ctx.moveTo(-10 * S, -1 * S);
  ctx.lineTo(10 * S, -1 * S);
  ctx.lineTo(15.5 * S + cloakWave * 0.4, 17.5 * S);
  ctx.lineTo(0, 20 * S);
  ctx.lineTo(-15.5 * S - cloakWave * 0.4, 17.5 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#67e8f9');
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // 银白霜襟 + 六角冰晶胸核
  if (!isHit && !isSil) {
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.moveTo(-8 * S, 0);
    ctx.lineTo(8 * S, 0);
    ctx.lineTo(0, 10 * S);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(0, 3 * S);
    ctx.lineTo(4.2 * S, 8 * S);
    ctx.lineTo(0, 13 * S);
    ctx.lineTo(-4.2 * S, 8 * S);
    ctx.closePath();
    ctx.fill();
  }

  // 2. 银白冰姬头部 + 尖冰耳 + 悬空三尖冰晶皇冠！
  ctx.fillStyle = fill('#e2e8f0');
  ctx.beginPath();
  ctx.arc(0, -10 * S, 11.4 * S, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  for (const sign of [-1, 1]) {
    ctx.fillStyle = fill('#e2e8f0');
    ctx.beginPath();
    ctx.moveTo(sign * 3 * S, -19 * S);
    ctx.lineTo(sign * 13 * S, -28 * S);
    ctx.lineTo(sign * 11 * S, -14 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = fill('#38bdf8');
    ctx.beginPath();
    ctx.moveTo(sign * 5 * S, -18.5 * S);
    ctx.lineTo(sign * 10.5 * S, -24.5 * S);
    ctx.lineTo(sign * 9.5 * S, -15.5 * S);
    ctx.closePath();
    ctx.fill();
  }

  // 悬浮三尖冰晶王冠
  const crownY = -22 * S + Math.sin(t * 5) * 1.4 * S - castPulse * 3 * S;
  ctx.fillStyle = fill('#67e8f9');
  ctx.beginPath();
  ctx.moveTo(-9 * S, crownY);
  ctx.lineTo(-10 * S, crownY - 8 * S);
  ctx.lineTo(-4 * S, crownY - 3.5 * S);
  ctx.lineTo(0, crownY - 12 * S);
  ctx.lineTo(4 * S, crownY - 3.5 * S);
  ctx.lineTo(10 * S, crownY - 8 * S);
  ctx.lineTo(9 * S, crownY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.7;
  ctx.stroke();

  if (!isHit && !isSil) {
    drawEliteVisor(ctx, -8 * S, -13 * S, 17.5 * S, 5.4 * S, '#0284c7', '#ffffff', '#67e8f9');
  }

  // 3. 悬浮极寒星杖（蓄力高举聚能 -> 释放向前挥点爆发寒霜星！）
  const sx = (15 + (isCast ? 4 * castPulse : 0)) * S;
  const sy = (4 - (isWindup ? 10 * anim.p : isCast ? 6 * castPulse : 0)) * S + Math.sin(t * 4.8) * 1.6 * S;
  const staffTilt = isWindup ? -0.35 * anim.p : isCast ? 0.55 * castPulse : 0.14;

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(staffTilt);
  ctx.strokeStyle = stroke('#cbd5e1');
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(0, 12 * S);
  ctx.lineTo(0, -18 * S);
  ctx.stroke();

  // 杖顶旋转冰晶六芒星
  ctx.translate(0, -21 * S);
  ctx.rotate(t * (isWindup || isCast ? 8 : 2.6));
  const starR = (6.2 + castPulse * 3.2) * S;
  ctx.fillStyle = fill('#67e8f9');
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rad = i % 2 === 0 ? starR : starR * 0.45;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#ffffff');
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  drawElitePaw(ctx, sx, sy + 2 * S, 3.5 * S, fill('#e2e8f0'), stroke('#38bdf8'), ink);
  drawElitePaw(ctx, -14 * S, 5 * S - castPulse * 5 * S, 3.5 * S, fill('#e2e8f0'), stroke('#38bdf8'), ink);

  // 4. 3 枚独立环绕旋转的切面寒晶棱柱（施法时外扩加速！）
  if (!isHit && !isSil) {
    const orbRad = r * (1.34 + castPulse * 0.28);
    const speed = isWindup || isCast ? 5.2 : 2.1;
    for (let i = 0; i < 3; i++) {
      const a = t * speed + (i / 3) * Math.PI * 2;
      const cx = Math.cos(a) * orbRad;
      const cy = Math.sin(a) * (orbRad * 0.48) - 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a + Math.PI * 0.5);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(0, -6.5);
      ctx.lineTo(3.8, 0);
      ctx.lineTo(0, 6.5);
      ctx.lineTo(-3.8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -3.5);
      ctx.lineTo(1.8, 0);
      ctx.lineTo(0, 3.5);
      ctx.lineTo(-1.8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

// ============================================================================
// 3. inferno — 炎狱战巫（悬浮烈焰日轮光环 + 双炽焰鬼角 + 双浮游熔炎战拳）
// ============================================================================
function drawInfernoWarlockChampion(
  ctx: CanvasRenderingContext2D,
  r: number,
  t: number,
  anim: EliteAnimPose,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 17.5;
  const ink = isHit ? '#ffffff' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);

  const isWindup = anim.state === 'windup';
  const isCast = anim.state === 'cast';
  const flare = isCast ? Math.sin(anim.p * Math.PI) : isWindup ? easeInOutQuad(anim.p) * 0.85 : 0;

  // 1. 背后悬浮烈焰日轮光环（5 瓣实体动态火瓣旋转，施法时盛放 1.32×！）
  if (!isHit && !isSil) {
    ctx.save();
    ctx.translate(0, -4 * S);
    ctx.rotate(t * (1.8 + flare * 3.5));
    const haloR = (21 + flare * 6.5) * S;
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, Math.PI * 2);
    ctx.stroke();

    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = k % 2 === 0 ? '#f97316' : '#f43f5e';
      ctx.beginPath();
      ctx.moveTo(haloR - 2 * S, -4 * S);
      ctx.quadraticCurveTo(haloR + 6 * S, 0, haloR + 10 * S + flare * 4 * S, 0);
      ctx.quadraticCurveTo(haloR + 6 * S, 0, haloR - 2 * S, 4 * S);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(haloR + 1.5 * S, 0, 2.3 * S, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // 2. 黑曜赤金巫师战袍 + 熔岩阳核
  ctx.fillStyle = fill('#451a03');
  ctx.beginPath();
  ctx.moveTo(-11 * S, -1 * S);
  ctx.lineTo(11 * S, -1 * S);
  ctx.lineTo(14.5 * S, 17.5 * S);
  ctx.lineTo(-14.5 * S, 17.5 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#fb923c');
  ctx.lineWidth = 2.2;
  ctx.stroke();

  if (!isHit && !isSil) {
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(0, 3 * S);
    ctx.lineTo(5 * S, 8.5 * S);
    ctx.lineTo(0, 14 * S);
    ctx.lineTo(-5 * S, 8.5 * S);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 8.5 * S, 2.4 * S, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. 赤焰战巫兜帽头盔 + 双卷曲金焰鬼角 + 炽橙护目镜
  ctx.fillStyle = fill('#292524');
  ctx.beginPath();
  ctx.arc(0, -10 * S, 11.6 * S, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  for (const sign of [-1, 1]) {
    ctx.fillStyle = fill('#fb923c');
    ctx.beginPath();
    ctx.moveTo(sign * 4 * S, -19 * S);
    ctx.quadraticCurveTo(sign * 15 * S, -22 * S, sign * 12 * S, -31.5 * S);
    ctx.quadraticCurveTo(sign * 8 * S, -24 * S, sign * 8.5 * S, -16 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  if (!isHit && !isSil) {
    drawEliteVisor(ctx, -8 * S, -13 * S, 17.6 * S, 5.5 * S, '#ea580c', '#fef08a', '#fb923c');
  }

  // 4. 双浮游熔炎战拳（掌心托举旋转烈焰火球，蓄力外展 -> 爆发前推！）
  for (const sign of [-1, 1]) {
    const gx = sign * (16 + (isWindup ? 5 * anim.p : isCast ? -2 * flare : 0)) * S + (isCast ? 6 * flare * S : 0);
    const gy = (5 - flare * 5) * S + Math.sin(t * 6 + (sign > 0 ? 0 : Math.PI)) * 1.8 * S;

    drawElitePaw(ctx, gx, gy, 4.4 * S, fill('#7c2d12'), stroke('#fde047'), ink);

    if (!isHit && !isSil) {
      const orbR = (3.4 + flare * 2.4 + Math.sin(t * 14 + sign) * 0.6) * S;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(gx, gy - 4.5 * S, orbR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(gx, gy - 4.5 * S, orbR * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

// ============================================================================
// 4. storm_caller — 雷穹电磁尊（双肩特斯拉电弧塔 + 雷电冠盔 + 双浮游高压电炮无人机）
// ============================================================================
function drawStormArchonChampion(
  ctx: CanvasRenderingContext2D,
  r: number,
  t: number,
  anim: EliteAnimPose,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 17.5;
  const ink = isHit ? '#ffffff' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);

  const isWindup = anim.state === 'windup';
  const isFire = anim.state === 'cannon' || anim.state === 'cast';
  const kick = isFire ? Math.exp(-anim.p * 4.5) : 0;

  // 1. 双肩特斯拉高压电弧塔（顶端实时跃动金青闪电桥！）
  for (const sign of [-1, 1]) {
    ctx.fillStyle = fill('#334155');
    ctx.beginPath();
    ctx.roundRect(sign * 13 * S - 3 * S, -17 * S, 6 * S, 16 * S, 2 * S);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 铜金电磁线圈环
    if (!isHit && !isSil) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      for (let c = 0; c < 3; c++) {
        const cy = (-13 + c * 4) * S;
        ctx.beginPath();
        ctx.moveTo(sign * 13 * S - 3.6 * S, cy);
        ctx.lineTo(sign * 13 * S + 3.6 * S, cy);
        ctx.stroke();
      }
      ctx.fillStyle = '#67e8f9';
      ctx.beginPath();
      ctx.arc(sign * 13 * S, -18.5 * S, (2.6 + (isWindup ? anim.p * 1.4 : 0)) * S, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 双塔顶端实时跳动高压电弧！
  if (!isHit && !isSil) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = isWindup || isFire ? '#ffffff' : '#fde047';
    ctx.lineWidth = isWindup || isFire ? 2.4 : 1.7;
    ctx.beginPath();
    ctx.moveTo(-13 * S, -18.5 * S);
    const j1 = Math.sin(t * 42) * 3.5 * S;
    const j2 = Math.cos(t * 53) * 3.5 * S;
    ctx.lineTo(-4 * S, -24 * S + j1);
    ctx.lineTo(4 * S, -22 * S + j2);
    ctx.lineTo(13 * S, -18.5 * S);
    ctx.stroke();
    ctx.restore();
  }

  // 2. 钴蓝电尊机甲胸甲 + 高压电容胸核
  ctx.fillStyle = fill('#172554');
  ctx.beginPath();
  ctx.moveTo(-12.5 * S, -1 * S);
  ctx.lineTo(12.5 * S, -1 * S);
  ctx.lineTo(10 * S, 17 * S);
  ctx.lineTo(-10 * S, 17 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#fde047');
  ctx.lineWidth = 2.2;
  ctx.stroke();

  if (!isHit && !isSil) {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, 8 * S, 4.4 * S, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(1.2 * S, 4.4 * S);
    ctx.lineTo(-2.4 * S, 8.2 * S);
    ctx.lineTo(0.4 * S, 8.2 * S);
    ctx.lineTo(-1.2 * S, 11.6 * S);
    ctx.lineTo(2.4 * S, 7.8 * S);
    ctx.lineTo(-0.4 * S, 7.8 * S);
    ctx.closePath();
    ctx.fill();
  }

  // 3. 雷冠战术头盔 + 双闪电天线 + 电金护目镜
  ctx.fillStyle = fill('#cbd5e1');
  ctx.beginPath();
  ctx.roundRect(-11.5 * S, -20.5 * S, 23 * S, 19.5 * S, 7.5 * S);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // 头顶雷电三叉羽冠
  ctx.fillStyle = fill('#fde047');
  ctx.beginPath();
  ctx.moveTo(0, -30 * S);
  ctx.lineTo(4 * S, -20.5 * S);
  ctx.lineTo(-4 * S, -20.5 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  if (!isHit && !isSil) {
    drawEliteVisor(ctx, -8.5 * S, -13.5 * S, 18.2 * S, 5.8 * S, '#eab308', '#ffffff', '#38bdf8');
  }

  // 4. 两侧独立浮游高压电炮无人机（蓄力充能环 + 射击后坐力！）
  for (const sign of [-1, 1]) {
    const db = Math.sin(t * 7 + (sign > 0 ? 0 : Math.PI)) * 2.4 * S;
    const dx = sign * 20.5 * S - kick * 4.5 * S;
    const dy = 3.5 * S + db;
    ctx.save();
    ctx.translate(dx, dy);
    ctx.fillStyle = fill('#1e293b');
    ctx.beginPath();
    ctx.roundRect(-4.2 * S, -8.5 * S, 8.4 * S, 17 * S, 3 * S);
    ctx.fill();
    ctx.strokeStyle = stroke('#fde047');
    ctx.lineWidth = 1.8;
    ctx.stroke();

    if (!isHit && !isSil) {
      ctx.fillStyle = isWindup || isFire ? '#ffffff' : '#38bdf8';
      ctx.fillRect(-1.4 * S, -5.5 * S, 2.8 * S, 11 * S);
      if (isWindup) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, (9 - anim.p * 4) * S, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }
}

// ============================================================================
// 5. vanguard — 紫晶重装骑将（重装圣骑大肩甲 + 巨型六边形紫晶塔盾 + 破阵能量重锤）
// ============================================================================
function drawVanguardJuggernautChampion(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  t: number,
  anim: EliteAnimPose,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 17.2;
  const ink = isHit ? '#ffffff' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);
  const hasShield = Boolean(e.shieldTimer && e.shieldTimer > 0);

  // 1. 厚重紫金圣骑铠甲躯干 + 超宽重装双肩甲
  ctx.fillStyle = fill('#2e1065');
  ctx.beginPath();
  ctx.roundRect(-14 * S, -2 * S, 28 * S, 19.5 * S, 6.5 * S);
  ctx.fill();
  ctx.strokeStyle = stroke('#c084fc');
  ctx.lineWidth = 2.4;
  ctx.stroke();

  for (const sign of [-1, 1]) {
    ctx.fillStyle = fill('#581c87');
    ctx.beginPath();
    ctx.roundRect(sign * 15 * S - 5.5 * S, -4.5 * S, 11 * S, 11 * S, 3.5 * S);
    ctx.fill();
    ctx.strokeStyle = stroke('#fbbf24');
    ctx.lineWidth = 2.0;
    ctx.stroke();
  }

  // 胸口金框紫晶圣盾徽
  if (!isHit && !isSil) {
    ctx.fillStyle = '#c084fc';
    ctx.beginPath();
    ctx.moveTo(0, 2 * S);
    ctx.lineTo(5.8 * S, 6.5 * S);
    ctx.lineTo(4.2 * S, 13.5 * S);
    ctx.lineTo(0, 15.8 * S);
    ctx.lineTo(-4.2 * S, 13.5 * S);
    ctx.lineTo(-5.8 * S, 6.5 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // 2. 重装骑将头盔 + 鎏金战翎羽冠 + 紫金护目镜
  ctx.fillStyle = fill('#475569');
  ctx.beginPath();
  ctx.roundRect(-11.5 * S, -21 * S, 23 * S, 19.5 * S, 7 * S);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // 鎏金圣骑羽冠
  ctx.fillStyle = fill('#fbbf24');
  ctx.beginPath();
  ctx.moveTo(-4 * S, -21 * S);
  ctx.quadraticCurveTo(0, -32 * S, 6 * S, -29 * S);
  ctx.quadraticCurveTo(4 * S, -24 * S, 3 * S, -21 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  if (!isHit && !isSil) {
    drawEliteVisor(ctx, -8.5 * S, -14 * S, 18.2 * S, 5.6 * S, '#9333ea', '#fef08a', '#c084fc');
  }

  // 3. 右手持「紫晶破阵重锤」（3阶段高举蓄力 -> 猛砸爆发 + 紫金残影弧！）
  const idleH = -0.3 + Math.sin(t * 3.5) * 0.06;
  let hammerA = idleH;
  let hx = 16.5 * S;
  let hy = 5 * S;
  let smearA = 0;

  if (anim.state === 'windup') {
    const w = easeInOutQuad(anim.p);
    hammerA = idleH + (-1.75 - idleH) * w;
    hx = (16.5 - 6 * w) * S;
    hy = (5 - 9 * w) * S;
  } else if (anim.state === 'slash') {
    const s = easeOutQuart(anim.p);
    hammerA = -1.75 + 2.85 * s;
    hx = (11 + 8 * s) * S;
    hy = (-3 + 11 * s) * S;
    smearA = Math.sin(Math.min(1, anim.p * 1.15) * Math.PI);
  } else if (anim.state === 'recover') {
    const rec = easeOutCubic(anim.p);
    hammerA = 1.1 + (idleH - 1.1) * rec;
  }

  if (!isHit && !isSil && smearA > 0.04) {
    drawEliteSmearArc(ctx, hx, hy, 27 * S, hammerA - 1.25, hammerA, '#c084fc', '#fef08a', 11 * S, smearA);
  }

  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(hammerA);
  // 重锤长柄
  ctx.strokeStyle = stroke('#cbd5e1');
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-4 * S, 0);
  ctx.lineTo(22 * S, 0);
  ctx.stroke();
  // 巨型六角重锤头
  ctx.fillStyle = fill('#7e22ce');
  ctx.beginPath();
  ctx.roundRect(17 * S, -8.5 * S, 10.5 * S, 17 * S, 3 * S);
  ctx.fill();
  ctx.strokeStyle = stroke('#fde047');
  ctx.lineWidth = 2.0;
  ctx.stroke();
  if (!isHit && !isSil) {
    ctx.fillStyle = '#e9d5ff';
    ctx.fillRect(20.5 * S, -5.5 * S, 3.5 * S, 11 * S);
  }
  ctx.restore();
  drawElitePaw(ctx, hx, hy, 4.0 * S, fill('#475569'), stroke('#fbbf24'), ink);

  // 4. 左手浮游「巨型六边形紫晶能量塔盾」（开盾时炽亮放光 + 略微前顶护身！）
  const shX = (-18 - (hasShield ? 2 : 0)) * S;
  const shY = 5.5 * S + Math.sin(t * 4.5) * 1.6 * S;
  const shScale = hasShield ? 1.14 : 1;
  ctx.save();
  ctx.translate(shX, shY);
  ctx.scale(shScale, shScale);
  ctx.fillStyle = fill(hasShield ? '#a855f7' : '#581c87');
  ctx.beginPath();
  ctx.moveTo(0, -13 * S);
  ctx.lineTo(8.5 * S, -7 * S);
  ctx.lineTo(8.5 * S, 7 * S);
  ctx.lineTo(0, 14 * S);
  ctx.lineTo(-8.5 * S, 7 * S);
  ctx.lineTo(-8.5 * S, -7 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke(hasShield ? '#fef08a' : '#c084fc');
  ctx.lineWidth = hasShield ? 2.6 : 2.1;
  ctx.stroke();

  if (!isHit && !isSil) {
    ctx.fillStyle = hasShield ? '#fef08a' : '#e9d5ff';
    ctx.beginPath();
    ctx.moveTo(0, -6.5 * S);
    ctx.lineTo(4 * S, 0);
    ctx.lineTo(0, 6.5 * S);
    ctx.lineTo(-4 * S, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ============================================================================
// 6. star_jelly — 蓬莱星母（深海荧光仙灯水母 + 蓬莱玉冠 + 5 条柔美电光触须）
// ============================================================================
function drawStarJellyChampion(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  t: number,
  anim: EliteAnimPose,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 28;
  const ink = isHit ? '#ffffff' : isSil ? '#334155' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);
  const breath = Math.sin(t * 4.2 + e.id) * 0.08 + (anim.state === 'cast' ? 0.14 : 0);

  if (!isHit && !isSil && e.gravityPulseTimer && e.gravityPulseTimer > 0) {
    const isPull = e.gravityPulseMode !== 'push';
    const phase = (t * 2.4) % 1;
    const rad = isPull ? (1 - phase) * 95 * S + 24 * S : phase * 95 * S + 24 * S;
    ctx.save();
    ctx.strokeStyle = isPull ? '#38bdf8' : '#c084fc';
    ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.72;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 1. 5 条柔美律动青紫荧光触须
  for (let i = -2; i <= 2; i++) {
    const bx = i * 6.5 * S;
    const len = (24 + (2 - Math.abs(i)) * 4.5) * S;
    const w1 = Math.sin(t * 5.2 + i * 1.1) * 7 * S;
    const w2 = Math.cos(t * 4.6 + i * 0.9) * 8 * S;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5.4 * S;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, 4 * S);
    ctx.bezierCurveTo(bx + w1, 12 * S, bx - w2, 18 * S, bx + w1 * 0.8, 4 * S + len);
    ctx.stroke();

    ctx.strokeStyle = stroke(i % 2 === 0 ? '#38bdf8' : '#c084fc');
    ctx.lineWidth = 2.8 * S;
    ctx.beginPath();
    ctx.moveTo(bx, 4 * S);
    ctx.bezierCurveTo(bx + w1, 12 * S, bx - w2, 18 * S, bx + w1 * 0.8, 4 * S + len);
    ctx.stroke();

    if (!isHit && !isSil) {
      ctx.fillStyle = i % 2 === 0 ? '#e0f2fe' : '#f5d0fe';
      ctx.beginPath();
      ctx.arc(bx + w1 * 0.8, 4 * S + len, 2.8 * S, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. 发光仙灯水母伞盖
  ctx.save();
  ctx.scale(1 + breath, 1 - breath * 0.65);
  ctx.fillStyle = fill('#0284c7');
  ctx.beginPath();
  ctx.moveTo(-21 * S, 5 * S);
  ctx.bezierCurveTo(-23 * S, -17 * S, -11 * S, -24 * S, 0, -24 * S);
  ctx.bezierCurveTo(11 * S, -24 * S, 23 * S, -17 * S, 21 * S, 5 * S);
  ctx.quadraticCurveTo(10 * S, 10 * S, 0, 6 * S);
  ctx.quadraticCurveTo(-10 * S, 10 * S, -21 * S, 5 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  if (!isHit && !isSil) {
    ctx.fillStyle = '#a855f7';
    ctx.beginPath();
    ctx.ellipse(0, -10 * S, 13 * S, 9 * S, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(-6 * S, -14 * S, 3.2 * S, 0, Math.PI * 2);
    ctx.arc(6 * S, -14 * S, 2.5 * S, 0, Math.PI * 2);
    ctx.fill();
  }

  // 蓬莱星冠顶饰
  ctx.fillStyle = fill('#fde047');
  ctx.beginPath();
  ctx.moveTo(0, -33 * S);
  ctx.lineTo(5 * S, -24 * S);
  ctx.lineTo(0, -21 * S);
  ctx.lineTo(-5 * S, -24 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  if (!isHit && !isSil) {
    drawEliteVisor(ctx, -10 * S, -7 * S, 20 * S, 6.8 * S, '#38bdf8', '#e0f2fe', '#c084fc');
  }
  ctx.restore();
}

// ============================================================================
// 7. neon_musician — 霓虹乐伎（敦煌飞天机娘 + 飘逸电子混天绫 + 全息霓虹琵琶）
// ============================================================================
function drawNeonMusicianChampion(
  ctx: CanvasRenderingContext2D,
  r: number,
  t: number,
  anim: EliteAnimPose,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 28;
  const ink = isHit ? '#ffffff' : isSil ? '#334155' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);
  const castBoost = anim.state === 'cast' ? 1 : 0;

  // 1. 飘逸双拱「敦煌电子混天绫」
  const ribWave = Math.sin(t * 4.8) * 5 * S;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 8.4 * S;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-26 * S, 12 * S + ribWave);
  ctx.bezierCurveTo(-28 * S, -22 * S, 28 * S, -22 * S, 26 * S, 12 * S - ribWave);
  ctx.stroke();

  ctx.strokeStyle = stroke('#34d399');
  ctx.lineWidth = 4.6 * S;
  ctx.beginPath();
  ctx.moveTo(-26 * S, 12 * S + ribWave);
  ctx.bezierCurveTo(-28 * S, -22 * S, 28 * S, -22 * S, 26 * S, 12 * S - ribWave);
  ctx.stroke();

  // 2. 飞天霓虹金羽裙甲躯干
  ctx.fillStyle = fill('#0f766e');
  ctx.beginPath();
  ctx.moveTo(-10 * S, -3 * S);
  ctx.lineTo(10 * S, -3 * S);
  ctx.lineTo(14 * S, 17 * S);
  ctx.lineTo(0, 22 * S);
  ctx.lineTo(-14 * S, 17 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.fillStyle = fill('#fbbf24');
  ctx.beginPath();
  ctx.moveTo(-8 * S, -2 * S);
  ctx.lineTo(0, 7 * S);
  ctx.lineTo(8 * S, -2 * S);
  ctx.closePath();
  ctx.fill();

  // 3. 敦煌莲冠头部 + 金翠护目镜
  ctx.fillStyle = fill('#fef3c7');
  ctx.beginPath();
  ctx.arc(0, -12 * S, 10.5 * S, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.fillStyle = fill('#f59e0b');
  ctx.beginPath();
  ctx.moveTo(-10 * S, -19 * S);
  ctx.lineTo(0, -29 * S);
  ctx.lineTo(10 * S, -19 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.9;
  ctx.stroke();

  if (!isHit && !isSil) {
    drawEliteVisor(ctx, -8.5 * S, -15 * S, 17 * S, 6.2 * S, '#fbbf24', '#fef08a', '#34d399');
  }

  // 4. 斜抱「全息霓虹琵琶」
  ctx.save();
  ctx.translate(7 * S, 4 * S - castBoost * 3 * S);
  ctx.rotate(-0.48 + Math.sin(t * 6.5) * 0.08);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5.4 * S;
  ctx.beginPath();
  ctx.moveTo(0, -20 * S);
  ctx.lineTo(0, 4 * S);
  ctx.stroke();
  ctx.strokeStyle = stroke('#fde047');
  ctx.lineWidth = 2.4 * S;
  ctx.beginPath();
  ctx.moveTo(0, -20 * S);
  ctx.lineTo(0, 4 * S);
  ctx.stroke();
  ctx.fillStyle = fill('#f59e0b');
  ctx.beginPath();
  ctx.ellipse(0, 8 * S, 8.5 * S, 11.5 * S, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  if (!isHit && !isSil) {
    ctx.strokeStyle = '#6ee7b7';
    ctx.lineWidth = 1.3;
    for (const sx of [-2.4 * S, 0, 2.4 * S]) {
      ctx.beginPath();
      ctx.moveTo(sx, -14 * S);
      ctx.lineTo(sx, 15 * S);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ============================================================================
// 8. 特殊事件怪 · 黄金盗宝怪（经典超大鼓囊发光金袋 + 尖耳赛博盗贼兜帽 + 极速倒腾小短腿！）
// ============================================================================
export function drawLootGoblinRig(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  bodyCol: string,
  t: number,
): void {
  const S = r / 20;
  const isHit = bodyCol === '#ffffff';
  const isSil = bodyCol === '#334155';
  const isChill = bodyCol === '#7dd3fc';
  const ink = isHit ? '#ffffff' : isSil ? '#334155' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const runBounce = Math.abs(Math.sin(e.walkPhase * 1.4)) * 4.5 * S;
  const sackRock = Math.sin(e.walkPhase * 1.4) * 0.16;

  ctx.save();
  ctx.translate(0, -runBounce);

  if (!isHit && !isSil) {
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.82)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 15 * S + runBounce, 18 * S, 7 * S, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const side of [-1, 1]) {
    const legPhase = e.walkPhase * 1.6 + (side > 0 ? 0 : Math.PI);
    const lx = side * 4.5 * S + Math.cos(legPhase) * 6.5 * S;
    const ly = 12 * S + Math.max(0, Math.sin(legPhase)) * -5 * S;
    ctx.fillStyle = fill('#334155');
    ctx.beginPath();
    ctx.ellipse(lx, ly, 4.8 * S, 3.2 * S, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;
    ctx.stroke();
  }

  // 背上扛着的「比身子还大的鼓囊发光鎏金大钱袋」
  ctx.save();
  ctx.translate(-9 * S, -4 * S);
  ctx.rotate(-0.22 + sackRock);
  ctx.fillStyle = fill('#d97706');
  ctx.beginPath();
  ctx.ellipse(0, 2 * S, 15 * S, 14.5 * S, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  if (!isHit && !isSil) {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.ellipse(-2 * S, -1 * S, 10.5 * S, 9.5 * S, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-4 * S, -13 * S, 4.2 * S, 0, Math.PI * 2);
    ctx.arc(2 * S, -14.5 * S, 4.6 * S, 0, Math.PI * 2);
    ctx.arc(7 * S, -11.5 * S, 3.6 * S, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(1 * S, -21 * S);
    ctx.lineTo(5 * S, -16.5 * S);
    ctx.lineTo(1 * S, -12.5 * S);
    ctx.lineTo(-3 * S, -16.5 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  ctx.fillStyle = fill('#f43f5e');
  ctx.beginPath();
  ctx.roundRect(-8 * S, -11.5 * S, 16 * S, 4.2 * S, 2 * S);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  // 前倾奔跑的小贼躯干 + 尖耳赛博兜帽 + 狡黠护目镜
  ctx.fillStyle = fill('#1e293b');
  ctx.beginPath();
  ctx.roundRect(-2 * S, -2 * S, 14 * S, 13 * S, 5 * S);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  for (const side of [-1, 1]) {
    ctx.fillStyle = fill('#10b981');
    ctx.beginPath();
    ctx.moveTo(5 * S, -10 * S);
    ctx.lineTo((side > 0 ? 18 : -4) * S, -16 * S);
    ctx.lineTo(8 * S, -5 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  ctx.fillStyle = fill('#b91c1c');
  ctx.beginPath();
  ctx.arc(6 * S, -9 * S, 9.5 * S, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  if (!isHit && !isSil) {
    drawEliteVisor(ctx, 2 * S, -12 * S, 12.5 * S, 5.2 * S, '#fbbf24', '#fef08a', '#38bdf8');
  }

  if (!isHit && !isSil && e.goblinEscapeTimer !== undefined && e.goblinEscapeMax) {
    const pct = clamp01(e.goblinEscapeTimer / e.goblinEscapeMax);
    const barW = 34 * S;
    const barY = -28 * S;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.roundRect(-barW * 0.5, barY, barW, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = pct < 0.3 ? '#f43f5e' : '#fde047';
    ctx.beginPath();
    ctx.roundRect(-barW * 0.5 + 1, barY + 1, Math.max(2, (barW - 2) * pct), 3, 1.5);
    ctx.fill();
  }

  if (!isHit && !isSil) {
    const sp = (t * 3.2) % 1;
    ctx.fillStyle = '#fef08a';
    ctx.globalAlpha = Math.sin(sp * Math.PI);
    ctx.beginPath();
    ctx.arc(-18 * S, -14 * S - sp * 10 * S, 2.5 * S, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ============================================================================
// 9. mohist_box — 墨家千机匣（悬浮墨家鲁班魔方 + 四面翻折机翼 + 翡翠齿轮核心）
// ============================================================================
function drawMohistBoxChampion(
  ctx: CanvasRenderingContext2D,
  r: number,
  t: number,
  anim: EliteAnimPose,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 28;
  const ink = isHit ? '#ffffff' : isSil ? '#334155' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const openAmt = anim.state === 'cast' || anim.state === 'windup' ? 1 : 0.15 + Math.sin(t * 3.2) * 0.08;

  // 1. 四面翻折鲁班机关翼板（施法召唤机关鸟时向外大张！）
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI * 0.25 + t * 0.35;
    const dist = (15 + openAmt * 11) * S;
    ctx.save();
    ctx.rotate(a);
    ctx.translate(dist, 0);
    ctx.fillStyle = fill('#78350f');
    ctx.beginPath();
    ctx.roundRect(-5 * S, -11 * S, 10 * S, 22 * S, 3 * S);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    if (!isHit && !isSil) {
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-2 * S, -7 * S, 4 * S, 14 * S);
    }
    ctx.restore();
  }

  // 2. 墨家黑金魔方主匣
  ctx.fillStyle = fill('#1e293b');
  ctx.beginPath();
  ctx.roundRect(-17 * S, -17 * S, 34 * S, 34 * S, 6 * S);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // 鎏金榫卯镶边
  ctx.strokeStyle = isHit ? '#ffffff' : '#f59e0b';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(-12 * S, -12 * S, 24 * S, 24 * S);

  // 3. 中央旋转翡翠机关齿轮核 + 赛博光眸
  if (!isHit && !isSil) {
    ctx.save();
    ctx.rotate(t * (2.2 + openAmt * 3.5));
    ctx.fillStyle = '#34d399';
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      ctx.fillRect(Math.cos(a) * 6 * S - 2.5 * S, Math.sin(a) * 6 * S - 2.5 * S, 5 * S, 5 * S);
    }
    ctx.beginPath();
    ctx.arc(0, 0, 7 * S, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawEliteVisor(ctx, -9 * S, -3.5 * S, 18 * S, 7 * S, '#10b981', '#fef08a', '#f59e0b');
  }
}

// ============================================================================
// 10. qin_vanguard — 秦铠重卫（玄金秦铠 + 正面巨型玄金方盾 + 激光长戟 + 背部过热能源匣）
// ============================================================================
function drawQinVanguardChampion(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  _t: number,
  anim: EliteAnimPose,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 28;
  const ink = isHit ? '#ffffff' : isSil ? '#334155' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);
  const isOverheat = (e.overheatTimer ?? 0) > 0;

  // 1. 背部高亮橙金能源匣（过热露背核时剧烈亮起，诱导绕背切核！）
  ctx.fillStyle = fill(isOverheat ? '#fde047' : '#ea580c');
  ctx.beginPath();
  ctx.roundRect(-21 * S, -8 * S, 10 * S, 16 * S, 3 * S);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // 2. 玄黑鎏金秦代鱼鳞重甲躯干
  ctx.fillStyle = fill('#334155');
  ctx.beginPath();
  ctx.roundRect(-13 * S, -7 * S, 26 * S, 24 * S, 6 * S);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.fillStyle = fill('#d97706');
  ctx.fillRect(-11 * S, 1 * S, 22 * S, 4 * S);
  ctx.fillRect(-11 * S, 9 * S, 22 * S, 4 * S);

  // 3. 秦汉朱缨战盔 + 霓虹护目镜
  ctx.fillStyle = fill('#1e293b');
  ctx.beginPath();
  ctx.arc(0, -14 * S, 11 * S, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // 红金盔缨
  ctx.fillStyle = fill('#dc2626');
  ctx.beginPath();
  ctx.moveTo(-4 * S, -24 * S);
  ctx.quadraticCurveTo(-16 * S, -34 * S, -22 * S, -20 * S);
  ctx.lineTo(-10 * S, -21 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  if (!isHit && !isSil) {
    drawEliteVisor(ctx, -6 * S, -17 * S, 15 * S, 6 * S, '#f59e0b', '#fef08a', '#38bdf8');
  }

  // 4. 右手持「青金激光长戟」（突刺时前伸！）
  const thrust = anim.state === 'slash' ? 12 * S : 0;
  ctx.save();
  ctx.translate(4 * S + thrust, 6 * S);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5 * S;
  ctx.beginPath();
  ctx.moveTo(-18 * S, 0);
  ctx.lineTo(28 * S, 0);
  ctx.stroke();
  ctx.strokeStyle = stroke('#fbbf24');
  ctx.lineWidth = 2.2 * S;
  ctx.beginPath();
  ctx.moveTo(-18 * S, 0);
  ctx.lineTo(28 * S, 0);
  ctx.stroke();
  ctx.fillStyle = fill('#38bdf8');
  ctx.beginPath();
  ctx.moveTo(22 * S, -9 * S);
  ctx.lineTo(36 * S, 0);
  ctx.lineTo(22 * S, 6 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  // 5. 正面「巨型玄金方盾」（抗伤 50%！过热时微收）
  if (!isOverheat) {
    ctx.save();
    ctx.translate(18 * S, 2 * S);
    ctx.fillStyle = fill('#92400e');
    ctx.beginPath();
    ctx.roundRect(-5 * S, -16 * S, 11 * S, 32 * S, 3 * S);
    ctx.fill();
    ctx.strokeStyle = stroke('#38bdf8');
    ctx.lineWidth = 2.6;
    ctx.stroke();
    if (!isHit && !isSil) {
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-1.5 * S, -10 * S, 3 * S, 20 * S);
    }
    ctx.restore();
  }
}
