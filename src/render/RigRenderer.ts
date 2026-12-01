import { ENEMIES, TIER_META, WEAPONS } from '@core/catalog';
import { ARENA_H, ARENA_W, GameEngine } from '@core/GameEngine';
import { solveTwoBoneIK } from '@core/ik';
import { EnemyEntity, EquippedWeapon } from '@core/types';

export const VIEW_W = 1120;
export const VIEW_H = 720;

/**
 * 纯代码多关节程序化骨骼渲染器（零外部生图依赖）
 * - 2-Bone IK 双腿迈步 / 四足狼奔跑 / 二段折翼机械蝠
 * - 4 节物理围巾链 + 灵动眼球追踪
 * - 6 槽可视化手持武器（带猫爪手掌、3 阶段挥砍多边形 Smear 残影、弹簧后坐力与枪口闪光）
 */
export class RigRenderer {
  private ctx: CanvasRenderingContext2D;
  public camX = ARENA_W / 2 - VIEW_W / 2;
  public camY = ARENA_H / 2 - VIEW_H / 2;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const c = canvas.getContext('2d');
    if (!c) throw new Error('Failed to get 2D canvas context');
    this.ctx = c;
    this.resizeDpr();
  }

  public resizeDpr(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = VIEW_W * dpr;
    this.canvas.height = VIEW_H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = ((clientX - rect.left) / Math.max(1, rect.width)) * VIEW_W;
    const sy = ((clientY - rect.top) / Math.max(1, rect.height)) * VIEW_H;
    return { x: sx + this.camX, y: sy + this.camY };
  }

  public render(engine: GameEngine, dt: number): void {
    const ctx = this.ctx;

    // 平滑镜头跟随（带轻微朝移动方向的前瞻偏移）
    const targetCamX = Math.max(0, Math.min(ARENA_W - VIEW_W, engine.playerX + engine.playerVx * 0.14 - VIEW_W / 2));
    const targetCamY = Math.max(0, Math.min(ARENA_H - VIEW_H, engine.playerY + engine.playerVy * 0.14 - VIEW_H / 2));
    const camLerp = Math.min(1, dt * 8.5);
    this.camX += (targetCamX - this.camX) * camLerp;
    this.camY += (targetCamY - this.camY) * camLerp;

    let shakeX = 0;
    let shakeY = 0;
    if (engine.shakeTime > 0) {
      shakeX = (Math.random() - 0.5) * 2 * engine.shakeMagnitude;
      shakeY = (Math.random() - 0.5) * 2 * engine.shakeMagnitude;
    }

    ctx.save();
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // 切入世界坐标
    ctx.translate(-Math.round(this.camX) + shakeX, -Math.round(this.camY) + shakeY);

    this.drawArena(ctx, engine.elapsedSec);
    this.drawDustAndRings(ctx, engine);
    this.drawPickups(ctx, engine);
    this.drawAfterimages(ctx, engine);

    // 按 Y 轴深度排序渲染敌人与主角（2.5D 俯视角立体遮挡感）
    const drawList: Array<{ y: number; draw: () => void }> = [];
    for (const e of engine.enemies) {
      drawList.push({ y: e.y, draw: () => this.drawEnemy(ctx, e, engine.elapsedSec) });
    }
    drawList.push({ y: engine.playerY, draw: () => this.drawPlayerWithWeapons(ctx, engine) });
    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.draw();

    this.drawSlashBursts(ctx, engine);
    this.drawProjectiles(ctx, engine);
    this.drawSparks(ctx, engine);
    this.drawFloatingTexts(ctx, engine);

    ctx.restore();

    // 受伤瞬间屏幕边缘红晕反馈
    if (engine.playerHurtFlash > 0) {
      ctx.save();
      const alpha = (engine.playerHurtFlash / 0.22) * 0.35;
      const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.28, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.65);
      vig.addColorStop(0, 'rgba(244,63,94,0)');
      vig.addColorStop(1, `rgba(244,63,94,${alpha})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
    }
  }

  private drawArena(ctx: CanvasRenderingContext2D, t: number): void {
    // 干净低噪点的深靛青石板底色
    ctx.fillStyle = '#0e1424';
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);

    const tile = 72;
    const startX = Math.max(0, Math.floor(this.camX / tile) * tile);
    const endX = Math.min(ARENA_W, this.camX + VIEW_W + tile);
    const startY = Math.max(0, Math.floor(this.camY / tile) * tile);
    const endY = Math.min(ARENA_H, this.camY + VIEW_H + tile);

    // 砖格明暗交错 + 淡青砖缝
    for (let x = startX; x < endX; x += tile) {
      for (let y = startY; y < endY; y += tile) {
        const ix = Math.round(x / tile);
        const iy = Math.round(y / tile);
        if ((ix + iy) % 2 === 0) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
          ctx.fillRect(x, y, tile, tile);
        }
        // 极简竹叶/地砖装饰点缀
        const hash = Math.abs(((ix * 73856093) ^ (iy * 19349663)) % 41);
        if (hash === 7) {
          ctx.fillStyle = 'rgba(45, 212, 191, 0.09)';
          ctx.beginPath();
          ctx.ellipse(x + 36, y + 36, 9, 2.5, 0.6, 0, Math.PI * 2);
          ctx.fill();
        } else if (hash === 23) {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.07)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 14, y + 14, tile - 28, tile - 28);
        }
      }
    }

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.055)';
    ctx.lineWidth = 1;
    for (let x = startX; x <= endX; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, startY);
      ctx.lineTo(x, endY);
      ctx.stroke();
    }
    for (let y = startY; y <= endY; y += tile) {
      ctx.beginPath();
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
      ctx.stroke();
    }

    // 中央淡淡的八卦星阵地纹
    ctx.save();
    ctx.translate(ARENA_W / 2, ARENA_H / 2);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 180, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, 215, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 漂浮的柔和青金萤火点
    for (let i = 0; i < 18; i++) {
      const fx = ((i * 197 + t * (10 + (i % 4) * 4)) % (ARENA_W - 80)) + 40;
      const fy = ((i * 311 + Math.sin(t * 0.9 + i) * 35) % (ARENA_H - 80)) + 40;
      if (fx < this.camX - 20 || fx > this.camX + VIEW_W + 20 || fy < this.camY - 20 || fy > this.camY + VIEW_H + 20) {
        continue;
      }
      ctx.fillStyle = i % 3 === 0 ? 'rgba(253, 224, 71, 0.25)' : 'rgba(56, 189, 248, 0.25)';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 竞技场霓虹边界护栏
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.65)';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, ARENA_W - 36, ARENA_H - 36);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(26, 26, ARENA_W - 52, ARENA_H - 52);
  }

  /**
   * 渲染主角「星刃猫侠（第一版经典形象 · 完整骨骼动作打磨版）」
   * - 100% 保留第一版标志性外观：一体渐变青蓝发光护目镜 + 白色斜反光条 + 额头青纹 +
   *   暗银/深绯红双猫耳 + 深靛紫战甲 + 青蓝菱形胸核 + 脚下双环赛博星阵 + 宽幅波浪赤红披风
   * - 深度接入现代骨骼框架：2-Bone IK 双腿迈步、主武器 2-Bone IK 手臂握持挥砍联动、
   *   身体蓄力后拉与挥劈前冲扭身、以及 5 节物理惯性红披风！
   */
  private drawPlayerWithWeapons(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const px = engine.playerX;
    const py = engine.playerY;
    const facing = engine.playerFacingX;
    const phase = engine.playerWalkPhase;
    const moving = engine.playerMoving;
    const dashing = engine.playerDashTimer > 0;
    const t = engine.elapsedSec;

    // 1. 脚下第一版标志性双环赛博星阵（冲刺时金青爆亮加速旋转）
    ctx.save();
    ctx.translate(px, py + 20);
    ctx.scale(1, 0.44);
    ctx.rotate(t * (dashing ? 5.2 : 1.5));
    ctx.strokeStyle = dashing ? 'rgba(253, 224, 71, 0.85)' : 'rgba(0, 240, 255, 0.45)';
    ctx.lineWidth = dashing ? 2.8 : 2;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 70, 120, 0.4)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 33, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 落地暗影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(px, py + 21, 17, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. 第一版宽幅波浪赤红披风（由 5 节物理链实时驱动，兼具经典厚重剪影与真实惯性甩尾！）
    this.drawPhysicsScarf(ctx, engine);

    const strobe =
      engine.playerInvincibleTimer > 0 && Math.floor(t * 18) % 2 === 0 ? 0.48 : 1;

    // 身体随步频起伏 + 攻击蓄力/挥劈前冲位移
    const hop = moving ? Math.abs(Math.sin(phase)) : 0;
    const bodyBob = moving ? -hop * 5.2 : Math.sin(t * 4.2) * 1.5;

    let lungeX = 0;
    let lungeY = 0;
    let attackTilt = 0;
    let attackSx = 1;
    let attackSy = 1;
    if (engine.playerAttackPhase === 'windup' && engine.playerAttackAnim > 0) {
      // 蓄力后撤压扁
      lungeX = -Math.cos(engine.playerAttackAngle) * 4.5;
      lungeY = -Math.sin(engine.playerAttackAngle) * 3;
      attackTilt = -facing * 0.14;
      attackSx = 0.92;
      attackSy = 1.08;
    } else if (engine.playerAttackPhase === 'strike' && engine.playerAttackAnim > 0) {
      // 挥砍瞬间向前猛冲拉伸
      const p = Math.min(1, engine.playerAttackAnim / 0.16);
      lungeX = Math.cos(engine.playerAttackAngle) * 7.5 * p;
      lungeY = Math.sin(engine.playerAttackAngle) * 4.5 * p;
      attackTilt = Math.cos(engine.playerAttackAngle) * 0.18 * p;
      attackSx = 1 + 0.14 * p;
      attackSy = 1 - 0.08 * p;
    }

    const bodyX = px + lungeX;
    const bodyY = py + bodyBob + lungeY;

    ctx.save();
    ctx.globalAlpha = strobe;

    // 背后第一版青红霓虹氛围光晕
    const glow = ctx.createRadialGradient(bodyX, bodyY - 4, 2, bodyX, bodyY - 4, 38);
    glow.addColorStop(0, dashing ? 'rgba(253, 224, 71, 0.4)' : 'rgba(0, 240, 255, 0.34)');
    glow.addColorStop(0.6, 'rgba(255, 45, 117, 0.12)');
    glow.addColorStop(1, 'rgba(0, 240, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bodyX, bodyY - 4, 38, 0, Math.PI * 2);
    ctx.fill();

    // === 3. 真实 2-Bone IK 双腿迈步 ===
    this.drawIkLegs(ctx, bodyX, bodyY, facing, phase, moving);

    // === 4. 摇摆猫尾 ===
    const tailWag = Math.sin(t * (moving ? 15 : 6)) * 6;
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bodyX - facing * 6, bodyY + 5);
    ctx.quadraticCurveTo(
      bodyX - facing * 19,
      bodyY + 8 + tailWag,
      bodyX - facing * 23,
      bodyY - 5 + tailWag * 1.2,
    );
    ctx.stroke();

    // === 5. 第一版经典星刃猫侠躯干与头部（随速度、蓄力与挥砍自然变形） ===
    ctx.save();
    ctx.translate(bodyX, bodyY);
    ctx.rotate(engine.playerBodyLean + attackTilt);
    const stretch = moving ? (hop - 0.5) * 0.14 : 0;
    const sx = (dashing ? 1.22 : 1 - stretch) * attackSx;
    const sy = (dashing ? 0.82 : 1 + stretch) * attackSy;
    ctx.scale(facing * sx, sy);

    const r = 18; // 放大到舒适高清的经典比例

    // 深靛紫战甲 + 青蓝能量描边
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.roundRect(-r * 0.62, -4, r * 1.24, r * 0.9, 6);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 胸口第一版标志性青蓝菱形核心
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.lineTo(4.4, 3.6);
    ctx.lineTo(0, 8.2);
    ctx.lineTo(-4.4, 3.6);
    ctx.closePath();
    ctx.fill();

    // 第一版暗银黑猫头部 (#475569)
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(0, -r * 0.62, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.7;
    ctx.stroke();

    // 第一版额头青蓝赛博电路微纹
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.26);
    ctx.lineTo(0, -r * 0.92);
    ctx.stroke();

    // 第一版双尖猫耳（外暗银灰 #475569 / 内深绯红 #be123c，奔跑时微抖）
    const earTwitch = moving ? Math.sin(phase * 2) * 1.6 : Math.sin(t * 3.5) * 0.5;
    for (const sign of [-1, 1]) {
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(sign * r * 0.2, -r * 1.18);
      ctx.lineTo(sign * r * 0.76, -r * 1.78 + earTwitch);
      ctx.lineTo(sign * r * 0.78, -r * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#be123c';
      ctx.beginPath();
      ctx.moveTo(sign * r * 0.34, -r * 1.15);
      ctx.lineTo(sign * r * 0.66, -r * 1.54 + earTwitch);
      ctx.lineTo(sign * r * 0.66, -r * 1.0);
      ctx.closePath();
      ctx.fill();
    }

    // 第一版最经典的一体渐变青蓝发光护目镜条（微随瞄准方向偏移，挥砍瞬间爆亮！）
    const aimLocalX = Math.cos(engine.playerLookAngle) * facing * 2.2;
    const aimLocalY = Math.sin(engine.playerLookAngle) * 1.4;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-r * 0.54 + aimLocalX * 0.5, -r * 0.88 + aimLocalY * 0.4, r * 1.24, r * 0.44, 4);
    ctx.fill();

    const visorGrad = ctx.createLinearGradient(-r * 0.5, 0, r * 0.65, 0);
    if (engine.playerAttackPhase === 'strike' || dashing) {
      visorGrad.addColorStop(0, '#22d3ee');
      visorGrad.addColorStop(0.5, '#ffffff');
      visorGrad.addColorStop(1, '#38bdf8');
    } else {
      visorGrad.addColorStop(0, '#06b6d4');
      visorGrad.addColorStop(0.5, '#67e8f9');
      visorGrad.addColorStop(1, '#38bdf8');
    }
    ctx.fillStyle = visorGrad;
    ctx.beginPath();
    ctx.roundRect(-r * 0.44 + aimLocalX * 0.5, -r * 0.8 + aimLocalY * 0.4, r * 1.05, r * 0.28, 3);
    ctx.fill();

    // 标志性白色斜反光条
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.moveTo(1.5 + aimLocalX * 0.6, -r * 0.79 + aimLocalY * 0.4);
    ctx.lineTo(6 + aimLocalX * 0.6, -r * 0.79 + aimLocalY * 0.4);
    ctx.lineTo(2.5 + aimLocalX * 0.6, -r * 0.53 + aimLocalY * 0.4);
    ctx.lineTo(-2 + aimLocalX * 0.6, -r * 0.53 + aimLocalY * 0.4);
    ctx.closePath();
    ctx.fill();

    // 第一版围巾领结
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.roundRect(-r * 0.62, -r * 0.22, r * 1.24, r * 0.26, 4);
    ctx.fill();

    ctx.restore();

    // === 6. 用真实 2-Bone IK 手臂连接主武器（索引 0 与 1 左右手握持！挥砍/射击手臂一起动！） ===
    for (let i = 0; i < engine.weapons.length; i++) {
      const w = engine.weapons[i];
      if (i < 2) {
        this.drawWeaponArmIK(ctx, bodyX, bodyY, i === 0 ? 1 : -1, w);
      }
      this.drawEquippedWeapon(ctx, w);
    }

    ctx.restore();
  }

  /**
   * 为左右主副手持武器绘制真实 2-Bone IK 手臂，让挥砍与射击后坐时整条手臂自然屈伸
   */
  private drawWeaponArmIK(
    ctx: CanvasRenderingContext2D,
    bodyX: number,
    bodyY: number,
    shoulderSide: 1 | -1,
    w: EquippedWeapon,
  ): void {
    const shoulder = { x: bodyX + shoulderSide * 10, y: bodyY - 1 };
    const handTarget = {
      x: w.mountX + Math.cos(w.aimAngle) * w.offsetAlongAim,
      y: w.mountY + Math.sin(w.aimAngle) * w.offsetAlongAim,
    };
    const { joint: elbow, end: hand } = solveTwoBoneIK(shoulder, handTarget, 12, 12, shoulderSide);

    ctx.save();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y);
    ctx.lineTo(elbow.x, elbow.y);
    ctx.lineTo(hand.x, hand.y);
    ctx.stroke();

    // 赛博青蓝护腕
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(elbow.x + (hand.x - elbow.x) * 0.65, elbow.y + (hand.y - elbow.y) * 0.65);
    ctx.lineTo(hand.x, hand.y);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 2-Bone IK 双腿迈步渲染（大腿 + 膝盖弯曲 + 小腿 + 忍足小靴）
   */
  private drawIkLegs(
    ctx: CanvasRenderingContext2D,
    bodyX: number,
    bodyY: number,
    facing: 1 | -1,
    phase: number,
    moving: boolean,
  ): void {
    const strideX = moving ? 11.5 : 0;
    const liftY = moving ? 8.2 : 0;

    const drawOneLeg = (sideOffset: number, legPhase: number, isBackLeg: boolean) => {
      const hip = { x: bodyX + sideOffset, y: bodyY + 8 };
      const swing = Math.sin(legPhase);
      const lift = Math.max(0, Math.cos(legPhase)); // 抬腿离地弧线
      const footTarget = {
        x: bodyX + sideOffset + swing * strideX,
        y: bodyY + 21 - lift * liftY,
      };

      const { joint: knee, end: foot } = solveTwoBoneIK(hip, footTarget, 8.5, 8.5, facing);

      ctx.strokeStyle = isBackLeg ? '#1e293b' : '#334155';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(hip.x, hip.y);
      ctx.lineTo(knee.x, knee.y);
      ctx.lineTo(foot.x, foot.y);
      ctx.stroke();

      // 赛博红边忍足小靴
      ctx.fillStyle = isBackLeg ? '#be123c' : '#f43f5e';
      ctx.beginPath();
      ctx.ellipse(foot.x + facing * 2, foot.y + 1, 4.5, 2.7, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    // 先画后腿，再画前腿，产生清晰前后交错层次
    drawOneLeg(-facing * 5, phase + Math.PI, true);
    drawOneLeg(facing * 5, phase, false);
  }

  /**
   * 宽幅渐展物理赤红披风（结合第一版饱满披风剪影与 5 节物理惯性甩尾）
   */
  private drawPhysicsScarf(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const pts = engine.scarf.nodes;
    if (pts.length < 2) return;
    ctx.save();

    const upper: Array<{ x: number; y: number }> = [];
    const lower: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const prev = pts[Math.max(0, i - 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      // 从领口到尾端先略微展开再优雅收尖，复刻第一版披风飘带轮廓
      const halfW = i === 0 ? 3.5 : i === pts.length - 1 ? 1.8 : 5.2 + Math.sin((i / (pts.length - 1)) * Math.PI) * 2.4;
      upper.push({ x: p.x + nx * halfW, y: p.y + ny * halfW });
      lower.push({ x: p.x - nx * halfW, y: p.y - ny * halfW });
    }

    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.moveTo(upper[0].x, upper[0].y);
    for (let i = 1; i < upper.length; i++) ctx.lineTo(upper[i].x, upper[i].y);
    for (let i = lower.length - 1; i >= 0; i--) ctx.lineTo(lower[i].x, lower[i].y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 渲染环身挂载的武器（含动态多边形刀光 Smear、真实 3 阶段挥砍/突刺/后坐力、猫爪握柄与枪口闪光）
   */
  private drawEquippedWeapon(ctx: CanvasRenderingContext2D, w: EquippedWeapon): void {
    const def = WEAPONS[w.defId];
    const tierColor = TIER_META[w.tier].color;

    // 1. 挥砍多边形动态刀光残影（angleHistory Smear）
    if (def.style === 'slash' && w.angleHistory.length > 1) {
      const outerR = def.visualLength + 16;
      const innerR = 14;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < w.angleHistory.length; i++) {
        const a = w.angleHistory[i];
        const x = w.mountX + Math.cos(a) * outerR;
        const y = w.mountY + Math.sin(a) * outerR;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let i = w.angleHistory.length - 1; i >= 0; i--) {
        const a = w.angleHistory[i];
        ctx.lineTo(w.mountX + Math.cos(a) * innerR, w.mountY + Math.sin(a) * innerR);
      }
      ctx.closePath();
      ctx.fillStyle = def.color;
      ctx.globalAlpha = 0.34;
      ctx.fill();

      // 外缘纯白锋利弧线
      ctx.beginPath();
      for (let i = 0; i < w.angleHistory.length; i++) {
        const a = w.angleHistory[i];
        const x = w.mountX + Math.cos(a) * outerR;
        const y = w.mountY + Math.sin(a) * outerR;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.8;
      ctx.globalAlpha = 0.92;
      ctx.stroke();
      ctx.restore();
    }

    // 2. 武器本体位置（叠加突刺前冲或弹簧后坐力位移）
    const ox = Math.cos(w.aimAngle) * w.offsetAlongAim;
    const oy = Math.sin(w.aimAngle) * w.offsetAlongAim;
    const flipY = Math.abs(w.renderAngle) > Math.PI / 2 ? -1 : 1;

    ctx.save();
    ctx.translate(w.mountX + ox, w.mountY + oy);
    ctx.rotate(w.renderAngle);
    ctx.scale(1, flipY);

    // 握持武器的萌系猫爪小手
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 按武器 ID 绘制精致可辨识造型
    if (w.defId === 'katana') {
      // 护手刀锷
      ctx.fillStyle = tierColor;
      ctx.fillRect(4, -7, 3.5, 14);
      // 弯弧星钢刀身
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.moveTo(7, -3);
      ctx.quadraticCurveTo(26, -4.5, def.visualLength + 6, -1);
      ctx.lineTo(def.visualLength, 3);
      ctx.lineTo(7, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (w.defId === 'spear') {
      // 枪杆 + 红缨 + 雷霆枪尖
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(def.visualLength - 14, 0);
      ctx.stroke();
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(def.visualLength - 15, 3, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.moveTo(def.visualLength + 8, 0);
      ctx.lineTo(def.visualLength - 14, -6);
      ctx.lineTo(def.visualLength - 10, 0);
      ctx.lineTo(def.visualLength - 14, 6);
      ctx.closePath();
      ctx.fill();
      // 突刺瞬间加一道直线破空线
      if (w.animState === 'strike') {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(def.visualLength + 8, 0);
        ctx.lineTo(def.visualLength + 34, 0);
        ctx.stroke();
      }
    } else if (w.defId === 'dagger') {
      ctx.fillStyle = tierColor;
      ctx.fillRect(3, -5, 3, 10);
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.moveTo(6, -3);
      ctx.lineTo(def.visualLength + 4, 0);
      ctx.lineTo(6, 3);
      ctx.closePath();
      ctx.fill();
    } else if (w.defId === 'crossbow') {
      // 灵弩弓身 + 青光箭矢
      ctx.fillStyle = '#334155';
      ctx.fillRect(-4, -3, 22, 6);
      ctx.strokeStyle = tierColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(12, -13);
      ctx.quadraticCurveTo(22, 0, 12, 13);
      ctx.stroke();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(4, 0);
      ctx.lineTo(26, 0);
      ctx.stroke();
    } else if (w.defId === 'shotgun') {
      // 粗犷雷铳双管
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-6, -5.5, 30, 11, 3);
      ctx.fill();
      ctx.strokeStyle = tierColor;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = def.color;
      ctx.fillRect(14, -4, 10, 3);
      ctx.fillRect(14, 1, 10, 3);
    } else {
      // 紫晶法杖
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(22, 0);
      ctx.stroke();
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.moveTo(31, 0);
      ctx.lineTo(24, -6);
      ctx.lineTo(18, 0);
      ctx.lineTo(24, 6);
      ctx.closePath();
      ctx.fill();
    }

    // 远程发射枪口/杖尖星芒闪光（Muzzle Flash）
    if (w.muzzleFlashTimer > 0) {
      const mf = w.muzzleFlashTimer / 0.085;
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = mf;
      ctx.beginPath();
      ctx.arc(def.visualLength + 5, 0, 8 * mf, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = def.accentColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(def.visualLength + 5, -13 * mf);
      ctx.lineTo(def.visualLength + 5, 13 * mf);
      ctx.moveTo(def.visualLength - 3, 0);
      ctx.lineTo(def.visualLength + 18 * mf, 0);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * 渲染全 6 类骨骼敌人 & Boss（每一种均有清晰的腿/翼/手臂/武器动态！）
   */
  private drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity, t: number): void {
    const def = ENEMIES[e.kind];
    const r = e.radius;
    const isHit = e.flashTimer > 0;
    const bodyCol = isHit ? '#ffffff' : def.color;

    ctx.save();
    ctx.translate(e.x, e.y);

    // 妖狼扑击蓄力红线预警
    if (e.kind === 'wolf' && e.aiState === 'charge') {
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(e.aimAngle) * 180, Math.sin(e.aimAngle) * 180);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 接地阴影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.95, r * 0.9, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    // 受击弹性压扁（Hit-Squash）
    const sx = 1 + e.hitSquash * 0.28;
    const sy = 1 - e.hitSquash * 0.22;

    ctx.save();
    ctx.scale(e.facingX * sx, sy);

    switch (e.kind) {
      case 'slime':
        this.drawSlime(ctx, e, r, bodyCol);
        break;
      case 'bat':
        this.drawArticulatedBat(ctx, e, r, bodyCol);
        break;
      case 'samurai':
        this.drawSamuraiSkeleton(ctx, e, r, bodyCol);
        break;
      case 'wolf':
        this.drawQuadrupedWolf(ctx, e, r, bodyCol);
        break;
      case 'mage':
        this.drawCultistMage(ctx, e, r, bodyCol, t);
        break;
      case 'golem':
        this.drawCrystalGolem(ctx, e, r, bodyCol, t);
        break;
      case 'boss':
        this.drawTwinBladeBoss(ctx, e, r, bodyCol, t);
        break;
    }

    ctx.restore();

    // 血条（受伤或 Boss 显示）
    const pct = Math.max(0, e.hp / e.maxHp);
    if (e.isBoss || pct < 1) {
      const bw = e.isBoss ? 92 : Math.max(26, r * 1.9);
      const bh = e.isBoss ? 6 : 3.5;
      const by = -r - (e.isBoss ? 22 : 12);
      ctx.fillStyle = 'rgba(9, 13, 26, 0.85)';
      ctx.fillRect(-bw / 2 - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = e.isBoss ? '#f43f5e' : pct > 0.5 ? '#34d399' : '#fbbf24';
      ctx.fillRect(-bw / 2, by, bw * pct, bh);
    }

    ctx.restore();
  }

  private drawSlime(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string): void {
    const hop = Math.abs(Math.sin(e.walkPhase * 0.75));
    const stretch = (hop - 0.45) * 0.36;
    ctx.translate(0, -hop * 12);
    ctx.scale(1 - stretch, 1 + stretch);

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI, 0, false);
    ctx.lineTo(r, r * 0.55);
    ctx.quadraticCurveTo(0, r * 0.9, -r, r * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 内部晶莹气泡
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.beginPath();
    ctx.arc(-5, -4, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // 灵动大眼
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(2, 0, 2.7, 0, Math.PI * 2);
    ctx.arc(9, 0, 2.7, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 双节折翼机械蝠（内翼 + 外翼相位差折叠拍打） */
  private drawArticulatedBat(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string): void {
    const flap1 = Math.sin(e.walkPhase * 1.9);
    const flap2 = Math.sin(e.walkPhase * 1.9 - 0.6); // 外翼滞后相位，拟真拍打！
    ctx.translate(0, Math.sin(e.walkPhase * 0.8) * 5);

    for (const side of [-1, 1]) {
      const elbowX = side * (r * 0.95);
      const elbowY = -r * 0.45 + flap1 * 7;
      const tipX = side * (r * 1.95);
      const tipY = -r * 0.2 + flap2 * 12;

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(elbowX, elbowY);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(side * r * 1.15, r * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f0abfc';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff2a85';
    ctx.beginPath();
    ctx.arc(2, -1, 2.3, 0, Math.PI * 2);
    ctx.arc(6.5, -1, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 双足迈步 + 挥刀武士骨兵 */
  private drawSamuraiSkeleton(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string): void {
    const p = e.walkPhase;
    const bob = -Math.abs(Math.sin(p)) * 3.5;

    // 真实双腿迈步
    for (const [offset, ph] of [
      [-4, p + Math.PI],
      [4, p],
    ]) {
      const hip = { x: offset, y: 4 + bob };
      const foot = {
        x: offset + Math.sin(ph) * 8,
        y: r + 1 - Math.max(0, Math.cos(ph)) * 5.5,
      };
      const { joint } = solveTwoBoneIK(hip, foot, 7, 7, 1);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hip.x, hip.y);
      ctx.lineTo(joint.x, joint.y);
      ctx.lineTo(foot.x, foot.y);
      ctx.stroke();
    }

    ctx.translate(0, bob);
    // 躯干与骷髅头
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(-8, -4, 16, 12, 4);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, -10, 9, 0, Math.PI * 2);
    ctx.fill();

    // 武士兜鍪 + 金角
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, -12, 9.5, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -16);
    ctx.lineTo(0, -24);
    ctx.lineTo(6, -16);
    ctx.stroke();

    // 青火双目
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(1, -11, 3, 2.8);
    ctx.fillRect(5.5, -11, 3, 2.8);

    // 持刀手臂（靠近主角时高举挥砍！）
    ctx.save();
    ctx.translate(7, -1);
    const bladeAng = e.attackSwing > 0 ? -1.4 + (1 - e.attackSwing) * 2.5 : Math.sin(p) * 0.35 - 0.3;
    ctx.rotate(bladeAng);
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(18, -8);
    ctx.stroke();
    ctx.restore();
  }

  /** 真实四足相位差奔跑妖狼 */
  private drawQuadrupedWolf(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string): void {
    const p = e.walkPhase * 1.2;
    const charging = e.aiState === 'charge';
    const dashing = e.aiState === 'action';
    const jitter = charging ? (Math.random() - 0.5) * 3.5 : 0;
    const bodyY = charging ? 4 : -Math.abs(Math.sin(p)) * 4.5;

    ctx.translate(jitter, bodyY);
    if (dashing) ctx.scale(1.25, 0.82);

    // 四条腿：前腿与后腿反相伸展收缩，跑起来像真狼！
    const legs: Array<[number, number, string]> = [
      [-11, p + Math.PI, '#881337'],
      [9, p, '#881337'],
      [-9, p + 0.5, '#be123c'],
      [11, p + Math.PI + 0.5, '#be123c'],
    ];
    for (const [hipX, lp, lCol] of legs) {
      const swing = charging ? -0.5 : Math.sin(lp);
      const lift = charging ? 0 : Math.max(0, Math.cos(lp)) * 5;
      ctx.strokeStyle = lCol;
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hipX, 4);
      ctx.lineTo(hipX + swing * 9, r - 1 - lift);
      ctx.stroke();
    }

    // 蓬松狼尾
    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.quadraticCurveTo(-24, -4 + Math.sin(p) * 4, -27, -10);
    ctx.stroke();

    // 矫健身躯 + 尖耳狼头
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.ellipse(0, 0, 15, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(10, -8);
    ctx.lineTo(22, -2);
    ctx.lineTo(13, 6);
    ctx.lineTo(6, -1);
    ctx.closePath();
    ctx.fill();

    // 狼耳 & 凶光眼
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(14, -3, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 举杖蓄力发光紫晶秘术师 */
  private drawCultistMage(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string, t: number): void {
    const charging = e.aiState === 'charge';
    ctx.translate(0, Math.sin(t * 5 + e.id) * 4);

    // 悬浮法袍
    ctx.fillStyle = '#2e1065';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.25);
    ctx.lineTo(r * 0.95, r * 0.85);
    ctx.lineTo(-r * 0.95, r * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 金瞳
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(3, -5, 3, 0, Math.PI * 2);
    ctx.fill();

    // 手持紫晶法杖（蓄力时高举抖动并聚集发光能量球！）
    const staffY = charging ? -12 + (Math.random() - 0.5) * 3 : -2;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(11, 8);
    ctx.lineTo(14, staffY - 12);
    ctx.stroke();

    ctx.fillStyle = charging ? '#fef08a' : '#e879f9';
    ctx.beginPath();
    ctx.arc(14, staffY - 15, charging ? 6.5 : 4, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 双粗壮机械臂踏步晶石巨傀 */
  private drawCrystalGolem(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string, t: number): void {
    const p = e.walkPhase * 0.7;
    const stomp = Math.sin(p);

    // 粗壮双腿踏步
    ctx.fillStyle = '#334155';
    ctx.fillRect(-13, 10 + Math.sin(p) * 4, 9, 13);
    ctx.fillRect(4, 10 - Math.sin(p) * 4, 9, 13);

    ctx.translate(0, -Math.abs(stomp) * 3);
    ctx.rotate(stomp * 0.06);

    // 双巨臂交替摆动
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(-r - 6, -8 - stomp * 6, 11, 22, 4);
    ctx.roundRect(r - 5, -8 + stomp * 6, 11, 22, 4);
    ctx.fill();

    // 八边形厚重躯体
    ctx.fillStyle = col;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 胸口旋转晶石核
    ctx.save();
    ctx.rotate(t * 2.4);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-8, -8, 16, 16);
    ctx.restore();
  }

  /** 终焉双刃魔王 Boss */
  private drawTwinBladeBoss(ctx: CanvasRenderingContext2D, e: EnemyEntity, r: number, col: string, t: number): void {
    // 脚下双层旋转魔阵
    ctx.save();
    ctx.rotate(t * 1.1);
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 9]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    const p = e.walkPhase * 0.7;
    // 双腿
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, 14);
    ctx.lineTo(-12 + Math.sin(p) * 10, r + 4);
    ctx.moveTo(10, 14);
    ctx.lineTo(12 - Math.sin(p) * 10, r + 4);
    ctx.stroke();

    // 双手持巨型霓虹魔刃交替挥舞
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(s * (r - 2), 0);
      ctx.rotate(s * (Math.sin(t * 5 + s) * 0.65 + (e.attackSwing > 0 ? 0.9 : 0)));
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(s * 42, -10);
      ctx.lineTo(s * 34, 6);
      ctx.lineTo(0, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 魔王身躯 + 皇冠 + 三魔眼
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(-20, -24);
    ctx.lineTo(-26, -44);
    ctx.lineTo(-8, -32);
    ctx.lineTo(0, -48);
    ctx.lineTo(8, -32);
    ctx.lineTo(26, -44);
    ctx.lineTo(20, -24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(-9, -4, 4.5, 0, Math.PI * 2);
    ctx.arc(9, -4, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawPickups(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const t = engine.elapsedSec;
    for (const pk of engine.pickups) {
      const bob = Math.sin(t * 6 + pk.id) * 2.5;
      ctx.save();
      ctx.translate(pk.x, pk.y + bob);
      if (pk.kind === 'gold') {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.32)';
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(5.5, 0);
        ctx.lineTo(0, 7);
        ctx.lineTo(-5.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.moveTo(0, -3.5);
        ctx.lineTo(2.5, 0);
        ctx.lineTo(0, 3.5);
        ctx.lineTo(-2.5, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-5, -1.6, 10, 3.2);
        ctx.fillRect(-1.6, -5, 3.2, 10);
      }
      ctx.restore();
    }
  }

  private drawAfterimages(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const tr of engine.afterimages) {
      const a = Math.max(0, tr.life / tr.maxLife);
      ctx.save();
      ctx.translate(tr.x, tr.y);
      ctx.scale(tr.facingX, 1);
      ctx.globalAlpha = a * 0.36;
      ctx.fillStyle = tr.color;
      // 第一版猫侠残影轮廓（猫耳 + 头部 + 战甲 + 发光护目镜条）
      ctx.beginPath();
      ctx.arc(0, -11, 12.5, 0, Math.PI * 2);
      ctx.roundRect(-10, -3, 20, 16, 5);
      ctx.moveTo(-4, -20);
      ctx.lineTo(-13, -31);
      ctx.lineTo(-13, -16);
      ctx.moveTo(4, -20);
      ctx.lineTo(13, -31);
      ctx.lineTo(13, -16);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-7, -14, 17, 4.5);
      ctx.restore();
    }
  }

  private drawSlashBursts(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const s of engine.slashBursts) {
      const p = 1 - s.life / s.maxLife;
      const a = 1 - p;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle + p * 0.25);
      ctx.globalAlpha = a;
      const rOut = s.radius * (0.8 + p * 0.25);
      const rIn = Math.max(12, rOut - 24 * (1 - p * 0.5));
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(0, 0, rOut, -s.spread / 2, s.spread / 2);
      ctx.arc(0, 0, rIn, s.spread / 2, -s.spread / 2, true);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const p of engine.projectiles) {
      ctx.save();
      // 弹道流光尾迹
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = p.radius * 1.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.032, p.y - p.vy * 0.032);
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.fillStyle = p.fromEnemy ? '#f0abfc' : '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawDustAndRings(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const pt of engine.particles) {
      if (pt.shape !== 'dust' && pt.shape !== 'ring') continue;
      const p = 1 - pt.life / pt.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      if (pt.shape === 'dust') {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (1 + p * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 3 * (1 - p * 0.6);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(4, pt.size * p), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawSparks(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const pt of engine.particles) {
      if (pt.shape !== 'spark' && pt.shape !== 'circle') continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const ft of engine.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.font = `800 ${ft.crit ? 19 : 14}px system-ui, "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#090d1a';
      ctx.lineWidth = 3.5;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }
}
