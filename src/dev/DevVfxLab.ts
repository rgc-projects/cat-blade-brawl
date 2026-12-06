/**
 * 🧪 《猫刃突围》开发专属实机特效图书馆（Dev VFX & Combat Gym）
 *
 * 工程隔离机制（Vite 编译期 Tree-Shaking）：
 * - 本文件仅在 `src/main.ts` 的 `if (import.meta.env.DEV) { import('./dev/DevVfxLab')... }` 中动态加载。
 * - `vite build` 正式打包时由 Rollup 死代码消除 100% 剥离（正式包 0 字节、无任何隐藏入口）。
 * - 左侧采用现代游戏引擎 Inspector 规范（Unity / Unreal / Figma）：
 *   折叠式视觉版本抽屉、清爽 3 列图标优先武器矩阵、统一 5 阶神兵进度条、可自定义 1~40 只木桩/怪物数量与可折叠辅助工具栏。
 */

import { ELITE_AFFIX_LIST, ELITE_AFFIX_META, ENEMIES, TIER_META, WEAPONS } from '@core/catalog';
import { ARENA_H, ARENA_W, GameEngine, InputState } from '@core/GameEngine';
import { HEROES, HERO_LIST, HERO_SKINS } from '@core/heroes';
import { ChapterId, EliteAffix, EnemyKind, HeroId, WeaponTier } from '@core/types';
import { renderHeroPortrait, renderWeaponThumb, RigRenderer } from '@render/RigRenderer';
import { getVisualProfile, setVisualProfile, VfxPackId, WeaponPackId } from '@render/visualProfile';
import { setWeaponFxDebugOverride, WeaponFxAtomId } from '@render/weaponFx';
import { BALANCE_LAB_STYLE, createDevBalanceLab } from './DevBalanceLab';
import { registerDevPixelfxPack } from './packs/pixelfxVfxPack';

export interface DevVfxLabHooks {
  onOpen?: () => void;
  onClose?: () => void;
}

type LabTab = 'weapons' | 'heroes' | 'enemies' | 'balance';

interface LoadoutSlot {
  id: string;
  tier: WeaponTier;
}

const LAB_STYLE = `
.dev-lab-fab {
  position: fixed;
  left: 12px;
  bottom: 12px;
  z-index: 9990;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 13px;
  border-radius: 999px;
  border: 1px solid rgba(56, 189, 248, 0.55);
  background: linear-gradient(135deg, rgba(15, 23, 42, 0.94), rgba(30, 41, 59, 0.94));
  color: #e0f2fe;
  font: 700 12px/1 system-ui, "PingFang SC", "Microsoft YaHei", sans-serif;
  cursor: pointer;
  box-shadow: 0 6px 20px rgba(2, 6, 23, 0.55), 0 0 14px rgba(56, 189, 248, 0.25);
  transition: transform 0.14s ease, border-color 0.14s ease;
}
.dev-lab-fab:hover {
  transform: translateY(-1px);
  border-color: #7dd3fc;
  color: #ffffff;
}
.dev-lab-fab-badge {
  padding: 2px 5px;
  border-radius: 4px;
  background: rgba(245, 158, 11, 0.24);
  color: #fde047;
  font: 800 10px/1 monospace;
}
@media (max-width: 720px), (orientation: portrait) {
  .dev-lab-fab {
    left: 8px;
    bottom: 66px;
    padding: 5px 9px;
    font-size: 10.5px;
    opacity: 0.72;
  }
}
@media (orientation: landscape) and (max-height: 540px) {
  .dev-lab-fab {
    left: 8px;
    bottom: 6px;
    padding: 4px 8px;
    font-size: 10px;
    opacity: 0.58;
  }
}

.dev-lab-overlay {
  position: fixed;
  inset: 0;
  z-index: 9995;
  display: flex;
  flex-direction: column;
  background: #070b14;
  color: #e2e8f0;
  font-family: system-ui, "PingFang SC", "Microsoft YaHei", sans-serif;
  user-select: none;
}
.dev-lab-overlay.hidden {
  display: none;
}

/* 顶部主工具栏 */
.dev-lab-topbar {
  min-height: 44px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  row-gap: 6px;
  column-gap: 10px;
  padding: 5px 14px;
  background: #0d1424;
  border-bottom: 1px solid rgba(148, 163, 184, 0.16);
}
.dev-lab-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 800;
  color: #f8fafc;
  white-space: nowrap;
  flex-shrink: 0;
}
.dev-lab-pill {
  padding: 2px 7px;
  border-radius: 999px;
  font: 700 10px/1.2 monospace;
  background: rgba(245, 158, 11, 0.16);
  color: #fde047;
  border: 1px solid rgba(250, 204, 21, 0.32);
}
.dev-lab-toolbar {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.dev-lab-btn {
  padding: 5px 9px;
  border-radius: 6px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(30, 41, 59, 0.72);
  color: #cbd5e1;
  font: 600 11px/1.15 system-ui, "PingFang SC", sans-serif;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}
.dev-lab-btn:hover {
  border-color: rgba(125, 211, 252, 0.6);
  background: rgba(51, 65, 85, 0.85);
  color: #ffffff;
}
.dev-lab-btn.active {
  background: linear-gradient(135deg, #0284c7, #4f46e5);
  border-color: #38bdf8;
  color: #ffffff;
}
.dev-lab-btn.danger {
  border-color: rgba(244, 63, 94, 0.4);
  color: #fda4af;
}
.dev-lab-btn.danger:hover {
  background: rgba(225, 29, 72, 0.28);
  color: #ffffff;
}
.dev-lab-btn.accent {
  background: linear-gradient(135deg, #d97706, #ea580c);
  border-color: #fbbf24;
  color: #ffffff;
}
.dev-lab-btn.ghost {
  background: transparent;
  border-color: rgba(148, 163, 184, 0.18);
  padding: 3px 7px;
  font-size: 10.5px;
}

.dev-lab-body {
  flex: 1;
  min-height: 0;
  display: flex;
}

/* 左侧 Inspector 侧边栏（清爽留白、层级清晰、抽屉可折叠） */
.dev-lab-sidebar {
  width: 344px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: #0b1120;
  border-right: 1px solid rgba(148, 163, 184, 0.16);
  overflow: hidden;
}

/* 紧凑可折叠视觉版本抽屉（默认仅 38px，彻底释放左侧空间！） */
.dev-lab-profile-bar {
  flex-shrink: 0;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
  background: rgba(15, 23, 42, 0.72);
}
.dev-lab-profile-head {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  background: transparent;
  border: none;
  color: #e2e8f0;
  font: 700 11.5px/1.2 system-ui, "PingFang SC", sans-serif;
  cursor: pointer;
  text-align: left;
}
.dev-lab-profile-head:hover {
  background: rgba(30, 41, 59, 0.55);
}
.dev-lab-profile-tag {
  font: 600 10.5px/1 monospace;
  color: #7dd3fc;
  padding: 3px 7px;
  border-radius: 5px;
  background: rgba(14, 165, 233, 0.14);
  border: 1px solid rgba(56, 189, 248, 0.28);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dev-lab-profile-drawer {
  padding: 0 12px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dev-lab-profile-drawer.collapsed {
  display: none;
}

/* 现代底线分段 Tab（Figma / Unity 风格） */
.dev-lab-tabs {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  flex-shrink: 0;
  background: #0d1424;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
}
.dev-lab-tab {
  position: relative;
  padding: 9px 4px;
  border: none;
  background: transparent;
  color: #94a3b8;
  font: 700 12px/1 system-ui, "PingFang SC", sans-serif;
  cursor: pointer;
  transition: color 0.12s ease;
}
.dev-lab-tab:hover {
  color: #e2e8f0;
}
.dev-lab-tab.active {
  color: #38bdf8;
}
.dev-lab-tab.active::after {
  content: '';
  position: absolute;
  left: 14px;
  right: 14px;
  bottom: 0;
  height: 2px;
  border-radius: 2px;
  background: #38bdf8;
}

.dev-lab-panel {
  flex: 1;
  overflow-y: auto;
  padding: 10px 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dev-lab-panel::-webkit-scrollbar {
  width: 5px;
}
.dev-lab-panel::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.25);
  border-radius: 999px;
}

/* Inspector 卡片区块 & 可折叠手风琴 */
.dev-lab-sec {
  background: rgba(17, 25, 44, 0.86);
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 9px;
  padding: 9px 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dev-lab-sec-sticky {
  position: sticky;
  top: 0;
  z-index: 4;
  background: rgba(12, 19, 36, 0.97);
  border-color: rgba(56, 189, 248, 0.3);
  box-shadow: 0 8px 18px rgba(2, 6, 23, 0.55);
}
.dev-lab-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.dev-lab-sec-title {
  font-size: 11px;
  font-weight: 800;
  color: #93c5fd;
  letter-spacing: 0.2px;
  display: flex;
  align-items: center;
  gap: 5px;
}
.dev-lab-fold-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: transparent;
  border: none;
  padding: 0;
  color: #93c5fd;
  font: 800 11px/1.2 system-ui, "PingFang SC", sans-serif;
  cursor: pointer;
}
.dev-lab-fold-btn:hover {
  color: #e0f2fe;
}
.dev-lab-fold-body {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.dev-lab-fold-body.collapsed {
  display: none;
}

.dev-lab-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.dev-lab-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.dev-lab-grid-4 {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 5px;
}
.dev-lab-grid-5 {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 4px;
}

/* 6 槽配装栏 */
.dev-lab-dock {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 5px;
}
.dev-lab-slot {
  position: relative;
  height: 44px;
  border-radius: 7px;
  border: 1.5px dashed rgba(148, 163, 184, 0.24);
  background: rgba(6, 10, 22, 0.65);
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(148, 163, 184, 0.4);
  font: 700 13px/1 monospace;
  cursor: default;
  overflow: hidden;
  transition: transform 0.1s ease, background 0.12s ease;
}
.dev-lab-slot.filled {
  border-style: solid;
  background: rgba(15, 23, 42, 0.94);
  cursor: pointer;
}
.dev-lab-slot.filled:hover {
  transform: translateY(-1px);
  background: rgba(127, 29, 29, 0.45);
}
.dev-lab-slot-tier {
  position: absolute;
  left: 2px;
  top: 2px;
  font: 800 8.5px/1 monospace;
  padding: 1px 3px;
  border-radius: 3px;
  background: rgba(2, 6, 23, 0.85);
}
.dev-lab-slot-rm {
  position: absolute;
  right: 2px;
  top: 1px;
  font: 800 10px/1 sans-serif;
  color: #fda4af;
  opacity: 0;
}
.dev-lab-slot.filled:hover .dev-lab-slot-rm {
  opacity: 1;
}

/* 3 列清爽图标优先武器瓷砖（零冗余截断标签，12 把一屏看完！） */
.dev-lab-weapon-tile {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 6px 4px 5px;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(24, 34, 56, 0.56);
  color: #cbd5e1;
  cursor: pointer;
  transition: all 0.12s ease;
  min-width: 0;
}
.dev-lab-weapon-tile:hover {
  border-color: rgba(125, 211, 252, 0.65);
  background: rgba(30, 45, 72, 0.88);
  color: #ffffff;
}
.dev-lab-weapon-tile.active {
  background: rgba(14, 165, 233, 0.2);
  border-color: #38bdf8;
  color: #ffffff;
}
.dev-lab-weapon-tile.equipped {
  border-color: rgba(250, 204, 21, 0.55);
}
.dev-lab-tile-name {
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

/* 英雄 / 妖灵横排头像卡片 */
.dev-lab-icon-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 7px;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.18);
  background: rgba(24, 34, 56, 0.56);
  color: #cbd5e1;
  cursor: pointer;
  text-align: left;
  transition: all 0.12s ease;
  min-width: 0;
}
.dev-lab-icon-card:hover {
  border-color: rgba(125, 211, 252, 0.65);
  background: rgba(30, 45, 72, 0.88);
  color: #ffffff;
}
.dev-lab-icon-card.active {
  background: rgba(14, 165, 233, 0.22);
  border-color: #38bdf8;
  color: #ffffff;
}
.dev-lab-thumb-box {
  flex-shrink: 0;
  border-radius: 6px;
  background: radial-gradient(circle at 50% 50%, rgba(30, 41, 59, 0.85), rgba(4, 8, 20, 0.92));
  border: 1px solid rgba(148, 163, 184, 0.16);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.dev-lab-card-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.dev-lab-card-name {
  font-size: 11.5px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dev-lab-card-sub {
  font-size: 9.5px;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dev-lab-count-badge {
  position: absolute;
  top: 3px;
  right: 4px;
  padding: 1px 5px;
  border-radius: 999px;
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  color: #ffffff;
  font: 800 9px/1.15 monospace;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
}

/* 怪物数量步进条 */
.dev-lab-stepper {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.dev-lab-stepper-val {
  font: 800 11.5px/1 monospace;
  color: #fde047;
  min-width: 44px;
  text-align: center;
}

.dev-lab-info {
  font-size: 10.8px;
  line-height: 1.45;
  color: #94a3b8;
  background: rgba(6, 10, 22, 0.6);
  border-radius: 7px;
  padding: 7px 8px;
  border: 1px solid rgba(148, 163, 184, 0.12);
}
.dev-lab-toggle {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 11px;
  color: #cbd5e1;
  cursor: pointer;
}

/* 右侧实机舞台 */
.dev-lab-stage {
  flex: 1;
  position: relative;
  min-width: 0;
  background: #070b14;
  overflow: hidden;
}
.dev-lab-canvas {
  width: 100%;
  height: 100%;
  display: block;
  cursor: crosshair;
}
.dev-lab-hud {
  position: absolute;
  top: 10px;
  left: 12px;
  right: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  pointer-events: none;
}
.dev-lab-stat {
  padding: 4px 9px;
  border-radius: 7px;
  background: rgba(2, 6, 23, 0.82);
  border: 1px solid rgba(56, 189, 248, 0.3);
  color: #bae6fd;
  font: 700 11px/1.2 monospace;
}
.dev-lab-perfbar {
  position: absolute;
  bottom: 10px;
  left: 12px;
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  padding: 5px 8px;
  border-radius: 9px;
  background: rgba(2, 6, 23, 0.84);
  border: 1px solid rgba(56, 189, 248, 0.32);
  backdrop-filter: blur(6px);
  z-index: 6;
}
.dev-lab-perf-lbl {
  font: 800 10.5px/1 system-ui, "PingFang SC", sans-serif;
  color: #7dd3fc;
  margin-right: 1px;
}
.dev-lab-perfbar .dev-lab-btn {
  padding: 3.5px 7px;
  font-size: 10.8px;
}
.dev-lab-hint {
  position: absolute;
  bottom: 10px;
  right: 12px;
  padding: 5px 10px;
  border-radius: 8px;
  background: rgba(2, 6, 23, 0.78);
  border: 1px solid rgba(148, 163, 184, 0.22);
  color: #cbd5e1;
  font-size: 11px;
  pointer-events: none;
}
`;

