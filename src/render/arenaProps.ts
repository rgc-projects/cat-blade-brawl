/**
 * 场地道具、祭坛、飞星能量核与主角 Buff 光环渲染器（与主角 / 首领 / 精英 100% 同源赛博矢量技术！）
 *
 * 设计铁律：
 * 1. 饱满中明度实体填充 + 锐利 `#0f172a` 描边 + 多层悬浮机械/晶核部件 + 零脏雾发光；
 * 2. 性能红线：零 `shadowBlur`、零运行时 `setLineDash`，单道具渲染 < 0.05ms；
 * 3. 屏外指示箭头同样使用自定义矢量微标，彻底告别跨平台割裂的系统 Emoji。
 */

import { ArenaCrateEntity, ArenaRewardOrbEntity, RiskAltarEntity } from '@core/types';

export type ArenaEdgeBadgeKind = 'heal' | 'overdrive' | 'magnet' | 'altar';

/** 分段旋转赛博光环（替代禁止使用的 setLineDash，兼具动态科技感） */
export function drawSegmentedEllipseRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  segs: number,
  gapRatio: number,
  rot: number,
  color: string,
  lineWidth: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  const step = (Math.PI * 2) / segs;
  const arcSpan = step * (1 - gapRatio);
  for (let i = 0; i < segs; i++) {
    const a0 = rot + i * step;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, a0, a0 + arcSpan);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGroundShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  ctx.fillStyle = 'rgba(2, 6, 23, 0.52)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** 1. 纳米修复箱（翠绿医疗舱 + 悬浮双翼 + 立体白十字 + 4段旋转浮环） */
function drawHealCrateBody(ctx: CanvasRenderingContext2D, t: number, flash: boolean): void {
  const wingBob = Math.sin(t * 5.2) * 1.6;
  drawSegmentedEllipseRing(ctx, 0, 22, 26, 9, 4, 0.32, t * 1.35, 'rgba(52, 211, 153, 0.78)', 2.1);

  // 左右悬浮安定翼
  for (const dir of [-1, 1] as const) {
    ctx.save();
    ctx.scale(dir, 1);
    ctx.translate(0, wingBob);
    ctx.fillStyle = flash ? '#ffffff' : '#334155';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(17, -8);
    ctx.lineTo(26, -12.5);
    ctx.lineTo(27.5, 3.5);
    ctx.lineTo(18, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      ctx.fillStyle = '#34d399';
      ctx.fillRect(20, -6.5, 3.6, 9);
    }
    ctx.restore();
  }

  // 主切角装甲医疗舱
  ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-11.5, -19.5);
  ctx.lineTo(11.5, -19.5);
  ctx.lineTo(19.5, -10);
  ctx.lineTo(19.5, 10);
  ctx.lineTo(11.5, 19.5);
  ctx.lineTo(-11.5, 19.5);
  ctx.lineTo(-19.5, 10);
  ctx.lineTo(-19.5, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 顶部金属能量阀帽
  ctx.fillStyle = flash ? '#ffffff' : '#475569';
  ctx.beginPath();
  ctx.roundRect(-10.5, -23, 21, 6, 2.5);
  ctx.fill();
  ctx.stroke();
  if (!flash) {
    ctx.fillStyle = '#6ee7b7';
    ctx.fillRect(-5.5, -21.3, 11, 2.2);
  }

  // 翡翠液态内舱
  if (!flash) {
    ctx.fillStyle = '#10b981';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-13.2, -13.2, 26.4, 26.4, 6);
    ctx.fill();
    ctx.stroke();

    // 左上高光斜切面
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.moveTo(-11.5, -11.5);
    ctx.lineTo(-1.5, -11.5);
    ctx.lineTo(-11.5, -1.5);
    ctx.closePath();
    ctx.fill();

    // 立体白色医疗十字
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#064e3b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-3.4, -9.2);
    ctx.lineTo(3.4, -9.2);
    ctx.lineTo(3.4, -3.4);
    ctx.lineTo(9.2, -3.4);
    ctx.lineTo(9.2, 3.4);
    ctx.lineTo(3.4, 3.4);
    ctx.lineTo(3.4, 9.2);
    ctx.lineTo(-3.4, 9.2);
    ctx.lineTo(-3.4, 3.4);
    ctx.lineTo(-9.2, 3.4);
    ctx.lineTo(-9.2, -3.4);
    ctx.lineTo(-3.4, -3.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 右上轻浮修复微十字火花
    const sparkY = -21 - ((t * 14) % 9);
    const sparkAlpha = Math.max(0, 1 - ((t * 14) % 9) / 9);
    ctx.fillStyle = `rgba(167, 243, 208, ${sparkAlpha.toFixed(2)})`;
    ctx.fillRect(13, sparkY, 5.4, 1.8);
    ctx.fillRect(14.8, sparkY - 1.8, 1.8, 5.4);
  }
}

