/**
 * 路线 B：高清赛博武侠武器 PNG 贴图管理器
 * - 零像素锯齿透明抠图（暗底质检无绿边），按握柄锚点 (pivotU, pivotV) 精确挂载到猫爪骨骼
 * - 浏览器端异步预加载；Node / Vitest 无 DOM 环境下安全回退为矢量几何
 */

export interface HdWeaponSpriteSpec {
  readonly url: string;
  /** 贴图原始宽高比（w / h），用于绘制高度计算 */
  readonly aspect: number;
  /** 局内手持时贴图总长度（逻辑像素，自动与 visualLength 匹配） */
  readonly combatWidth: number;
  /** 握柄在贴图中的归一化锚点（0..1），对齐猫爪中心 (0, 0) */
  readonly pivotU: number;
  readonly pivotV: number;
  /** 缩略图展陈额外缩放微调 */
  readonly thumbScale: number;
}

export const HD_WEAPON_SPRITE_SPECS: Record<string, HdWeaponSpriteSpec> = {
  katana: {
    url: './weapons/katana.png',
    aspect: 420 / 59,
    combatWidth: 66,
    pivotU: 0.21,
    pivotV: 0.52,
    thumbScale: 1.04,
  },
  scythe: {
    url: './weapons/scythe.png',
    aspect: 420 / 215,
    combatWidth: 74,
    pivotU: 0.29,
    pivotV: 0.42,
    thumbScale: 1.0,
  },
  shotgun: {
    url: './weapons/shotgun.png',
    aspect: 380 / 100,
    combatWidth: 50,
    pivotU: 0.30,
    pivotV: 0.56,
    thumbScale: 1.02,
  },
};

interface LoadedSpriteEntry {
  img: HTMLImageElement;
  loaded: boolean;
  failed: boolean;
  listeners: Array<() => void>;
}

const spriteCache = new Map<string, LoadedSpriteEntry>();

function ensureSpriteEntry(defId: string): LoadedSpriteEntry | null {
  const spec = HD_WEAPON_SPRITE_SPECS[defId];
  if (!spec || typeof Image === 'undefined') return null;

  const existing = spriteCache.get(defId);
  if (existing) return existing;

  const img = new Image();
  const entry: LoadedSpriteEntry = {
    img,
    loaded: false,
    failed: false,
    listeners: [],
  };
  img.onload = () => {
    entry.loaded = true;
    const cbs = entry.listeners.splice(0, entry.listeners.length);
    for (const cb of cbs) cb();
  };
  img.onerror = () => {
    entry.failed = true;
    entry.listeners.length = 0;
  };
  img.src = spec.url;
  spriteCache.set(defId, entry);
  return entry;
}

/** 预热全部已配置的高清武器贴图（仅在浏览器端执行） */
export function preloadHdWeaponSprites(): void {
  if (typeof Image === 'undefined') return;
  for (const defId of Object.keys(HD_WEAPON_SPRITE_SPECS)) {
    ensureSpriteEntry(defId);
  }
}

/** 供一次性缩略图画布注册解码完成后的自动重绘回调 */
export function onHdWeaponSpriteReady(defId: string, onReady: () => void): void {
  const entry = ensureSpriteEntry(defId);
  if (!entry || entry.loaded || entry.failed) return;
  if (entry.listeners.length < 64) {
    entry.listeners.push(onReady);
  }
}

/**
 * 绘制局内手持高清武器 PNG（以握柄锚点为原点，+X 水平朝前）
 * @returns 是否成功绘制高清贴图（返回 false 时由调用方回退到矢量几何）
 */
export function drawHdWeaponInHand(
  ctx: CanvasRenderingContext2D,
  defId: string,
  tierColor: string,
  isStrike: boolean,
): boolean {
  const spec = HD_WEAPON_SPRITE_SPECS[defId];
  if (!spec) return false;
  const entry = ensureSpriteEntry(defId);
  if (!entry || !entry.loaded || entry.img.naturalWidth <= 0) return false;

  const dw = spec.combatWidth;
  const dh = dw / spec.aspect;
  const dx = -dw * spec.pivotU;
  const dy = -dh * spec.pivotV;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) {
    ctx.imageSmoothingQuality = 'high';
  }
  if (isStrike) {
    // 挥砍/发射瞬间轻微提亮层次（不使用昂贵 shadowBlur）
    ctx.globalAlpha = 1;
  }
  ctx.drawImage(entry.img, dx, dy, dw, dh);

  // 高阶品级护手/核心能量点缀（让 T1~T4 阶数在贴图上依然一眼可辨）
  ctx.fillStyle = tierColor;
  ctx.globalAlpha = isStrike ? 0.95 : 0.72;
  ctx.beginPath();
  ctx.arc(dw * (0.34 - spec.pivotU), 0, isStrike ? 3.2 : 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return true;
}

/**
 * 绘制黑市 / 图鉴 / 详情弹窗中的高清武器缩略图（居中自适应缩放）
 */
export function drawHdWeaponInThumb(
  ctx: CanvasRenderingContext2D,
  defId: string,
  boxW: number,
  boxH: number,
): boolean {
  const spec = HD_WEAPON_SPRITE_SPECS[defId];
  if (!spec) return false;
  const entry = ensureSpriteEntry(defId);
  if (!entry || !entry.loaded || entry.img.naturalWidth <= 0) return false;

  const nw = entry.img.naturalWidth;
  const nh = entry.img.naturalHeight;
  const scale = Math.min((boxW * 0.88) / nw, (boxH * 0.76) / nh) * spec.thumbScale;
  const dw = nw * scale;
  const dh = nh * scale;

  ctx.save();
  ctx.rotate(-0.34);
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) {
    ctx.imageSmoothingQuality = 'high';
  }
  ctx.drawImage(entry.img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
  return true;
}
