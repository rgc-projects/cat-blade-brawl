/**
 * 路线 B：全 16 种赛博武侠妖灵 & 首领高清 PNG 贴图管理器
 * - 12 种常规妖灵（192×192）+ 4 种章节首领（320×320），全套透明高清 PNG 仅 ~606 KB
 * - 单次 drawImage 绘制，98 只怪兽海波次下相比原多段矢量骨骼显著降载（< 0.8ms）
 * - 解码完成时一次性预烘焙纯白受击剪影（whiteCanvas）与微霜冰缓态（chillCanvas），零运行时滤镜与阴影开销
 * - 保留完整程序化微动画（弹跳压扁、悬浮呼吸、迈步摇摆、蓄力震颤、油纸伞护盾、刺客光学隐身）
 * - Node / Vitest 无 DOM 环境下安全回退为原生矢量骨骼
 */

import { EnemyEntity, EnemyKind } from '@core/types';

export type EnemyMotionStyle =
  | 'hop'
  | 'flap'
  | 'stride'
  | 'heavy'
  | 'hover'
  | 'crystal'
  | 'boss_stride'
  | 'boss_hover';

export interface HdEnemySpriteSpec {
  readonly url: string;
  /** 相对碰撞半径 r 的绘制边长倍率（drawSize = r * sizeScale），对齐碰撞圈与接地影 */
  readonly sizeScale: number;
  /** 相对碰撞半径 r 的垂直偏移（负值向上抬离接地阴影） */
  readonly offsetY: number;
  /** 程序化动态风格 */
  readonly motion: EnemyMotionStyle;
}

export const HD_ENEMY_SPRITE_SPECS: Record<EnemyKind, HdEnemySpriteSpec> = {
  slime: {
    url: './enemies/slime.png',
    sizeScale: 2.86,
    offsetY: -0.08,
    motion: 'hop',
  },
  bat: {
    url: './enemies/bat.png',
    sizeScale: 3.16,
    offsetY: -0.16,
    motion: 'flap',
  },
  samurai: {
    url: './enemies/samurai.png',
    sizeScale: 3.08,
    offsetY: -0.1,
    motion: 'stride',
  },
  wolf: {
    url: './enemies/wolf.png',
    sizeScale: 3.04,
    offsetY: -0.06,
    motion: 'stride',
  },
  mage: {
    url: './enemies/mage.png',
    sizeScale: 3.08,
    offsetY: -0.1,
    motion: 'hover',
  },
  golem: {
    url: './enemies/golem.png',
    sizeScale: 2.94,
    offsetY: -0.04,
    motion: 'heavy',
  },
  parasol: {
    url: './enemies/parasol.png',
    sizeScale: 3.04,
    offsetY: -0.12,
    motion: 'hover',
  },
  lantern: {
    url: './enemies/lantern.png',
    sizeScale: 2.96,
    offsetY: -0.12,
    motion: 'hover',
  },
  turret: {
    url: './enemies/turret.png',
    sizeScale: 2.96,
    offsetY: -0.06,
    motion: 'hover',
  },
  splitter: {
    url: './enemies/splitter.png',
    sizeScale: 2.98,
    offsetY: -0.08,
    motion: 'crystal',
  },
  assassin: {
    url: './enemies/assassin.png',
    sizeScale: 3.14,
    offsetY: -0.08,
    motion: 'stride',
  },
  frost_archer: {
    url: './enemies/frost_archer.png',
    sizeScale: 3.08,
    offsetY: -0.08,
    motion: 'stride',
  },
  boss: {
    url: './enemies/boss.png',
    sizeScale: 3.12,
    offsetY: -0.08,
    motion: 'boss_stride',
  },
  boss_samurai: {
    url: './enemies/boss_samurai.png',
    sizeScale: 3.14,
    offsetY: -0.08,
    motion: 'boss_stride',
  },
  boss_fox: {
    url: './enemies/boss_fox.png',
    sizeScale: 3.18,
    offsetY: -0.1,
    motion: 'boss_hover',
  },
  boss_catgod: {
    url: './enemies/boss_catgod.png',
    sizeScale: 3.1,
    offsetY: -0.06,
    motion: 'boss_hover',
  },
  loot_goblin: {
    url: './enemies/slime.png',
    sizeScale: 2.6,
    offsetY: -0.06,
    motion: 'stride',
  },
  boss_zhulong: {
    url: './enemies/boss_fox.png',
    sizeScale: 3.1,
    offsetY: -0.08,
    motion: 'boss_hover',
  },
  boss_spider: {
    url: './enemies/boss_fox.png',
    sizeScale: 3.1,
    offsetY: -0.08,
    motion: 'boss_stride',
  },
  boss_astrolabe: {
    url: './enemies/boss_catgod.png',
    sizeScale: 3.1,
    offsetY: -0.06,
    motion: 'boss_hover',
  },
  boss_taotie: {
    url: './enemies/boss_samurai.png',
    sizeScale: 3.1,
    offsetY: -0.06,
    motion: 'boss_stride',
  },
  boss_twins: {
    url: './enemies/boss_fox.png',
    sizeScale: 3.05,
    offsetY: -0.08,
    motion: 'boss_hover',
  },
  boss_xuanwu: {
    url: './enemies/boss_catgod.png',
    sizeScale: 3.15,
    offsetY: -0.06,
    motion: 'boss_hover',
  },
};