/** 2. 过载晶核箱（金钢反应釜 + 四角斜置散热鳍 + 炽白闪电核 + 6段高速金环） */
function drawOverdriveCrateBody(ctx: CanvasRenderingContext2D, t: number, flash: boolean): void {
  const pulse = 1 + Math.sin(t * 9.5) * 0.04;
  drawSegmentedEllipseRing(ctx, 0, 22, 27, 9.5, 6, 0.34, t * 2.4, 'rgba(251, 191, 36, 0.88)', 2.2);

  // 四角斜置金钢散热鳍
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    ctx.save();
    ctx.scale(dx, dy);
    ctx.fillStyle = flash ? '#ffffff' : '#f59e0b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(11.5, -13);
    ctx.lineTo(22.5, -21);
    ctx.lineTo(24, -12.5);
    ctx.lineTo(16, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 六角深钢装甲外壳
  ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * 20.5;
    const y = Math.sin(a) * 20.5;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!flash) {
    // 内部炽金能量反应舱
    ctx.save();
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * 14.8;
      const y = Math.sin(a) * 14.8;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 上半亮黄高光
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(0, -13.6);
    ctx.lineTo(11.5, -6.8);
    ctx.lineTo(11.5, 0);
    ctx.lineTo(-11.5, 0);
    ctx.lineTo(-11.5, -6.8);
    ctx.closePath();
    ctx.fill();

    // 锋利闪电晶核徽章
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(2.8, -11.5);
    ctx.lineTo(-8, 1.4);
    ctx.lineTo(-0.8, 1.4);
    ctx.lineTo(-3.8, 12);
    ctx.lineTo(8.5, -1.8);
    ctx.lineTo(1, -1.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 两侧跳跃微电弧
    const flick = Math.sin(t * 24) > 0 ? 1 : -1;
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-23, 2 * flick);
    ctx.lineTo(-19.5, -3 * flick);
    ctx.lineTo(-22.5, -7.5 * flick);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(22.5, -3 * flick);
    ctx.lineTo(26, 2 * flick);
    ctx.lineTo(22.5, 6.5 * flick);
    ctx.stroke();
  }
}

