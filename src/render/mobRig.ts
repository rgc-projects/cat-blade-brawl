/**
 * 全 12 种常规妖灵「原版高颜值 Q 萌赛博形象 × 实时多关节活体骨骼」渲染器（mobRig.ts · V3 忠实还原版）
 *
 * 核心原则：
 * 1. 造型 100% 忠实还原广受好评的原版 Q 萌赛博潮玩设计（与主角星刃猫侠完美统一的可爱比例、干净细描边、简洁几何能量核与标志性护目镜）。
 * 2. 注入丝滑自然的多关节程序化动画（杜绝僵硬抖动，注重弧线运动、前摇→爆发→回弹、相位滞后跟随）：
 *    - slime        弹跳史莱姆：浑圆翠绿果冻顶 + 白竖纹 + 冰青护目镜 + 底部深绿边小菱核；高弧 Q 弹挤压拉伸大跳
 *    - bat          折翼机械蝠：深灰蓝菱脸 + 粉紫尖耳 + 绯红护目镜 + 紫亮边双尖几何折翼；肩→肘→尖 0.65 rad 相位差真实扇翅
 *    - samurai      机甲武士：暗灰圆盔小金尖冠 + 粉红护目镜 + 绯红小披风 + 深靛蓝青边身躯 + 短小蓝边双脚迈步 + 3 阶段弧线挥青光太刀（带月牙刀光）
 *    - wolf         暗影妖狼：暗灰粉边狼躯 + 双红背刺 + 绯红尖首金眼 + 蓬松红尾 + 粗实粉边四腿反相飞奔 + 低伏蓄力飞扑
 *    - mage         紫晶秘术师：可爱深紫圆顶兜帽 + 双金圆眼 + 金带紫袍 + 悬浮金杆紫晶菱杖（蓄力高举旋转聚能 + 施法回弹）
 *    - golem        晶石巨傀：竖六边形深蓝灰重盾身 + 细青内框 + 宽冰青护目镜 + 金/青/白三层长菱核 + 两侧竖椭圆浮游重臂（平时柔和微浮呼吸，近身弧线外展蓄力→向前合拍重砸 + 能量冲击弧）
 *    - parasol      纸伞妖灵：大绯红油纸伞（小金尖 + 淡粉伞骨）+ 粉边暗黑大金独眼 + 小黑柄 + 飘动金丝带（开伞护盾时旋伞展开 + 正面绯金护盾）
 *    - lantern      幽火自爆灯：炽橙竖纹灯笼 + 跃动顶部鬼火苗 + 蓝灰金边双帽 + 三角金眼 + 锯齿金嘴（摆动摇曳 + 自爆充气脉冲）
 *    - turret       脉冲激光塔：竖六边形蓝灰机身 + 上下金黄三角稳定翼 + 红白三层大光学眼 + 右侧滑动青边炮口（蓄力双翼外张、开火炮口弹性后坐）
 *    - splitter     分裂数据体：左紫右蓝双色长菱晶 + 银白分裂中缝 + 背后交错旋转粉/青原子双轨环（血量越低裂合脉动与旋转越急促）
 *    - assassin     虚空瞬影刺客：圆头红三角怒目 + 三尖齿亮紫边暗影斗篷 + 悬浮红白渐变双尖能刃（光学隐身颤动 → 闪现双刃 X 交叉斩）
 *    - frost_archer 霜缚游侠：银蓝圆顶头盔 + 宽冰青护目镜 + 深蓝梯形游侠袍 + 飘动蓝披风 + 冰蓝大弯弓（蓄力真实拉弦弯弓搭冰矢 + 放箭弓弦回弹）
 * 3. 120 FPS 性能铁律：零 shadowBlur、零运行时 setLineDash、零每怪 createGradient（0 GC 分配）+ 怪海 compact LOD。
 */

import { EnemyEntity } from '@core/types';

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutQuart(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u * u;
}

function easeInOutQuad(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

interface MobPaletteState {
  isHit: boolean;
  isSil: boolean;
  isChill: boolean;
  ink: string;
}

function fillC(st: MobPaletteState, normal: string, chillCol = '#0369a1'): string {
  if (st.isHit) return '#ffffff';
  if (st.isSil) return '#334155';
  if (st.isChill) return chillCol;
  return normal;
}

function accentC(st: MobPaletteState, normal: string, chillCol = '#7dd3fc'): string {
  if (st.isHit) return '#ffffff';
  if (st.isSil) return '#475569';
  if (st.isChill) return chillCol;
  return normal;
}

/** 原版 Q 萌赛博护目镜（精致细外亮环 + 深蓝黑内槽 + 双层渐变感镜面 + 白色高光条，0 GC） */
function drawCuteVisor(
  ctx: CanvasRenderingContext2D,
  st: MobPaletteState,
  x: number,
  y: number,
  w: number,
  h: number,
  rimCol: string,
  baseCol: string,
  brightCol: string,
): void {
  const rad = h * 0.5;
  // 外亮色描边框（如粉红框/浅青框/浅绿框）
  ctx.fillStyle = st.isHit ? '#e0f2fe' : '#0f172a';
  ctx.beginPath();
  ctx.roundRect(x - 1.5, y - 1.5, w + 3, h + 3, rad + 1.2);
  ctx.fill();
  ctx.strokeStyle = accentC(st, rimCol, '#bae6fd');
  ctx.lineWidth = 1.15;
  ctx.stroke();

  // 发光镜面主体
  ctx.fillStyle = accentC(st, baseCol, '#7dd3fc');
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rad);
  ctx.fill();

  if (!st.isSil && !st.isHit) {
    // 居中柔和亮白竖高光（忠实还原原版 PNG 柔润渐变感！）
    ctx.fillStyle = st.isChill ? '#e0f2fe' : brightCol;
    ctx.beginPath();
    ctx.roundRect(x + w * 0.28, y + 0.4, w * 0.46, h - 0.8, rad * 0.7);
    ctx.fill();

    // 右侧标志性白色小光条
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.beginPath();
    ctx.roundRect(x + w * 0.56, y + h * 0.22, Math.max(2.6, w * 0.24), Math.max(1.2, h * 0.3), 1);
    ctx.fill();
  }
}