interface LoadedEnemySpriteEntry {
  img: HTMLImageElement;
  whiteCanvas: HTMLCanvasElement | null;
  chillCanvas: HTMLCanvasElement | null;
  loaded: boolean;
  failed: boolean;
  listeners: Array<() => void>;
}

const enemySpriteCache = new Map<EnemyKind, LoadedEnemySpriteEntry>();

function bakeVariantCanvases(entry: LoadedEnemySpriteEntry): void {
  if (typeof document === 'undefined') return;
  const nw = entry.img.naturalWidth;
  const nh = entry.img.naturalHeight;
  if (nw <= 0 || nh <= 0) return;

  // 1. 2 帧纯白受击剪影（Dead Cells / Hades 强打击反馈，单次 drawImage 零开销）
  const wc = document.createElement('canvas');
  wc.width = nw;
  wc.height = nh;
  const wctx = wc.getContext('2d');
  if (wctx) {
    wctx.drawImage(entry.img, 0, 0, nw, nh);
    wctx.globalCompositeOperation = 'source-in';
    wctx.fillStyle = '#ffffff';
    wctx.fillRect(0, 0, nw, nh);
    entry.whiteCanvas = wc;
  }

  // 2. 微霜冰缓覆色态（保留全部高清线条与五官，叠加冰蓝晶霜感）
  const cc = document.createElement('canvas');
  cc.width = nw;
  cc.height = nh;
  const cctx = cc.getContext('2d');
  if (cctx) {
    cctx.drawImage(entry.img, 0, 0, nw, nh);
    cctx.globalCompositeOperation = 'source-atop';
    cctx.fillStyle = 'rgba(125, 211, 252, 0.36)';
    cctx.fillRect(0, 0, nw, nh);
    entry.chillCanvas = cc;
  }
}

function ensureEnemySpriteEntry(kind: EnemyKind): LoadedEnemySpriteEntry | null {
  const spec = HD_ENEMY_SPRITE_SPECS[kind];
  if (!spec || typeof Image === 'undefined') return null;

  const existing = enemySpriteCache.get(kind);
  if (existing) return existing;

  const img = new Image();
  const entry: LoadedEnemySpriteEntry = {
    img,
    whiteCanvas: null,
    chillCanvas: null,
    loaded: false,
    failed: false,
    listeners: [],
  };
  img.onload = () => {
    entry.loaded = true;
    bakeVariantCanvases(entry);
    const cbs = entry.listeners.splice(0, entry.listeners.length);
    for (const cb of cbs) cb();
  };
  img.onerror = () => {
    entry.failed = true;
    entry.listeners.length = 0;
  };
  img.src = spec.url;
  enemySpriteCache.set(kind, entry);
  return entry;
}

