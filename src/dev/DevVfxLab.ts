/**
 * 🧪 《猫刃突围》开发专属实机特效图书馆（Dev VFX & Combat Gym）
 *
 * 工程隔离机制（业界标准 Vite 编译期 Tree-Shaking）：
 * - 本文件仅在 `src/main.ts` 的 `if (import.meta.env.DEV) { import('./dev/DevVfxLab')... }` 分支中动态加载。
 * - `vite build` 生产打包时 `import.meta.env.DEV` 被静态替换为 `false`，Rollup 死代码消除会把本模块及全部 CSS/文案彻底剥离（正式包 0 字节、无任何隐藏入口）。
 * - 内部直接驱动真实 `GameEngine (sandboxMode = true)` + `RigRenderer (nativeSharpness = true)`，100% 复现局内全部武器阶变、多武器自由混搭、元素共鸣、6 英雄奥义与 16 种妖灵/Boss 攻击模组。
 */

import { ELITE_AFFIX_LIST, ELITE_AFFIX_META, ENEMIES, TIER_META, WEAPONS } from '@core/catalog';
import { ARENA_H, ARENA_W, GameEngine, InputState } from '@core/GameEngine';
import { HEROES, HERO_LIST, HERO_SKINS } from '@core/heroes';
import { ChapterId, EliteAffix, EnemyKind, HeroId, WeaponTier } from '@core/types';
import { renderHeroPortrait, renderWeaponThumb, RigRenderer } from '@render/RigRenderer';
import { getVisualProfile, setVisualProfile, VfxPackId, WeaponPackId } from '@render/visualProfile';
import { setWeaponFxDebugOverride, WeaponFxAtomId } from '@render/weaponFx';
import { registerDevPixelfxPack } from './packs/pixelfxVfxPack';

export interface DevVfxLabHooks {
  onOpen?: () => void;
  onClose?: () => void;
}

type LabTab = 'weapons' | 'heroes' | 'enemies';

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

