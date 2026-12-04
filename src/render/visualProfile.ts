/**
 * 插件化视觉版本管理器（Visual Profile / Render Strategy Registry）
 * - 支持独立插槽自由混搭：武器外观包 (weaponPack) × 战斗特效包 (vfxPack)
 * - 生产构建仅静态包含默认正式版（route_b_hd + route_b_2k）；
 *   实验性对比插件（如 pixelfx_dev）由 src/dev/ 在 import.meta.env.DEV 下动态注册，正式包 0 字节剔除！
 */

import type { ProjectileEntity, ShockwaveRingEntity, SlashBurstEntity } from '@core/types';

export type WeaponPackId = 'route_b_hd' | 'classic_v1';
export type VfxPackId = 'route_b_2k' | 'classic_v1' | 'pixelfx_dev';

/** 可选外部特效渲染插件接口（供 DEV 实验包如 pixelfx 动态挂载，生产包零依赖） */
export interface CustomVfxRenderer {
  drawSlashBurst?: (ctx: CanvasRenderingContext2D, s: SlashBurstEntity) => boolean;
  drawProjectile?: (ctx: CanvasRenderingContext2D, p: ProjectileEntity, elapsedSec: number) => boolean;
  drawShockwave?: (ctx: CanvasRenderingContext2D, sw: ShockwaveRingEntity) => boolean;
}

export interface VisualProfileState {
  weaponPack: WeaponPackId;
  vfxPack: VfxPackId;
}

const activeProfile: VisualProfileState = {
  weaponPack: 'route_b_hd',
  vfxPack: 'route_b_2k',
};

const customVfxRenderers = new Map<VfxPackId, CustomVfxRenderer>();
const listeners = new Set<(profile: VisualProfileState) => void>();

export function getVisualProfile(): Readonly<VisualProfileState> {
  return activeProfile;
}

export function setVisualProfile(patch: Partial<VisualProfileState>): void {
  let changed = false;
  if (patch.weaponPack && patch.weaponPack !== activeProfile.weaponPack) {
    activeProfile.weaponPack = patch.weaponPack;
    changed = true;
  }
  if (patch.vfxPack && patch.vfxPack !== activeProfile.vfxPack) {
    activeProfile.vfxPack = patch.vfxPack;
    changed = true;
  }
  if (changed) {
    for (const cb of listeners) cb(activeProfile);
  }
}

export function registerCustomVfxRenderer(id: VfxPackId, renderer: CustomVfxRenderer): void {
  customVfxRenderers.set(id, renderer);
}

export function getActiveCustomVfxRenderer(): CustomVfxRenderer | null {
  return customVfxRenderers.get(activeProfile.vfxPack) ?? null;
}

export function onVisualProfileChange(cb: (profile: VisualProfileState) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