/** 预热全部 12 种常规妖灵高清 PNG 贴图（4 大首领走 bossRig.ts 实时骨骼渲染，零多余图片请求） */
export function preloadHdEnemySprites(): void {
  if (typeof Image === 'undefined') return;
  for (const kind of Object.keys(HD_ENEMY_SPRITE_SPECS) as EnemyKind[]) {
    if (kind.startsWith('boss')) continue;
    ensureEnemySpriteEntry(kind);
  }
}

/** 查询指定妖灵贴图是否已完成解码 */
export function isHdEnemySpriteReady(kind: EnemyKind): boolean {
  const entry = enemySpriteCache.get(kind);
  return Boolean(entry && entry.loaded && entry.img.naturalWidth > 0);
}

/** 供妖灵图鉴卡片与特效图书馆一次性缩略图注册解码完成后的自动重绘回调 */
export function onHdEnemySpriteReady(kind: EnemyKind, onReady: () => void): void {
  const entry = ensureEnemySpriteEntry(kind);
  if (!entry || entry.loaded || entry.failed) return;
  if (entry.listeners.length < 96) {
    entry.listeners.push(onReady);
  }
}

/**
 * 绘制局内与图鉴共用的高清妖灵 / 首领贴图（自动叠加弹性步态、悬浮呼吸、蓄力震颤、护盾光弧与纯白受击剪影）
 * @returns 是否成功绘制高清贴图（返回 false 时由 RigRenderer 回退到原生矢量骨骼）
 */