function createThumbCanvas(
  cssW: number,
  cssH: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): HTMLCanvasElement {
  const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 2 : 2);
  const c = document.createElement('canvas');
  c.width = Math.round(cssW * dpr);
  c.height = Math.round(cssH * dpr);
  c.style.width = `${cssW}px`;
  c.style.height = `${cssH}px`;
  c.style.display = 'block';
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, cssW, cssH);
  }
  return c;
}

export function mountDevVfxLab(hooks: DevVfxLabHooks = {}): void {
  if (document.getElementById('dev-vfx-lab-fab')) return;
  registerDevPixelfxPack();

  const style = document.createElement('style');
  style.id = 'dev-vfx-lab-style';
  style.textContent = LAB_STYLE + '\n' + BALANCE_LAB_STYLE;
  document.head.appendChild(style);

  const fab = document.createElement('button');
  fab.id = 'dev-vfx-lab-fab';
  fab.className = 'dev-lab-fab';
  fab.type = 'button';
  fab.innerHTML = `<span>🧪 实机特效库</span><span class="dev-lab-fab-badge">DEV · F9</span>`;
  document.body.appendChild(fab);

  const overlay = document.createElement('div');
  overlay.id = 'dev-vfx-lab-overlay';
  overlay.className = 'dev-lab-overlay hidden';
  overlay.innerHTML = `
    <div class="dev-lab-topbar">
      <div class="dev-lab-title">
        <span>🧪 《猫刃突围》实机特效图书馆</span>
        <span class="dev-lab-pill">DEV ONLY · 正式包 0 字节</span>
      </div>
      <div class="dev-lab-toolbar" id="dev-lab-timebar">
        <button class="dev-lab-btn active" data-scale="1">1.0×</button>
        <button class="dev-lab-btn" data-scale="2">⏩ 2×</button>
        <button class="dev-lab-btn" data-scale="4">⚡ 4×</button>
        <button class="dev-lab-btn" data-scale="0.35">🐢 0.35×</button>
        <button class="dev-lab-btn" data-scale="0.15">🔬 0.15×</button>
        <button class="dev-lab-btn" id="dev-lab-pause">⏸ 暂停</button>
        <button class="dev-lab-btn" id="dev-lab-step">⏭ +1帧</button>
        <span style="width:1px;height:15px;background:rgba(148,163,184,0.22);margin:0 1px;"></span>
        <button class="dev-lab-btn active" data-ch="bamboo">夜竹</button>
        <button class="dev-lab-btn" data-ch="shrine">绯社</button>
        <button class="dev-lab-btn" data-ch="void">虚空</button>
        <span style="width:1px;height:15px;background:rgba(148,163,184,0.22);margin:0 1px;"></span>
        <button class="dev-lab-btn danger" id="dev-lab-close">✕ 退出 (ESC)</button>
      </div>
    </div>
    <div class="dev-lab-body">
      <aside class="dev-lab-sidebar">
        <div class="dev-lab-profile-bar" id="dev-lab-profile-box"></div>
        <div class="dev-lab-tabs">
          <button class="dev-lab-tab active" data-tab="weapons">🗡️ 武器</button>
          <button class="dev-lab-tab" data-tab="heroes">🌟 英雄</button>
          <button class="dev-lab-tab" data-tab="enemies">👹 妖灵</button>
          <button class="dev-lab-tab" data-tab="balance">📊 数值</button>
        </div>
        <div class="dev-lab-panel" id="dev-lab-panel"></div>
      </aside>
      <main class="dev-lab-stage" id="dev-lab-stage">
        <canvas class="dev-lab-canvas" id="dev-lab-canvas"></canvas>
        <div class="dev-lab-hud">
          <div class="dev-lab-stat" id="dev-lab-fps">120 FPS</div>
          <div class="dev-lab-stat" id="dev-lab-counts">敌 0 · 弹 0 · 粒 0 · 刀光 0</div>
          <div class="dev-lab-stat" id="dev-lab-active-info">加载中...</div>
        </div>
        <div class="dev-lab-perfbar" id="dev-lab-perfbar">
          <span class="dev-lab-perf-lbl">画质</span>
          <button class="dev-lab-btn" data-qual="eco" title="1× 逻辑分辨率（同主游戏省电画质）">省电 1×</button>
          <button class="dev-lab-btn" data-qual="hd" title="2.1M 像素预算（同主游戏高清画质）">高清 2.1M</button>
          <button class="dev-lab-btn active" data-qual="native" title="最高 3.8M 原生 2K 锐利清晰度">原生 2K</button>
          <span style="width:1px;height:14px;background:rgba(148,163,184,0.26);margin:0 2px;"></span>
          <span class="dev-lab-perf-lbl">帧率</span>
          <button class="dev-lab-btn" data-fps="60">60帧</button>
          <button class="dev-lab-btn" data-fps="90">90帧</button>
          <button class="dev-lab-btn active" data-fps="120">120帧</button>
          <button class="dev-lab-btn" data-fps="0" title="不锁帧，跑满显示器原生 165Hz / 240Hz">不限</button>
        </div>
        <div class="dev-lab-hint">WASD 移动 · 空格 0CD 放奥义 · 左键武器追加 · 右键卸下 · 点画布刷怪</div>
      </main>
    </div>
  `;
  document.body.appendChild(overlay);

  const stageEl = overlay.querySelector<HTMLElement>('#dev-lab-stage')!;
  const canvas = overlay.querySelector<HTMLCanvasElement>('#dev-lab-canvas')!;
  const profileBoxEl = overlay.querySelector<HTMLDivElement>('#dev-lab-profile-box')!;
  const panelEl = overlay.querySelector<HTMLDivElement>('#dev-lab-panel')!;
  const fpsEl = overlay.querySelector<HTMLDivElement>('#dev-lab-fps')!;
  const countsEl = overlay.querySelector<HTMLDivElement>('#dev-lab-counts')!;
  const infoEl = overlay.querySelector<HTMLDivElement>('#dev-lab-active-info')!;

  const WEAPON_PACK_LABELS: Record<WeaponPackId, string> = {
    route_b_hd: '路线B 高清PNG',
    classic_v1: '现网矢量 (main)',
  };
  const VFX_PACK_LABELS: Record<VfxPackId, string> = {
    route_b_2k: '路线B 2K硬边',
    pixelfx_dev: 'pixelfx 像素',
    classic_v1: '现网原版 (main)',
  };

  let labEngine: GameEngine | null = null;
  let labRenderer: RigRenderer | null = null;
  let stageResizeObserver: ResizeObserver | null = null;
  let isOpen = false;
  let rafId = 0;
  let lastTs = 0;
  let nextFrameAt = 0;
  let perfLastFlush = 0;
  let perfFrames = 0;
  let perfStepMs = 0;
  let perfRenderMs = 0;

  const state = {
    tab: 'weapons' as LabTab,
    chapterId: 'bamboo' as ChapterId,
    timeScale: 1,
    paused: false,
    quality: 'native' as 'eco' | 'hd' | 'native',
    targetFps: 120 as 0 | 60 | 90 | 120,
    // 折叠面板状态（保持侧边栏清爽不拥挤）
    profileOpen: false,
    advancedOpen: false,
    // Tab 1: Multi-Weapon 6-Slot Loadout + 自定义木桩数量
    selectedWeaponId: 'arc_coil',
    weaponTier: 4 as WeaponTier,
    overclockSim: false,
    fxAtomOverride: null as WeaponFxAtomId | null,
    loadout: [
      { id: 'arc_coil', tier: 4 },
      { id: 'katana', tier: 4 },
    ] as LoadoutSlot[],
    dummyCount: 8,
    invincibleDummies: true,
    // Tab 2: Heroes
    heroId: HERO_LIST[0].id as HeroId,
    skinId: HERO_LIST[0].defaultSkinId,
    autoUlt: false,
    autoUltTimer: 0,
    // Tab 3: Enemies & Bosses
    enemyKind: 'boss_samurai' as EnemyKind,
    enemyAffix: 'none' as 'none' | EliteAffix,
    enemyBatchCount: 1,
    observeOnly: true,
  };

  const keys = new Set<string>();

  const balanceLab = createDevBalanceLab({
    stageEl,
    getEngine: () => labEngine,
    onSyncChapter: (ch) => {
      state.chapterId = ch;
      overlay.querySelectorAll<HTMLButtonElement>('[data-ch]').forEach((b) => {
        b.classList.toggle('active', b.dataset.ch === ch);
      });
    },
    onStatusChanged: () => updateHudLabel(),
  });

  function syncFxOverride(): void {
    if (!state.overclockSim && !state.fxAtomOverride) {
      setWeaponFxDebugOverride(null);
      return;
    }
    setWeaponFxDebugOverride({
      extraAtoms: state.fxAtomOverride ? [state.fxAtomOverride] : undefined,
      simulatedBonusTier: state.overclockSim ? 3 : 0,
    });
  }

  function getMoveInput(): InputState {
    let mx = 0;
    let my = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
    if (mx !== 0 && my !== 0) {
      const inv = 1 / Math.SQRT2;
      mx *= inv;
      my *= inv;
    }
    return { moveX: mx, moveY: my, aimWorldX: null, aimWorldY: null, manualAim: false };
  }

  function clearWorldEntities(eng: GameEngine): void {
    eng.enemies.length = 0;
    eng.projectiles.length = 0;
    eng.pickups.length = 0;
    eng.particles.length = 0;
    eng.floatingTexts.length = 0;
    eng.afterimages.length = 0;
    eng.slashBursts.length = 0;
    eng.lightningBolts.length = 0;
    eng.beams.length = 0;
    eng.shockwaves.length = 0;
    eng.rotatingLasers.length = 0;
    eng.hazards.length = 0;
    eng.ultZones.length = 0;
    eng.bossDeathEffects.length = 0;
    eng.bossLines.length = 0;
    for (const w of eng.weapons) {
      w.arcActive = false;
      w.arcChainPoints = undefined;
      w.laserActiveTimer = 0;
    }
  }

  /** 按同心战术环在主角射程内均匀布置 1~40 只靶场木桩（方便测试闪电链/AOE/弹幕群伤） */
  function spawnTrainingDummies(eng: GameEngine, count = state.dummyCount): void {
    eng.enemies.length = 0;
    const total = Math.max(1, Math.min(40, count));
    const kinds: EnemyKind[] = ['samurai', 'parasol', 'golem', 'slime'];
    const innerCap = Math.min(total, 8);
    const midCap = Math.min(Math.max(0, total - 8), 14);
    const outerCap = Math.max(0, total - 22);

    const placeRing = (ringCount: number, radius: number, angleOffset: number, baseIdx: number) => {
      for (let i = 0; i < ringCount; i++) {
        const ang = angleOffset + (i / ringCount) * Math.PI * 2;
        const ex = Math.max(56, Math.min(ARENA_W - 56, eng.playerX + Math.cos(ang) * radius));
        const ey = Math.max(56, Math.min(ARENA_H - 56, eng.playerY + Math.sin(ang) * radius));
        const kind = kinds[(baseIdx + i) % kinds.length];
        const e = eng.spawnEnemyAt(kind, ex, ey, false);
        if (state.invincibleDummies) {
          e.maxHp = 999999;
          e.hp = 999999;
          e.speed = 0;
          e.damage = 0;
          e.aiState = 'chase';
          e.aiTimer = 9999;
        } else {
          e.speed = 26;
          e.damage = 0;
        }
      }
    };

    if (total === 1) {
      placeRing(1, 145, -0.18, 0);
    } else {
      placeRing(innerCap, 148, -0.3, 0);
      if (midCap > 0) placeRing(midCap, 232, 0.15, innerCap);
      if (outerCap > 0) placeRing(outerCap, 315, 0.42, innerCap + midCap);
    }
  }

  function equipWeaponLoadout(eng: GameEngine, pairs: LoadoutSlot[]): void {
    eng.weapons.length = 0;
    for (const p of pairs.slice(0, 6)) {
      eng.addOrMergeWeapon(p.id, p.tier, false);
    }
  }

  function applyWeaponSetup(): void {
    if (!labEngine) return;
    labEngine.chapterId = state.chapterId;
    equipWeaponLoadout(labEngine, state.loadout);
    if (labEngine.enemies.length === 0) {
      spawnTrainingDummies(labEngine, state.dummyCount);
    }
    updateHudLabel();
  }

  function applyHeroSetup(): void {
    if (!labEngine) return;
    const prevX = labEngine.playerX;
    const prevY = labEngine.playerY;
    labEngine.startNewRun(state.heroId, state.skinId, {}, { chapterId: state.chapterId });
    labEngine.sandboxMode = true;
    labEngine.playerX = prevX;
    labEngine.playerY = prevY;
    labEngine.dashCooldown = 0;
    clearWorldEntities(labEngine);
    spawnTrainingDummies(labEngine, state.dummyCount);
    updateHudLabel();
  }

  function triggerHeroUltNow(): void {
    if (!labEngine) return;
    labEngine.dashCooldown = 0;
    labEngine.ultZones.length = 0;
    labEngine.triggerActiveSkill(getMoveInput());
  }

  function spawnSelectedEnemy(atX?: number, atY?: number, batchCount = state.enemyBatchCount): void {
    if (!labEngine) return;
    if (state.observeOnly) {
      labEngine.weapons.length = 0;
    } else if (labEngine.weapons.length === 0) {
      applyWeaponSetup();
    }
    const def = ENEMIES[state.enemyKind];
    const count = def.isBoss ? 1 : Math.max(1, Math.min(20, batchCount));
    const isElite = !def.isBoss && state.enemyAffix !== 'none';
    for (let i = 0; i < count; i++) {
      let ex: number;
      let ey: number;
      if (atX !== undefined && atY !== undefined && count === 1) {
        ex = atX;
        ey = atY;
      } else {
        const ang = count === 1 ? 0 : (i / count) * Math.PI * 2;
        const dist = def.isBoss ? 250 : count === 1 ? 190 : 195 + (i % 2) * 52;
        ex = Math.max(56, Math.min(ARENA_W - 56, (atX ?? labEngine.playerX) + Math.cos(ang) * dist));
        ey = Math.max(56, Math.min(ARENA_H - 56, (atY ?? labEngine.playerY) + Math.sin(ang) * dist));
      }
      const e = labEngine.spawnEnemyAt(state.enemyKind, ex, ey, isElite, {
        allowedAffixes: state.enemyAffix !== 'none' ? [state.enemyAffix] : undefined,
      });
      if (e.aiTimer > 0.7) e.aiTimer = 0.65;
    }
    updateHudLabel();
  }

  function summarizeLoadout(): string {
    if (state.loadout.length === 0) return '空手 (0/6)';
    const counts = new Map<string, number>();
    for (const s of state.loadout) counts.set(s.id, (counts.get(s.id) ?? 0) + 1);
    const parts: string[] = [];
    for (const [id, cnt] of counts.entries()) {
      const name = WEAPONS[id]?.name ?? id;
      parts.push(cnt > 1 ? `${name}×${cnt}` : name);
    }
    return `${parts.slice(0, 3).join(' + ')}${parts.length > 3 ? ` 等${state.loadout.length}把` : ''} (${state.loadout.length}/6)`;
  }

  function updateHudLabel(): void {
    const vp = getVisualProfile();
    const vpTag = `[${WEAPON_PACK_LABELS[vp.weaponPack]} × ${VFX_PACK_LABELS[vp.vfxPack]}]`;
    if (state.tab === 'weapons') {
      infoEl.textContent = `${summarizeLoadout()} · ${vpTag}`;
    } else if (state.tab === 'heroes') {
      const h = HEROES[state.heroId];
      infoEl.textContent = `${h.name} · 奥义「${h.skill.name}」 · ${vpTag}`;
    } else if (state.tab === 'balance') {
      infoEl.textContent = `${balanceLab.getHudSummary()} · ${vpTag}`;
    } else {
      const e = ENEMIES[state.enemyKind];
      if (!e.isBoss && state.enemyAffix !== 'none') {
        const em = ELITE_AFFIX_META[state.enemyAffix];
        infoEl.textContent = `⚡ 精英战将 ${em.championName} [${em.label}] · ${vpTag}`;
      } else {
        infoEl.textContent = `${e.isBoss ? '👑 首领 ' : '妖灵 '}${e.name} · ${vpTag}`;
      }
    }
  }

  function renderProfileSwitcher(): void {
    const p = getVisualProfile();
    profileBoxEl.innerHTML = '';

    const headBtn = document.createElement('button');
    headBtn.type = 'button';
    headBtn.className = 'dev-lab-profile-head';
    headBtn.innerHTML = `
      <span>🎨 视觉版本</span>
      <span class="dev-lab-profile-tag">${WEAPON_PACK_LABELS[p.weaponPack]} × ${VFX_PACK_LABELS[p.vfxPack]} ${state.profileOpen ? '▴' : '▾'}</span>
    `;
    headBtn.onclick = () => {
      state.profileOpen = !state.profileOpen;
      renderProfileSwitcher();
    };
    profileBoxEl.appendChild(headBtn);

    const drawer = document.createElement('div');
    drawer.className = `dev-lab-profile-drawer${state.profileOpen ? '' : ' collapsed'}`;

    const rowW = document.createElement('div');
    rowW.className = 'dev-lab-grid-2';
    (['route_b_hd', 'classic_v1'] as WeaponPackId[]).forEach((wid) => {
      const b = document.createElement('button');
      b.className = `dev-lab-btn${p.weaponPack === wid ? ' active' : ''}`;
      b.dataset.wpack = wid;
      b.textContent = `🗡️ ${WEAPON_PACK_LABELS[wid]}`;
      b.onclick = () => {
        setVisualProfile({ weaponPack: wid });
        renderProfileSwitcher();
        renderPanel();
        updateHudLabel();
      };
      rowW.appendChild(b);
    });
    drawer.appendChild(rowW);

    const rowV = document.createElement('div');
    rowV.className = 'dev-lab-grid-3';
    (['route_b_2k', 'pixelfx_dev', 'classic_v1'] as VfxPackId[]).forEach((vid) => {
      const b = document.createElement('button');
      b.className = `dev-lab-btn${p.vfxPack === vid ? ' active' : ''}`;
      b.dataset.vpack = vid;
      b.style.padding = '5px 4px';
      b.style.fontSize = '10.5px';
      b.textContent = VFX_PACK_LABELS[vid];
      b.onclick = () => {
        setVisualProfile({ vfxPack: vid });
        renderProfileSwitcher();
        updateHudLabel();
      };
      rowV.appendChild(b);
    });
    drawer.appendChild(rowV);

    const rowPre = document.createElement('div');
    rowPre.className = 'dev-lab-grid-4';
    const combos: Array<{ label: string; w: WeaponPackId; v: VfxPackId }> = [
      { label: '✨全路线B', w: 'route_b_hd', v: 'route_b_2k' },
      { label: '🧱现网原版', w: 'classic_v1', v: 'classic_v1' },
      { label: '👾高清+像素', w: 'route_b_hd', v: 'pixelfx_dev' },
      { label: '🔀旧武+新效', w: 'classic_v1', v: 'route_b_2k' },
    ];
    for (const c of combos) {
      const b = document.createElement('button');
      b.className = 'dev-lab-btn';
      b.style.padding = '4px 3px';
      b.style.fontSize = '10px';
      b.textContent = c.label;
      b.onclick = () => {
        setVisualProfile({ weaponPack: c.w, vfxPack: c.v });
        renderProfileSwitcher();
        renderPanel();
        updateHudLabel();
      };
      rowPre.appendChild(b);
    }
    drawer.appendChild(rowPre);
    profileBoxEl.appendChild(drawer);
  }

  function renderPanel(): void {
    const prevScrollTop = panelEl.scrollTop;
    panelEl.innerHTML = '';
    if (state.tab === 'balance') {
      balanceLab.renderSidebar(panelEl);
      panelEl.scrollTop = prevScrollTop;
      return;
    }

    if (state.tab === 'weapons') {
      const wDef = WEAPONS[state.selectedWeaponId] ?? WEAPONS.arc_coil;

      // 1. 置顶 6 槽配装栏（标题行内置快捷操作，彻底告别多余按钮行）
      const secDock = document.createElement('div');
      secDock.className = 'dev-lab-sec dev-lab-sec-sticky';

      const dockHead = document.createElement('div');
      dockHead.className = 'dev-lab-sec-head';
      dockHead.innerHTML = `<span class="dev-lab-sec-title">🎒 已装备 (${state.loadout.length}/6)</span>`;
      const headActs = document.createElement('div');
      headActs.style.display = 'flex';
      headActs.style.gap = '4px';

      const bFill = document.createElement('button');
      bFill.className = 'dev-lab-btn ghost';
      bFill.textContent = `满6槽「${wDef.name.slice(0, 4)}」`;
      bFill.title = `6 个槽位全部装备 ${wDef.name}`;
      bFill.onclick = () => {
        state.loadout = Array.from({ length: 6 }, () => ({
          id: state.selectedWeaponId,
          tier: state.weaponTier,
        }));
        applyWeaponSetup();
        renderPanel();
      };
      const bClearLoad = document.createElement('button');
      bClearLoad.className = 'dev-lab-btn ghost danger';
      bClearLoad.textContent = '清空';
      bClearLoad.onclick = () => {
        state.loadout = [];
        applyWeaponSetup();
        renderPanel();
      };
      headActs.append(bFill, bClearLoad);
      dockHead.appendChild(headActs);
      secDock.appendChild(dockHead);

      const dockGrid = document.createElement('div');
      dockGrid.className = 'dev-lab-dock';
      for (let i = 0; i < 6; i++) {
        const slot = state.loadout[i];
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = `dev-lab-slot${slot ? ' filled' : ''}`;
        if (slot) {
          const def = WEAPONS[slot.id];
          const tColor = TIER_META[slot.tier].color;
          cell.style.borderColor = tColor;
          cell.title = `${def?.name ?? slot.id} (${TIER_META[slot.tier].label}) — 点击卸下`;
          cell.appendChild(
            createThumbCanvas(40, 38, (ctx, w, h) => {
              renderWeaponThumb(ctx, w, h, slot.id, slot.tier);
            }),
          );
          const badge = document.createElement('span');
          badge.className = 'dev-lab-slot-tier';
          badge.style.color = tColor;
          badge.textContent = `T${slot.tier}`;
          cell.appendChild(badge);
          const rm = document.createElement('span');
          rm.className = 'dev-lab-slot-rm';
          rm.textContent = '×';
          cell.appendChild(rm);
          cell.onclick = () => {
            state.loadout.splice(i, 1);
            applyWeaponSetup();
            renderPanel();
          };
        } else {
          cell.textContent = '+';
        }
        dockGrid.appendChild(cell);
      }
      secDock.appendChild(dockGrid);

      // 统一 5 阶神兵进度条（T1 / T2 / T3 / T4 神 / 🌈+3）
      const gTier = document.createElement('div');
      gTier.className = 'dev-lab-grid-5';
      ([1, 2, 3, 4] as WeaponTier[]).forEach((t) => {
        const b = document.createElement('button');
        b.className = `dev-lab-btn${state.weaponTier === t && !state.overclockSim ? ' active' : ''}`;
        b.style.padding = '4px 2px';
        b.style.fontSize = '10.5px';
        b.textContent = t === 4 ? 'T4 神' : `T${t}`;
        b.onclick = () => {
          state.weaponTier = t;
          state.overclockSim = false;
          syncFxOverride();
          for (const slot of state.loadout) slot.tier = t;
          applyWeaponSetup();
          renderPanel();
        };
        gTier.appendChild(b);
      });
      const bOc = document.createElement('button');
      bOc.className = `dev-lab-btn${state.overclockSim ? ' active' : ''}`;
      bOc.style.padding = '4px 2px';
      bOc.style.fontSize = '10.2px';
      bOc.textContent = '🌈+3';
      bOc.title = 'T4 神阶 + 模拟神阶超限 +3（双轴幻彩星环）';
      bOc.onclick = () => {
        state.weaponTier = 4;
        state.overclockSim = !state.overclockSim;
        syncFxOverride();
        for (const slot of state.loadout) slot.tier = 4;
        applyWeaponSetup();
        renderPanel();
      };
      gTier.appendChild(bOc);
      secDock.appendChild(gTier);
      panelEl.appendChild(secDock);

      // 2. 清爽 3 列图标优先武器矩阵（12 把 = 4 排，一屏看完无拥挤文字！）
      const countMap = new Map<string, number>();
      for (const s of state.loadout) countMap.set(s.id, (countMap.get(s.id) ?? 0) + 1);

      const secWep = document.createElement('div');
      secWep.className = 'dev-lab-sec';
      secWep.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title">🗡️ 12 把武器图鉴</span><span style="font-size:10px;color:#94a3b8;">左加 · 右减</span></div>`;
      const gWep = document.createElement('div');
      gWep.className = 'dev-lab-grid-3';
      for (const def of Object.values(WEAPONS)) {
        const eqCount = countMap.get(def.id) ?? 0;
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = `dev-lab-weapon-tile${def.id === state.selectedWeaponId ? ' active' : ''}${eqCount > 0 ? ' equipped' : ''}`;
        tile.title = `${def.name}（射程 ${def.range} · ${def.style === 'ranged' ? '远程' : def.style === 'thrust' ? '突刺' : '近战'}）\n左键追加装备 / 右键卸下一把`;

        tile.appendChild(
          createThumbCanvas(64, 34, (ctx, w, h) => {
            renderWeaponThumb(ctx, w, h, def.id, state.weaponTier);
          }),
        );
        const nameEl = document.createElement('span');
        nameEl.className = 'dev-lab-tile-name';
        nameEl.textContent = def.name;
        tile.appendChild(nameEl);

        if (eqCount > 0) {
          const cntBadge = document.createElement('span');
          cntBadge.className = 'dev-lab-count-badge';
          cntBadge.textContent = `×${eqCount}`;
          tile.appendChild(cntBadge);
        }

        tile.onclick = () => {
          state.selectedWeaponId = def.id;
          if (state.loadout.length < 6) {
            state.loadout.push({ id: def.id, tier: state.weaponTier });
          } else {
            state.loadout[5] = { id: def.id, tier: state.weaponTier };
          }
          applyWeaponSetup();
          renderPanel();
        };
        tile.oncontextmenu = (ev) => {
          ev.preventDefault();
          const idx = state.loadout.map((s) => s.id).lastIndexOf(def.id);
          if (idx >= 0) {
            state.loadout.splice(idx, 1);
            applyWeaponSetup();
            renderPanel();
          }
        };
        gWep.appendChild(tile);
      }
      secWep.appendChild(gWep);

      const info = document.createElement('div');
      info.className = 'dev-lab-info';
      info.innerHTML = `<div style="color:#f8fafc;font-weight:700;margin-bottom:2px;">${wDef.name} <span style="color:#7dd3fc;font-weight:600;">· 射程 ${wDef.range} · ${wDef.style === 'ranged' ? '远程' : wDef.style === 'thrust' ? '突刺' : '近战'}</span></div><div><strong style="color:#c084fc">T3：</strong>${wDef.evolutionT3}</div><div><strong style="color:#fbbf24">T4：</strong>${wDef.evolutionT4}</div>`;
      secWep.appendChild(info);
      panelEl.appendChild(secWep);

      // 3. 靶场木桩 & 自定义怪物数量控制（支持 1 ~ 40 只，一键测闪电链与清群！）
      const secDum = document.createElement('div');
      secDum.className = 'dev-lab-sec';

      const dumHead = document.createElement('div');
      dumHead.className = 'dev-lab-sec-head';
      dumHead.innerHTML = `<span class="dev-lab-sec-title">🎯 靶场怪物数量</span>`;
      const stepper = document.createElement('div');
      stepper.className = 'dev-lab-stepper';
      const bMinus = document.createElement('button');
      bMinus.className = 'dev-lab-btn ghost';
      bMinus.textContent = '−';
      bMinus.onclick = () => {
        state.dummyCount = Math.max(1, state.dummyCount - 1);
        if (labEngine) spawnTrainingDummies(labEngine, state.dummyCount);
        renderPanel();
      };
      const valLbl = document.createElement('span');
      valLbl.className = 'dev-lab-stepper-val';
      valLbl.textContent = `${state.dummyCount} 只`;
      const bPlus = document.createElement('button');
      bPlus.className = 'dev-lab-btn ghost';
      bPlus.textContent = '+';
      bPlus.onclick = () => {
        state.dummyCount = Math.min(40, state.dummyCount + 1);
        if (labEngine) spawnTrainingDummies(labEngine, state.dummyCount);
        renderPanel();
      };
      stepper.append(bMinus, valLbl, bPlus);
      dumHead.appendChild(stepper);
      secDum.appendChild(dumHead);

      const gPresets = document.createElement('div');
      gPresets.className = 'dev-lab-grid-5';
      [1, 4, 8, 16, 24].forEach((n) => {
        const b = document.createElement('button');
        b.className = `dev-lab-btn${state.dummyCount === n ? ' active' : ''}`;
        b.style.padding = '4px 2px';
        b.textContent = `${n}只`;
        b.onclick = () => {
          state.dummyCount = n;
          if (labEngine) spawnTrainingDummies(labEngine, n);
          renderPanel();
        };
        gPresets.appendChild(b);
      });
      secDum.appendChild(gPresets);

      const lblInv = document.createElement('label');
      lblInv.className = 'dev-lab-toggle';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = state.invincibleDummies;
      chk.onchange = () => {
        state.invincibleDummies = chk.checked;
        if (labEngine) spawnTrainingDummies(labEngine, state.dummyCount);
      };
      lblInv.append(chk, document.createTextNode('无敌木桩（取消可看击杀爆裂）'));
      secDum.appendChild(lblInv);

      const gDumAct = document.createElement('div');
      gDumAct.className = 'dev-lab-grid-2';
      const bSpawn = document.createElement('button');
      bSpawn.className = 'dev-lab-btn';
      bSpawn.textContent = `🔄 刷新 ${state.dummyCount} 只`;
      bSpawn.onclick = () => { if (labEngine) spawnTrainingDummies(labEngine, state.dummyCount); };
      const bClear = document.createElement('button');
      bClear.className = 'dev-lab-btn danger';
      bClear.textContent = '🧹 清空场内';
      bClear.onclick = () => { if (labEngine) clearWorldEntities(labEngine); };
      gDumAct.append(bSpawn, bClear);
      secDum.appendChild(gDumAct);
      panelEl.appendChild(secDum);

      // 4. 可折叠高级工具（共鸣预设 + 原子附魔覆写测试，默认折叠保持清爽！）
      const secAdv = document.createElement('div');
      secAdv.className = 'dev-lab-sec';
      const foldBtn = document.createElement('button');
      foldBtn.type = 'button';
      foldBtn.className = 'dev-lab-fold-btn';
      foldBtn.innerHTML = `<span>⚡ 共鸣预设 & 附魔覆写</span><span>${state.advancedOpen ? '▴' : '▾'}</span>`;
      foldBtn.onclick = () => {
        state.advancedOpen = !state.advancedOpen;
        renderPanel();
      };
      secAdv.appendChild(foldBtn);

      const foldBody = document.createElement('div');
      foldBody.className = `dev-lab-fold-body${state.advancedOpen ? '' : ' collapsed'}`;

      const gSyn = document.createElement('div');
      gSyn.className = 'dev-lab-grid-2';
      const presets: Array<{ label: string; load: LoadoutSlot[] }> = [
        { label: '⚡ 电浆爆 (火+雷)', load: [{ id: 'shotgun', tier: 4 }, { id: 'arc_coil', tier: 4 }, { id: 'smg', tier: 4 }] },
        { label: '🔥 淬裂 (火+冰)', load: [{ id: 'katana', tier: 4 }, { id: 'scythe', tier: 4 }, { id: 'crossbow', tier: 4 }] },
        { label: '❄️ 磁锁 (冰+雷)', load: [{ id: 'crossbow', tier: 4 }, { id: 'spear', tier: 4 }, { id: 'laser_prism', tier: 4 }] },
        { label: '⚔️ 6剑刃星刃波', load: Array.from({ length: 6 }, () => ({ id: 'katana', tier: 4 as WeaponTier })) },
      ];
      for (const pr of presets) {
        const b = document.createElement('button');
        b.className = 'dev-lab-btn';
        b.textContent = pr.label;
        b.onclick = () => {
          state.loadout = pr.load.map((x) => ({ ...x }));
          state.selectedWeaponId = pr.load[0]?.id ?? 'arc_coil';
          state.weaponTier = pr.load[0]?.tier ?? 4;
          applyWeaponSetup();
          renderPanel();
        };
        gSyn.appendChild(b);
      }
      foldBody.appendChild(gSyn);

      const gFx = document.createElement('div');
      gFx.className = 'dev-lab-grid-3';
      const fxOpts: Array<{ id: WeaponFxAtomId | null; label: string }> = [
        { id: null, label: '✨默认专属' },
        { id: 'electric_arc', label: '⚡全挂电弧' },
        { id: 'crystal_orbit', label: '🪐全挂星轨' },
      ];
      for (const opt of fxOpts) {
        const b = document.createElement('button');
        b.className = `dev-lab-btn${state.fxAtomOverride === opt.id ? ' active' : ''}`;
        b.style.padding = '4px 3px';
        b.style.fontSize = '10.2px';
        b.textContent = opt.label;
        b.onclick = () => {
          state.fxAtomOverride = opt.id;
          syncFxOverride();
          renderPanel();
        };
        gFx.appendChild(b);
      }
      foldBody.appendChild(gFx);
      secAdv.appendChild(foldBody);
      panelEl.appendChild(secAdv);

      panelEl.scrollTop = prevScrollTop;
      return;
    }

    if (state.tab === 'heroes') {
      const hero = HEROES[state.heroId];
      const sec1 = document.createElement('div');
      sec1.className = 'dev-lab-sec';
      sec1.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title">🌟 6 名猫猫英雄</span><span style="font-size:10px;color:#94a3b8;">${hero.title}</span></div>`;
      const gH = document.createElement('div');
      gH.className = 'dev-lab-grid-2';
      for (const h of HERO_LIST) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `dev-lab-icon-card${h.id === state.heroId ? ' active' : ''}`;

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'dev-lab-thumb-box';
        thumbWrap.style.width = '38px';
        thumbWrap.style.height = '38px';
        thumbWrap.appendChild(
          createThumbCanvas(38, 38, (ctx, w, hPx) => {
            renderHeroPortrait(ctx, w, hPx, h.id, h.defaultSkinId, 0, 0.6);
          }),
        );
        b.appendChild(thumbWrap);

        const meta = document.createElement('div');
        meta.className = 'dev-lab-card-meta';
        meta.innerHTML = `<span class="dev-lab-card-name">${h.name}</span><span class="dev-lab-card-sub">${h.skill.name}</span>`;
        b.appendChild(meta);

        b.onclick = () => {
          state.heroId = h.id;
          state.skinId = h.defaultSkinId;
          applyHeroSetup();
          renderPanel();
        };
        gH.appendChild(b);
      }
      sec1.appendChild(gH);
      panelEl.appendChild(sec1);

      const skins = HERO_SKINS.filter((s) => s.heroId === state.heroId);
      const secSkin = document.createElement('div');
      secSkin.className = 'dev-lab-sec';
      secSkin.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title">🎨 皮肤外观 (${skins.length})</span></div>`;
      const gS = document.createElement('div');
      gS.className = 'dev-lab-grid-2';
      for (const sk of skins) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `dev-lab-icon-card${state.skinId === sk.id ? ' active' : ''}`;
        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'dev-lab-thumb-box';
        thumbWrap.style.width = '32px';
        thumbWrap.style.height = '32px';
        thumbWrap.appendChild(
          createThumbCanvas(32, 32, (ctx, w, hPx) => {
            renderHeroPortrait(ctx, w, hPx, state.heroId, sk.id, 0, 0.5);
          }),
        );
        b.appendChild(thumbWrap);
        const meta = document.createElement('div');
        meta.className = 'dev-lab-card-meta';
        meta.innerHTML = `<span class="dev-lab-card-name">${sk.name}</span>`;
        b.appendChild(meta);
        b.onclick = () => {
          state.skinId = sk.id;
          applyHeroSetup();
          renderPanel();
        };
        gS.appendChild(b);
      }
      secSkin.appendChild(gS);
      panelEl.appendChild(secSkin);

      const secUlt = document.createElement('div');
      secUlt.className = 'dev-lab-sec';
      secUlt.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title">⚡ 专属奥义：${hero.skill.name}</span><span style="font-size:10px;color:#fde047;">0 CD</span></div>`;
      const desc = document.createElement('div');
      desc.className = 'dev-lab-info';
      desc.textContent = hero.skill.description;
      secUlt.appendChild(desc);

      const bCast = document.createElement('button');
      bCast.className = 'dev-lab-btn accent';
      bCast.style.padding = '8px 12px';
      bCast.textContent = `⚡ 立即释放「${hero.skill.name}」(空格)`;
      bCast.onclick = () => triggerHeroUltNow();
      secUlt.appendChild(bCast);

      const lblAuto = document.createElement('label');
      lblAuto.className = 'dev-lab-toggle';
      const chkAuto = document.createElement('input');
      chkAuto.type = 'checkbox';
      chkAuto.checked = state.autoUlt;
      chkAuto.onchange = () => {
        state.autoUlt = chkAuto.checked;
        state.autoUltTimer = 0.2;
      };
      lblAuto.append(chkAuto, document.createTextNode('每 2.6 秒自动释放奥义'));
      secUlt.appendChild(lblAuto);
      panelEl.appendChild(secUlt);
      panelEl.scrollTop = prevScrollTop;
      return;
    }

    // Tab 3: Enemies & Bosses（支持批量召唤数量选择！）
    const allEnemies = Object.values(ENEMIES);
    const mobs = allEnemies.filter((e) => !e.isBoss);
    const bosses = allEnemies.filter((e) => e.isBoss);

    const buildEnemyCard = (def: (typeof allEnemies)[number]): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `dev-lab-icon-card${def.kind === state.enemyKind && (def.isBoss || state.enemyAffix === 'none') ? ' active' : ''}`;
      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'dev-lab-thumb-box';
      thumbWrap.style.width = '38px';
      thumbWrap.style.height = '32px';
      if (labRenderer) {
        const rendererRef = labRenderer;
        thumbWrap.appendChild(
          createThumbCanvas(38, 32, (ctx, w, hPx) => {
            rendererRef.renderEnemyPortrait(ctx, w, hPx, def.kind, 0);
          }),
        );
      }
      b.appendChild(thumbWrap);
      const meta = document.createElement('div');
      meta.className = 'dev-lab-card-meta';
      meta.innerHTML = `<span class="dev-lab-card-name">${def.name}</span><span class="dev-lab-card-sub">${def.isBoss ? '👑 首领' : `HP ${def.baseHp}`}</span>`;
      b.appendChild(meta);
      b.onclick = () => {
        state.enemyKind = def.kind;
        state.enemyAffix = 'none';
        if (labEngine) {
          clearWorldEntities(labEngine);
          spawnSelectedEnemy();
        }
        renderPanel();
      };
      return b;
    };

    const secBoss = document.createElement('div');
    secBoss.className = 'dev-lab-sec';
    secBoss.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title">👑 关底 Boss (${bosses.length})</span><span style="font-size:10px;color:#94a3b8;">点击召唤</span></div>`;
    const gBoss = document.createElement('div');
    gBoss.className = 'dev-lab-grid-2';
    for (const bDef of bosses) gBoss.appendChild(buildEnemyCard(bDef));
    secBoss.appendChild(gBoss);

    // 首领专属入场降临 / 终极大招 / 超新星击败一键演示控制条
    const gBossFx = document.createElement('div');
    gBossFx.className = 'dev-lab-grid-3';
    gBossFx.style.marginTop = '6px';
    const bIntro = document.createElement('button');
    bIntro.type = 'button';
    bIntro.className = 'dev-lab-btn';
    bIntro.textContent = '🎬 入场';
    bIntro.onclick = () => {
      if (!labEngine) return;
      let boss = labEngine.enemies.find((e) => e.isBoss);
      if (!boss) {
        if (!ENEMIES[state.enemyKind]?.isBoss) state.enemyKind = 'boss_fox';
        clearWorldEntities(labEngine);
        spawnSelectedEnemy();
        boss = labEngine.enemies.find((e) => e.isBoss);
      } else {
        labEngine.replayBossIntro(boss);
      }
    };
    const bUlt = document.createElement('button');
    bUlt.type = 'button';
    bUlt.className = 'dev-lab-btn accent';
    bUlt.textContent = '🌟 演示大招';
    bUlt.onclick = () => {
      if (!labEngine) return;
      let boss = labEngine.enemies.find((e) => e.isBoss);
      if (!boss) {
        if (!ENEMIES[state.enemyKind]?.isBoss) state.enemyKind = 'boss_catgod';
        clearWorldEntities(labEngine);
        spawnSelectedEnemy();
        boss = labEngine.enemies.find((e) => e.isBoss);
      }
      if (boss) {
        labEngine.triggerBossUltimate(boss);
      }
    };
    const bDefeat = document.createElement('button');
    bDefeat.type = 'button';
    bDefeat.className = 'dev-lab-btn danger';
    bDefeat.textContent = '💥 击败';
    bDefeat.onclick = () => {
      if (!labEngine) return;
      let boss = labEngine.enemies.find((e) => e.isBoss);
      if (!boss) {
        if (!ENEMIES[state.enemyKind]?.isBoss) state.enemyKind = 'boss_catgod';
        clearWorldEntities(labEngine);
        spawnSelectedEnemy();
        boss = labEngine.enemies.find((e) => e.isBoss);
      }
      if (boss) {
        labEngine.triggerBossDeathDemo(boss);
      }
    };
    gBossFx.append(bIntro, bUlt, bDefeat);
    secBoss.appendChild(gBossFx);
    panelEl.appendChild(secBoss);

    // 5 大独立小 Boss 级精英战将专属一键召唤区（带实时战将肖像！）
    const secElites = document.createElement('div');
    secElites.className = 'dev-lab-sec';
    secElites.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title">⚡ 精英战将 (${ELITE_AFFIX_LIST.length})</span><span style="font-size:10px;color:#fbbf24;">独立小 Boss</span></div>`;
    const gElites = document.createElement('div');
    gElites.className = 'dev-lab-grid-2';
    for (const aff of ELITE_AFFIX_LIST) {
      const meta = ELITE_AFFIX_META[aff];
      const b = document.createElement('button');
      b.type = 'button';
      const isSelectedElite = !ENEMIES[state.enemyKind]?.isBoss && state.enemyAffix === aff;
      b.className = `dev-lab-icon-card${isSelectedElite ? ' active' : ''}`;
      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'dev-lab-thumb-box';
      thumbWrap.style.width = '38px';
      thumbWrap.style.height = '34px';
      if (labRenderer) {
        const rendererRef = labRenderer;
        thumbWrap.appendChild(
          createThumbCanvas(38, 34, (ctx, w, hPx) => {
            rendererRef.renderElitePortrait(ctx, w, hPx, aff, 0);
          }),
        );
      }
      b.appendChild(thumbWrap);
      const metaEl = document.createElement('div');
      metaEl.className = 'dev-lab-card-meta';
      metaEl.innerHTML = `<span class="dev-lab-card-name" style="color:${meta.color};">${meta.championName}</span><span class="dev-lab-card-sub">⚡ ${meta.label}战将</span>`;
      b.appendChild(metaEl);
      b.onclick = () => {
        if (ENEMIES[state.enemyKind]?.isBoss) state.enemyKind = 'samurai';
        state.enemyAffix = aff;
        state.enemyBatchCount = 1;
        if (labEngine) {
          clearWorldEntities(labEngine);
          spawnSelectedEnemy();
        }
        renderPanel();
      };
      gElites.appendChild(b);
    }
    secElites.appendChild(gElites);
    panelEl.appendChild(secElites);

    const secMob = document.createElement('div');
    secMob.className = 'dev-lab-sec';
    secMob.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title">👹 常规妖灵 (${mobs.length})</span><span style="font-size:10px;color:#94a3b8;">每次 ${state.enemyBatchCount} 只</span></div>`;
    const gMob = document.createElement('div');
    gMob.className = 'dev-lab-grid-2';
    for (const mDef of mobs) gMob.appendChild(buildEnemyCard(mDef));
    secMob.appendChild(gMob);
    panelEl.appendChild(secMob);

    const secCtrl = document.createElement('div');
    secCtrl.className = 'dev-lab-sec';
    secCtrl.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title">⚙️ 刷怪数量 & 精英词缀</span></div>`;

    const gBatch = document.createElement('div');
    gBatch.className = 'dev-lab-grid-4';
    [1, 3, 8, 15].forEach((n) => {
      const b = document.createElement('button');
      b.className = `dev-lab-btn${state.enemyBatchCount === n ? ' active' : ''}`;
      b.textContent = `×${n} 只`;
      b.onclick = () => {
        state.enemyBatchCount = n;
        if (labEngine) {
          clearWorldEntities(labEngine);
          spawnSelectedEnemy();
        }
        renderPanel();
      };
      gBatch.appendChild(b);
    });
    secCtrl.appendChild(gBatch);

    const gAff = document.createElement('div');
    gAff.className = 'dev-lab-grid-3';
    const affOpts: Array<{ id: 'none' | EliteAffix; label: string }> = [
      { id: 'none', label: '无词缀' },
      ...ELITE_AFFIX_LIST.map((a) => ({ id: a, label: ELITE_AFFIX_META[a].label })),
    ];
    for (const opt of affOpts) {
      const b = document.createElement('button');
      b.className = `dev-lab-btn${state.enemyAffix === opt.id ? ' active' : ''}`;
      b.textContent = opt.label;
      b.onclick = () => {
        state.enemyAffix = opt.id;
        if (labEngine) {
          clearWorldEntities(labEngine);
          spawnSelectedEnemy();
        }
        renderPanel();
      };
      gAff.appendChild(b);
    }
    secCtrl.appendChild(gAff);

    const lblObs = document.createElement('label');
    lblObs.className = 'dev-lab-toggle';
    const chkObs = document.createElement('input');
    chkObs.type = 'checkbox';
    chkObs.checked = state.observeOnly;
    chkObs.onchange = () => {
      state.observeOnly = chkObs.checked;
      if (!labEngine) return;
      if (state.observeOnly) labEngine.weapons.length = 0;
      else applyWeaponSetup();
    };
    lblObs.append(chkObs, document.createTextNode('🛡️ 卸下主角武器（主角无敌，纯观摩出招）'));
    secCtrl.appendChild(lblObs);

    const gAct = document.createElement('div');
    gAct.className = 'dev-lab-grid-2';
    const bAdd = document.createElement('button');
    bAdd.className = 'dev-lab-btn accent';
    bAdd.textContent = `⚡ 追加 ${state.enemyBatchCount} 只`;
    bAdd.onclick = () => spawnSelectedEnemy();
    const bWipe = document.createElement('button');
    bWipe.className = 'dev-lab-btn danger';
    bWipe.textContent = '🧹 清空场内';
    bWipe.onclick = () => { if (labEngine) clearWorldEntities(labEngine); };
    gAct.append(bAdd, bWipe);
    secCtrl.appendChild(gAct);
    panelEl.appendChild(secCtrl);
    panelEl.scrollTop = prevScrollTop;
  }

  function stepLabOnce(dt: number): { stepMs: number; renderMs: number } {
    if (!labEngine || !labRenderer) return { stepMs: 0, renderMs: 0 };
    if (state.tab === 'balance') {
      const t0 = performance.now();
      const maxSubDt = 1 / 60;
      let rem = dt;
      while (rem > 1e-6) {
        const sub = Math.min(maxSubDt, rem);
        rem -= sub;
        balanceLab.beforeStep();
        if (labEngine.phase === 'combat') {
          const inp = balanceLab.getInput(getMoveInput());
          labEngine.step(sub, inp);
          balanceLab.afterStep(sub);
        }
      }
      const t1 = performance.now();
      labRenderer.render(labEngine, Math.min(dt, 0.05));
      const t2 = performance.now();
      countsEl.textContent = `敌 ${labEngine.enemies.length} · 弹 ${labEngine.projectiles.length} · 粒 ${labEngine.particles.length} · 电弧/刀光 ${labEngine.lightningBolts.length + labEngine.slashBursts.length + labEngine.shockwaves.length}`;
      return { stepMs: t1 - t0, renderMs: t2 - t1 };
    }
    if (state.tab !== 'enemies' && state.invincibleDummies) {
      for (const e of labEngine.enemies) {
        e.hp = e.maxHp;
        e.vx = 0;
        e.vy = 0;
        e.aiTimer = 9999;
      }
    }
    if (state.tab === 'heroes' && state.autoUlt) {
      state.autoUltTimer -= dt;
      if (state.autoUltTimer <= 0) {
        triggerHeroUltNow();
        state.autoUltTimer = 2.6;
      }
    }
    const t0 = performance.now();
    labEngine.step(dt, getMoveInput());
    const t1 = performance.now();
    labRenderer.render(labEngine, dt);
    const t2 = performance.now();
    countsEl.textContent = `敌 ${labEngine.enemies.length} · 弹 ${labEngine.projectiles.length} · 粒 ${labEngine.particles.length} · 电弧/刀光 ${labEngine.lightningBolts.length + labEngine.slashBursts.length + labEngine.shockwaves.length}`;
    return { stepMs: t1 - t0, renderMs: t2 - t1 };
  }

  function loop(now: number): void {
    if (!isOpen) return;

    if (state.targetFps > 0) {
      const minIntervalMs = 1000 / state.targetFps;
      if (now < nextFrameAt - 1.4) {
        rafId = requestAnimationFrame(loop);
        return;
      }
      if (now - nextFrameAt > minIntervalMs * 2) {
        nextFrameAt = now + minIntervalMs;
      } else {
        nextFrameAt += minIntervalMs;
      }
    }

    const rawDt = lastTs > 0 ? Math.min(0.05, (now - lastTs) / 1000) : 1 / 60;
    lastTs = now;

    if (!state.paused) {
      const m = stepLabOnce(rawDt * state.timeScale);
      perfStepMs += m.stepMs;
      perfRenderMs += m.renderMs;
    } else if (labEngine && labRenderer) {
      const t0 = performance.now();
      labRenderer.render(labEngine, 0);
      perfRenderMs += performance.now() - t0;
    }

    perfFrames += 1;
    const elapsed = now - perfLastFlush;
    if (elapsed >= 300) {
      const fps = Math.round((perfFrames * 1000) / Math.max(1, elapsed));
      const avgStep = (perfStepMs / perfFrames).toFixed(1);
      const avgRender = (perfRenderMs / perfFrames).toFixed(1);
      const capTag = state.targetFps === 0 ? '不限' : `${state.targetFps}限`;
      fpsEl.textContent = `${fps} FPS (${capTag}) · 逻辑 ${avgStep}ms · 渲染 ${avgRender}ms · ${canvas.width}×${canvas.height}`;
      perfFrames = 0;
      perfStepMs = 0;
      perfRenderMs = 0;
      perfLastFlush = now;
    }

    rafId = requestAnimationFrame(loop);
  }

  function syncCanvasSize(): void {
    if (!labRenderer) return;
    const isEco = state.quality === 'eco';
    labRenderer.nativeSharpness = state.quality === 'native';
    if (labEngine) labEngine.ecoMode = isEco;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      labRenderer.syncViewport(rect.width, rect.height, isEco);
    }
  }

  function openLab(): void {
    if (isOpen) return;
    isOpen = true;
    hooks.onOpen?.();
    overlay.classList.remove('hidden');

    if (!labEngine) {
      labEngine = new GameEngine();
      labEngine.startNewRun(state.heroId, state.skinId, {}, { chapterId: state.chapterId });
      labEngine.sandboxMode = true;
      labEngine.playerX = ARENA_W / 2;
      labEngine.playerY = ARENA_H / 2;
      clearWorldEntities(labEngine);
      labRenderer = new RigRenderer(canvas);
      applyWeaponSetup();
    }
    if (!stageResizeObserver && typeof ResizeObserver !== 'undefined') {
      stageResizeObserver = new ResizeObserver(() => {
        if (isOpen) syncCanvasSize();
      });
      stageResizeObserver.observe(stageEl);
    }
    syncCanvasSize();
    requestAnimationFrame(() => syncCanvasSize());
    renderProfileSwitcher();
    renderPanel();
    updateHudLabel();
    const now = performance.now();
    lastTs = 0;
    nextFrameAt = now;
    perfLastFlush = now;
    perfFrames = 0;
    perfStepMs = 0;
    perfRenderMs = 0;
    rafId = requestAnimationFrame(loop);
  }

  function closeLab(): void {
    if (!isOpen) return;
    isOpen = false;
    cancelAnimationFrame(rafId);
    keys.clear();
    state.overclockSim = false;
    state.fxAtomOverride = null;
    setWeaponFxDebugOverride(null);
    overlay.classList.add('hidden');
    hooks.onClose?.();
  }

  fab.addEventListener('click', openLab);
  overlay.querySelector('#dev-lab-close')!.addEventListener('click', closeLab);
  window.addEventListener('resize', () => {
    if (isOpen) syncCanvasSize();
  });

  overlay.querySelectorAll<HTMLButtonElement>('[data-scale]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.timeScale = Number(btn.dataset.scale) || 1;
      state.paused = false;
      overlay.querySelectorAll<HTMLButtonElement>('[data-scale]').forEach((b) => b.classList.toggle('active', b === btn));
      overlay.querySelector('#dev-lab-pause')!.classList.remove('active');
    });
  });

  overlay.querySelector('#dev-lab-pause')!.addEventListener('click', (e) => {
    state.paused = !state.paused;
    (e.currentTarget as HTMLButtonElement).classList.toggle('active', state.paused);
  });

  overlay.querySelector('#dev-lab-step')!.addEventListener('click', () => {
    state.paused = true;
    overlay.querySelector('#dev-lab-pause')!.classList.add('active');
    stepLabOnce(1 / 60);
  });

  overlay.querySelectorAll<HTMLButtonElement>('[data-ch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.chapterId = (btn.dataset.ch as ChapterId) || 'bamboo';
      if (labEngine) labEngine.chapterId = state.chapterId;
      overlay.querySelectorAll<HTMLButtonElement>('[data-ch]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  const perfBar = overlay.querySelector<HTMLDivElement>('#dev-lab-perfbar')!;
  perfBar.addEventListener('click', (e) => e.stopPropagation());
  perfBar.querySelectorAll<HTMLButtonElement>('[data-qual]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.quality = (btn.dataset.qual as 'eco' | 'hd' | 'native') || 'native';
      perfBar.querySelectorAll<HTMLButtonElement>('[data-qual]').forEach((b) => b.classList.toggle('active', b === btn));
      syncCanvasSize();
    });
  });
  perfBar.querySelectorAll<HTMLButtonElement>('[data-fps]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = Number(btn.dataset.fps);
      state.targetFps = v === 60 ? 60 : v === 90 ? 90 : v === 120 ? 120 : 0;
      perfBar.querySelectorAll<HTMLButtonElement>('[data-fps]').forEach((b) => b.classList.toggle('active', b === btn));
      const now = performance.now();
      nextFrameAt = now;
      perfLastFlush = now;
      perfFrames = 0;
      perfStepMs = 0;
      perfRenderMs = 0;
    });
  });

  overlay.querySelectorAll<HTMLButtonElement>('.dev-lab-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const prevTab = state.tab;
      const tab = (btn.dataset.tab as LabTab) || 'weapons';
      state.tab = tab;
      overlay.querySelectorAll<HTMLButtonElement>('.dev-lab-tab').forEach((b) => b.classList.toggle('active', b === btn));
      if (prevTab === 'balance' && tab !== 'balance') {
        balanceLab.deactivate();
      }
      if (labEngine) {
        if (tab === 'balance') {
          balanceLab.activate();
        } else if (tab === 'weapons') {
          labEngine.sandboxMode = true;
          clearWorldEntities(labEngine);
          applyWeaponSetup();
          spawnTrainingDummies(labEngine, state.dummyCount);
        } else if (tab === 'heroes') {
          labEngine.sandboxMode = true;
          applyHeroSetup();
        } else {
          labEngine.sandboxMode = true;
          clearWorldEntities(labEngine);
          spawnSelectedEnemy();
        }
      }
      renderPanel();
      updateHudLabel();
    });
  });

  canvas.addEventListener('click', (ev) => {
    if (!labEngine || !labRenderer) return;
    if (state.tab === 'balance') return;
    const rect = canvas.getBoundingClientRect();
    const wx = labRenderer.camX + ((ev.clientX - rect.left) / rect.width) * labRenderer.viewW;
    const wy = labRenderer.camY + ((ev.clientY - rect.top) / rect.height) * labRenderer.viewH;
    const clampedX = Math.max(48, Math.min(ARENA_W - 48, wx));
    const clampedY = Math.max(48, Math.min(ARENA_H - 48, wy));
    if (state.tab === 'enemies') {
      spawnSelectedEnemy(clampedX, clampedY, 1);
    } else {
      const e = labEngine.spawnEnemyAt('samurai', clampedX, clampedY, false);
      if (state.invincibleDummies) {
        e.maxHp = 999999;
        e.hp = 999999;
        e.speed = 0;
        e.damage = 0;
        e.aiTimer = 9999;
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'F9') {
      e.preventDefault();
      if (isOpen) closeLab();
      else openLab();
      return;
    }
    if (!isOpen) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      closeLab();
      return;
    }
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (state.tab === 'balance' && labEngine) {
        labEngine.triggerActiveSkill(getMoveInput());
      } else {
        triggerHeroUltNow();
      }
      return;
    }
    keys.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });
}