/** 3. 星涡磁铁箱（深蓝量子壳 + 红青双极赛博 U 型磁铁 + 绕轨金碎晶） */
function drawMagnetCrateBody(ctx: CanvasRenderingContext2D, t: number, flash: boolean): void {
  drawSegmentedEllipseRing(ctx, 0, 22, 26, 9, 3, 0.28, -t * 1.9, 'rgba(56, 189, 248, 0.84)', 2.1);

  // 圆形深蓝赛博外壳
  ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 19.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (!flash) {
    // 内圈星海青核心盘
    ctx.fillStyle = '#0284c7';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 14.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 赛博双极 U 型磁铁
    ctx.save();
    ctx.rotate(-0.34 + Math.sin(t * 3.8) * 0.08);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 9.4;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(0, 1.5, 8.4, Math.PI, 0, false);
    ctx.moveTo(-8.4, 1.5);
    ctx.lineTo(-8.4, 8);
    ctx.moveTo(8.4, 1.5);
    ctx.lineTo(8.4, 8);
    ctx.stroke();

    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.arc(0, 1.5, 8.4, Math.PI, Math.PI * 1.5, false);
    ctx.moveTo(-8.4, 1.5);
    ctx.lineTo(-8.4, 6.2);
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, 1.5, 8.4, Math.PI * 1.5, Math.PI * 2, false);
    ctx.moveTo(8.4, 1.5);
    ctx.lineTo(8.4, 6.2);
    ctx.stroke();

    // 银白磁极帽
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-11.4, 4.8, 6.2, 4.4);
    ctx.strokeRect(-11.4, 4.8, 6.2, 4.4);
    ctx.fillRect(5.2, 4.8, 6.2, 4.4);
    ctx.strokeRect(5.2, 4.8, 6.2, 4.4);

    // 引力脉冲弧
    const wave = (t * 2.2) % 1;
    ctx.strokeStyle = `rgba(186, 230, 253, ${(0.95 - wave * 0.55).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 11.5, 4.8 + wave * 3.5, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
    ctx.restore();

    // 2 枚绕轨被吸附的小金晶
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.3;
    for (let k = 0; k < 2; k++) {
      const a = t * 2.6 + k * Math.PI;
      const px = Math.cos(a) * 23;
      const py = Math.sin(a) * 14;
      ctx.beginPath();
      ctx.moveTo(px, py - 3.6);
      ctx.lineTo(px + 2.8, py);
      ctx.lineTo(px, py + 3.6);
      ctx.lineTo(px - 2.8, py);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

/** 绘制场地补给晶箱（含完整主角同源造型 + 寿命预警闪烁 + 血条 + 清晰短标签） */
export function drawSupplyCrateProp(ctx: CanvasRenderingContext2D, c: ArenaCrateEntity, t: number): void {
  const col = c.reward === 'magnet' ? '#38bdf8' : c.reward === 'heal' ? '#34d399' : '#fbbf24';
  const label = c.reward === 'magnet' ? '星涡磁铁' : c.reward === 'heal' ? '纳米修复' : '过载超频';
  const bob = Math.sin(c.pulsePhase) * 3.2;
  const expiringBlink = c.lifeSec < 4 && Math.sin(t * 22) > 0.35;

  ctx.save();
  ctx.translate(c.x, c.y);
  if (expiringBlink) ctx.globalAlpha = 0.58;
  drawGroundShadow(ctx, 0, 23, 21, 7);

  ctx.save();
  ctx.translate(0, bob);
  const flash = c.flashTimer > 0;
  if (c.reward === 'heal') drawHealCrateBody(ctx, t, flash);
  else if (c.reward === 'overdrive') drawOverdriveCrateBody(ctx, t, flash);
  else drawMagnetCrateBody(ctx, t, flash);
  ctx.restore();

  // 顶部清晰胶囊短标签（无系统 Emoji，与实体视觉完全一致）
  ctx.globalAlpha = 1;
  ctx.font = 'bold 10.5px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  const tagY = -28 + bob * 0.4;
  ctx.fillStyle = 'rgba(9, 14, 28, 0.82)';
  ctx.strokeStyle = `${col}88`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(-27, tagY - 10, 54, 15, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.fillText(label, 0, tagY + 1);

  if (c.hp < c.maxHp) {
    const bw = 36;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fillRect(-bw / 2, 27, bw, 4.2);
    ctx.fillStyle = col;
    ctx.fillRect(-bw / 2, 27, bw * Math.max(0, c.hp / Math.max(1, c.maxHp)), 4.2);
  }
  ctx.restore();
}

/** 4. 风险契约祭坛（浮空棱晶圣碑 + 双层旋转分段法阵 + 聚拢金符文石 + 主角血契光丝连线） */
export function drawRiskAltarProp(
  ctx: CanvasRenderingContext2D,
  a: RiskAltarEntity,
  playerX: number,
  playerY: number,
  t: number,
): void {
  const pct = Math.max(0, Math.min(1, a.holdSec / Math.max(0.1, a.targetHoldSec)));
  const spinRate = 1 + pct * 3.8;
  const hover = Math.sin(t * (3.2 + pct * 6)) * (3 - pct * 1.4);

  ctx.save();
  ctx.translate(a.x, a.y);

  // 站圈区域紫金能量底阵（零 setLineDash）
  ctx.fillStyle = `rgba(139, 92, 246, ${0.11 + pct * 0.2})`;
  ctx.beginPath();
  ctx.arc(0, 0, a.radius, 0, Math.PI * 2);
  ctx.fill();

  drawSegmentedEllipseRing(
    ctx,
    0,
    0,
    a.radius,
    a.radius,
    10,
    0.26,
    t * 0.65 * spinRate,
    pct > 0 ? 'rgba(253, 224, 71, 0.86)' : 'rgba(192, 132, 252, 0.78)',
    2.4,
  );
  drawSegmentedEllipseRing(
    ctx,
    0,
    0,
    a.radius * 0.68,
    a.radius * 0.68,
    6,
    0.34,
    -t * 1.1 * spinRate,
    'rgba(168, 85, 247, 0.62)',
    1.8,
  );

  // 充能进度实心金弧
  if (pct > 0) {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, a.radius - 3.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
    ctx.stroke();
  }

  // 三足暗紫合金祭台基座
  drawGroundShadow(ctx, 0, 12, 23, 8);
  ctx.fillStyle = '#1e1b4b';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-20, 11);
  ctx.lineTo(-14, -1);
  ctx.lineTo(14, -1);
  ctx.lineTo(20, 11);
  ctx.lineTo(11, 15);
  ctx.lineTo(-11, 15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = pct > 0 ? '#fef08a' : '#fbbf24';
  ctx.fillRect(-10, 4.5, 20, 2.8);

  // 悬浮棱晶圣碑本体
  ctx.save();
  ctx.translate(0, -10 + hover);
  ctx.fillStyle = '#7e22ce';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -29);
  ctx.lineTo(12.5, -13);
  ctx.lineTo(9, 6);
  ctx.lineTo(0, 11);
  ctx.lineTo(-9, 6);
  ctx.lineTo(-12.5, -13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 左切面高光
  ctx.fillStyle = 'rgba(233, 213, 255, 0.3)';
  ctx.beginPath();
  ctx.moveTo(0, -27);
  ctx.lineTo(-10.5, -13);
  ctx.lineTo(-7.5, 5);
  ctx.lineTo(0, 8.5);
  ctx.closePath();
  ctx.fill();

  // 中央猩红血契眼（充能越高越亮）
  ctx.fillStyle = pct > 0.65 ? '#fb7185' : '#f43f5e';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -18.5);
  ctx.lineTo(6.2, -10);
  ctx.lineTo(0, -1.5);
  ctx.lineTo(-6.2, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(0, -10, 2.5 + pct * 1.4, 0, Math.PI * 2);
  ctx.fill();

  // 2 枚浮游金符文石（站圈充能时向圣碑高速合拢旋转！）
  const orbitR = 26 - pct * 10;
  for (let k = 0; k < 2; k++) {
    const ang = t * (2.2 + pct * 7.5) + k * Math.PI;
    const rx = Math.cos(ang) * orbitR;
    const ry = -10 + Math.sin(ang) * 7;
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(rx, ry - 6.5);
    ctx.lineTo(rx + 4.5, ry);
    ctx.lineTo(rx, ry + 6.5);
    ctx.lineTo(rx - 4.5, ry);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // 站圈充能期间：主角 ↔ 圣碑核心 紫金血契光丝连线！
  if (pct > 0) {
    const dx = playerX - a.x;
    const dy = playerY - 14 - a.y;
    const midX = dx * 0.5 + Math.sin(t * 28) * 6;
    const midY = dy * 0.5 - 10 + Math.cos(t * 24) * 5;
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.55)';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -20 + hover);
    ctx.quadraticCurveTo(midX, midY, dx, dy);
    ctx.stroke();

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -20 + hover);
    ctx.quadraticCurveTo(midX, midY, dx, dy);
    ctx.stroke();
    ctx.restore();
  }

  // 顶部与底部清晰提示胶囊
  ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  const topY = -a.radius - 10;
  ctx.fillStyle = 'rgba(15, 10, 35, 0.85)';
  ctx.strokeStyle = 'rgba(192, 132, 252, 0.72)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(-78, topY - 11, 156, 17, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fde047';
  ctx.fillText(`星契祭坛 -${Math.round(a.hpCostPct * 100)}%生命 → +${a.goldReward}金`, 0, topY + 1);

  ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = pct > 0 ? '#fef08a' : '#e9d5ff';
  ctx.fillText(pct > 0 ? `契约缔结中 ${Math.round(pct * 100)}%` : '站入 1.8s 激活', 0, a.radius - 10);
  ctx.restore();
}

/** 5. 地面升级版赛博回血珠（饱满翠绿球体 + #0f172a 描边 + 立体白十字 + 玻璃高光） */
export function drawHealPickupOrb(ctx: CanvasRenderingContext2D, t: number, id: number): void {
  const pulse = 1 + Math.sin(t * 7 + id) * 0.08;
  ctx.fillStyle = 'rgba(52, 211, 153, 0.28)';
  ctx.beginPath();
  ctx.arc(0, 0, 14 * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#10b981';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 9.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 右下暗部弧度增强立体感
  ctx.fillStyle = '#059669';
  ctx.beginPath();
  ctx.arc(0, 0, 8.6, 0.15 * Math.PI, 0.92 * Math.PI);
  ctx.fill();

  // 立体白色医疗十字
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#064e3b';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-2, -5.6);
  ctx.lineTo(2, -5.6);
  ctx.lineTo(2, -2);
  ctx.lineTo(5.6, -2);
  ctx.lineTo(5.6, 2);
  ctx.lineTo(2, 2);
  ctx.lineTo(2, 5.6);
  ctx.lineTo(-2, 5.6);
  ctx.lineTo(-2, 2);
  ctx.lineTo(-5.6, 2);
  ctx.lineTo(-5.6, -2);
  ctx.lineTo(-2, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 左上玻璃高光点
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.arc(-4.2, -4.5, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

/** 屏外方向指示箭头内部自定义矢量微标（彻底替换系统 Emoji！） */
export function drawArenaEdgeBadge(ctx: CanvasRenderingContext2D, kind: ArenaEdgeBadgeKind, col: string): void {
  ctx.save();
  if (kind === 'heal') {
    ctx.fillStyle = col;
    ctx.fillRect(-2.4, -6.5, 4.8, 13);
    ctx.fillRect(-6.5, -2.4, 13, 4.8);
  } else if (kind === 'overdrive') {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(2, -7.5);
    ctx.lineTo(-5.8, 0.8);
    ctx.lineTo(-0.4, 0.8);
    ctx.lineTo(-2.4, 7.5);
    ctx.lineTo(5.8, -0.8);
    ctx.lineTo(0.4, -0.8);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'magnet') {
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(0, -0.8, 5, Math.PI, 0);
    ctx.moveTo(-5, -0.8);
    ctx.lineTo(-5, 4.8);
    ctx.moveTo(5, -0.8);
    ctx.lineTo(5, 4.8);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-6.5, 3.6, 3, 2.2);
    ctx.fillRect(3.5, 3.6, 3, 2.2);
  } else {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, -7.5);
    ctx.lineTo(5.2, 0);
    ctx.lineTo(0, 7.5);
    ctx.lineTo(-5.2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 补给箱击碎后飞向主角身体的高亮能量飞星（带贝塞尔流光尾迹） */
export function drawArenaRewardOrb(ctx: CanvasRenderingContext2D, orb: ArenaRewardOrbEntity, t: number): void {
  const col = orb.reward === 'magnet' ? '#38bdf8' : orb.reward === 'heal' ? '#34d399' : '#fbbf24';
  const core = orb.reward === 'magnet' ? '#e0f2fe' : orb.reward === 'heal' ? '#d1fae5' : '#fef08a';

  ctx.save();
  // 流光尾迹
  if (orb.trail.length >= 2) {
    ctx.lineCap = 'round';
    for (let i = 1; i < orb.trail.length; i++) {
      const ratio = i / orb.trail.length;
      ctx.strokeStyle = col;
      ctx.globalAlpha = ratio * 0.72;
      ctx.lineWidth = 2 + ratio * 7.5;
      ctx.beginPath();
      ctx.moveTo(orb.trail[i - 1].x, orb.trail[i - 1].y);
      ctx.lineTo(orb.trail[i].x, orb.trail[i].y);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.translate(orb.x, orb.y);
  const pulse = 1 + Math.sin(t * 28 + orb.id) * 0.14;
  ctx.fillStyle = `${col}55`;
  ctx.beginPath();
  ctx.arc(0, 0, 15 * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = col;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 主角本体场地 Buff 外显光环（过载金电超频环 / 修复翡翠光柱 / 磁铁星涡 / 临时纳米护盾） */
export function drawPlayerArenaBuffAuras(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    t: number;
    overdriveSec: number;
    healFlashSec: number;
    magnetPulseSec: number;
    tempShieldSec: number;
    altarFlashSec: number;
  },
): void {
  const { x, y, t, overdriveSec, healFlashSec, magnetPulseSec, tempShieldSec, altarFlashSec } = opts;

  // 1. 过载超频（6.5s）：主角周身高速旋转金电双弧 + 闪电火花（结束前 1.5s 闪烁预告）
  if (overdriveSec > 0) {
    const ending = overdriveSec < 1.5;
    const blink = ending ? (Math.sin(t * 26) > -0.25 ? 1 : 0.3) : 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = blink;

    // 脚底高速旋转金电环
    drawSegmentedEllipseRing(ctx, 0, 10, 34, 13, 6, 0.34, t * 5.6, '#fbbf24', 2.6);
    drawSegmentedEllipseRing(ctx, 0, 10, 26, 10, 4, 0.38, -t * 7.2, '#fef08a', 1.8);

    // 环身疾速电弧小折线（3 道绕身高速旋转，一眼看出处于狂暴超频态！）
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const a = t * 6.5 + (k * Math.PI * 2) / 3;
      const rx = Math.cos(a) * 28;
      const ry = -6 + Math.sin(a) * 16;
      ctx.beginPath();
      ctx.moveTo(rx - 4, ry + 5);
      ctx.lineTo(rx + 1, ry);
      ctx.lineTo(rx - 2, ry - 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. 临时纳米护盾（满血吃修复箱转化，8s 翡翠六角护弧）
  if (tempShieldSec > 0) {
    const blink = tempShieldSec < 1.5 && Math.sin(t * 22) < 0 ? 0.35 : 0.85;
    ctx.save();
    ctx.translate(x, y - 6);
    ctx.globalAlpha = blink;
    drawSegmentedEllipseRing(ctx, 0, 0, 29, 29, 6, 0.25, t * 1.8, '#34d399', 2.2);
    ctx.restore();
  }

  // 3. 纳米修复瞬间（0.65s）：翡翠扫描环 + 上升 6 枚翠绿 `+` 治疗微粒
  if (healFlashSec > 0) {
    const p = 1 - Math.min(1, healFlashSec / 0.65);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = (1 - p) * 0.92;
    drawSegmentedEllipseRing(ctx, 0, 14 - p * 34, 24 + p * 8, 9 + p * 3, 4, 0.22, t * 3.2, '#6ee7b7', 2.6);
    ctx.fillStyle = '#6ee7b7';
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + 0.35;
      const px = Math.cos(ang) * (16 + (k % 2) * 8);
      const py = 10 - p * (36 + (k % 3) * 10);
      ctx.fillRect(px - 3.5, py - 1.2, 7, 2.4);
      ctx.fillRect(px - 1.2, py - 3.5, 2.4, 7);
    }
    ctx.restore();
  }

  // 4. 星涡磁铁脉冲（1.1s）：先外扩后回卷的青蓝引力星环
  if (magnetPulseSec > 0) {
    const p = 1 - Math.min(1, magnetPulseSec / 1.1);
    const radius = p < 0.35 ? 24 + (p / 0.35) * 95 : 119 - ((p - 0.35) / 0.65) * 96;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = (1 - p) * 0.82;
    drawSegmentedEllipseRing(ctx, 0, 0, radius, radius * 0.62, 6, 0.28, -t * 4.5, '#38bdf8', 2.6);
    ctx.restore();
  }

  // 5. 血契祭坛达成脉冲（0.55s）：紫金双环加冕光波
  if (altarFlashSec > 0) {
    const p = 1 - Math.min(1, altarFlashSec / 0.55);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = (1 - p) * 0.9;
    drawSegmentedEllipseRing(ctx, 0, 0, 22 + p * 54, (22 + p * 54) * 0.55, 8, 0.22, t * 4, '#fde047', 2.6);
    ctx.restore();
  }
}