export function drawHdEnemySprite(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  bodyCol: string,
  t: number,
): boolean {
  const spec = HD_ENEMY_SPRITE_SPECS[e.kind];
  if (!spec) return false;
  const entry = ensureEnemySpriteEntry(e.kind);
  if (!entry || !entry.loaded || entry.img.naturalWidth <= 0) return false;

  const isHit = bodyCol === '#ffffff';
  const isSlowed = bodyCol === '#7dd3fc';
  const phase = e.walkPhase + e.id * 0.71;

  let dx = 0;
  let dy = r * spec.offsetY;
  let rot = 0;
  let scaleX = 1;
  let scaleY = 1;

  // 按妖灵原型赋予生动的程序化动态（仅 2D 仿射变换，零额外绘制调用）
  switch (spec.motion) {
    case 'hop': {
      const hop = Math.abs(Math.sin(e.walkPhase * 0.78));
      const stretch = (hop - 0.45) * 0.24;
      dy -= hop * (r * 0.56);
      scaleX = 1 - stretch;
      scaleY = 1 + stretch;
      break;
    }
    case 'flap': {
      const flap = Math.sin(e.walkPhase * 2.1);
      dy += Math.sin(t * 6.4 + e.id) * 3.2 - flap * 2.2;
      scaleY = 1 + flap * 0.1;
      scaleX = 1 - flap * 0.04;
      rot = Math.sin(t * 4.8 + e.id) * 0.06;
      break;
    }
    case 'stride': {
      const step = Math.sin(phase * 1.1);
      dy -= Math.abs(step) * (r * 0.16);
      rot = step * 0.075;
      break;
    }
    case 'heavy': {
      const stomp = Math.sin(phase * 0.72);
      dy -= Math.abs(stomp) * (r * 0.11);
      rot = stomp * 0.045;
      break;
    }
    case 'hover': {
      dy += Math.sin(t * 4.8 + e.id * 1.13) * (r * 0.17);
      rot = Math.sin(t * 3.1 + e.id) * 0.045;
      break;
    }
    case 'crystal': {
      dy += Math.sin(t * 4.4 + e.id * 0.9) * (r * 0.18);
      rot = Math.sin(t * 2.6 + e.id) * 0.11;
      const pulse = 1 + Math.sin(t * 6.5 + e.id) * 0.04;
      scaleX = pulse;
      scaleY = pulse;
      break;
    }
    case 'boss_stride': {
      const step = Math.sin(phase * 0.78);
      dy -= Math.abs(step) * (r * 0.09);
      rot = step * 0.048;
      const breath = 1 + Math.sin(t * 3.4 + e.id) * 0.025;
      scaleX = breath;
      scaleY = 2 - breath;
      break;
    }
    case 'boss_hover': {
      dy += Math.sin(t * 3.6 + e.id * 0.8) * (r * 0.12);
      rot = Math.sin(t * 2.2 + e.id) * 0.036;
      break;
    }
  }

  // 蓄力预警紧张震颤 + 压低蓄势（狼扑、激光塔、刺客、影武者居合等）
  if (e.aiState === 'charge') {
    const tremor = e.isBoss ? 2.2 : 1.5;
    dx += Math.sin(t * 62 + e.id * 3.1) * tremor;
    dy += Math.cos(t * 54 + e.id * 2.3) * (tremor * 0.45);
    scaleX *= 1.06;
    scaleY *= 0.94;
  }

  // 幽火自爆灯濒爆/冲锋脉冲膨胀
  if (e.kind === 'lantern' && (e.aiState === 'action' || e.hp < e.maxHp * 0.35)) {
    const warnPulse = 1 + Math.sin(t * 22 + e.id) * 0.09;
    scaleX *= warnPulse;
    scaleY *= warnPulse;
  }

  // 近战攻击挥斩前倾动势
  if (e.attackSwing > 0.01) {
    rot += Math.min(1, e.attackSwing) * 0.22;
    dx += Math.min(1, e.attackSwing) * (r * 0.2);
  }

  const drawSize = r * spec.sizeScale;
  const source: CanvasImageSource =
    isHit && entry.whiteCanvas
      ? entry.whiteCanvas
      : isSlowed && entry.chillCanvas
        ? entry.chillCanvas
        : entry.img;

  ctx.save();
  // 虚空瞬影刺客保留光学隐身半透明机制
  if (e.kind === 'assassin' && e.cloakAlpha !== undefined && e.cloakAlpha < 0.99) {
    ctx.globalAlpha *= Math.max(0.18, e.cloakAlpha);
  }

  ctx.translate(dx, dy);
  if (rot !== 0) ctx.rotate(rot);
  if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);

  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) {
    ctx.imageSmoothingQuality = 'high';
  }
  ctx.drawImage(source, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);

  // 油纸伞妖开伞减伤态（65% 减伤）：前置绯红能量伞盾弧，读招清晰
  if (e.kind === 'parasol' && e.aiState === 'action' && !isHit) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.92)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(r * 0.15, 0, r * 1.12, -1.05, 1.05);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(r * 0.15, 0, r * 1.12, -0.78, 0.78);
    ctx.stroke();
    ctx.restore();
  }

  // 4 大首领专属活体程序化神环/灵火/竹叶/居合拔刀闪（按 bossPhase 1/2/3 实时进化，零 shadowBlur / 零 setLineDash）
  if (e.isBoss && !isHit) {
    const phaseLv = e.bossPhase ?? 1;
    if (e.kind === 'boss_samurai') {
      // CH.01 竹林影武者：旋绕霓虹竹叶 + 居合蓄力拔刀十字寒芒
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const leafCount = phaseLv >= 3 ? 6 : phaseLv === 2 ? 4 : 3;
      for (let i = 0; i < leafCount; i++) {
        const a = t * (1.7 + phaseLv * 0.45) + (i / leafCount) * Math.PI * 2;
        const lx = Math.cos(a) * (r * 1.32);
        const ly = Math.sin(a) * (r * 0.62) + r * 0.12;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(a + 0.8);
        ctx.fillStyle = phaseLv >= 3 && i % 2 === 0 ? '#fde047' : '#34d399';
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.moveTo(6.5, 0);
        ctx.quadraticCurveTo(0, -3.2, -6.5, 0);
        ctx.quadraticCurveTo(0, 3.2, 6.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      // 居合蓄力瞬间：腰间刀柄爆出炽白翡翠十字拔刀寒芒！
      if (e.aiState === 'charge') {
        const pulse = 0.75 + Math.sin(t * 36) * 0.25;
        const glintR = r * 0.42 * pulse;
        const gx = -r * 0.35;
        const gy = r * 0.42;
        ctx.fillStyle = '#fef08a';
        ctx.globalAlpha = 0.96;
        ctx.beginPath();
        ctx.moveTo(gx, gy - glintR);
        ctx.lineTo(gx + 3, gy - 3);
        ctx.lineTo(gx + glintR * 1.45, gy);
        ctx.lineTo(gx + 3, gy + 3);
        ctx.lineTo(gx, gy + glintR);
        ctx.lineTo(gx - 3, gy + 3);
        ctx.lineTo(gx - glintR * 1.45, gy);
        ctx.lineTo(gx - 3, gy - 3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else if (e.kind === 'boss_fox') {
      // CH.02 九尾炎灵狐：按阶段递增的神殿环绕灵狐火（P1:3 / P2:5 / P3:7）
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const orbCount = phaseLv >= 3 ? 7 : phaseLv === 2 ? 5 : 3;
      for (let i = 0; i < orbCount; i++) {
        const a = t * (1.85 + phaseLv * 0.35) + (i / orbCount) * Math.PI * 2;
        const ox = Math.cos(a) * (r * 1.38);
        const oy = Math.sin(a) * (r * 0.72) - r * 0.08;
        const orbR = 4.6 + Math.sin(t * 9 + i) * 1.1;
        ctx.fillStyle = i % 2 === 0 ? '#fb923c' : '#f43f5e';
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(ox, oy, orbR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef9c3';
        ctx.globalAlpha = 0.95;
        ctx.beginPath();
        ctx.arc(ox, oy - 0.8, orbR * 0.46, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (e.kind === 'boss_catgod') {
      // CH.03 零号机械猫神：双层逆向旋转赛博虚空全息光弧 + 底部反重力等离子喷焰
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.save();
      ctx.rotate(t * (1.1 + phaseLv * 0.4));
      ctx.strokeStyle = phaseLv >= 3 ? 'rgba(192, 132, 252, 0.82)' : 'rgba(103, 232, 249, 0.72)';
      ctx.lineWidth = 2.6;
      for (let k = 0; k < 3; k++) {
        const a0 = (k * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.24, a0, a0 + 0.9);
        ctx.stroke();
      }
      ctx.restore();
      if (phaseLv >= 2) {
        ctx.save();
        ctx.rotate(-t * (1.5 + phaseLv * 0.35));
        ctx.strokeStyle = phaseLv >= 3 ? 'rgba(253, 224, 71, 0.72)' : 'rgba(192, 132, 252, 0.62)';
        ctx.lineWidth = 1.8;
        for (let k = 0; k < 4; k++) {
          const a0 = (k * Math.PI * 2) / 4;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.38, a0, a0 + 0.55);
          ctx.stroke();
        }
        ctx.restore();
      }
      // 底部反重力推进脉冲光
      const thrust = 0.72 + Math.sin(t * 22) * 0.28;
      ctx.fillStyle = '#67e8f9';
      ctx.globalAlpha = 0.65 * thrust;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.92, r * 0.32 * thrust, r * 0.14 * thrust, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (e.kind === 'boss') {
      // 终焉双刃机皇：帝皇星芒脉冲光弧 + 蓄力双剑尖红金耀斑
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.rotate(t * (1.25 + phaseLv * 0.35));
      ctx.strokeStyle = phaseLv >= 3 ? 'rgba(253, 224, 71, 0.82)' : 'rgba(251, 113, 133, 0.72)';
      ctx.lineWidth = 2.4;
      for (let k = 0; k < 4; k++) {
        const a0 = (k * Math.PI * 2) / 4;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.24, a0, a0 + 0.62);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  ctx.restore();
  return true;
}
