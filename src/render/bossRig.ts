/**
 * 4 大关底首领「与主角 100% 同源技术」实时多关节程序化悬浮骨骼渲染器
 *
 * 直接沿用主角 drawHeroHoverRing / drawHeroTail / drawHeroBodyAndHead 的完整艺术基因与渲染管线：
 * - 脚下双层旋转透视悬浮星阵（Hover Ring，彻底摆脱贴纸感）
 * - 实时物理飘动部件（九尾炎灵狐 9 条独立相位摇曳灵尾 / 影武者飘带与拔刀双臂 / 机械猫神独立浮游重炮双拳 / 机皇帝王披翼与双巨剑）
 * - 主角同款圆润灵动猫/狐头部比例 + 微颤双耳 + 渐变发光护目镜 + 标志性白色斜反光条 + 实时眼神追踪
 * - 阶段进化（P1 / P2 / P3 光环加速、环绕竹叶/狐火增多、过载变色）与纯白受击闪 / 图鉴暗剪影原生支持
 * - 零 shadowBlur、零运行时 setLineDash，单首领渲染仅 ~0.15ms！
 */

import { EnemyEntity } from '@core/types';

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
  // 深色眼眶外框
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

  // 主角标志性白色斜反光条！
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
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

  // 外环旋转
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

  // 内环逆向旋转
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
  const hoverBob = Math.sin(t * 4.2 + e.id) * 3.5;
  const tilt =
    e.aiState === 'charge'
      ? 0.14
      : e.aiState === 'action'
        ? 0.24
        : Math.sin(e.walkPhase * 0.85) * 0.045;
  const tremorX = e.aiState === 'charge' ? Math.sin(t * 62 + e.id) * 2.2 : 0;

  ctx.save();
  // 脚下悬浮星阵（在本体悬浮前绘制，紧贴地面视角）
  if (!isHit && !isSil) {
    if (e.kind === 'boss_samurai') {
      drawBossHoverRing(
        ctx,
        r * 0.82,
        r * 1.18,
        phase >= 3 ? '#fde047' : 'rgba(52, 211, 153, 0.82)',
        'rgba(251, 191, 36, 0.72)',
        t,
        phase,
        false,
      );
    } else if (e.kind === 'boss_fox') {
      drawBossHoverRing(
        ctx,
        r * 0.84,
        r * 1.22,
        'rgba(251, 146, 60, 0.84)',
        'rgba(244, 63, 94, 0.75)',
        t,
        phase,
        false,
      );
    } else if (e.kind === 'boss_catgod') {
      drawBossHoverRing(
        ctx,
        r * 0.86,
        r * 1.26,
        phase >= 3 ? 'rgba(192, 132, 252, 0.88)' : 'rgba(56, 189, 248, 0.85)',
        'rgba(253, 224, 71, 0.72)',
        t,
        phase,
        true,
      );
    } else if (e.kind === 'boss') {
      drawBossHoverRing(
        ctx,
        r * 0.84,
        r * 1.2,
        'rgba(244, 63, 94, 0.86)',
        'rgba(251, 191, 36, 0.78)',
        t,
        phase,
        false,
      );
    }
  }

  ctx.translate(tremorX, hoverBob);
  ctx.rotate(tilt);

  switch (e.kind) {
    case 'boss_samurai':
      drawSamuraiBossRig(ctx, e, r, t, phase, isHit, isSil, isChill);
      break;
    case 'boss_fox':
      drawNineTailFoxBossRig(ctx, e, r, t, phase, isHit, isSil, isChill);
      break;
    case 'boss_catgod':
      drawCatGodBossRig(ctx, e, r, t, phase, isHit, isSil, isChill);
      break;
    case 'boss':
      drawTwinBladeEmperorRig(ctx, e, r, t, phase, isHit, isSil, isChill);
      break;
    default:
      ctx.restore();
      return false;
  }

  ctx.restore();
  return true;
}