/** 轻量月牙刀光 / 合击弧光 Smear */
function drawMobSmearArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  startAng: number,
  endAng: number,
  outerCol: string,
  innerCol: string,
  thickness: number,
  alpha: number,
): void {
  if (alpha <= 0.05) return;
  const steps = 6;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';

  ctx.fillStyle = outerCol;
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
    const taper = Math.sin(Math.PI * u);
    const rr = Math.max(4, radius - thickness * taper);
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = innerCol;
  ctx.globalAlpha = alpha * 0.92;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = startAng + (endAng - startAng) * (0.2 + u * 0.8);
    const x = Math.cos(a) * (radius - 0.8);
    const y = Math.sin(a) * (radius - 0.8);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const u = i / steps;
    const a = startAng + (endAng - startAng) * (0.2 + u * 0.8);
    const taper = Math.sin(Math.PI * u);
    const rr = Math.max(4, radius - thickness * 0.38 * taper);
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ============================================================================
// 1. slime — 弹跳史莱姆（100% 还原原版超萌翠绿圆顶 + 顶部白竖纹 + 冰青护目镜 + 底部小菱核）
// ============================================================================
function drawLiveSlime(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  st: MobPaletteState,
  _t: number,
  compact: boolean,
): void {
  const cycle = e.walkPhase * 0.85;
  const hop = Math.abs(Math.sin(cycle));
  const landPulse = Math.pow(1 - hop, 3);
  const sx = 1 - hop * 0.08 + landPulse * 0.16;
  const sy = 1 + hop * 0.1 - landPulse * 0.14;
  const liftY = -hop * r * 0.76;
  const tilt = Math.cos(cycle) * 0.06;

  ctx.save();
  ctx.translate(0, liftY + r * 0.18);
  ctx.rotate(tilt);
  ctx.scale(sx, sy);

  // 浑圆 Q 萌宽胖翠绿果冻圆顶（100% 忠实还原 slime.png 宽胖半圆萌态！）
  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(-r * 1.18, r * 0.34);
    ctx.quadraticCurveTo(-r * 1.16, -r * 0.84, 0, -r * 0.86);
    ctx.quadraticCurveTo(r * 1.16, -r * 0.84, r * 1.18, r * 0.34);
    ctx.quadraticCurveTo(r * 1.12, r * 0.68, 0, r * 0.7);
    ctx.quadraticCurveTo(-r * 1.12, r * 0.68, -r * 1.18, r * 0.34);
    ctx.closePath();
  };

  ctx.fillStyle = fillC(st, '#10b981', '#0ea5e9');
  bodyPath();
  ctx.fill();

  if (!st.isHit && !st.isSil) {
    // 顶部与两侧浅绿柔光内弧
    if (!compact) {
      ctx.strokeStyle = st.isChill ? '#bae6fd' : '#6ee7b7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 1.0, r * 0.3);
      ctx.quadraticCurveTo(-r * 0.98, -r * 0.7, 0, -r * 0.72);
      ctx.quadraticCurveTo(r * 0.98, -r * 0.7, r * 1.0, r * 0.3);
      ctx.stroke();
    }

    // 底部深绿裙边
    ctx.fillStyle = st.isChill ? '#0369a1' : '#065f46';
    ctx.beginPath();
    ctx.moveTo(-r * 1.06, r * 0.28);
    ctx.lineTo(r * 1.06, r * 0.28);
    ctx.quadraticCurveTo(r * 0.96, r * 0.6, 0, r * 0.62);
    ctx.quadraticCurveTo(-r * 0.96, r * 0.6, -r * 1.06, r * 0.28);
    ctx.closePath();
    ctx.fill();

    // 顶部精致小白竖纹（呼应主角额纹）
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.72);
    ctx.lineTo(0, -r * 0.46);
    ctx.stroke();

    // 底部中央冰蓝小菱晶核
    ctx.fillStyle = st.isChill ? '#e0f2fe' : '#67e8f9';
    ctx.beginPath();
    ctx.moveTo(0, r * 0.28);
    ctx.lineTo(r * 0.21, r * 0.46);
    ctx.lineTo(0, r * 0.64);
    ctx.lineTo(-r * 0.21, r * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = st.ink;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // 干净深墨外描边
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.8;
  bodyPath();
  ctx.stroke();

  // 标志性冰青发光护目镜（略微居中偏前，保持宽胖萌感）
  drawCuteVisor(ctx, st, -r * 0.44, -r * 0.28, r * 0.98, r * 0.34, '#a7f3d0', '#38bdf8', '#e0f2fe');

  ctx.restore();
}

// ============================================================================
// 2. bat — 折翼机械蝠（忠实还原 bat.png 菱脸粉耳绯镜 + 亮紫边双尖折翼相位差扇翅）
// ============================================================================
function drawLiveBat(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  st: MobPaletteState,
  t: number,
  compact: boolean,
): void {
  const phase = e.walkPhase * 2.15 + e.id * 0.7;
  const flapIn = Math.sin(phase);
  const flapOut = Math.sin(phase - 0.65); // 外翼相位滞后，灵动折翼扇翅！
  const hoverY = -r * 0.36 - flapIn * 4.2;
  const diveTilt = 0.08 + flapIn * 0.07;

  ctx.save();
  ctx.translate(0, hoverY);
  ctx.rotate(diveTilt);

  // 1. 两侧忠实还原 bat.png 的「深紫底 + 亮紫边双尖凹槽几何折翼」
  for (const side of [-1, 1]) {
    const shX = side * r * 0.48;
    const shY = -r * 0.06;
    const upperTipX = side * r * 2.15;
    const upperTipY = -r * 0.9 + flapOut * r * 1.15;
    const notchX = side * r * 1.65;
    const notchY = r * 0.14 + flapIn * r * 0.45;
    const lowerTipX = side * r * 2.1;
    const lowerTipY = r * 0.72 + flapOut * r * 0.72;
    const innerBotX = side * r * 0.7;
    const innerBotY = r * 0.66 + flapIn * r * 0.25;

    ctx.fillStyle = fillC(st, '#581c87', '#0284c7');
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(upperTipX, upperTipY);
    ctx.lineTo(notchX, notchY);
    ctx.lineTo(lowerTipX, lowerTipY);
    ctx.lineTo(innerBotX, innerBotY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = accentC(st, '#c084fc', '#bae6fd');
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.stroke();

    if (!compact && !st.isHit && !st.isSil) {
      // 翼内淡紫能量折线骨
      ctx.strokeStyle = st.isChill ? '#e0f2fe' : '#e9d5ff';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(shX + side * 2, shY + 2);
      ctx.lineTo(upperTipX - side * 5, upperTipY + 5);
      ctx.lineTo(notchX - side * 4, notchY + 2);
      ctx.stroke();

      // 下拍翼尖微气流弧
      if (flapIn > 0.4) {
        ctx.save();
        ctx.strokeStyle = st.isChill ? 'rgba(186, 230, 253, 0.5)' : 'rgba(216, 180, 254, 0.55)';
        ctx.lineWidth = 1.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(upperTipX - side * 2, upperTipY - 2, 5, side > 0 ? -2.3 : -0.8, side > 0 ? -0.9 : 0.6);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // 2. 双尖耳（深蓝黑框 + 亮粉紫内耳，带微颤动）
  const earTwitch = Math.sin(t * 14 + e.id) * 1.2;
  for (const side of [-1, 1]) {
    ctx.fillStyle = fillC(st, '#1e293b', '#0c4a6e');
    ctx.beginPath();
    ctx.moveTo(side * r * 0.14, -r * 0.62);
    ctx.lineTo(side * r * 0.72 + earTwitch * 0.25, -r * 1.28);
    ctx.lineTo(side * r * 0.62, -r * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = st.ink;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (!st.isHit && !st.isSil) {
      ctx.fillStyle = st.isChill ? '#7dd3fc' : '#e879f9';
      ctx.beginPath();
      ctx.moveTo(side * r * 0.24, -r * 0.64);
      ctx.lineTo(side * r * 0.6 + earTwitch * 0.2, -r * 1.06);
      ctx.lineTo(side * r * 0.54, -r * 0.56);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 3. 忠实还原 bat.png 深灰蓝钻石菱机身
  ctx.fillStyle = fillC(st, '#475569', '#0369a1');
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.86);
  ctx.lineTo(r * 0.72, -r * 0.22);
  ctx.lineTo(r * 0.52, r * 0.66);
  ctx.lineTo(0, r * 0.96);
  ctx.lineTo(-r * 0.52, r * 0.66);
  ctx.lineTo(-r * 0.72, -r * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.75;
  ctx.stroke();

  // 胸口亮粉紫菱形核
  if (!st.isSil) {
    ctx.fillStyle = accentC(st, '#e879f9', '#bae6fd');
    ctx.beginPath();
    ctx.moveTo(0, r * 0.18);
    ctx.lineTo(r * 0.3, r * 0.48);
    ctx.lineTo(0, r * 0.76);
    ctx.lineTo(-r * 0.3, r * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = st.ink;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // 绯红粉边护目镜
  drawCuteVisor(ctx, st, -r * 0.42, -r * 0.38, r * 0.88, r * 0.38, '#fb7185', '#f43f5e', '#fecdd3');

  ctx.restore();
}

// ============================================================================
// 3. samurai — 机甲武士（100% 还原 samurai.png 超萌圆盔金尖+粉镜+红披风+蓝边圆身短腿+3阶段挥光刀）
// ============================================================================
function drawLiveSamurai(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  st: MobPaletteState,
  t: number,
  compact: boolean,
): void {
  const p = e.walkPhase;
  const bob = -Math.abs(Math.sin(p)) * 2.6;

  // 丝滑 3 阶段挥刀：0~0.28 高举蓄力 -> 0.28~0.65 弧线劈斩+月牙刀光 -> 0.65~1.0 平滑回位
  const swinging = e.attackSwing > 0;
  const u = swinging ? 1 - clamp01(e.attackSwing) : 0;
  let bladeAng = -0.82 + Math.sin(p) * 0.16;
  let bodyLean = 0.04 + Math.sin(p) * 0.04;
  let lungeX = 0;
  let smearAlpha = 0;
  if (swinging) {
    if (u < 0.28) {
      const w = easeInOutQuad(u / 0.28);
      bladeAng = -0.82 - 1.15 * w;
      bodyLean = -0.11 * w;
      lungeX = -2.4 * w;
    } else if (u < 0.65) {
      const s = easeOutQuart((u - 0.28) / 0.37);
      bladeAng = -1.97 + 2.95 * s;
      bodyLean = -0.11 + 0.28 * s;
      lungeX = -2.4 + 7.2 * s;
      smearAlpha = Math.sin(((u - 0.28) / 0.37) * Math.PI);
    } else {
      const rec = easeInOutQuad((u - 0.65) / 0.35);
      bladeAng = 0.98 + (-0.82 - 0.98) * rec;
      bodyLean = 0.17 * (1 - rec);
      lungeX = 4.8 * (1 - rec);
    }
  }

  // 1. 忠实还原 samurai.png 短小可爱的深灰蓝边双脚（交替轻盈迈步！）
  const leftX = -3.8 + Math.sin(p + Math.PI) * 3.8;
  const leftLift = Math.max(0, Math.cos(p + Math.PI)) * 3.2;
  const rightX = 3.8 + Math.sin(p) * 3.8;
  const rightLift = Math.max(0, Math.cos(p)) * 3.2;

  for (const [fx, fy] of [
    [leftX, r * 0.56 - leftLift],
    [rightX, r * 0.56 - rightLift],
  ]) {
    ctx.fillStyle = fillC(st, '#334155', '#0369a1');
    ctx.beginPath();
    ctx.roundRect(fx - 2.6, fy, 5.2, 6.2, 2.2);
    ctx.fill();
    ctx.strokeStyle = accentC(st, '#38bdf8', '#bae6fd');
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(lungeX, bob);
  ctx.rotate(bodyLean);

  // 2. 忠实还原 samurai.png 背后飘动绯红小披风（亮粉边！）
  const capeWave = Math.sin(t * 10 + e.id) * 2.8;
  ctx.fillStyle = fillC(st, '#be123c', '#0284c7');
  ctx.beginPath();
  ctx.moveTo(-6, -1.5);
  ctx.lineTo(-16.5, -2.5 + capeWave * 0.5);
  ctx.lineTo(-14.2, 7.5 + capeWave);
  ctx.lineTo(-5.5, 6.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = accentC(st, '#fda4af', '#bae6fd');
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // 3. 深靛蓝圆角矩形 Q 萌躯干（亮青边 + 中央冰蓝白芯菱核）
  ctx.fillStyle = fillC(st, '#1e1b4b', '#0c4a6e');
  ctx.beginPath();
  ctx.roundRect(-8.8, -2.5, 17.6, 12.2, 5.0);
  ctx.fill();
  ctx.strokeStyle = accentC(st, '#38bdf8', '#7dd3fc');
  ctx.lineWidth = 1.65;
  ctx.stroke();

  if (!st.isSil) {
    ctx.fillStyle = accentC(st, '#38bdf8', '#bae6fd');
    ctx.beginPath();
    ctx.moveTo(0, 0.2);
    ctx.lineTo(3.8, 3.8);
    ctx.lineTo(0, 7.4);
    ctx.lineTo(-3.8, 3.8);
    ctx.closePath();
    ctx.fill();
    if (!st.isHit) {
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(0, 1.8);
      ctx.lineTo(2.0, 3.8);
      ctx.lineTo(0, 5.8);
      ctx.lineTo(-2.0, 3.8);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 4. 超萌圆润暗灰武士头盔 + 顶部小金三角冠 + 粉红发光护目镜
  ctx.fillStyle = fillC(st, '#fbbf24', '#bae6fd');
  ctx.beginPath();
  ctx.moveTo(-3.6, -15.5);
  ctx.lineTo(0, -22.2);
  ctx.lineTo(3.6, -15.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.45;
  ctx.stroke();

  ctx.fillStyle = fillC(st, '#526075', '#0284c7');
  ctx.beginPath();
  ctx.moveTo(-9.2, -3.2);
  ctx.quadraticCurveTo(-10.2, -16.8, 0, -17.2);
  ctx.quadraticCurveTo(10.2, -16.8, 9.2, -3.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.65;
  ctx.stroke();

  drawCuteVisor(ctx, st, -4.5, -11.4, 11.4, 4.6, '#fda4af', '#f43f5e', '#fecdd3');

  // 5. 挥刀月牙刀光 Smear
  if (smearAlpha > 0.05 && !compact && !st.isSil) {
    drawMobSmearArc(
      ctx,
      7.5,
      2,
      24,
      -1.8,
      bladeAng + 0.14,
      st.isChill ? '#38bdf8' : '#38bdf8',
      '#ecfeff',
      8.5,
      smearAlpha * 0.9,
    );
  }

  // 6. 忠实还原 samurai.png 细长清透的青白霓虹小太刀（金护手，优雅挥砍！）
  ctx.save();
  ctx.translate(7.2, 2.2);
  ctx.rotate(bladeAng);

  // 刀身（白芯 + 亮青描边，圆润利落）
  ctx.fillStyle = accentC(st, '#e0f2fe', '#ffffff');
  ctx.beginPath();
  ctx.roundRect(1, -1.7, 19.5, 3.4, 1.7);
  ctx.fill();
  ctx.strokeStyle = accentC(st, '#0284c7', '#38bdf8');
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 金色十字护手
  ctx.fillStyle = accentC(st, '#fbbf24', '#bae6fd');
  ctx.beginPath();
  ctx.roundRect(-0.8, -4.2, 2.6, 8.4, 1.2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

// ============================================================================
// 4. wolf — 暗影妖狼（忠实还原 wolf.png 暗灰粉边狼躯 + 双红背刺 + 绯红尖头金眼 + 粗实粉边四腿奔跑）
// ============================================================================
function drawLiveWolf(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  st: MobPaletteState,
  t: number,
  compact: boolean,
): void {
  const p = e.walkPhase * 1.32;
  const charging = e.aiState === 'charge';
  const dashing = e.aiState === 'action';
  const jitter = charging ? Math.sin(t * 60 + e.id) * 1.6 : 0;
  const bodyY = charging ? 3.2 : dashing ? -2 : -Math.abs(Math.sin(p)) * 3.8;
  const bodyTilt = charging ? 0.12 : dashing ? -0.05 : Math.cos(p) * 0.07;

  ctx.save();
  ctx.translate(jitter, bodyY);
  ctx.rotate(bodyTilt);
  if (dashing) ctx.scale(1.22, 0.84);
  else if (charging) ctx.scale(1.08, 0.9);

  // 1. 忠实还原 wolf.png 粗实斜撑粉红边机械四腿（反相飞奔，绝非火柴细线！）
  const drawWolfLeg = (hx: number, ph: number, isBack: boolean) => {
    const swing = charging ? -0.35 : dashing ? (hx > 0 ? 0.55 : -0.55) : Math.sin(ph) * 0.48;
    const lift = charging ? 0 : dashing ? 2.5 : Math.max(0, Math.cos(ph)) * 3.8;
    ctx.save();
    ctx.translate(hx, 4.5 - lift * 0.3);
    ctx.rotate(swing + (hx > 0 ? -0.28 : 0.28));
    ctx.fillStyle = fillC(st, isBack ? '#1e293b' : '#334155', '#0369a1');
    ctx.beginPath();
    ctx.roundRect(-2.6, 0, 5.2, r * 0.68 - lift * 0.4, 1.5);
    ctx.fill();
    ctx.strokeStyle = accentC(st, isBack ? '#f43f5e' : '#fb7185', '#7dd3fc');
    ctx.lineWidth = 1.45;
    ctx.stroke();
    ctx.restore();
  };

  drawWolfLeg(-8.5, p + Math.PI, true);
  drawWolfLeg(7.5, p, true);

  // 2. 蓬松亮粉边绯红狼尾（波浪甩动）
  const tailWave = Math.sin(p - 0.8) * 3.8;
  ctx.fillStyle = fillC(st, '#be123c', '#0284c7');
  ctx.beginPath();
  ctx.moveTo(-10, -1);
  ctx.quadraticCurveTo(-19, -8 + tailWave * 0.4, -22, -12 + tailWave);
  ctx.quadraticCurveTo(-24, 1 + tailWave * 0.6, -11, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = accentC(st, '#fda4af', '#bae6fd');
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 3. 双绯红背刺
  if (!compact) {
    ctx.fillStyle = fillC(st, charging || dashing ? '#fde047' : '#e11d48', '#38bdf8');
    for (const bx of [-5.5, 1.5]) {
      ctx.beginPath();
      ctx.moveTo(bx - 3.2, -6.5);
      ctx.lineTo(bx, -13);
      ctx.lineTo(bx + 3.4, -6.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = st.ink;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  // 4. 暗灰蓝圆背狼躯 + 粉红描边 + 侧面红能横条
  ctx.fillStyle = fillC(st, '#283446', '#0c4a6e');
  ctx.beginPath();
  ctx.moveTo(-11.5, 4.5);
  ctx.quadraticCurveTo(-13.5, -7.2, 0, -7.2);
  ctx.quadraticCurveTo(11, -7.2, 11.5, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = accentC(st, '#fb7185', '#7dd3fc');
  ctx.lineWidth = 1.7;
  ctx.stroke();

  if (!st.isHit && !st.isSil) {
    ctx.strokeStyle = accentC(st, '#f43f5e', '#bae6fd');
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7, -0.5);
    ctx.lineTo(4.5, -0.5);
    ctx.stroke();
  }

  // 前侧双腿
  drawWolfLeg(-6.5, p + 0.55, false);
  drawWolfLeg(9.0, p + Math.PI + 0.55, false);

  // 5. 锋利尖耳 + 绯红多面狼首 + 金光斜眼
  const earBack = charging ? -5 : dashing ? -3.5 : Math.sin(p) * 1.0;
  ctx.fillStyle = fillC(st, '#334155', '#0369a1');
  ctx.beginPath();
  ctx.moveTo(6.5, -7);
  ctx.lineTo(9 + earBack, -16.5);
  ctx.lineTo(14, -7.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (!st.isHit && !st.isSil) {
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.moveTo(8, -8);
    ctx.lineTo(9.5 + earBack * 0.85, -13.5);
    ctx.lineTo(12.2, -8.2);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = fillC(st, '#be123c', '#0284c7');
  ctx.beginPath();
  ctx.moveTo(5.5, -8.2);
  ctx.lineTo(17.5, -7.2);
  ctx.lineTo(23.5, -1.2);
  ctx.lineTo(18.0, 4.2);
  ctx.lineTo(6.5, 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.65;
  ctx.stroke();

  if (!st.isSil) {
    ctx.fillStyle = accentC(st, '#fde047', '#e0f2fe');
    ctx.beginPath();
    ctx.moveTo(11.5, -4.8);
    ctx.lineTo(18.0, -3.6);
    ctx.lineTo(15.6, -0.5);
    ctx.lineTo(11.0, -1.2);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

// ============================================================================
// 5. mage — 紫晶秘术师（100% 还原 mage.png 可爱紫兜帽双金圆眼 + 金腰带紫袍 + 悬浮金杆紫晶菱杖）
// ============================================================================
function drawLiveMage(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  st: MobPaletteState,
  t: number,
  compact: boolean,
): void {
  const charging = e.aiState === 'charge';
  const recoil = e.attackSwing > 0 ? Math.sin(e.attackSwing * Math.PI) : 0;
  const hoverY = Math.sin(t * 4.8 + e.id) * 3.4 - (charging ? 3.2 : 0);
  const robeSway = Math.sin(t * 6.0 + e.id) * 1.6;

  ctx.save();
  ctx.translate(-recoil * 3.0, hoverY);

  // 1. 忠实还原 mage.png 梯形紫袍（亮紫边 + 底部金腰带 + 胸口金边紫白菱核）
  ctx.fillStyle = fillC(st, '#4c1d95', '#0c4a6e');
  ctx.beginPath();
  ctx.moveTo(-6.2, -2);
  ctx.lineTo(6.2, -2);
  ctx.lineTo(10.2 + robeSway * 0.4, r * 0.88);
  ctx.lineTo(-10.2 + robeSway * 0.4, r * 0.88);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = accentC(st, '#c084fc', '#7dd3fc');
  ctx.lineWidth = 1.6;
  ctx.stroke();

  if (!st.isHit && !st.isSil) {
    // 底部亮金腰带条
    ctx.strokeStyle = st.isChill ? '#bae6fd' : '#fbbf24';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-9.0 + robeSway * 0.35, r * 0.68);
    ctx.lineTo(9.0 + robeSway * 0.35, r * 0.68);
    ctx.stroke();

    // 胸口金边紫白菱核
    ctx.fillStyle = st.isChill ? '#38bdf8' : '#c084fc';
    ctx.beginPath();
    ctx.moveTo(0, 0.5);
    ctx.lineTo(4.2, 5.2);
    ctx.lineTo(0, 9.8);
    ctx.lineTo(-4.2, 5.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = st.isChill ? '#e0f2fe' : '#fbbf24';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, 2.5);
    ctx.lineTo(2.0, 5.2);
    ctx.lineTo(0, 7.8);
    ctx.lineTo(-2.0, 5.2);
    ctx.closePath();
    ctx.fill();
  }

  // 2. 超萌圆顶紫兜帽 + 暗黑面框内两颗亮金圆眼
  ctx.fillStyle = fillC(st, '#6d28d9', '#0284c7');
  ctx.beginPath();
  ctx.moveTo(-6.5, -2.2);
  ctx.lineTo(-9.0, -5.2);
  ctx.quadraticCurveTo(-9.2, -16.8, 0, -19.2);
  ctx.quadraticCurveTo(9.2, -16.8, 9.0, -5.2);
  ctx.lineTo(6.5, -2.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.65;
  ctx.stroke();

  // 兜帽暗面罩 + 双金圆眼
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-5.8, -11.4, 11.6, 5.4, 2.7);
  ctx.fill();
  ctx.strokeStyle = accentC(st, '#c084fc', '#bae6fd');
  ctx.lineWidth = 1.1;
  ctx.stroke();

  if (!st.isSil) {
    ctx.fillStyle = accentC(st, charging ? '#ffffff' : '#fde047', '#e0f2fe');
    ctx.beginPath();
    ctx.roundRect(-3.8, -9.8, 3.0, 2.3, 1.0);
    ctx.roundRect(1.0, -9.8, 3.0, 2.3, 1.0);
    ctx.fill();
  }

  // 3. 悬浮金杆紫晶大菱杖（蓄力高举微颤 + 旋转聚能光环 + 施法弹性回弹）
  const staffLift = charging ? -6.5 + Math.sin(t * 42 + e.id) * 1.2 : Math.sin(t * 4.8 + e.id + 0.6) * 2.2 + recoil * 4;
  const staffTilt = charging ? -0.14 : recoil * 0.25;
  ctx.save();
  ctx.translate(14.5, staffLift);
  ctx.rotate(staffTilt);

  ctx.strokeStyle = accentC(st, '#fbbf24', '#bae6fd');
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-0.5, r * 0.85);
  ctx.lineTo(0.8, -8);
  ctx.stroke();

  const crY = -13.2;
  if (charging && !compact && !st.isSil) {
    ctx.save();
    ctx.translate(0.8, crY);
    ctx.rotate(t * 7.5);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 8.2, 0, Math.PI * 1.35);
    ctx.stroke();
    ctx.restore();
  }

  // 标志性紫白大菱晶杖头
  ctx.fillStyle = accentC(st, charging ? '#fef08a' : '#d8b4fe', '#bae6fd');
  ctx.beginPath();
  ctx.moveTo(0.8, crY - 6.8);
  ctx.lineTo(5.6, crY);
  ctx.lineTo(0.8, crY + 6.8);
  ctx.lineTo(-4.0, crY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (!st.isHit && !st.isSil) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0.8, crY - 3.6);
    ctx.lineTo(3.1, crY);
    ctx.lineTo(0.8, crY + 3.6);
    ctx.lineTo(-1.5, crY);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}

// ============================================================================
// 6. golem — 晶石巨傀（100% 忠实还原 golem.png 超可爱竖六角守护机甲 + 丝滑双浮游重臂弧线动作！）
// ============================================================================
function drawLiveGolem(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  st: MobPaletteState,
  t: number,
  compact: boolean,
): void {
  const p = e.walkPhase * 0.85;
  const hoverBob = Math.sin(p) * 3.0;
  const tilt = Math.cos(p) * 0.04;

  // 双浮游臂动作解算：
  // - 平时巡航：丝滑柔润的微错相弧线浮游呼吸（不再上下生硬乱晃！）
  // - 近身攻击（attackSwing > 0）：0~0.35 双臂平滑向两侧外展上举蓄力 -> 0.35~0.70 向前弧线合击重砸 + 能量冲击弧 -> 0.70~1.00 弹性回位
  const slamming = e.attackSwing > 0;
  const u = slamming ? 1 - clamp01(e.attackSwing) : 0;
  let armOutOffset = 0;
  let armYOffset = 0;
  let armForwardX = 0;
  let armRotMag = 0;
  let impactAlpha = 0;
  let bodyPunchX = 0;

  if (slamming) {
    if (u < 0.35) {
      const w = easeInOutQuad(u / 0.35);
      armOutOffset = 5.5 * w;
      armYOffset = -5.5 * w;
      armForwardX = -3.0 * w;
      armRotMag = -0.32 * w;
      bodyPunchX = -2.2 * w;
    } else if (u < 0.72) {
      const s = easeOutQuart((u - 0.35) / 0.37);
      armOutOffset = 5.5 - 8.5 * s; // 向前合拢重拍！
      armYOffset = -5.5 + 8.5 * s;
      armForwardX = -3.0 + 11.5 * s;
      armRotMag = -0.32 + 0.68 * s;
      bodyPunchX = -2.2 + 5.8 * s;
      impactAlpha = Math.sin(((u - 0.35) / 0.37) * Math.PI);
    } else {
      const rec = easeInOutQuad((u - 0.72) / 0.28);
      armOutOffset = -3.0 * (1 - rec);
      armYOffset = 3.0 * (1 - rec);
      armForwardX = 8.5 * (1 - rec);
      armRotMag = 0.36 * (1 - rec);
      bodyPunchX = 3.6 * (1 - rec);
    }
  }

  ctx.save();
  ctx.translate(bodyPunchX, hoverBob);
  ctx.rotate(tilt);

  // 1. 忠实还原 golem.png 竖六边形深蓝灰守护机甲主体（干净无怪尖角！）
  const w = r * 0.84;
  const hTop = r * 1.08;
  const hMid = r * 0.62;
  const hexPath = (scale = 1) => {
    ctx.beginPath();
    ctx.moveTo(0, -hTop * scale);
    ctx.lineTo(w * scale, -hMid * scale);
    ctx.lineTo(w * scale, hMid * scale);
    ctx.lineTo(0, hTop * scale);
    ctx.lineTo(-w * scale, hMid * scale);
    ctx.lineTo(-w * scale, -hMid * scale);
    ctx.closePath();
  };

  ctx.fillStyle = fillC(st, '#334155', '#0c4a6e');
  hexPath(1);
  ctx.fill();

  if (!st.isHit && !st.isSil) {
    // 机身暗核心内区 + 顶部浅灰金属帽面
    ctx.fillStyle = st.isChill ? '#0369a1' : '#1e293b';
    hexPath(0.86);
    ctx.fill();

    ctx.fillStyle = st.isChill ? '#38bdf8' : '#64748b';
    ctx.beginPath();
    ctx.moveTo(0, -hTop * 0.86);
    ctx.lineTo(w * 0.82, -hMid * 0.84);
    ctx.lineTo(w * 0.56, -hMid * 0.34);
    ctx.lineTo(-w * 0.56, -hMid * 0.34);
    ctx.lineTo(-w * 0.82, -hMid * 0.84);
    ctx.closePath();
    ctx.fill();

    // 标志性细冰青内嵌霓虹六角线框
    ctx.strokeStyle = st.isChill ? '#bae6fd' : '#38bdf8';
    ctx.lineWidth = 1.25;
    hexPath(0.86);
    ctx.stroke();
  }

  // 外轮廓深墨描边
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 2.0;
  hexPath(1);
  ctx.stroke();

  // 2. 顶部标志性宽冰青发光护目镜
  drawCuteVisor(ctx, st, -r * 0.42, -r * 0.72, r * 0.84, r * 0.28, '#67e8f9', '#0ea5e9', '#e0f2fe');

  // 3. 胸口超大标志性「金→蓝→白」三层拉长菱形晶核（随呼吸微光脉动！）
  if (!st.isSil) {
    const corePulse = 1 + Math.sin(t * 4.2 + e.id) * 0.05;
    ctx.save();
    ctx.translate(0, r * 0.16);
    ctx.scale(corePulse, corePulse);

    // 外金菱框
    ctx.fillStyle = accentC(st, '#fbbf24', '#bae6fd');
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.54);
    ctx.lineTo(r * 0.42, 0);
    ctx.lineTo(0, r * 0.54);
    ctx.lineTo(-r * 0.42, 0);
    ctx.closePath();
    ctx.fill();

    // 中冰青菱
    ctx.fillStyle = accentC(st, '#38bdf8', '#e0f2fe');
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.42);
    ctx.lineTo(r * 0.31, 0);
    ctx.lineTo(0, r * 0.42);
    ctx.lineTo(-r * 0.31, 0);
    ctx.closePath();
    ctx.fill();

    // 纯白星芯
    if (!st.isHit) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.24);
      ctx.lineTo(r * 0.16, 0);
      ctx.lineTo(0, r * 0.24);
      ctx.lineTo(-r * 0.16, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. 两侧忠实还原 golem.png 的「竖椭圆蓝边悬浮机械重臂（带中央冰青能量槽）」
  // 平时柔和优雅错相弧线浮游，攻击时弧线外展蓄力→合击重拍！
  for (const s of [-1, 1]) {
    const floatPhase = t * 3.4 + e.id * 1.1 - s * 0.85;
    const idleFloatY = Math.sin(floatPhase) * 3.0;
    const idleBreathX = Math.cos(floatPhase) * 1.6;
    const idleRot = Math.sin(floatPhase) * 0.13 * s;
    const ax = s * (w + 6.4 + (slamming ? armOutOffset : idleBreathX)) + (slamming ? armForwardX : 0);
    const ay = r * 0.04 + (slamming ? armYOffset : idleFloatY);
    const aRot = slamming ? armRotMag * s : idleRot;

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(aRot);

    ctx.fillStyle = fillC(st, '#283446', '#0369a1');
    ctx.beginPath();
    ctx.roundRect(-4.6, -r * 0.42, 9.2, r * 0.84, 3.8);
    ctx.fill();
    ctx.strokeStyle = accentC(st, '#38bdf8', '#bae6fd');
    ctx.lineWidth = 1.65;
    ctx.stroke();

    if (!st.isHit && !st.isSil) {
      // 中央竖直亮冰青能量条（golem.png 灵魂特征！）
      ctx.fillStyle = st.isChill ? '#e0f2fe' : '#67e8f9';
      ctx.beginPath();
      ctx.roundRect(-1.35, -r * 0.24, 2.7, r * 0.48, 1.3);
      ctx.fill();
    }
    ctx.restore();
  }

  // 重砸爆发能量前弧
  if (impactAlpha > 0.06 && !compact && !st.isSil) {
    drawMobSmearArc(ctx, r * 0.72, 0, r * 0.95, -0.95, 0.95, '#38bdf8', '#e0f2fe', 7, impactAlpha * 0.85);
  }

  ctx.restore();
}

// ============================================================================
// 7. parasol — 纸伞妖灵（100% 还原 parasol.png 绯红油纸伞 + 粉边大金独眼 + 小黑柄 + 飘动金丝带）
// ============================================================================
function drawLiveParasol(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  st: MobPaletteState,
  t: number,
  compact: boolean,
): void {
  const shielded = e.aiState === 'action';
  const hop = Math.abs(Math.sin(e.walkPhase * 1.1));
  const bob = shielded ? Math.sin(t * 14 + e.id) * 1.8 : -hop * 5.6;
  const tilt = shielded ? 0.2 : Math.sin(e.walkPhase * 1.1) * 0.1;

  ctx.save();
  ctx.translate(0, bob);
  ctx.rotate(tilt);

  // 1. 忠实还原 parasol.png 精致小黑柄 + 飘动亮金小丝带
  const ribWave = Math.sin(t * 9.5 + e.id) * 3.5;
  ctx.fillStyle = fillC(st, '#fbbf24', '#bae6fd');
  ctx.beginPath();
  ctx.moveTo(-2, 3);
  ctx.lineTo(-10.5 + ribWave * 0.5, 11.5 + ribWave * 0.35);
  ctx.lineTo(-7.2 + ribWave * 0.4, 13.8 + ribWave * 0.35);
  ctx.lineTo(0.5, 5.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.35;
  ctx.stroke();

  ctx.fillStyle = fillC(st, '#1e293b', '#0369a1');
  ctx.beginPath();
  ctx.roundRect(-2.6, 1, 5.2, r * 0.84, 2.5);
  ctx.fill();
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 2. 忠实还原 parasol.png 粉红边暗黑独眼胶囊面罩 + 大金瞳
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-7.2, -1.2, 15.2, 7.6, 3.8);
  ctx.fill();
  ctx.strokeStyle = accentC(st, '#fda4af', '#bae6fd');
  ctx.lineWidth = 1.55;
  ctx.stroke();

  if (!st.isSil) {
    ctx.fillStyle = accentC(st, shielded ? '#fef08a' : '#fbbf24', '#e0f2fe');
    ctx.beginPath();
    ctx.arc(2.4, 2.6, 2.8, 0, Math.PI * 2);
    ctx.fill();
    if (!st.isHit) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(3.3, 1.9, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. 标志性绯红和风油纸伞（小金顶尖 + 微波浪伞檐 + 旋转淡粉伞骨！）
  const uR = r * (shielded ? 1.24 : 1.1);
  const uY = shielded ? -2.2 : -3.4;

  // 金顶小尖
  ctx.fillStyle = accentC(st, '#fbbf24', '#bae6fd');
  ctx.beginPath();
  ctx.moveTo(-2.6, uY - uR * 0.84);
  ctx.lineTo(0, uY - uR * 1.14);
  ctx.lineTo(2.6, uY - uR * 0.84);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  const canopyPath = () => {
    ctx.beginPath();
    ctx.moveTo(-uR * 1.06, uY + 2.2);
    ctx.quadraticCurveTo(-uR * 0.96, uY - uR * 0.94, 0, uY - uR * 0.94);
    ctx.quadraticCurveTo(uR * 0.96, uY - uR * 0.94, uR * 1.06, uY + 2.2);
    ctx.quadraticCurveTo(uR * 0.5, uY - 1.2, 0, uY + 1.4);
    ctx.quadraticCurveTo(-uR * 0.5, uY - 1.2, -uR * 1.06, uY + 2.2);
    ctx.closePath();
  };

  ctx.fillStyle = fillC(st, '#e11d48', '#0284c7');
  canopyPath();
  ctx.fill();

  if (!st.isHit && !st.isSil && !compact) {
    // 旋转淡粉伞骨（开伞时高速旋转！）
    const spin = (t * (shielded ? 4.2 : 1.1) + e.id) % 1;
    ctx.strokeStyle = st.isChill ? '#bae6fd' : '#fda4af';
    ctx.lineWidth = 1.25;
    for (let k = -1; k <= 1; k++) {
      const f = (((k + spin * 2 + 2) % 3) - 1) * 0.72;
      ctx.beginPath();
      ctx.moveTo(0, uY - uR * 0.86);
      ctx.quadraticCurveTo(uR * f * 0.7, uY - uR * 0.45, uR * f * 0.92, uY + 0.6);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.75;
  canopyPath();
  ctx.stroke();

  // 4. 开伞减伤态正面绯金护盾光弧
  if (shielded && !st.isSil) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(2, 0, r * 1.42, -0.95, 0.95);
    ctx.stroke();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(2, 0, r * 1.42, -0.7, 0.7);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

// ============================================================================
// 8. lantern — 幽火自爆灯（100% 还原 lantern.png 炽橙竖纹灯笼 + 顶部鬼火苗 + 三角金眼锯齿嘴）
// ============================================================================
function drawLiveLantern(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  st: MobPaletteState,
  t: number,
  compact: boolean,
): void {
  const priming = e.aiState === 'charge';
  const swing = Math.sin(t * (priming ? 18 : 5.2) + e.id);
  const pulse = priming ? 1.12 + Math.sin(t * 32) * 0.16 : 1 + Math.sin(t * 5 + e.id) * 0.04;
  const jitterX = priming ? Math.sin(t * 70 + e.id) * 2.0 : 0;

  ctx.save();
  ctx.translate(jitterX, Math.sin(t * 6.5 + e.id) * 3.8 - 1);
  ctx.rotate(swing * (priming ? 0.15 : 0.1));
  ctx.scale(pulse, 2 - pulse * 0.96);

  // 1. 顶部跃动鬼火苗（随摇摆反向轻曳，蓄力暴涨！）
  const flameSway = -swing * 2.5;
  const flameH = r * (priming ? 0.78 : 0.56) + Math.sin(t * 20 + e.id) * 1.4;
  ctx.fillStyle = accentC(st, priming ? '#ef4444' : '#f97316', '#38bdf8');
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.96);
  ctx.quadraticCurveTo(r * 0.42, -r * 1.05, flameSway, -r * 0.96 - flameH);
  ctx.quadraticCurveTo(-r * 0.42, -r * 1.05, 0, -r * 0.96);
  ctx.closePath();
  ctx.fill();
  if (!st.isHit && !st.isSil) {
    ctx.fillStyle = st.isChill ? '#e0f2fe' : '#fde047';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.98);
    ctx.quadraticCurveTo(r * 0.26, -r * 1.04, flameSway * 0.8, -r * 0.98 - flameH * 0.72);
    ctx.quadraticCurveTo(-r * 0.26, -r * 1.04, 0, -r * 0.98);
    ctx.closePath();
    ctx.fill();
  }

  // 2. 圆润炽橙竖纹灯笼主体
  ctx.fillStyle = fillC(st, priming ? '#ef4444' : '#ea580c', '#0284c7');
  ctx.beginPath();
  ctx.roundRect(-r * 0.88, -r * 0.92, r * 1.76, r * 1.78, r * 0.65);
  ctx.fill();

  if (!st.isHit && !st.isSil && !compact) {
    ctx.strokeStyle = st.isChill ? '#7dd3fc' : '#fdba74';
    ctx.lineWidth = 1.3;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * r * 0.36, -r * 0.84);
      ctx.quadraticCurveTo(s * r * 0.56, 0, s * r * 0.36, r * 0.8);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-r * 0.88, -r * 0.92, r * 1.76, r * 1.78, r * 0.65);
  ctx.stroke();

  // 上下蓝灰金边灯帽
  ctx.fillStyle = fillC(st, '#475569', '#0369a1');
  ctx.strokeStyle = accentC(st, '#fbbf24', '#bae6fd');
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.roundRect(-r * 0.54, -r * 1.04, r * 1.08, 4.4, 2);
  ctx.roundRect(-r * 0.54, r * 0.76, r * 1.08, 4.4, 2);
  ctx.fill();
  ctx.stroke();

  // 3. 标志性暗黑金边眼罩 + 狡黠双三角金眼 + 锯齿金嘴！
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-r * 0.6, -r * 0.42, r * 1.2, r * 0.44, r * 0.22);
  ctx.fill();
  ctx.strokeStyle = accentC(st, '#fbbf24', '#bae6fd');
  ctx.lineWidth = 1.25;
  ctx.stroke();

  if (!st.isSil) {
    ctx.fillStyle = accentC(st, priming ? '#ffffff' : '#fef08a', '#e0f2fe');
    // 左三角眼
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.28);
    ctx.lineTo(-r * 0.1, -r * 0.2);
    ctx.lineTo(-r * 0.34, -r * 0.08);
    ctx.closePath();
    // 右三角眼
    ctx.moveTo(r * 0.42, -r * 0.28);
    ctx.lineTo(r * 0.1, -r * 0.2);
    ctx.lineTo(r * 0.34, -r * 0.08);
    ctx.closePath();
    ctx.fill();

    // 锯齿折线金嘴
    ctx.strokeStyle = st.ink;
    ctx.lineWidth = 3.0;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, r * 0.34);
    ctx.lineTo(-r * 0.24, r * 0.16);
    ctx.lineTo(0, r * 0.36);
    ctx.lineTo(r * 0.24, r * 0.16);
    ctx.lineTo(r * 0.48, r * 0.34);
    ctx.stroke();
    ctx.strokeStyle = accentC(st, '#fef08a', '#e0f2fe');
    ctx.lineWidth = 1.45;
    ctx.stroke();
  }

  ctx.restore();
}

// ============================================================================
// 9. turret — 脉冲激光塔（100% 还原 turret.png 竖六角青内框 + 上下金三角翼 + 大红光学眼 + 滑动炮口）
// ============================================================================
function drawLiveTurret(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  st: MobPaletteState,
  t: number,
  compact: boolean,
): void {
  const charging = e.aiState === 'charge';
  const kick = e.attackSwing > 0 ? Math.exp(-(1 - e.attackSwing) * 4.5) : 0;
  const hoverY = Math.sin(t * 4.5 + e.id) * 3;
  const wingSpread = charging ? 3.8 + Math.sin(t * 28) * 0.8 : 0.8;

  ctx.save();
  ctx.translate(-kick * 4.5, hoverY);

  // 1. 上下标志性金黄三角稳定翼（蓄力时向外机械张开！）
  for (const s of [-1, 1]) {
    ctx.fillStyle = accentC(st, '#fbbf24', '#bae6fd');
    ctx.beginPath();
    ctx.moveTo(0, s * (r * 1.18 + wingSpread));
    ctx.lineTo(r * 0.46, s * (r * 0.82 + wingSpread));
    ctx.lineTo(-r * 0.46, s * (r * 0.82 + wingSpread));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = st.ink;
    ctx.lineWidth = 1.45;
    ctx.stroke();
  }

  // 2. 竖六边形深蓝灰炮台主体 + 细冰青内框
  const hw = r * 0.82;
  const hh = r * 0.94;
  const hm = r * 0.48;
  const hex = (sc = 1) => {
    ctx.beginPath();
    ctx.moveTo(0, -hh * sc);
    ctx.lineTo(hw * sc, -hm * sc);
    ctx.lineTo(hw * sc, hm * sc);
    ctx.lineTo(0, hh * sc);
    ctx.lineTo(-hw * sc, hm * sc);
    ctx.lineTo(-hw * sc, -hm * sc);
    ctx.closePath();
  };

  ctx.fillStyle = fillC(st, '#334155', '#0c4a6e');
  hex(1);
  ctx.fill();
  if (!st.isHit && !st.isSil) {
    ctx.fillStyle = st.isChill ? '#0369a1' : '#1e293b';
    hex(0.8);
    ctx.fill();
    ctx.strokeStyle = st.isChill ? '#bae6fd' : '#38bdf8';
    ctx.lineWidth = 1.25;
    hex(0.8);
    ctx.stroke();
  }
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.9;
  hex(1);
  ctx.stroke();

  // 3. 中央标志性「粉边深红→亮红→白高光」大光学核心眼
  const eyePulse = charging ? 1.12 + Math.sin(t * 30) * 0.1 : 1;
  ctx.fillStyle = fillC(st, '#881337', '#0284c7');
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42 * eyePulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = accentC(st, '#fda4af', '#bae6fd');
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (!st.isHit && !st.isSil) {
    ctx.fillStyle = st.isChill ? '#7dd3fc' : '#f43f5e';
    ctx.beginPath();
    ctx.arc(r * 0.06, 0, r * 0.24 * eyePulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(r * 0.14, -r * 0.08, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. 右侧标志性青边圆角滑动炮口模块（射击弹性后坐！）
  const barrelX = hw * 0.68 - kick * 4.5;
  ctx.fillStyle = fillC(st, '#334155', '#0369a1');
  ctx.beginPath();
  ctx.roundRect(barrelX, -5.2, 11.2, 10.4, 3.4);
  ctx.fill();
  ctx.strokeStyle = accentC(st, '#38bdf8', '#bae6fd');
  ctx.lineWidth = 1.55;
  ctx.stroke();

  if (!compact && !st.isSil) {
    ctx.fillStyle = accentC(st, charging ? '#fb7185' : '#7dd3fc', '#e0f2fe');
    ctx.beginPath();
    ctx.roundRect(barrelX + 4.8, -3.2, 4.6, 6.4, 1.8);
    ctx.fill();
  }

  ctx.restore();
}

// ============================================================================
// 10. splitter — 分裂数据体（100% 还原 splitter.png 粉/青双原子轨环 + 左紫右蓝分裂双半菱晶）
// ============================================================================
function drawLiveSplitter(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  st: MobPaletteState,
  t: number,
  compact: boolean,
): void {
  const hpRatio = e.maxHp > 0 ? clamp01(e.hp / e.maxHp) : 1;
  const urgency = 1 + (1 - hpRatio) * 1.4;
  const hoverY = Math.sin(t * 5 + e.id) * 3.4;
  const splitGap = (1 - hpRatio) * 2.4 + Math.max(0, Math.sin(t * 5.2 * urgency + e.id)) * 1.2;

  ctx.save();
  ctx.translate(0, hoverY);

  // 1. 背后交错旋转粉/青双椭圆原子轨道环（splitter.png 灵魂特征！）
  if (!compact && !st.isSil) {
    const orbitRot = t * 1.4 * urgency + e.id * 0.5;
    for (const [ang, col] of [
      [0.58 + orbitRot * 0.35, '#e879f9'],
      [-0.58 - orbitRot * 0.35, '#67e8f9'],
    ] as const) {
      ctx.save();
      ctx.rotate(ang);
      ctx.strokeStyle = accentC(st, col, '#bae6fd');
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.26, r * 0.52, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 2. 左紫右蓝竖长双半菱晶（呼吸微裂合，预示死亡一分为二！）
  const dx = splitGap * 0.6;
  // 左紫半晶
  ctx.fillStyle = fillC(st, '#9333ea', '#0284c7');
  ctx.beginPath();
  ctx.moveTo(-dx, -r * 1.18);
  ctx.lineTo(-dx, r * 1.18);
  ctx.lineTo(-r * 0.84 - dx, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.7;
  ctx.stroke();

  // 右蓝半晶
  ctx.fillStyle = fillC(st, '#2563eb', '#38bdf8');
  ctx.beginPath();
  ctx.moveTo(dx, -r * 1.18);
  ctx.lineTo(r * 0.84 + dx, 0);
  ctx.lineTo(dx, r * 1.18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.7;
  ctx.stroke();

  // 中央深蓝白边小菱眼核
  if (!st.isSil) {
    ctx.fillStyle = fillC(st, '#1e1b4b', '#0c4a6e');
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.44);
    ctx.lineTo(r * 0.34, 0);
    ctx.lineTo(0, r * 0.44);
    ctx.lineTo(-r * 0.34, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = accentC(st, '#bae6fd', '#ffffff');
    ctx.lineWidth = 1.4;
    ctx.stroke();

    if (!st.isHit) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.24);
      ctx.lineTo(r * 0.17, 0);
      ctx.lineTo(0, r * 0.24);
      ctx.lineTo(-r * 0.17, 0);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.restore();
}

// ============================================================================
// 11. assassin — 虚空瞬影刺客（100% 还原 assassin.png 圆头红三角眼 + 三尖齿亮紫斗篷 + 双绯红能量刃）
// ============================================================================
function drawLiveAssassin(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  st: MobPaletteState,
  t: number,
  compact: boolean,
): void {
  const charging = e.aiState === 'charge';
  const striking = e.aiState === 'action' || e.attackSwing > 0;
  const u = e.attackSwing > 0 ? 1 - clamp01(e.attackSwing) : 0;
  const p = e.walkPhase * 1.4;
  const cloakAlpha = e.cloakAlpha ?? 1;
  const glitchX = charging ? Math.sin(t * 80 + e.id) * 2.0 : 0;
  const hemWave = Math.sin(t * 10 + e.id) * 2.2;

  ctx.save();
  if (cloakAlpha < 0.99) {
    ctx.globalAlpha *= cloakAlpha;
  }
  ctx.translate(glitchX, Math.sin(p) * 2.8 - 1);
  ctx.rotate(striking ? 0.24 : 0.1 + Math.cos(p) * 0.04);

  // 1. 忠实还原 assassin.png 深紫亮边三尖齿暗影斗篷 + 胸口浅紫菱核
  ctx.fillStyle = fillC(st, '#3b0764', '#0c4a6e');
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.15);
  ctx.lineTo(r * 0.82, -r * 0.15);
  ctx.lineTo(r * 1.04 + hemWave * 0.4, r * 0.96);
  ctx.lineTo(r * 0.36, r * 0.62);
  ctx.lineTo(hemWave * 0.3, r * 1.04);
  ctx.lineTo(-r * 0.36, r * 0.62);
  ctx.lineTo(-r * 1.04 + hemWave * 0.4, r * 0.96);
  ctx.lineTo(-r * 0.82, -r * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = accentC(st, '#c084fc', '#7dd3fc');
  ctx.lineWidth = 1.65;
  ctx.stroke();

  if (!st.isSil) {
    ctx.fillStyle = accentC(st, '#c084fc', '#bae6fd');
    ctx.beginPath();
    ctx.moveTo(0, 0.5);
    ctx.lineTo(3.4, 4.5);
    ctx.lineTo(0, 8.5);
    ctx.lineTo(-3.4, 4.5);
    ctx.closePath();
    ctx.fill();
  }

  // 2. 圆润深蓝灰刺客头 + 粉边暗黑框内双猩红三角怒目
  ctx.fillStyle = fillC(st, '#475569', '#0284c7');
  ctx.beginPath();
  ctx.arc(0, -7.2, 7.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.65;
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-5.6, -9.6, 11.2, 4.6, 2.3);
  ctx.fill();
  ctx.strokeStyle = accentC(st, '#fb7185', '#bae6fd');
  ctx.lineWidth = 1.25;
  ctx.stroke();

  if (!st.isSil) {
    ctx.fillStyle = accentC(st, '#fb7185', '#e0f2fe');
    ctx.beginPath();
    ctx.moveTo(-4.0, -8.3);
    ctx.lineTo(-0.8, -7.3);
    ctx.lineTo(-3.4, -6.2);
    ctx.closePath();
    ctx.moveTo(4.0, -8.3);
    ctx.lineTo(0.8, -7.3);
    ctx.lineTo(3.4, -6.2);
    ctx.closePath();
    ctx.fill();
  }

  // 3. 标志性悬浮红白渐变双尖能刃（闪现突袭双刃 X 交叉劈斩 + 刀光 Smear！）
  const bladeSwing = striking ? -1.1 + easeOutQuart(u) * 2.2 : Math.sin(p) * 0.18;
  if (striking && !compact && !st.isSil) {
    const aAlpha = Math.sin(clamp01(u) * Math.PI);
    drawMobSmearArc(ctx, 6, 1, 22, -1.25, 0.95, '#f43f5e', '#ffe4e6', 7.5, aAlpha * 0.95);
  }

  // 上长绯刃 + 下副绯刃（忠实还原 assassin.png 双刃夹角构图！）
  for (const [bx, by, len, baseRot, swingSign] of [
    [5.5, 1.5, 19, -0.45, 1],
    [5.0, 4.2, 14.5, 0.35, -1],
  ] as const) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(baseRot + bladeSwing * swingSign);
    ctx.fillStyle = accentC(st, '#fb7185', '#e0f2fe');
    ctx.beginPath();
    ctx.moveTo(0, -2.2);
    ctx.lineTo(len, 0);
    ctx.lineTo(3.5, 3.2);
    ctx.closePath();
    ctx.fill();
    if (!st.isHit && !st.isSil) {
      ctx.fillStyle = '#ffe4e6';
      ctx.beginPath();
      ctx.moveTo(3, -1.0);
      ctx.lineTo(len * 0.85, 0);
      ctx.lineTo(4.5, 1.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = accentC(st, '#e11d48', '#38bdf8');
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

// ============================================================================
// 12. frost_archer — 霜缚游侠（100% 还原 frost_archer.png 银蓝圆盔 + 深蓝青边游侠袍 + 飘动披风 + 拉弦弯弓）
// ============================================================================
function drawLiveFrostArcher(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  st: MobPaletteState,
  t: number,
  compact: boolean,
): void {
  const charging = e.aiState === 'charge';
  const release = e.attackSwing > 0 ? Math.sin(e.attackSwing * Math.PI) : 0;
  const p = e.walkPhase * 1.15;
  const bob = charging ? 1.2 : -Math.abs(Math.sin(p)) * 2.5;
  const drawPull = charging ? clamp01(1 - e.aiTimer / 0.5) : 0;

  ctx.save();
  ctx.translate(-release * 3, bob);
  ctx.rotate(charging ? -0.07 : Math.sin(p) * 0.05);

  // 1. 背后飘动冰蓝亮边小披风
  if (!compact) {
    const scWave = Math.sin(t * 10 + e.id) * 2.8;
    ctx.fillStyle = fillC(st, '#0284c7', '#38bdf8');
    ctx.beginPath();
    ctx.moveTo(-6, -1);
    ctx.lineTo(-16, 4.5 + scWave * 0.5);
    ctx.lineTo(-10.5, 11.5 + scWave);
    ctx.lineTo(-5.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = accentC(st, '#bae6fd', '#e0f2fe');
    ctx.lineWidth = 1.35;
    ctx.stroke();
  }

  // 2. 忠实还原 frost_archer.png 深钴蓝梯形游侠袍 + 亮冰青边 + 中央冰菱核
  ctx.fillStyle = fillC(st, '#1d4ed8', '#0284c7');
  ctx.beginPath();
  ctx.moveTo(-6.2, -2);
  ctx.lineTo(6.2, -2);
  ctx.lineTo(9.4, r * 0.84);
  ctx.lineTo(-9.4, r * 0.84);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = accentC(st, '#67e8f9', '#bae6fd');
  ctx.lineWidth = 1.6;
  ctx.stroke();

  if (!st.isSil) {
    ctx.fillStyle = accentC(st, '#67e8f9', '#e0f2fe');
    ctx.beginPath();
    ctx.moveTo(0, 1.2);
    ctx.lineTo(3.4, 5.4);
    ctx.lineTo(0, 9.6);
    ctx.lineTo(-3.4, 5.4);
    ctx.closePath();
    ctx.fill();
  }

  // 3. 标志性银灰蓝大圆顶头盔 + 宽冰青发光护目镜
  ctx.fillStyle = fillC(st, '#94a3b8', '#38bdf8');
  ctx.beginPath();
  ctx.moveTo(-6.8, -2.2);
  ctx.lineTo(-9.0, -5.0);
  ctx.quadraticCurveTo(-9.2, -17.2, 0, -18.2);
  ctx.quadraticCurveTo(9.2, -17.2, 9.0, -5.0);
  ctx.lineTo(6.8, -2.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = 1.65;
  ctx.stroke();

  drawCuteVisor(ctx, st, -3.4, -11.4, 11.4, 4.6, '#67e8f9', '#0ea5e9', '#e0f2fe');

  // 4. 忠实还原 frost_archer.png 大号双层冰蓝反曲弯弓 + 真实拉弦与冰蓝箭矢！
  const bowX = 10.2 - drawPull * 1.0 + release * 1.4;
  const bowFlex = drawPull * 3.0;
  const stringX = bowX - 2.0 - drawPull * 8.2 + Math.sin(release * 16) * release * 2.4;
  const tipTopY = -14.2 + drawPull * 1.2;
  const tipBotY = 12.6 - drawPull * 1.2;
  const tipX = bowX - 1.4 - bowFlex;

  // 细白弓弦
  ctx.strokeStyle = accentC(st, '#e0f2fe', '#ffffff');
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(tipX, tipTopY);
  ctx.lineTo(stringX, -0.8);
  ctx.lineTo(tipX, tipBotY);
  ctx.stroke();

  // 双层浅冰蓝弓臂（蓝描边 + 亮冰芯，还原原版弧弓颜值！）
  ctx.lineCap = 'round';
  ctx.strokeStyle = accentC(st, '#0284c7', '#38bdf8');
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(tipX, tipTopY);
  ctx.quadraticCurveTo(bowX + 9.5, -0.8, tipX, tipBotY);
  ctx.stroke();
  ctx.strokeStyle = accentC(st, '#bae6fd', '#ffffff');
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // 冰晶光箭（常态待发微露，蓄力时拉满白光爆亮！）
  if (!st.isSil) {
    const arrowTipX = bowX + (charging ? 11.2 - drawPull * 1.2 : 9.6);
    ctx.strokeStyle = charging ? '#ffffff' : '#e0f2fe';
    ctx.lineWidth = charging ? 2.1 : 1.7;
    ctx.beginPath();
    ctx.moveTo(charging ? stringX : bowX - 1, -0.8);
    ctx.lineTo(arrowTipX, -0.8);
    ctx.stroke();

    ctx.fillStyle = accentC(st, charging ? '#ffffff' : '#67e8f9', '#e0f2fe');
    ctx.beginPath();
    ctx.moveTo(arrowTipX + 4.8, -0.8);
    ctx.lineTo(arrowTipX - 1.2, -4.0);
    ctx.lineTo(arrowTipX + 0.4, -0.8);
    ctx.lineTo(arrowTipX - 1.2, 2.4);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

// ============================================================================
// 统一入口：绘制全部 12 种「原版高颜值可爱造型 × 实时多关节骨骼」常规妖灵
// ============================================================================
export function drawLiveMobRig(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  bodyCol: string,
  t: number,
  compact = false,
): boolean {
  const st: MobPaletteState = {
    isHit: bodyCol === '#ffffff',
    isSil: bodyCol === '#334155',
    isChill: bodyCol === '#7dd3fc',
    ink: bodyCol === '#ffffff' ? '#e0f2fe' : '#0f172a',
  };

  switch (e.kind) {
    case 'slime':
      drawLiveSlime(ctx, e, r, st, t, compact);
      return true;
    case 'bat':
      drawLiveBat(ctx, e, r, st, t, compact);
      return true;
    case 'samurai':
      drawLiveSamurai(ctx, e, r, st, t, compact);
      return true;
    case 'wolf':
      drawLiveWolf(ctx, e, r, st, t, compact);
      return true;
    case 'mage':
      drawLiveMage(ctx, e, r, st, t, compact);
      return true;
    case 'golem':
      drawLiveGolem(ctx, e, r, st, t, compact);
      return true;
    case 'parasol':
      drawLiveParasol(ctx, e, r, st, t, compact);
      return true;
    case 'lantern':
      drawLiveLantern(ctx, e, r, st, t, compact);
      return true;
    case 'turret':
      drawLiveTurret(ctx, e, r, st, t, compact);
      return true;
    case 'splitter':
      drawLiveSplitter(ctx, e, r, st, t, compact);
      return true;
    case 'assassin':
      drawLiveAssassin(ctx, e, r, st, t, compact);
      return true;
    case 'frost_archer':
      drawLiveFrostArcher(ctx, e, r, st, t, compact);
      return true;
    default:
      return false;
  }
}
