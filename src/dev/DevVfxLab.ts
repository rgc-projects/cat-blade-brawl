/**
 * 🧪 《猫刃突围》开发专属实机特效图书馆（Dev VFX & Combat Gym）
 *
 * 工程隔离机制（业界标准 Vite 编译期 Tree-Shaking）：
 * - 本文件仅在 `src/main.ts` 的 `if (import.meta.env.DEV) { import('./dev/DevVfxLab')... }` 分支中动态加载。
 * - `vite build` 生产打包时 `import.meta.env.DEV` 被静态替换为 `false`，Rollup 死代码消除会把本模块及全部 CSS/文案彻底剥离（正式包 0 字节、无任何隐藏入口）。
 * - 内部直接驱动真实 `GameEngine (sandboxMode = true)` + `RigRenderer`，100% 复现局内全部武器阶变、元素共鸣、6 英雄奥义与 16 种妖灵/Boss 攻击模组。
 */

import { ELITE_AFFIX_LIST, ELITE_AFFIX_META, ENEMIES, TIER_META, WEAPONS } from '@core/catalog';
import { ARENA_H, ARENA_W, GameEngine, InputState } from '@core/GameEngine';
import { HEROES, HERO_LIST, HERO_SKINS, resolveHeroSkin } from '@core/heroes';
import { ChapterId, EliteAffix, EnemyKind, HeroId, WeaponTier } from '@core/types';
import { RigRenderer } from '@render/RigRenderer';
import { getVisualProfile, setVisualProfile, VfxPackId, WeaponPackId } from '@render/visualProfile';
import { registerDevPixelfxPack } from './packs/pixelfxVfxPack';

export interface DevVfxLabHooks {
  onOpen?: () => void;
  onClose?: () => void;
}