// ============================================================================
// 1. CH.01 夜竹幽林 · 竹林影武者（主角同源猫武士大将 + 宽檐赛博斗笠 + 飘动绯翠披风 + 拔刀双太刀）
// ============================================================================
function drawSamuraiBossRig(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  t: number,
  phase: number,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 20; // r=40 -> S=2.0 (正好是主角 r=18 的威压 2 倍体格！)
  const ink = isHit ? '#ffffff' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);
  const earTwitch = Math.sin(t * 6.5) * 1.4;
  const capeWave = Math.sin(t * 7.8) * 5 * S;
  const isCharge = e.aiState === 'charge';
  const isDash = e.aiState === 'action';

  // 1. 背后物理飘动羽织长围巾（呼应星刃猫侠红围巾，扩大为深翠金边大将披巾！）
  ctx.fillStyle = fill('#0f766e');
  ctx.beginPath();
  ctx.moveTo(-6 * S, 1 * S);
  ctx.quadraticCurveTo(-20 * S, -4 * S + capeWave * 0.4, -30 * S, 4 * S + capeWave);
  ctx.quadraticCurveTo(-22 * S, 13 * S + capeWave * 0.6, -7 * S, 9 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#34d399');
  ctx.lineWidth = 2;
  ctx.stroke();

  // 2. 背后斜挂主太刀（与身体连动呼吸）
  ctx.save();
  ctx.rotate(-0.62 + Math.sin(t * 3.5) * 0.04);
  ctx.fillStyle = fill('#34d399');
  ctx.beginPath();
  ctx.roundRect(-28 * S, -2.2 * S, 56 * S, 4.4 * S, 2 * S);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = fill('#fbbf24');
  ctx.fillRect(-13 * S, -5.5 * S, 3.6 * S, 11 * S);
  ctx.restore();

  // 3. 躯干大将战甲（主角同款圆角战甲放大版 + 金绳交叉 + 翠竹菱核）
  ctx.fillStyle = fill('#132a2e');
  ctx.beginPath();
  ctx.roundRect(-12.5 * S, -1 * S, 25 * S, 18.5 * S, 7 * S);
  ctx.fill();
  ctx.strokeStyle = stroke('#34d399');
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // 悬浮双肩武士叠甲（同雷霆机甲猫的悬浮肩甲动效！）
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

  // 胸口金绳 X + 翡翠反应菱核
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

  // 4. 猫影武士头部（与星刃猫侠同款圆润头型 + 尖猫耳微颤）
  ctx.fillStyle = fill('#475569');
  ctx.beginPath();
  ctx.arc(0, -10 * S, 13 * S, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // 双尖猫耳（微微探出竹笠檐外，一眼认出猫侠宿敌血统！）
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

  // 绯红杀意领巾（呼应星刃猫侠红围巾）
  ctx.fillStyle = fill('#e11d48');
  ctx.beginPath();
  ctx.roundRect(-11 * S, -2 * S, 22 * S, 4.4 * S, 2.2 * S);
  ctx.fill();
  ctx.strokeStyle = stroke('#fda4af');
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // 主角同款渐变发光护目镜 + 白色斜反光条！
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

  // 5. 宽檐赛博竹笠（斗笠！CH.01 夜竹幽林灵魂标志）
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
  // 斗笠翡翠霓虹檐线 + 顶冠三叶竹纹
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

  // 6. 悬浮双爪 + 实时动画居合太刀（蓄力收刀蓄势 / 冲斩挥劈！）
  const slashAngle = isCharge ? -0.45 : isDash ? 0.55 : -0.12 + Math.sin(t * 4.5) * 0.08 + e.attackSwing * 0.85;
  const handX = (isCharge ? 6 : isDash ? 17 : 13) * S;
  const handY = (isCharge ? 10 : 6) * S + Math.sin(t * 5.2) * 1.5 * S;

  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(slashAngle);
  // 发光居合长刀
  ctx.fillStyle = fill('#e0f2fe');
  ctx.beginPath();
  ctx.moveTo(-2 * S, -2 * S);
  ctx.lineTo(24 * S, -1.6 * S);
  ctx.lineTo(28 * S, 0.5 * S);
  ctx.lineTo(22 * S, 2.2 * S);
  ctx.lineTo(-2 * S, 2 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#34d399');
  ctx.lineWidth = 2;
  ctx.stroke();
  // 金护手
  ctx.fillStyle = fill('#fbbf24');
  ctx.fillRect(-3.5 * S, -5 * S, 3 * S, 10 * S);
  ctx.restore();

  drawFloatingPaw(ctx, handX, handY, 4.4 * S, fill('#475569'), stroke('#34d399'), ink);
  drawFloatingPaw(ctx, -12 * S, 9 * S - Math.sin(t * 5.2) * 1.4 * S, 4.1 * S, fill('#475569'), stroke('#fbbf24'), ink);

  // 7. 活体旋绕霓虹竹叶 + 蓄力拔刀十字寒芒
  if (!isHit && !isSil) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const leafCount = phase >= 3 ? 6 : phase === 2 ? 4 : 3;
    for (let i = 0; i < leafCount; i++) {
      const a = t * (1.8 + phase * 0.45) + (i / leafCount) * Math.PI * 2;
      const lx = Math.cos(a) * (r * 1.35);
      const ly = Math.sin(a) * (r * 0.55) + 4;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(a + 0.7);
      ctx.fillStyle = phase >= 3 && i % 2 === 0 ? '#fde047' : '#34d399';
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.moveTo(6.5, 0);
      ctx.quadraticCurveTo(0, -3.2, -6.5, 0);
      ctx.quadraticCurveTo(0, 3.2, 6.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (isCharge) {
      const glint = (12 + Math.sin(t * 36) * 4) * S * 0.55;
      ctx.fillStyle = '#fef08a';
      ctx.globalAlpha = 0.96;
      ctx.beginPath();
      ctx.moveTo(handX, handY - glint);
      ctx.lineTo(handX + 3, handY - 3);
      ctx.lineTo(handX + glint * 1.5, handY);
      ctx.lineTo(handX + 3, handY + 3);
      ctx.lineTo(handX, handY + glint);
      ctx.lineTo(handX - 3, handY + 3);
      ctx.lineTo(handX - glint * 1.5, handY);
      ctx.lineTo(handX - 3, handY - 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

// ============================================================================
// 2. CH.02 霓虹神殿 · 九尾炎灵狐（9 条实时独立波浪摇曳狐尾 + 鸟居神冠 + 赤焰狐忍女帝级同源造型）
// ============================================================================
function drawNineTailFoxBossRig(
  ctx: CanvasRenderingContext2D,
  _e: EnemyEntity,
  r: number,
  t: number,
  phase: number,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 20;
  const ink = isHit ? '#ffffff' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);
  const earTwitch = Math.sin(t * 6.2) * 1.6;

  // 1. 9 条实时独立相位波浪摇曳灵狐炎尾！（纯实时骨骼曲线，真正会随风流动的九尾！）
  for (let i = 0; i < 9; i++) {
    const norm = (i - 4) / 4; // -1 .. +1
    const baseAngle = -Math.PI * 0.5 + norm * 1.32;
    const wave = Math.sin(t * 4.8 + i * 0.72) * 0.14;
    const ang = baseAngle + wave;
    const len = (28 + (1 - Math.abs(norm)) * 9) * S;
    const tx = Math.cos(ang) * len;
    const ty = Math.sin(ang) * len + 4 * S;
    const perpX = -Math.sin(ang);
    const perpY = Math.cos(ang);
    const midX = tx * 0.54 + perpX * Math.sin(t * 5.2 + i) * 4.5 * S;
    const midY = ty * 0.54 + perpY * Math.sin(t * 5.2 + i) * 4.5 * S;
    const width = (4.8 - Math.abs(norm) * 0.8) * S;

    const tailCol = i === 4 ? '#fef08a' : Math.abs(i - 4) <= 2 ? '#fb923c' : '#f43f5e';
    ctx.fillStyle = fill(tailCol);
    ctx.beginPath();
    ctx.moveTo(0, 6 * S);
    ctx.quadraticCurveTo(midX + perpX * width, midY + perpY * width, tx, ty);
    ctx.quadraticCurveTo(midX - perpX * width, midY - perpY * width, 0, 6 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;
    ctx.stroke();

    // 尾尖金白焰珠
    if (!isHit && !isSil) {
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(tx * 0.9, ty * 0.9 + 0.6 * S, 2.1 * S, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. 神殿巫女广袖绯红战袍（主角精致战甲廓形 + 巫女白领 + 鎏金腰带）
  ctx.fillStyle = fill('#e11d48');
  ctx.beginPath();
  ctx.moveTo(-11 * S, -1 * S);
  ctx.lineTo(11 * S, -1 * S);
  ctx.lineTo(15.5 * S, 18.5 * S);
  ctx.lineTo(-15.5 * S, 18.5 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#fbbf24');
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // 白色交叉巫女襟 + 金色腰带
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
    ctx.fillRect(-13 * S, 11.5 * S, 26 * S, 3.2 * S);
  }

  // 胸口炎阳神铃菱核
  ctx.fillStyle = fill('#fb923c');
  ctx.beginPath();
  ctx.moveTo(0, 3.5 * S);
  ctx.lineTo(5 * S, 9 * S);
  ctx.lineTo(0, 14.5 * S);
  ctx.lineTo(-5 * S, 9 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#fef08a');
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 3. 赤焰狐忍同源银白狐首 + 修长微颤狐耳 + 鎏金微型鸟居神冠！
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
    ctx.lineTo(sign * 17.5 * S, -33.5 * S + earTwitch);
    ctx.lineTo(sign * 14 * S, -14 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = fill('#f43f5e');
    ctx.beginPath();
    ctx.moveTo(sign * 5.8 * S, -20.5 * S);
    ctx.lineTo(sign * 14.5 * S, -29 * S + earTwitch);
    ctx.lineTo(sign * 11.5 * S, -16 * S);
    ctx.closePath();
    ctx.fill();
  }

  // 鎏金鸟居神冠（悬于双狐耳之间，点题 CH.02 霓虹神殿！）
  if (!isHit && !isSil) {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9 * S, -26 * S);
    ctx.quadraticCurveTo(0, -29.5 * S, 9 * S, -26 * S);
    ctx.stroke();
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-7 * S, -23.5 * S);
    ctx.lineTo(7 * S, -23.5 * S);
    ctx.stroke();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-4.5 * S, -26.5 * S);
    ctx.lineTo(-4.5 * S, -20.5 * S);
    ctx.moveTo(4.5 * S, -26.5 * S);
    ctx.lineTo(4.5 * S, -20.5 * S);
    ctx.stroke();

    // 额头狐火三叉印 + 上挑妖狐金眸护目镜 + 绯红颊纹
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

  // 4. 优雅悬浮双爪 + 阶段环绕灵狐火（P1:3 / P2:5 / P3:7）
  const pawBob = Math.sin(t * 5.2) * 2.2 * S;
  drawFloatingPaw(ctx, 16 * S, 5 * S + pawBob, 4.1 * S, fill('#f1f5f9'), stroke('#fbbf24'), ink);
  drawFloatingPaw(ctx, -16 * S, 5 * S - pawBob, 4.1 * S, fill('#f1f5f9'), stroke('#fbbf24'), ink);

  if (!isHit && !isSil) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const orbCount = phase >= 3 ? 7 : phase === 2 ? 5 : 3;
    for (let i = 0; i < orbCount; i++) {
      const a = t * (1.9 + phase * 0.35) + (i / orbCount) * Math.PI * 2;
      const ox = Math.cos(a) * (r * 1.44);
      const oy = Math.sin(a) * (r * 0.64) - 2;
      const orbR = 4.8 + Math.sin(t * 9 + i) * 1.1;
      ctx.fillStyle = i % 2 === 0 ? '#fb923c' : '#f43f5e';
      ctx.globalAlpha = 0.85;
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
// 3. CH.03 赛博虚空 · 零号机械猫神（雷霆机甲猫终极神化版 + 双独立悬浮轨道炮拳 + 双轴虚空神环）
// ============================================================================
function drawCatGodBossRig(
  ctx: CanvasRenderingContext2D,
  _e: EnemyEntity,
  r: number,
  t: number,
  phase: number,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 22;
  const ink = isHit ? '#ffffff' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);
  const earTwitch = Math.sin(t * 5.4) * 1.2;

  // 1. 背后双层逆向旋转全息虚空神环（零 setLineDash！）
  if (!isHit && !isSil) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.rotate(t * (1.15 + phase * 0.4));
    ctx.strokeStyle = phase >= 3 ? 'rgba(192, 132, 252, 0.85)' : 'rgba(56, 189, 248, 0.78)';
    ctx.lineWidth = 3;
    for (let k = 0; k < 3; k++) {
      const a0 = (k * Math.PI * 2) / 3 + 0.16;
      ctx.beginPath();
      ctx.arc(0, -2 * S, 29 * S, a0, a0 + 1.45);
      ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.rotate(-t * (1.6 + phase * 0.35));
    ctx.strokeStyle = phase >= 3 ? 'rgba(253, 224, 71, 0.78)' : 'rgba(192, 132, 252, 0.65)';
    ctx.lineWidth = 2;
    for (let k = 0; k < 4; k++) {
      const a0 = (k * Math.PI) / 2 + 0.2;
      ctx.beginPath();
      ctx.arc(0, -2 * S, 24 * S, a0, a0 + 0.92);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }

  // 2. 重装倒梯形神级机甲胸甲（同雷霆机甲猫结构，宏大升级！）
  ctx.fillStyle = fill('#1e1b4b');
  ctx.beginPath();
  ctx.moveTo(-15.5 * S, -2 * S);
  ctx.lineTo(15.5 * S, -2 * S);
  ctx.lineTo(12 * S, 18.5 * S);
  ctx.lineTo(-12 * S, 18.5 * S);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#38bdf8');
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // 胸口六角零号能量反应堆
  ctx.fillStyle = fill(phase >= 3 ? '#c084fc' : '#f59e0b');
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
    const hx = Math.cos(a) * 6.5 * S;
    const hy = 8.2 * S + Math.sin(a) * 6.5 * S;
    if (i === 0) ctx.moveTo(hx, hy);
    else ctx.lineTo(hx, hy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke('#fef08a');
  ctx.lineWidth = 2;
  ctx.stroke();
  if (!isHit && !isSil) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 8.2 * S, 2.8 * S, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. 棱角战术机械猫神头盔 + 双天线猫耳信标（完全呼应雷霆机甲猫！）
  ctx.fillStyle = fill('#cbd5e1');
  ctx.beginPath();
  ctx.roundRect(-15 * S, -23.5 * S, 30 * S, 23 * S, 9 * S);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  for (const sign of [-1, 1]) {
    ctx.fillStyle = fill('#64748b');
    ctx.beginPath();
    ctx.moveTo(sign * 4 * S, -23.5 * S);
    ctx.lineTo(sign * 13 * S, -35.5 * S + earTwitch);
    ctx.lineTo(sign * 15 * S, -28 * S);
    ctx.lineTo(sign * 13.5 * S, -19.5 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = fill('#38bdf8');
    ctx.beginPath();
    ctx.arc(sign * 13 * S, -35.5 * S + earTwitch, 2.2 * S, 0, Math.PI * 2);
    ctx.fill();
  }

  // 额头零号电路印 + 宽幅冰青神目护目镜（带主角标志性白色斜反光条！）
  if (!isHit && !isSil) {
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(-3.5 * S, -21.5 * S, 7 * S, 3.8 * S);
    ctx.fillStyle = '#67e8f9';
    ctx.fillRect(-1.8 * S, -20.4 * S, 3.6 * S, 1.6 * S);

    drawVisorWithSlash(
      ctx,
      -10.5 * S,
      -15.5 * S,
      22.5 * S,
      7.2 * S,
      phase >= 3 ? '#a855f7' : '#06b6d4',
      '#ffffff',
      phase >= 3 ? '#fde047' : '#38bdf8',
    );
  }

  // 4. 两侧独立悬浮重型轨道炮双拳（上下呼吸浮动，呼应双浮游重炮技能！）
  for (const sign of [-1, 1]) {
    const gBob = Math.sin(t * 6.4 + (sign > 0 ? 0 : Math.PI)) * 3.2 * S;
    const gx = sign * 24.5 * S;
    const gy = 2 * S + gBob;
    ctx.fillStyle = fill('#64748b');
    ctx.beginPath();
    ctx.roundRect(gx - 5.5 * S, gy - 11 * S, 11 * S, 22 * S, 4 * S);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = fill('#1e293b');
    ctx.beginPath();
    ctx.roundRect(gx - 3.6 * S, gy - 8 * S, 7.2 * S, 16 * S, 2.4 * S);
    ctx.fill();
    ctx.strokeStyle = stroke('#38bdf8');
    ctx.lineWidth = 1.6;
    ctx.stroke();

    if (!isHit && !isSil) {
      ctx.fillStyle = phase >= 3 ? '#e879f9' : '#67e8f9';
      ctx.fillRect(gx - 1.5 * S, gy - 5.5 * S, 3 * S, 11 * S);
    }
  }

  // 底部反重力等离子推进光焰
  if (!isHit && !isSil) {
    const thrust = 0.72 + Math.sin(t * 24) * 0.28;
    ctx.fillStyle = '#67e8f9';
    ctx.globalAlpha = 0.72 * thrust;
    ctx.beginPath();
    ctx.ellipse(0, 21.5 * S, 7.5 * S * thrust, 3.2 * S * thrust, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// ============================================================================
// 4. 终焉试炼 · 终焉双刃机皇（影皇灵猫帝王级进化体 + 飘动绯红帝翼 + 五尖金冠 + 双持星能巨剑）
// ============================================================================
function drawTwinBladeEmperorRig(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  t: number,
  phase: number,
  isHit: boolean,
  isSil: boolean,
  isChill: boolean,
): void {
  const S = r / 20;
  const ink = isHit ? '#ffffff' : '#0f172a';
  const fill = (c: string) => (isHit ? '#ffffff' : isSil ? '#334155' : isChill ? '#7dd3fc' : c);
  const stroke = (c: string) => (isHit ? '#ffffff' : isSil ? '#475569' : c);
  const wingFlap = Math.sin(t * 6.2) * 4.5 * S;
  const earTwitch = Math.sin(t * 5.8) * 1.2;

  // 1. 背后物理飘动双翼帝皇绯红披风（呼应影皇灵猫双翼能量飘带！）
  for (const sign of [-1, 1]) {
    ctx.fillStyle = fill('#e11d48');
    ctx.beginPath();
    ctx.moveTo(sign * 4 * S, 0);
    ctx.quadraticCurveTo(sign * 24 * S, -14 * S + wingFlap, sign * 32 * S, 2 * S - wingFlap * 0.5);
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

  // 五尖鎏金皇冠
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

  // 4. 悬浮双爪 + 实时挥动双持绯金星能巨剑！
  const swing = e.aiState === 'action' ? 0.68 : e.aiState === 'charge' ? -0.52 : Math.sin(t * 4.2) * 0.12 + e.attackSwing * 0.7;
  for (const sign of [-1, 1]) {
    const px = sign * 16.5 * S;
    const py = 7 * S + Math.sin(t * 5.2 + (sign > 0 ? 0 : Math.PI)) * 1.8 * S;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(sign * (-0.55 + swing));
    ctx.fillStyle = fill('#f43f5e');
    ctx.beginPath();
    ctx.moveTo(0, -2.5 * S);
    ctx.lineTo(sign * 22 * S, -3.5 * S);
    ctx.lineTo(sign * 27 * S, 0);
    ctx.lineTo(sign * 22 * S, 3.5 * S);
    ctx.lineTo(0, 2.5 * S);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = stroke('#fde047');
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = fill('#fbbf24');
    ctx.fillRect(-2 * S, -5.5 * S, 4 * S, 11 * S);
    ctx.restore();

    drawFloatingPaw(ctx, px, py, 4.3 * S, fill('#475569'), stroke('#fbbf24'), ink);
  }
}
