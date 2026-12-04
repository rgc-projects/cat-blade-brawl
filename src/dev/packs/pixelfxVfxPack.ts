/**
 * DEV-ONLY 像素特效插件包（源自本地 E:\AI\game\assets\packs\pixelfx，MIT 协议）
 * - 仅在开发模式由 DevVfxLab 动态导入，图片资产位于 src/dev/assets/pixelfx/（绝不放 public/）
 * - 生产构建 vite build 时整个文件及 6 张 PNG 均被 0 字节自动剔除！
 */

import swordSlashUrl from '../assets/pixelfx/sword_slash.png';
import scytheReapUrl from '../assets/pixelfx/scythe_reap.png';
import fireballUrl from '../assets/pixelfx/fireball.png';
import iceLanceUrl from '../assets/pixelfx/ice_lance.png';
import plasmaExplosionUrl from '../assets/pixelfx/plasma_explosion.png';
import hitSparkUrl from '../assets/pixelfx/hit_spark.png';
import { CustomVfxRenderer, registerCustomVfxRenderer } from '@render/visualProfile';

interface PixelSheetMeta {
  url: string;
  fw: number;
  fh: number;
  cols: number;
  count: number;
  fps: number;
  img?: HTMLImageElement;
  loaded?: boolean;
}

const SHEETS: Record<string, PixelSheetMeta> = {
  sword_slash:      { url: swordSlashUrl,      fw: 136, fh: 104, cols: 4, count: 14, fps: 24 },
  scythe_reap:      { url: scytheReapUrl,      fw: 184, fh: 116, cols: 5, count: 28, fps: 18 },
  fireball:         { url: fireballUrl,        fw: 136, fh: 56,  cols: 3, count: 19, fps: 16 },
  ice_lance:        { url: iceLanceUrl,        fw: 176, fh: 64,  cols: 3, count: 16, fps: 20 },
  plasma_explosion: { url: plasmaExplosionUrl, fw: 224, fh: 200, cols: 4, count: 17, fps: 16 },
  hit_spark:        { url: hitSparkUrl,        fw: 136, fh: 80,  cols: 3, count: 11, fps: 24 },
};

let initialized = false;

function ensureSheets(): void {
  if (initialized || typeof Image === 'undefined') return;
  initialized = true;
  for (const s of Object.values(SHEETS)) {
    const img = new Image();
    img.onload = () => {
      s.loaded = true;
    };
    img.src = s.url;
    s.img = img;
  }
}

function drawSheetFrame(
  ctx: CanvasRenderingContext2D,
  key: keyof typeof SHEETS,
  frameIdx: number,
  x: number,
  y: number,
  scale: number,
  angle = 0,
  flipX = false,
  alpha = 1,
): boolean {
  const s = SHEETS[key];
  if (!s || !s.loaded || !s.img) return false;
  const idx = Math.max(0, Math.min(s.count - 1, frameIdx % s.count));
  const col = idx % s.cols;
  const row = Math.floor(idx / s.cols);
  const dw = s.fw * scale;
  const dh = s.fh * scale;

  ctx.save();
  ctx.translate(x, y);
  if (angle !== 0) ctx.rotate(angle);
  if (flipX) ctx.scale(-1, 1);
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(s.img, col * s.fw, row * s.fh, s.fw, s.fh, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
  return true;
}

export function registerDevPixelfxPack(): void {
  ensureSheets();
  const renderer: CustomVfxRenderer = {
    drawSlashBurst(ctx, s) {
      const p = Math.max(0, Math.min(0.999, 1 - s.life / s.maxLife));
      const isCrimson = s.color.toLowerCase().includes('f43f') || s.color.toLowerCase().includes('fb71') || s.radius >= 115;
      const key = isCrimson ? 'scythe_reap' : 'sword_slash';
      const meta = SHEETS[key];
      const idx = Math.min(meta.count - 1, Math.floor(p * meta.count));
      const sc = Math.max(1.2, (s.radius * 2.15) / meta.fw);
      const offsetDist = s.radius * 0.32;
      const sx = s.x + Math.cos(s.angle) * offsetDist;
      const sy = s.y + Math.sin(s.angle) * offsetDist;
      return drawSheetFrame(ctx, key, idx, sx, sy, sc, s.angle, isCrimson, Math.min(1, (1 - p) * 1.45));
    },
    drawProjectile(ctx, p, elapsedSec) {
      if (p.fromEnemy) return false;
      if (p.sourceWeaponDefId === 'shotgun') {
        const meta = SHEETS.fireball;
        const idx = Math.floor((elapsedSec * meta.fps + p.id * 3) % meta.count);
        return drawSheetFrame(ctx, 'fireball', idx, p.x, p.y, 0.56, p.angle);
      }
      if (p.shape === 'bolt' || p.sourceWeaponDefId === 'crossbow') {
        const meta = SHEETS.ice_lance;
        const idx = Math.floor((elapsedSec * meta.fps + p.id * 2) % meta.count);
        return drawSheetFrame(ctx, 'ice_lance', idx, p.x, p.y, 0.48, p.angle);
      }
      return false;
    },
    drawShockwave(ctx, sw) {
      const p = Math.max(0, Math.min(0.999, 1 - sw.life / sw.maxLife));
      const meta = SHEETS.plasma_explosion;
      const idx = Math.min(meta.count - 1, Math.floor(p * meta.count));
      const sc = Math.max(0.85, (sw.maxRadius * 2.1) / meta.fw);
      return drawSheetFrame(ctx, 'plasma_explosion', idx, sw.x, sw.y, sc, 0, false, Math.min(1, (1 - p) * 1.35));
    },
  };
  registerCustomVfxRenderer('pixelfx_dev', renderer);
}