type LabTab = 'weapons' | 'heroes' | 'enemies';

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
  height: 48px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 0 14px;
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
  gap: 6px;
  flex-wrap: wrap;
}
.dev-lab-btn {
  padding: 5px 10px;
  border-radius: 7px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(30, 41, 59, 0.82);
  color: #cbd5e1;
  font: 600 11.5px/1.1 system-ui, "PingFang SC", sans-serif;
  cursor: pointer;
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
  width: 326px;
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
  padding: 8px;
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
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dev-lab-sec {
  background: rgba(15, 23, 42, 0.85);
  border: 1px solid rgba(148, 163, 184, 0.15);
  border-radius: 10px;
  padding: 9px;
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
}
.dev-lab-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 5px;
}
.dev-lab-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
}
.dev-lab-grid-4 {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 5px;
}
.dev-lab-item-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 7px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(30, 41, 59, 0.6);
  color: #cbd5e1;
  font: 600 11.5px/1.2 system-ui, "PingFang SC", sans-serif;
  cursor: pointer;
  text-align: left;
  transition: all 0.12s ease;
}
.dev-lab-item-btn:hover {
  border-color: rgba(148, 163, 184, 0.55);
  color: #ffffff;
}
.dev-lab-item-btn.active {
  background: rgba(14, 165, 233, 0.24);
  border-color: #38bdf8;
  color: #ffffff;
}
.dev-lab-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex-shrink: 0;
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
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  pointer-events: none;
}
.dev-lab-stat {
  padding: 4px 9px;
  border-radius: 7px;
  background: rgba(2, 6, 23, 0.78);
  border: 1px solid rgba(56, 189, 248, 0.3);
  color: #bae6fd;
  font: 700 11px/1.2 monospace;
}
.dev-lab-hint {
  position: absolute;
  bottom: 10px;
  right: 12px;
  padding: 5px 10px;
  border-radius: 8px;
  background: rgba(2, 6, 23, 0.76);
  border: 1px solid rgba(148, 163, 184, 0.25);
  color: #cbd5e1;
  font-size: 11px;
  pointer-events: none;
}
`;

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
        <span style="width:1px;height:18px;background:rgba(148,163,184,0.25);margin:0 2px;"></span>
        <button class="dev-lab-btn active" data-ch="bamboo">夜竹</button>
        <button class="dev-lab-btn" data-ch="shrine">绯社</button>
        <button class="dev-lab-btn" data-ch="void">虚空</button>
        <span style="width:1px;height:18px;background:rgba(148,163,184,0.25);margin:0 2px;"></span>
        <button class="dev-lab-btn danger" id="dev-lab-close">✕ 退出 (ESC)</button>
      </div>
    </div>
    <div class="dev-lab-body">
      <aside class="dev-lab-sidebar">
        <div class="dev-lab-sec" style="margin:8px 8px 0;padding:8px;border-color:rgba(56,189,248,0.32);background:rgba(14,165,233,0.08);" id="dev-lab-profile-box"></div>
        <div class="dev-lab-tabs">
          <button class="dev-lab-tab active" data-tab="weapons">🗡️ 武器/阶变</button>
          <button class="dev-lab-tab" data-tab="heroes">🌟 英雄/奥义</button>
          <button class="dev-lab-tab" data-tab="enemies">👹 妖灵/Boss</button>
        </div>
        <div class="dev-lab-panel" id="dev-lab-panel"></div>
      </aside>
      <main class="dev-lab-stage">
        <canvas class="dev-lab-canvas" id="dev-lab-canvas"></canvas>
        <div class="dev-lab-hud">
          <div class="dev-lab-stat" id="dev-lab-fps">60 FPS</div>
          <div class="dev-lab-stat" id="dev-lab-counts">敌 0 · 弹 0 · 粒 0 · 刀光 0</div>
          <div class="dev-lab-stat" id="dev-lab-active-info">星钢太刀 · 四阶神阶</div>
        </div>
        <div class="dev-lab-hint">WASD 移动 · 空格 0CD 放奥义 · 点击画布定点刷怪/移木桩</div>
      </main>
    </div>
  `;
  document.body.appendChild(overlay);

  const canvas = overlay.querySelector<HTMLCanvasElement>('#dev-lab-canvas')!;
  const profileBoxEl = overlay.querySelector<HTMLDivElement>('#dev-lab-profile-box')!;
  const panelEl = overlay.querySelector<HTMLDivElement>('#dev-lab-panel')!;
  const fpsEl = overlay.querySelector<HTMLDivElement>('#dev-lab-fps')!;
  const countsEl = overlay.querySelector<HTMLDivElement>('#dev-lab-counts')!;
  const infoEl = overlay.querySelector<HTMLDivElement>('#dev-lab-active-info')!;

  const WEAPON_PACK_LABELS: Record<WeaponPackId, string> = {
    route_b_hd: '路线B 高清PNG',
    classic_v1: '初版矢量 V1',
  };
  const VFX_PACK_LABELS: Record<VfxPackId, string> = {
    route_b_2k: '路线B 2K硬边',
    pixelfx_dev: 'pixelfx 像素',
    classic_v1: '初版经典 V1',
  };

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
      { label: '🧱全初版', w: 'classic_v1', v: 'classic_v1' },
      { label: '👾高清+像素', w: 'route_b_hd', v: 'pixelfx_dev' },
      { label: '🔀旧武+新效', w: 'classic_v1', v: 'route_b_2k' },
    ];
    for (const c of combos) {
      const b = document.createElement('button');
      b.className = 'dev-lab-btn';
      b.style.padding = '4px 4px';
      b.style.fontSize = '10.5px';
      b.textContent = c.label;
      b.onclick = () => {
        setVisualProfile({ weaponPack: c.w, vfxPack: c.v });
        renderProfileSwitcher();
        updateHudLabel();
      };
      rowPre.appendChild(b);
    }
    profileBoxEl.appendChild(rowPre);
  }

  // 4. 隔离实例：真实 GameEngine + 真实 RigRenderer（绝不污染正式存档/局内状态）
  let labEngine: GameEngine | null = null;
  let labRenderer: RigRenderer | null = null;
  let isOpen = false;
  let rafId = 0;
  let lastTs = 0;
  let fpsAccum = 0;
  let fpsFrames = 0;

  // 状态配置
  const state = {
    tab: 'weapons' as LabTab,
    chapterId: 'bamboo' as ChapterId,
    timeScale: 1,
    paused: false,
    // Tab 1: Weapons
    weaponId: 'katana',
    weaponTier: 4 as WeaponTier,
    weaponCount: 2,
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
      { dx: 115, dy: -22, kind: 'samurai' as EnemyKind },
      { dx: 175, dy: 42, kind: 'golem' as EnemyKind },
      { dx: 145, dy: -82, kind: 'parasol' as EnemyKind },
      { dx: -125, dy: 20, kind: 'slime' as EnemyKind },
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

  function equipWeaponLoadout(eng: GameEngine, pairs: Array<{ id: string; tier: WeaponTier }>): void {
    eng.weapons.length = 0;
    for (const p of pairs.slice(0, 6)) {
      eng.addOrMergeWeapon(p.id, p.tier, false);
    }
  }

  function applyWeaponSetup(): void {
    if (!labEngine) return;
    labEngine.chapterId = state.chapterId;
    const list: Array<{ id: string; tier: WeaponTier }> = [];
    for (let i = 0; i < state.weaponCount; i++) {
      list.push({ id: state.weaponId, tier: state.weaponTier });
    }
    equipWeaponLoadout(labEngine, list);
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
    // 加快首轮出招演示，不用苦等冷却
    if (e.aiTimer > 0.7) e.aiTimer = 0.65;
    updateHudLabel();
  }

  function updateHudLabel(): void {
    const vp = getVisualProfile();
    const vpTag = `[${WEAPON_PACK_LABELS[vp.weaponPack]} × ${VFX_PACK_LABELS[vp.vfxPack]}]`;
    if (state.tab === 'weapons') {
      const w = WEAPONS[state.weaponId];
      infoEl.textContent = `${w.name} ×${state.weaponCount} · ${TIER_META[state.weaponTier].label} · ${vpTag}`;
    } else if (state.tab === 'heroes') {
      const h = HEROES[state.heroId];
      infoEl.textContent = `${h.name} · 奥义「${h.skill.name}」 · ${vpTag}`;
    } else {
      const e = ENEMIES[state.enemyKind];
      const aff = state.enemyAffix !== 'none' ? ` [${ELITE_AFFIX_META[state.enemyAffix].label}]` : '';
      infoEl.textContent = `${e.isBoss ? '👑 首领 ' : '妖灵 '}${e.name}${aff} · ${vpTag}`;
    }
  }

  function renderPanel(): void {
    panelEl.innerHTML = '';

    if (state.tab === 'weapons') {
      const wDef = WEAPONS[state.weaponId];
      // 1. 武器列表
      const sec1 = document.createElement('div');
      sec1.className = 'dev-lab-sec';
      sec1.innerHTML = `<div class="dev-lab-sec-title"><span>12 把武器实机预览</span><span>${wDef.style === 'ranged' ? '远程' : '近战'}</span></div>`;
      const g1 = document.createElement('div');
      g1.className = 'dev-lab-grid-2';
      for (const def of Object.values(WEAPONS)) {
        const b = document.createElement('button');
        b.className = `dev-lab-item-btn${def.id === state.weaponId ? ' active' : ''}`;
        b.innerHTML = `<span class="dev-lab-dot" style="background:${def.color}"></span><span>${def.name}</span>`;
        b.onclick = () => {
          state.weaponId = def.id;
          applyWeaponSetup();
          renderPanel();
        };
        g1.appendChild(b);
      }
      sec1.appendChild(g1);
      panelEl.appendChild(sec1);

      // 2. 阶数与数量
      const sec2 = document.createElement('div');
      sec2.className = 'dev-lab-sec';
      sec2.innerHTML = `<div class="dev-lab-sec-title"><span>武器阶数 (直看 T3/T4 质变)</span><span>${TIER_META[state.weaponTier].label}</span></div>`;
      const gTier = document.createElement('div');
      gTier.className = 'dev-lab-grid-4';
      ([1, 2, 3, 4] as WeaponTier[]).forEach((t) => {
        const b = document.createElement('button');
        b.className = `dev-lab-btn${state.weaponTier === t ? ' active' : ''}`;
        b.textContent = `T${t} ${TIER_META[t].label.slice(0, 1)}`;
        b.onclick = () => {
          state.weaponTier = t;
          applyWeaponSetup();
          renderPanel();
        };
        gTier.appendChild(b);
      });
      sec2.appendChild(gTier);

      const gCnt = document.createElement('div');
      gCnt.className = 'dev-lab-grid-3';
      [1, 3, 6].forEach((cnt) => {
        const b = document.createElement('button');
        b.className = `dev-lab-btn${state.weaponCount === cnt ? ' active' : ''}`;
        b.textContent = cnt === 6 ? '6 把满槽' : `${cnt} 把装备`;
        b.onclick = () => {
          state.weaponCount = cnt;
          applyWeaponSetup();
          renderPanel();
        };
        gCnt.appendChild(b);
      });
      sec2.appendChild(gCnt);

      const info = document.createElement('div');
      info.className = 'dev-lab-info';
      info.innerHTML = `<div><strong style="color:#c084fc">★ T3 质变：</strong>${wDef.evolutionT3}</div><div><strong style="color:#fbbf24">✦ T4 神阶：</strong>${wDef.evolutionT4}</div>`;
      sec2.appendChild(info);
      panelEl.appendChild(sec2);

      // 3. 元素共鸣与羁绊一键配装
      const sec3 = document.createElement('div');
      sec3.className = 'dev-lab-sec';
      sec3.innerHTML = `<div class="dev-lab-sec-title"><span>⚡ 共鸣 / 羁绊一键实机测试</span></div>`;
      const gSyn = document.createElement('div');
      gSyn.className = 'dev-lab-grid-2';
      const presets: Array<{ label: string; load: Array<{ id: string; tier: WeaponTier }> }> = [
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
          if (!labEngine) return;
          equipWeaponLoadout(labEngine, pr.load);
          if (labEngine.enemies.length === 0) spawnTrainingDummies(labEngine, 4);
          infoEl.textContent = `预设配装 · ${pr.label}`;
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
      return;
    }

    if (state.tab === 'heroes') {
      const hero = HEROES[state.heroId];
      // 1. 6 英雄选择
      const sec1 = document.createElement('div');
      sec1.className = 'dev-lab-sec';
      sec1.innerHTML = `<div class="dev-lab-sec-title"><span>全 6 名赛博猫猫英雄</span><span>${hero.title}</span></div>`;
      const gH = document.createElement('div');
      gH.className = 'dev-lab-grid-2';
      for (const h of HERO_LIST) {
        const b = document.createElement('button');
        const hColor = resolveHeroSkin(h.id, h.defaultSkinId).palette.cape;
        b.className = `dev-lab-item-btn${h.id === state.heroId ? ' active' : ''}`;
        b.innerHTML = `<span class="dev-lab-dot" style="background:${hColor}"></span><span>${h.name}</span>`;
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

      // 2. 皮肤切换
      const skins = HERO_SKINS.filter((s) => s.heroId === state.heroId);
      const secSkin = document.createElement('div');
      secSkin.className = 'dev-lab-sec';
      secSkin.innerHTML = `<div class="dev-lab-sec-title"><span>皮肤外观 (${skins.length} 套)</span></div>`;
      const gS = document.createElement('div');
      gS.className = 'dev-lab-grid-2';
      for (const sk of skins) {
        const b = document.createElement('button');
        b.className = `dev-lab-btn${state.skinId === sk.id ? ' active' : ''}`;
        b.textContent = sk.name;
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
      return;
    }

    // Tab 3: Enemies & Bosses
    const allEnemies = Object.values(ENEMIES);
    const mobs = allEnemies.filter((e) => !e.isBoss);
    const bosses = allEnemies.filter((e) => e.isBoss);

    const secBoss = document.createElement('div');
    secBoss.className = 'dev-lab-sec';
    secBoss.innerHTML = `<div class="dev-lab-sec-title"><span>👑 关底首领 Boss (${bosses.length})</span><span>点击即召唤</span></div>`;
    const gBoss = document.createElement('div');
    gBoss.className = 'dev-lab-grid-2';
    for (const bDef of bosses) {
      const b = document.createElement('button');
      b.className = `dev-lab-item-btn${bDef.kind === state.enemyKind ? ' active' : ''}`;
      b.innerHTML = `<span class="dev-lab-dot" style="background:${bDef.color}"></span><span>${bDef.name}</span>`;
      b.onclick = () => {
        state.enemyKind = bDef.kind;
        if (labEngine) {
          clearWorldEntities(labEngine);
          spawnSelectedEnemy();
        }
        renderPanel();
      };
      gBoss.appendChild(b);
    }
    secBoss.appendChild(gBoss);
    panelEl.appendChild(secBoss);

    const secMob = document.createElement('div');
    secMob.className = 'dev-lab-sec';
    secMob.innerHTML = `<div class="dev-lab-sec-title"><span>👹 常规 / 特殊妖灵 (${mobs.length})</span><span>看预警与弹幕</span></div>`;
    const gMob = document.createElement('div');
    gMob.className = 'dev-lab-grid-2';
    for (const mDef of mobs) {
      const b = document.createElement('button');
      b.className = `dev-lab-item-btn${mDef.kind === state.enemyKind ? ' active' : ''}`;
      b.innerHTML = `<span class="dev-lab-dot" style="background:${mDef.color}"></span><span>${mDef.name}</span>`;
      b.onclick = () => {
        state.enemyKind = mDef.kind;
        if (labEngine) {
          clearWorldEntities(labEngine);
          spawnSelectedEnemy();
        }
        renderPanel();
      };
      gMob.appendChild(b);
    }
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
  }

  function stepLabOnce(dt: number): void {
    if (!labEngine || !labRenderer) return;
    // 无敌木桩维持满血静止，方便长时间检验高频武器特效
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
    labEngine.step(dt, getMoveInput());
    labRenderer.render(labEngine, dt);
    countsEl.textContent = `敌 ${labEngine.enemies.length} · 弹 ${labEngine.projectiles.length} · 粒 ${labEngine.particles.length} · 刀光 ${labEngine.slashBursts.length + labEngine.shockwaves.length}`;
  }

  function loop(ts: number): void {
    if (!isOpen) return;
    const rawDt = lastTs > 0 ? Math.min(0.05, (ts - lastTs) / 1000) : 1 / 60;
    lastTs = ts;
    fpsAccum += rawDt;
    fpsFrames += 1;
    if (fpsAccum >= 0.4) {
      fpsEl.textContent = `${Math.round(fpsFrames / fpsAccum)} FPS · ${state.paused ? 'PAUSED' : `${state.timeScale}×`}`;
      fpsAccum = 0;
      fpsFrames = 0;
    }
    if (!state.paused) {
      stepLabOnce(rawDt * state.timeScale);
    } else if (labEngine && labRenderer) {
      labRenderer.render(labEngine, 0);
    }
    rafId = requestAnimationFrame(loop);
  }

  function syncCanvasSize(): void {
    if (!labRenderer) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      labRenderer.syncViewport(rect.width, rect.height, false);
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
    syncCanvasSize();
    renderProfileSwitcher();
    renderPanel();
    updateHudLabel();
    lastTs = 0;
    rafId = requestAnimationFrame(loop);
  }

  function closeLab(): void {
    if (!isOpen) return;
    isOpen = false;
    cancelAnimationFrame(rafId);
    keys.clear();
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