.dev-lab-overlay {
  position: fixed;
  inset: 0;
  z-index: 9995;
  display: flex;
  flex-direction: column;
  background: #060a13;
  color: #e2e8f0;
  font-family: system-ui, "PingFang SC", "Microsoft YaHei", sans-serif;
  user-select: none;
}
.dev-lab-overlay.hidden {
  display: none;
}
.dev-lab-topbar {
  min-height: 46px;
  height: auto;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  row-gap: 6px;
  column-gap: 10px;
  padding: 6px 14px;
  background: rgba(15, 23, 42, 0.96);
  border-bottom: 1px solid rgba(148, 163, 184, 0.2);
}
.dev-lab-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  font-weight: 800;
  color: #ffffff;
  white-space: nowrap;
  flex-shrink: 0;
}
.dev-lab-pill {
  padding: 2px 7px;
  border-radius: 999px;
  font: 700 10.5px/1.2 monospace;
  background: rgba(245, 158, 11, 0.18);
  color: #fde047;
  border: 1px solid rgba(250, 204, 21, 0.35);
}
.dev-lab-toolbar {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.dev-lab-btn {
  padding: 5px 9px;
  border-radius: 7px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(30, 41, 59, 0.82);
  color: #cbd5e1;
  font: 600 11.5px/1.15 system-ui, "PingFang SC", sans-serif;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: all 0.12s ease;
}
.dev-lab-btn:hover {
  border-color: rgba(125, 211, 252, 0.65);
  color: #ffffff;
}
.dev-lab-btn.active {
  background: linear-gradient(135deg, #0284c7, #4f46e5);
  border-color: #38bdf8;
  color: #ffffff;
}
.dev-lab-btn.danger {
  border-color: rgba(244, 63, 94, 0.45);
  color: #fda4af;
}
.dev-lab-btn.danger:hover {
  background: rgba(225, 29, 72, 0.25);
  color: #ffffff;
}
.dev-lab-btn.accent {
  background: linear-gradient(135deg, #d97706, #ea580c);
  border-color: #fbbf24;
  color: #ffffff;
}
.dev-lab-body {
  flex: 1;
  min-height: 0;
  display: flex;
}
.dev-lab-sidebar {
  width: 356px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: rgba(10, 16, 30, 0.98);
  border-right: 1px solid rgba(148, 163, 184, 0.18);
  overflow: hidden;
}
.dev-lab-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  padding: 7px 8px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
}
.dev-lab-tab {
  padding: 7px 4px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: rgba(30, 41, 59, 0.45);
  color: #94a3b8;
  font: 700 12px/1.1 system-ui, "PingFang SC", sans-serif;
  cursor: pointer;
}
.dev-lab-tab.active {
  background: rgba(14, 165, 233, 0.22);
  border-color: rgba(56, 189, 248, 0.55);
  color: #ffffff;
}
.dev-lab-panel {
  flex: 1;
  overflow-y: auto;
  padding: 9px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.dev-lab-panel::-webkit-scrollbar {
  width: 6px;
}
.dev-lab-panel::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.28);
  border-radius: 999px;
}
.dev-lab-sec {
  background: rgba(15, 23, 42, 0.85);
  border: 1px solid rgba(148, 163, 184, 0.15);
  border-radius: 10px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.dev-lab-sec-title {
  font-size: 11px;
  font-weight: 800;
  color: #7dd3fc;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}
.dev-lab-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}
.dev-lab-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
}
.dev-lab-grid-4 {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 5px;
}

/* 6 槽多武器配装栏（置顶吸顶，滚动下方图鉴时始终可见） */
.dev-lab-sec-sticky {
  position: sticky;
  top: 0;
  z-index: 4;
  background: rgba(11, 18, 34, 0.97);
  border-color: rgba(56, 189, 248, 0.34);
  box-shadow: 0 6px 16px rgba(2, 6, 23, 0.55);
}
.dev-lab-dock {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 5px;
}
.dev-lab-slot {
  position: relative;
  height: 44px;
  border-radius: 8px;
  border: 1.5px dashed rgba(148, 163, 184, 0.28);
  background: rgba(2, 6, 23, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(148, 163, 184, 0.45);
  font: 700 13px/1 monospace;
  cursor: default;
  overflow: hidden;
  transition: transform 0.1s ease, border-color 0.12s ease, background 0.12s ease;
}
.dev-lab-slot.filled {
  border-style: solid;
  background: rgba(15, 23, 42, 0.92);
  cursor: pointer;
}
.dev-lab-slot.filled:hover {
  transform: translateY(-1px);
  background: rgba(127, 29, 29, 0.42);
}
.dev-lab-slot-tier {
  position: absolute;
  left: 3px;
  top: 2px;
  font: 800 9px/1 monospace;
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
  transition: opacity 0.1s ease;
}
.dev-lab-slot.filled:hover .dev-lab-slot-rm {
  opacity: 1;
}

/* 实绘图标卡片（武器 / 英雄 / 皮肤 / 妖灵 / Boss） */
.dev-lab-icon-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 7px;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(30, 41, 59, 0.58);
  color: #cbd5e1;
  font: 600 11.5px/1.2 system-ui, "PingFang SC", sans-serif;
  cursor: pointer;
  text-align: left;
  transition: all 0.12s ease;
  min-width: 0;
}
.dev-lab-icon-card:hover {
  border-color: rgba(125, 211, 252, 0.65);
  background: rgba(30, 41, 59, 0.88);
  color: #ffffff;
}
.dev-lab-icon-card.active {
  background: rgba(14, 165, 233, 0.22);
  border-color: #38bdf8;
  color: #ffffff;
  box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.25);
}
.dev-lab-icon-card.equipped {
  border-color: rgba(250, 204, 21, 0.6);
}
.dev-lab-thumb-box {
  flex-shrink: 0;
  border-radius: 6px;
  background: radial-gradient(circle at 50% 50%, rgba(30, 41, 59, 0.9), rgba(2, 6, 23, 0.92));
  border: 1px solid rgba(148, 163, 184, 0.18);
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
  color: inherit;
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
  font: 800 9.5px/1.15 monospace;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
}

.dev-lab-info {
  font-size: 11px;
  line-height: 1.45;
  color: #94a3b8;
  background: rgba(2, 6, 23, 0.55);
  border-radius: 7px;
  padding: 7px 8px;
  border: 1px solid rgba(148, 163, 184, 0.1);
}
.dev-lab-toggle {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 11.5px;
  color: #cbd5e1;
  cursor: pointer;
}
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
  background: rgba(2, 6, 23, 0.8);
  border: 1px solid rgba(56, 189, 248, 0.32);
  color: #bae6fd;
  font: 700 11px/1.2 monospace;
}
.dev-lab-hint {
  position: absolute;
  bottom: 10px;
  right: 12px;
  padding: 5px 10px;
  border-radius: 8px;
  background: rgba(2, 6, 23, 0.78);
  border: 1px solid rgba(148, 163, 184, 0.25);
  color: #cbd5e1;
  font-size: 11px;
  pointer-events: none;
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
`;

/** 创建 2× HiDPI 锐利实绘小图标画布（图标清晰绝不发糊） */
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
  // 仅开发环境注册 pixelfx 像素对比插件包（正式构建 0 字节自动剔除）
  registerDevPixelfxPack();

  // 1. 注入独立作用域样式（仅开发环境生效）
  const style = document.createElement('style');
  style.id = 'dev-vfx-lab-style';
  style.textContent = LAB_STYLE;
  document.head.appendChild(style);

  // 2. 注入悬浮入口按钮（左下角，不干扰大厅/战斗主交互）
  const fab = document.createElement('button');
  fab.id = 'dev-vfx-lab-fab';
  fab.className = 'dev-lab-fab';
  fab.type = 'button';
  fab.innerHTML = `<span>🧪 实机特效库</span><span class="dev-lab-fab-badge">DEV · F9</span>`;
  document.body.appendChild(fab);

  // 3. 构建全屏实机特效测试场 DOM
  const overlay = document.createElement('div');
  overlay.id = 'dev-vfx-lab-overlay';
  overlay.className = 'dev-lab-overlay hidden';
  overlay.innerHTML = `
    <div class="dev-lab-topbar">
      <div class="dev-lab-title">
        <span>🧪 《猫刃突围》实机特效图书馆</span>
        <span class="dev-lab-pill">DEV ONLY · 正式包 0 字节剔除</span>
      </div>
      <div class="dev-lab-toolbar" id="dev-lab-timebar">
        <button class="dev-lab-btn active" data-scale="1">1.0×</button>
        <button class="dev-lab-btn" data-scale="0.35">🐢 0.35× 慢放</button>
        <button class="dev-lab-btn" data-scale="0.15">🔬 0.15× 逐帧</button>
        <button class="dev-lab-btn" id="dev-lab-pause">⏸ 暂停</button>
        <button class="dev-lab-btn" id="dev-lab-step">⏭ +1帧</button>
        <span style="width:1px;height:16px;background:rgba(148,163,184,0.25);margin:0 1px;"></span>
        <button class="dev-lab-btn active" data-ch="bamboo">夜竹</button>
        <button class="dev-lab-btn" data-ch="shrine">绯社</button>
        <button class="dev-lab-btn" data-ch="void">虚空</button>
        <span style="width:1px;height:16px;background:rgba(148,163,184,0.25);margin:0 1px;"></span>
        <button class="dev-lab-btn danger" id="dev-lab-close">✕ 退出 (ESC)</button>
      </div>
    </div>
    <div class="dev-lab-body">
      <aside class="dev-lab-sidebar">
        <div class="dev-lab-sec" style="margin:8px 8px 0;padding:7px 8px;border-color:rgba(56,189,248,0.32);background:rgba(14,165,233,0.08);" id="dev-lab-profile-box"></div>
        <div class="dev-lab-tabs">
          <button class="dev-lab-tab active" data-tab="weapons">🗡️ 武器/配装</button>
          <button class="dev-lab-tab" data-tab="heroes">🌟 英雄/奥义</button>
          <button class="dev-lab-tab" data-tab="enemies">👹 妖灵/Boss</button>
        </div>
        <div class="dev-lab-panel" id="dev-lab-panel"></div>
      </aside>
      <main class="dev-lab-stage" id="dev-lab-stage">
        <canvas class="dev-lab-canvas" id="dev-lab-canvas"></canvas>
        <div class="dev-lab-hud">
          <div class="dev-lab-stat" id="dev-lab-fps">60 FPS</div>
          <div class="dev-lab-stat" id="dev-lab-counts">敌 0 · 弹 0 · 粒 0 · 刀光 0</div>
          <div class="dev-lab-stat" id="dev-lab-active-info">加载中...</div>
        </div>
        <div class="dev-lab-perfbar" id="dev-lab-perfbar">
          <span class="dev-lab-perf-lbl">画质</span>
          <button class="dev-lab-btn" data-qual="eco" title="1× 逻辑分辨率（省电模式，同主游戏省电画质）">省电 1×</button>
          <button class="dev-lab-btn" data-qual="hd" title="2.1M 像素预算（同主游戏高清画质）">高清 2.1M</button>
          <button class="dev-lab-btn active" data-qual="native" title="最高 3.8M 原生 2K 锐利清晰度">原生 2K</button>
          <span style="width:1px;height:14px;background:rgba(148,163,184,0.28);margin:0 2px;"></span>
          <span class="dev-lab-perf-lbl">帧率</span>
          <button class="dev-lab-btn" data-fps="60">60帧</button>
          <button class="dev-lab-btn" data-fps="90">90帧</button>
          <button class="dev-lab-btn active" data-fps="120">120帧</button>
          <button class="dev-lab-btn" data-fps="0" title="不锁帧，跑满显示器原生 165Hz / 240Hz">不限</button>
        </div>
        <div class="dev-lab-hint">WASD 移动 · 空格 0CD 放奥义 · 左键武器追加 · 右键卸下 · 点画布放木桩</div>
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

  // 4. 隔离实例：真实 GameEngine + 真实 RigRenderer（绝不污染正式存档/局内状态）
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

  // 状态配置（Tab 1 升级为真实 6 槽多武器自由混搭 + 独立画质/帧率压测控制）
  const state = {
    tab: 'weapons' as LabTab,
    chapterId: 'bamboo' as ChapterId,
    timeScale: 1,
    paused: false,
    quality: 'native' as 'eco' | 'hd' | 'native',
    /** 0 = 不限（跑满 165Hz/240Hz 原生刷新率），60 / 90 / 120 = 相位锁帧（同主游戏） */
    targetFps: 120 as 0 | 60 | 90 | 120,
    // Tab 1: Multi-Weapon 6-Slot Loadout
    selectedWeaponId: 'katana',
    weaponTier: 4 as WeaponTier,
    loadout: [
      { id: 'katana', tier: 4 },
      { id: 'arc_coil', tier: 4 },
      { id: 'laser_prism', tier: 4 },
      { id: 'chakram', tier: 4 },
    ] as LoadoutSlot[],
    fxTestMode: 'default' as 'default' | 'electric_arc' | 'crystal_orbit' | 'overclock',
    invincibleDummies: true,
    // Tab 2: Heroes
    heroId: HERO_LIST[0].id as HeroId,
    skinId: HERO_LIST[0].defaultSkinId,
    autoUlt: false,
    autoUltTimer: 0,
    // Tab 3: Enemies & Bosses
    enemyKind: 'boss_samurai' as EnemyKind,
    enemyAffix: 'none' as 'none' | EliteAffix,
    observeOnly: true,
  };

  const keys = new Set<string>();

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
  }

  function spawnTrainingDummies(eng: GameEngine, count = 4): void {
    eng.enemies.length = 0;
    const offsets = [
      { dx: 120, dy: -24, kind: 'samurai' as EnemyKind },
      { dx: 185, dy: 44, kind: 'golem' as EnemyKind },
      { dx: 150, dy: -88, kind: 'parasol' as EnemyKind },
      { dx: -130, dy: 24, kind: 'slime' as EnemyKind },
    ];
    for (let i = 0; i < Math.min(count, offsets.length); i++) {
      const o = offsets[i];
      const e = eng.spawnEnemyAt(o.kind, eng.playerX + o.dx, eng.playerY + o.dy, false);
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
      spawnTrainingDummies(labEngine, 4);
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
    spawnTrainingDummies(labEngine, 4);
    updateHudLabel();
  }

  function triggerHeroUltNow(): void {
    if (!labEngine) return;
    labEngine.dashCooldown = 0;
    labEngine.ultZones.length = 0;
    labEngine.triggerActiveSkill(getMoveInput());
  }

  function spawnSelectedEnemy(atX?: number, atY?: number): void {
    if (!labEngine) return;
    if (state.observeOnly) {
      labEngine.weapons.length = 0;
    } else if (labEngine.weapons.length === 0) {
      applyWeaponSetup();
    }
    const def = ENEMIES[state.enemyKind];
    const ex = atX ?? Math.min(ARENA_W - 80, labEngine.playerX + (def.isBoss ? 250 : 190));
    const ey = atY ?? labEngine.playerY;
    const isElite = !def.isBoss && state.enemyAffix !== 'none';
    const e = labEngine.spawnEnemyAt(state.enemyKind, ex, ey, isElite, {
      allowedAffixes: state.enemyAffix !== 'none' ? [state.enemyAffix] : undefined,
    });
    if (e.aiTimer > 0.7) e.aiTimer = 0.65;
    updateHudLabel();
  }

  function summarizeLoadout(): string {
    if (state.loadout.length === 0) return '空手 (0/6 槽)';
    const counts = new Map<string, number>();
    for (const s of state.loadout) {
      counts.set(s.id, (counts.get(s.id) ?? 0) + 1);
    }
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
    } else {
      const e = ENEMIES[state.enemyKind];
      const aff = state.enemyAffix !== 'none' ? ` [${ELITE_AFFIX_META[state.enemyAffix].label}]` : '';
      infoEl.textContent = `${e.isBoss ? '👑 首领 ' : '妖灵 '}${e.name}${aff} · ${vpTag}`;
    }
  }

  function renderProfileSwitcher(): void {
    const p = getVisualProfile();
    profileBoxEl.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'dev-lab-sec-title';
    head.innerHTML = `<span>🎨 视觉版本混搭器（热切换）</span><span style="color:#fde047;font-family:monospace;">同步主游戏</span>`;
    profileBoxEl.appendChild(head);

    // 1. 武器外观插槽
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
    profileBoxEl.appendChild(rowW);

    // 2. 战斗特效插槽
    const rowV = document.createElement('div');
    rowV.className = 'dev-lab-grid-3';
    (['route_b_2k', 'pixelfx_dev', 'classic_v1'] as VfxPackId[]).forEach((vid) => {
      const b = document.createElement('button');
      b.className = `dev-lab-btn${p.vfxPack === vid ? ' active' : ''}`;
      b.dataset.vpack = vid;
      b.style.padding = '5px 4px';
      b.style.fontSize = '10.8px';
      b.textContent = VFX_PACK_LABELS[vid];
      b.onclick = () => {
        setVisualProfile({ vfxPack: vid });
        renderProfileSwitcher();
        updateHudLabel();
      };
      rowV.appendChild(b);
    });
    profileBoxEl.appendChild(rowV);

    // 3. 常用混搭一键预设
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
      b.style.fontSize = '10.2px';
      b.textContent = c.label;
      b.onclick = () => {
        setVisualProfile({ weaponPack: c.w, vfxPack: c.v });
        renderProfileSwitcher();
        renderPanel();
        updateHudLabel();
      };
      rowPre.appendChild(b);
    }
    profileBoxEl.appendChild(rowPre);
  }

  function renderPanel(): void {
    const prevScrollTop = panelEl.scrollTop;
    panelEl.innerHTML = '';

    if (state.tab === 'weapons') {
      const wDef = WEAPONS[state.selectedWeaponId] ?? WEAPONS.katana;

      // 1. 6 槽自由多武器配装栏（可视化图标 + 吸顶固定 + 点击卸下）
      const secDock = document.createElement('div');
      secDock.className = 'dev-lab-sec dev-lab-sec-sticky';
      secDock.innerHTML = `<div class="dev-lab-sec-title"><span>🎒 多武器实机槽位 (${state.loadout.length}/6)</span><span style="color:#94a3b8;font-weight:600;">点槽位卸下</span></div>`;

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
          const thumb = createThumbCanvas(40, 38, (ctx, w, h) => {
            renderWeaponThumb(ctx, w, h, slot.id, slot.tier);
          });
          cell.appendChild(thumb);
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
          cell.title = '点击下方任意武器即可装备到此槽位';
        }
        dockGrid.appendChild(cell);
      }
      secDock.appendChild(dockGrid);

      // 阶数切换（同步更新所有已装备武器阶数，一键对比 T1~T4 武器逐阶觉醒！）
      const gTier = document.createElement('div');
      gTier.className = 'dev-lab-grid-4';
      ([1, 2, 3, 4] as WeaponTier[]).forEach((t) => {
        const b = document.createElement('button');
        b.className = `dev-lab-btn${state.weaponTier === t ? ' active' : ''}`;
        b.style.padding = '4px 4px';
        b.textContent = `T${t} ${TIER_META[t].label.slice(0, 1)}`;
        b.onclick = () => {
          state.weaponTier = t;
          for (const slot of state.loadout) slot.tier = t;
          applyWeaponSetup();
          renderPanel();
        };
        gTier.appendChild(b);
      });
      secDock.appendChild(gTier);

      // 武器本体动态附魔测试覆写（仅 DEV 沙盒：可测试单积木跨武器混搭或预览神阶+3幻彩）
      const gFxTest = document.createElement('div');
      gFxTest.className = 'dev-lab-grid-4';
      const fxModes: Array<{
        id: 'default' | 'electric_arc' | 'crystal_orbit' | 'overclock';
        label: string;
        atoms?: WeaponFxAtomId[];
        simBonus?: number;
      }> = [
        { id: 'default', label: '✨默认专属' },
        { id: 'electric_arc', label: '⚡测电弧', atoms: ['electric_arc'] },
        { id: 'crystal_orbit', label: '🪐测星轨', atoms: ['crystal_orbit'] },
        { id: 'overclock', label: '🌈神阶+3', simBonus: 3 },
      ];
      for (const fm of fxModes) {
        const b = document.createElement('button');
        b.className = `dev-lab-btn${state.fxTestMode === fm.id ? ' active' : ''}`;
        b.style.padding = '3.5px 3px';
        b.style.fontSize = '10.2px';
        b.textContent = fm.label;
        b.onclick = () => {
          state.fxTestMode = fm.id;
          if (fm.id === 'default') {
            setWeaponFxDebugOverride(null);
          } else {
            setWeaponFxDebugOverride({
              extraAtoms: fm.atoms,
              simulatedBonusTier: fm.simBonus,
            });
          }
          renderPanel();
        };
        gFxTest.appendChild(b);
      }
      secDock.appendChild(gFxTest);

      // 槽位快捷操作
      const gDockAct = document.createElement('div');
      gDockAct.className = 'dev-lab-grid-2';
      const bFill = document.createElement('button');
      bFill.className = 'dev-lab-btn';
      bFill.textContent = `⚔️ 6槽全装「${wDef.name}」`;
      bFill.onclick = () => {
        state.loadout = Array.from({ length: 6 }, () => ({
          id: state.selectedWeaponId,
          tier: state.weaponTier,
        }));
        applyWeaponSetup();
        renderPanel();
      };
      const bClearLoad = document.createElement('button');
      bClearLoad.className = 'dev-lab-btn danger';
      bClearLoad.textContent = '🗑 清空全部槽位';
      bClearLoad.onclick = () => {
        state.loadout = [];
        applyWeaponSetup();
        renderPanel();
      };
      gDockAct.append(bFill, bClearLoad);
      secDock.appendChild(gDockAct);
      panelEl.appendChild(secDock);

      // 2. 12 把武器实绘图标矩阵（左键追加装备，右键卸下一把）
      const countMap = new Map<string, number>();
      for (const s of state.loadout) {
        countMap.set(s.id, (countMap.get(s.id) ?? 0) + 1);
      }

      const sec1 = document.createElement('div');
      sec1.className = 'dev-lab-sec';
      sec1.innerHTML = `<div class="dev-lab-sec-title"><span>12 把武器图鉴（可多选混搭）</span><span style="color:#94a3b8;font-weight:600;">左加 / 右减</span></div>`;
      const g1 = document.createElement('div');
      g1.className = 'dev-lab-grid-2';
      for (const def of Object.values(WEAPONS)) {
        const eqCount = countMap.get(def.id) ?? 0;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `dev-lab-icon-card${def.id === state.selectedWeaponId ? ' active' : ''}${eqCount > 0 ? ' equipped' : ''}`;
        b.title = `左键：追加装备 ${def.name}（${TIER_META[state.weaponTier].label}）\n右键：卸下一把 ${def.name}`;

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'dev-lab-thumb-box';
        thumbWrap.style.width = '40px';
        thumbWrap.style.height = '34px';
        thumbWrap.appendChild(
          createThumbCanvas(40, 34, (ctx, w, h) => {
            renderWeaponThumb(ctx, w, h, def.id, state.weaponTier);
          }),
        );
        b.appendChild(thumbWrap);

        const meta = document.createElement('div');
        meta.className = 'dev-lab-card-meta';
        meta.innerHTML = `<span class="dev-lab-card-name">${def.name}</span><span class="dev-lab-card-sub">${def.style === 'ranged' ? '远程' : def.style === 'thrust' ? '突刺' : '近战'} · ${def.tags.slice(0, 2).join('/')}</span>`;
        b.appendChild(meta);

        if (eqCount > 0) {
          const cntBadge = document.createElement('span');
          cntBadge.className = 'dev-lab-count-badge';
          cntBadge.textContent = `×${eqCount}`;
          b.appendChild(cntBadge);
        }

        b.onclick = () => {
          state.selectedWeaponId = def.id;
          if (state.loadout.length < 6) {
            state.loadout.push({ id: def.id, tier: state.weaponTier });
          } else {
            // 满 6 槽时替换最后一个槽位，保证点任意武器都能立刻在右图看到实机效果
            state.loadout[5] = { id: def.id, tier: state.weaponTier };
          }
          applyWeaponSetup();
          renderPanel();
        };
        b.oncontextmenu = (ev) => {
          ev.preventDefault();
          const idx = state.loadout.map((s) => s.id).lastIndexOf(def.id);
          if (idx >= 0) {
            state.loadout.splice(idx, 1);
            applyWeaponSetup();
            renderPanel();
          }
        };
        g1.appendChild(b);
      }
      sec1.appendChild(g1);

      const info = document.createElement('div');
      info.className = 'dev-lab-info';
      info.innerHTML = `<div style="color:#e2e8f0;font-weight:700;margin-bottom:2px;">当前选中：${wDef.name}</div><div><strong style="color:#c084fc">★ T3 质变：</strong>${wDef.evolutionT3}</div><div><strong style="color:#fbbf24">✦ T4 神阶：</strong>${wDef.evolutionT4}</div>`;
      sec1.appendChild(info);
      panelEl.appendChild(sec1);

      // 3. 元素共鸣与羁绊一键配装（自动同步 6 槽配装栏）
      const sec3 = document.createElement('div');
      sec3.className = 'dev-lab-sec';
      sec3.innerHTML = `<div class="dev-lab-sec-title"><span>⚡ 共鸣 / 羁绊一键实机测试</span></div>`;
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
          state.selectedWeaponId = pr.load[0]?.id ?? 'katana';
          state.weaponTier = pr.load[0]?.tier ?? 4;
          applyWeaponSetup();
          renderPanel();
        };
        gSyn.appendChild(b);
      }
      sec3.appendChild(gSyn);
      panelEl.appendChild(sec3);

      // 4. 木桩控制
      const sec4 = document.createElement('div');
      sec4.className = 'dev-lab-sec';
      sec4.innerHTML = `<div class="dev-lab-sec-title"><span>🎯 靶场木桩控制</span></div>`;
      const lbl = document.createElement('label');
      lbl.className = 'dev-lab-toggle';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = state.invincibleDummies;
      chk.onchange = () => {
        state.invincibleDummies = chk.checked;
        if (labEngine) spawnTrainingDummies(labEngine, 4);
      };
      lbl.append(chk, document.createTextNode('无敌木桩（持续测试连击，取消可看击杀特效）'));
      sec4.appendChild(lbl);

      const gDum = document.createElement('div');
      gDum.className = 'dev-lab-grid-2';
      const bSpawn = document.createElement('button');
      bSpawn.className = 'dev-lab-btn';
      bSpawn.textContent = '🔄 刷新 4 木桩';
      bSpawn.onclick = () => { if (labEngine) spawnTrainingDummies(labEngine, 4); };
      const bClear = document.createElement('button');
      bClear.className = 'dev-lab-btn danger';
      bClear.textContent = '🧹 清空场内实体';
      bClear.onclick = () => { if (labEngine) clearWorldEntities(labEngine); };
      gDum.append(bSpawn, bClear);
      sec4.appendChild(gDum);
      panelEl.appendChild(sec4);
      panelEl.scrollTop = prevScrollTop;
      return;
    }

    if (state.tab === 'heroes') {
      const hero = HEROES[state.heroId];
      // 1. 6 英雄实绘头像选择
      const sec1 = document.createElement('div');
      sec1.className = 'dev-lab-sec';
      sec1.innerHTML = `<div class="dev-lab-sec-title"><span>全 6 名赛博猫猫英雄</span><span>${hero.title}</span></div>`;
      const gH = document.createElement('div');
      gH.className = 'dev-lab-grid-2';
      for (const h of HERO_LIST) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `dev-lab-icon-card${h.id === state.heroId ? ' active' : ''}`;

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'dev-lab-thumb-box';
        thumbWrap.style.width = '40px';
        thumbWrap.style.height = '40px';
        thumbWrap.appendChild(
          createThumbCanvas(40, 40, (ctx, w, hPx) => {
            renderHeroPortrait(ctx, w, hPx, h.id, h.defaultSkinId, 0, 0.62);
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

      // 2. 皮肤切换（带实绘头像缩略图）
      const skins = HERO_SKINS.filter((s) => s.heroId === state.heroId);
      const secSkin = document.createElement('div');
      secSkin.className = 'dev-lab-sec';
      secSkin.innerHTML = `<div class="dev-lab-sec-title"><span>皮肤外观 (${skins.length} 套)</span></div>`;
      const gS = document.createElement('div');
      gS.className = 'dev-lab-grid-2';
      for (const sk of skins) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `dev-lab-icon-card${state.skinId === sk.id ? ' active' : ''}`;

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'dev-lab-thumb-box';
        thumbWrap.style.width = '34px';
        thumbWrap.style.height = '34px';
        thumbWrap.appendChild(
          createThumbCanvas(34, 34, (ctx, w, hPx) => {
            renderHeroPortrait(ctx, w, hPx, state.heroId, sk.id, 0, 0.52);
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

      // 3. 奥义释放控制
      const secUlt = document.createElement('div');
      secUlt.className = 'dev-lab-sec';
      secUlt.innerHTML = `<div class="dev-lab-sec-title"><span>🌟 专属奥义：${hero.skill.name}</span><span>0 CD 实机演练</span></div>`;
      const desc = document.createElement('div');
      desc.className = 'dev-lab-info';
      desc.textContent = hero.skill.description;
      secUlt.appendChild(desc);

      const bCast = document.createElement('button');
      bCast.className = 'dev-lab-btn accent';
      bCast.style.padding = '9px 12px';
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
      lblAuto.append(chkAuto, document.createTextNode('每 2.6 秒自动释放奥义（配合 0.35× 慢放最佳）'));
      secUlt.appendChild(lblAuto);
      panelEl.appendChild(secUlt);
      panelEl.scrollTop = prevScrollTop;
      return;
    }

    // Tab 3: Enemies & Bosses（实绘骨骼妖灵/Boss 图标）
    const allEnemies = Object.values(ENEMIES);
    const mobs = allEnemies.filter((e) => !e.isBoss);
    const bosses = allEnemies.filter((e) => e.isBoss);

    const buildEnemyCard = (def: (typeof allEnemies)[number]): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `dev-lab-icon-card${def.kind === state.enemyKind ? ' active' : ''}`;

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'dev-lab-thumb-box';
      thumbWrap.style.width = '40px';
      thumbWrap.style.height = '34px';
      if (labRenderer) {
        const rendererRef = labRenderer;
        thumbWrap.appendChild(
          createThumbCanvas(40, 34, (ctx, w, hPx) => {
            rendererRef.renderEnemyPortrait(ctx, w, hPx, def.kind, 0);
          }),
        );
      }
      b.appendChild(thumbWrap);

      const meta = document.createElement('div');
      meta.className = 'dev-lab-card-meta';
      meta.innerHTML = `<span class="dev-lab-card-name">${def.name}</span><span class="dev-lab-card-sub">${def.isBoss ? '👑 首领 Boss' : `HP ${def.baseHp}`}</span>`;
      b.appendChild(meta);

      b.onclick = () => {
        state.enemyKind = def.kind;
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
    secBoss.innerHTML = `<div class="dev-lab-sec-title"><span>👑 关底首领 Boss (${bosses.length})</span><span>点击即召唤</span></div>`;
    const gBoss = document.createElement('div');
    gBoss.className = 'dev-lab-grid-2';
    for (const bDef of bosses) gBoss.appendChild(buildEnemyCard(bDef));
    secBoss.appendChild(gBoss);
    panelEl.appendChild(secBoss);

    const secMob = document.createElement('div');
    secMob.className = 'dev-lab-sec';
    secMob.innerHTML = `<div class="dev-lab-sec-title"><span>👹 常规 / 特殊妖灵 (${mobs.length})</span><span>看预警与弹幕</span></div>`;
    const gMob = document.createElement('div');
    gMob.className = 'dev-lab-grid-2';
    for (const mDef of mobs) gMob.appendChild(buildEnemyCard(mDef));
    secMob.appendChild(gMob);
    panelEl.appendChild(secMob);

    // 精英词缀 + 观察模式控制
    const secAff = document.createElement('div');
    secAff.className = 'dev-lab-sec';
    secAff.innerHTML = `<div class="dev-lab-sec-title"><span>✨ 精英词缀（普通妖灵可用）</span></div>`;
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
    secAff.appendChild(gAff);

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
    lblObs.append(chkObs, document.createTextNode('🛡️ 卸下主角武器（主角无敌，纯观摩敌方出招）'));
    secAff.appendChild(lblObs);

    const gAct = document.createElement('div');
    gAct.className = 'dev-lab-grid-2';
    const bAdd = document.createElement('button');
    bAdd.className = 'dev-lab-btn accent';
    bAdd.textContent = '⚡ 额外召唤一只';
    bAdd.onclick = () => spawnSelectedEnemy();
    const bWipe = document.createElement('button');
    bWipe.className = 'dev-lab-btn danger';
    bWipe.textContent = '🧹 清空敌方/弹幕';
    bWipe.onclick = () => { if (labEngine) clearWorldEntities(labEngine); };
    gAct.append(bAdd, bWipe);
    secAff.appendChild(gAct);
    panelEl.appendChild(secAff);
    panelEl.scrollTop = prevScrollTop;
  }

  function stepLabOnce(dt: number): { stepMs: number; renderMs: number } {
    if (!labEngine || !labRenderer) return { stepMs: 0, renderMs: 0 };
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
    countsEl.textContent = `敌 ${labEngine.enemies.length} · 弹 ${labEngine.projectiles.length} · 粒 ${labEngine.particles.length} · 刀光 ${labEngine.slashBursts.length + labEngine.shockwaves.length}`;
    return { stepMs: t1 - t0, renderMs: t2 - t1 };
  }

  function loop(now: number): void {
    if (!isOpen) return;

    // 精准相位帧率控制器（与主游戏 main.ts 完全同源：支持 60 / 90 / 120 帧平滑锁帧，或 0=不限跑满 165Hz）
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
    // 退出特效库时自动清除 DEV 附魔覆写，绝不污染主游戏体验
    state.fxTestMode = 'default';
    setWeaponFxDebugOverride(null);
    overlay.classList.add('hidden');
    hooks.onClose?.();
  }

  // 事件绑定
  fab.addEventListener('click', openLab);
  overlay.querySelector('#dev-lab-close')!.addEventListener('click', closeLab);
  window.addEventListener('resize', () => {
    if (isOpen) syncCanvasSize();
  });

  // 顶部时间倍率与章节切换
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

  // 画质与帧率上限控制（独立压测 165Hz 不限 vs 120/90/60 锁帧，以及 省电 1× / 高清 2.1M / 原生 2K）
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

  // 3 大 Tab 切换
  overlay.querySelectorAll<HTMLButtonElement>('.dev-lab-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = (btn.dataset.tab as LabTab) || 'weapons';
      state.tab = tab;
      overlay.querySelectorAll<HTMLButtonElement>('.dev-lab-tab').forEach((b) => b.classList.toggle('active', b === btn));
      if (labEngine) {
        if (tab === 'weapons') {
          clearWorldEntities(labEngine);
          applyWeaponSetup();
          spawnTrainingDummies(labEngine, 4);
        } else if (tab === 'heroes') {
          applyHeroSetup();
        } else {
          clearWorldEntities(labEngine);
          spawnSelectedEnemy();
        }
      }
      renderPanel();
      updateHudLabel();
    });
  });

  // 点击画布定点放木桩 / 召唤敌方
  canvas.addEventListener('click', (ev) => {
    if (!labEngine || !labRenderer) return;
    const rect = canvas.getBoundingClientRect();
    const wx = labRenderer.camX + ((ev.clientX - rect.left) / rect.width) * labRenderer.viewW;
    const wy = labRenderer.camY + ((ev.clientY - rect.top) / rect.height) * labRenderer.viewH;
    const clampedX = Math.max(48, Math.min(ARENA_W - 48, wx));
    const clampedY = Math.max(48, Math.min(ARENA_H - 48, wy));
    if (state.tab === 'enemies') {
      spawnSelectedEnemy(clampedX, clampedY);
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

  // 快捷键（F9 随时开关，沙盒打开时 ESC 退出、Space 0CD 释放奥义、WASD 自由移动）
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
    if (e.code === 'Space') {
      e.preventDefault();
      triggerHeroUltNow();
      return;
    }
    keys.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });
}
