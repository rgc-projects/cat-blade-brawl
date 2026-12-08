/**
 * 🧪 《猫刃突围》开发专属实机特效图书馆（Dev VFX & Combat Gym）
 *
 * 工程隔离机制（Vite 编译期 Tree-Shaking）：
 * - 本文件仅在 `src/main.ts` 的 `if (import.meta.env.DEV) { import('./dev/DevVfxLab')... }` 中动态加载。
 * - `vite build` 正式打包时由 Rollup 死代码消除 100% 剥离（正式包 0 字节、无任何隐藏入口）。
 * - 左侧采用现代游戏引擎 Inspector 规范（Unity / Unreal / Figma）：
 *   折叠式视觉版本抽屉、清爽 3 列图标优先武器矩阵、统一 5 阶神兵进度条、可自定义 1~40 只木桩/怪物数量与可折叠辅助工具栏。
 */

import {
  ELITE_AFFIX_LIST,
  ELITE_AFFIX_META,
  ENEMIES,
  LAB_BOSS_KINDS,
  LAB_ELITE_AFFIX_LIST,
  LAB_SPECIAL_KINDS,
  TIER_META,
  WEAPONS,
} from '@core/catalog';
import { DUO_BOSS_PAIRS } from '@core/chapters';
import {
  ARENA_H,
  ARENA_MAX_H,
  ARENA_MAX_W,
  ARENA_MIN_H,
  ARENA_MIN_W,
  ARENA_W,
  GameEngine,
  HitMaterialKind,
  InputState,
  SoundEvent,
} from '@core/GameEngine';
import { HEROES, HERO_LIST, HERO_SKINS } from '@core/heroes';
import { ChapterId, EliteAffix, EnemyKind, HeroId, WeaponTier } from '@core/types';
import { renderHeroPortrait, renderWeaponThumb, RigRenderer } from '@render/RigRenderer';
import {
  BgmMode,
  BgmTheme,
  DEFAULT_LASER_STYLE,
  getMeasuredTrackBgmGain,
  LASER_PREVIEW_SECONDS,
  SoundEngine,
} from '@render/SoundEngine';
import { getSkillIconSvg } from '@render/UiIcons';
import { getVisualProfile, setVisualProfile, VfxPackId, WeaponPackId } from '@render/visualProfile';
import { setWeaponFxDebugOverride, WeaponFxAtomId } from '@render/weaponFx';
import { BALANCE_LAB_STYLE, createDevBalanceLab } from './DevBalanceLab';
import {
  ARC_ZAP_CLIP_MODES,
  AuditionBaseVersionId,
  AuditionTargetKey,
  CC0_LASER_CANDIDATES,
  DevAudioComparator,
  LAB_AUDIO_VERSIONS,
  LAB_BASE_VERSIONS,
  LASER_BEAM_STYLES,
  LabAudioVersionId,
  VERSION_META_BY_ID,
  VERSION_SHORT_TAG,
} from './DevAudioProfiles';
import { registerDevPixelfxPack } from './packs/pixelfxVfxPack';

export interface DevVfxLabHooks {
  sound?: SoundEngine;
  onOpen?: () => void;
  onClose?: () => void;
  /** V1.47 同步实验室地图尺寸到主游戏对局（便于实机对比 1800/2200/2400/2800 手感） */
  onArenaSizeChange?: (width: number, height: number) => void;
}

type SceneTab = 'weapons' | 'heroes' | 'enemies' | 'balance';
type LabTab = SceneTab | 'audio';

interface LoadoutSlot {
  id: string;
  tier: WeaponTier;
}

type AudioCategoryId = 'weapon' | 'hero' | 'impact' | 'enemy' | 'player';

interface SoundboardItem {
  ev: SoundEvent;
  label: string;
  cat: AudioCategoryId;
}

interface SoundboardGroup {
  id: AudioCategoryId;
  title: string;
  accent: string;
  items: SoundboardItem[];
}

const SOUNDBOARD_GROUPS: SoundboardGroup[] = [
  {
    id: 'weapon',
    title: '🗡️ 12 类武器开火 (13)',
    accent: '#38bdf8',
    items: [
      { ev: 'slash', label: '星钢太刀 · 斩击', cat: 'weapon' },
      { ev: 'slash_heavy', label: '绯月镰刀 · 重扫', cat: 'weapon' },
      { ev: 'dagger', label: '疾风双刃 · 快切', cat: 'weapon' },
      { ev: 'thrust', label: '雷霆长枪 · 突刺', cat: 'weapon' },
      { ev: 'arc_zap', label: '磁暴电弧圈 · 电弧', cat: 'weapon' },
      { ev: 'shoot', label: '脉冲冲锋枪 · 连射', cat: 'weapon' },
      { ev: 'crossbow', label: '连发十字弩 · 箭矢', cat: 'weapon' },
      { ev: 'shotgun', label: '散射雷铳 · 轰鸣', cat: 'weapon' },
      { ev: 'bomb_launch', label: '雷鸣手雷 · 抛射', cat: 'weapon' },
      { ev: 'bomb_explode', label: '雷鸣手雷 · 引爆', cat: 'weapon' },
      { ev: 'laser', label: '聚能激光柱 · 光束', cat: 'weapon' },
      { ev: 'magic_cast', label: '紫晶法杖 · 施法', cat: 'weapon' },
      { ev: 'chakram', label: '星环飞刃 · 飞轮', cat: 'weapon' },
    ],
  },
  {
    id: 'impact',
    title: '💥 打击 / 击杀 / 元素共鸣 (7)',
    accent: '#fbbf24',
    items: [
      { ev: 'hit', label: '命中微触', cat: 'impact' },
      { ev: 'crit', label: '暴击破甲', cat: 'impact' },
      { ev: 'kill', label: '妖灵消散', cat: 'impact' },
      { ev: 'elite_kill', label: '精英斩首', cat: 'impact' },
      { ev: 'res_plasma', label: '⚡ 电浆爆共鸣', cat: 'hero' },
      { ev: 'res_shatter', label: '🔥 冰火淬裂', cat: 'hero' },
      { ev: 'res_maglock', label: '❄️ 电磁磁锁', cat: 'hero' },
    ],
  },
  {
    id: 'enemy',
    title: '👹 怪物预警 & 四大首领 (9)',
    accent: '#fb7185',
    items: [
      { ev: 'enemy_charge', label: '🐺 怪物冲锋蓄力', cat: 'enemy' },
      { ev: 'enemy_cast', label: '🔮 妖灵远程施法', cat: 'enemy' },
      { ev: 'enemy_explode', label: '🏮 灯笼鬼自爆', cat: 'enemy' },
      { ev: 'boss_atk', label: '⚔️ 首领专属攻击', cat: 'enemy' },
      { ev: 'boss_telegraph', label: '🌟 首领奥义蓄势', cat: 'enemy' },
      { ev: 'boss_phase', label: '🔥 首领转阶狂暴', cat: 'enemy' },
      { ev: 'boss_death', label: '💥 首领阵亡重创', cat: 'impact' },
      { ev: 'boss_burst', label: '🧨 核心裂解连爆', cat: 'impact' },
      { ev: 'boss_supernova', label: '🌌 超新星终结', cat: 'impact' },
    ],
  },
  {
    id: 'player',
    title: '🛡️ 角色生存 / 技能 / 交互 (13)',
    accent: '#34d399',
    items: [
      { ev: 'ult', label: '⚡ 英雄主动奥义', cat: 'hero' },
      { ev: 'dash', label: '💨 疾步冲刺', cat: 'player' },
      { ev: 'hurt', label: '💔 主角受击掉血', cat: 'player' },
      { ev: 'low_hp', label: '❤️‍🩹 濒死低血警报', cat: 'player' },
      { ev: 'shield_block', label: '🛡️ 相位护盾弹反', cat: 'player' },
      { ev: 'player_dodge', label: '✨ 轻巧闪避成功', cat: 'player' },
      { ev: 'heal', label: '💚 生命回复', cat: 'player' },
      { ev: 'crate_break', label: '📦 补给箱碎裂', cat: 'player' },
      { ev: 'altar_pact', label: '🕯️ 血色祭坛契约', cat: 'player' },
      { ev: 'gold', label: '🪙 金币连拾', cat: 'player' },
      { ev: 'buy', label: '🛒 商店购入', cat: 'player' },
      { ev: 'merge', label: '⚒️ 武器合成', cat: 'player' },
      { ev: 'wave_clear', label: '🏆 波次通关', cat: 'player' },
    ],
  },
];

const ALL_AUDITION_KEYS: readonly AuditionTargetKey[] = [
  ...SOUNDBOARD_GROUPS.flatMap((g) => g.items.map((it) => it.ev)),
  'boss_warning',
  'ui_click',
];

const SOUND_EVENT_META = new Map<SoundEvent, SoundboardItem>(
  SOUNDBOARD_GROUPS.flatMap((g) => g.items.map((it) => [it.ev, it] as const)),
);

const SOUND_CAT_COLOR: Record<AudioCategoryId, string> = {
  weapon: '#38bdf8',
  hero: '#c084fc',
  impact: '#fbbf24',
  enemy: '#fb7185',
  player: '#34d399',
};

const LAB_SKILL_RING_R = 32;
const LAB_SKILL_RING_C = 2 * Math.PI * LAB_SKILL_RING_R;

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
  width: 366px;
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

/* 现代底线分段 Tab（Figma / Unity 风格 · 5 分区） */
.dev-lab-tabs {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  flex-shrink: 0;
  background: #0d1424;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
}
.dev-lab-tab {
  position: relative;
  padding: 9px 2px;
  border: none;
  background: transparent;
  color: #94a3b8;
  font: 700 11.2px/1 system-ui, "PingFang SC", sans-serif;
  cursor: pointer;
  white-space: nowrap;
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
.dev-lab-arenabar {
  position: absolute;
  bottom: 48px;
  left: 12px;
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  padding: 5px 8px;
  border-radius: 9px;
  background: rgba(2, 6, 23, 0.84);
  border: 1px solid rgba(52, 211, 153, 0.34);
  backdrop-filter: blur(6px);
  z-index: 6;
}
.dev-lab-arenabar .dev-lab-btn {
  padding: 3.5px 7px;
  font-size: 10.8px;
}
.dev-lab-arena-readout {
  font: 700 10.8px/1.2 monospace;
  color: #6ee7b7;
  padding: 2px 6px;
  border-radius: 5px;
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(52, 211, 153, 0.28);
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

/* 顶部实时音效状态脉冲徽章 */
.dev-lab-stat.audio-ticker {
  border-color: rgba(52, 211, 153, 0.36);
  color: #a7f3d0;
  max-width: 205px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dev-lab-stat.audio-ticker.muted {
  border-color: rgba(244, 63, 94, 0.42);
  color: #fda4af;
}

/* 专业音频对比台（Wwise Soundcaster / Metric AB 紧凑零滚动工作流） */
.dev-lab-aud-deck {
  position: sticky;
  top: 0;
  z-index: 6;
  background: rgba(7, 12, 26, 0.98);
  border: 1px solid rgba(56, 189, 248, 0.34);
  border-radius: 10px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  box-shadow: 0 8px 22px rgba(2, 6, 23, 0.72);
}
.dev-lab-aud-toprow {
  display: flex;
  align-items: center;
  gap: 5px;
}
.dev-lab-aud-verbar {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
}
.dev-lab-aud-vpill {
  --ver-col: #38bdf8;
  flex: 1 1 52px;
  padding: 4px 4px;
  border-radius: 6px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(15, 23, 42, 0.85);
  color: #cbd5e1;
  font-size: 9.8px;
  font-weight: 700;
  cursor: pointer;
  text-align: center;
  white-space: nowrap;
  transition: all 0.12s ease;
}
.dev-lab-aud-vpill:hover {
  border-color: var(--ver-col);
  color: #fff;
}
.dev-lab-aud-vpill.active {
  border-color: var(--ver-col);
  background: color-mix(in srgb, var(--ver-col) 24%, rgba(15, 23, 42, 0.9));
  color: #f8fafc;
  box-shadow: 0 0 8px color-mix(in srgb, var(--ver-col) 36%, transparent);
}
.dev-lab-aud-abbar {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 6px;
  border-radius: 7px;
  background: rgba(15, 23, 42, 0.78);
  border: 1px solid rgba(148, 163, 184, 0.18);
  font-size: 9.8px;
}
.dev-lab-aud-abbar select {
  flex: 1;
  min-width: 0;
  padding: 2px 4px;
  border-radius: 5px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(2, 6, 23, 0.92);
  color: #e2e8f0;
  font-size: 9.8px;
  font-weight: 700;
  cursor: pointer;
}
.dev-lab-aud-filterbar {
  display: flex;
  align-items: center;
  gap: 4px;
}
.dev-lab-aud-search {
  flex: 1;
  min-width: 0;
  height: 24px;
  padding: 0 7px;
  border-radius: 6px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(2, 6, 23, 0.85);
  color: #f8fafc;
  font-size: 10.5px;
  outline: none;
}
.dev-lab-aud-search:focus {
  border-color: #38bdf8;
}
.dev-lab-aud-srcbadge {
  --ver-col: #22d3ee;
  min-width: 24px;
  height: 22px;
  padding: 0 5px;
  border-radius: 5px;
  border: 1px solid color-mix(in srgb, var(--ver-col) 65%, transparent);
  background: color-mix(in srgb, var(--ver-col) 18%, rgba(15, 23, 42, 0.92));
  color: #f8fafc;
  font-size: 9.8px;
  font-weight: 800;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;
}
.dev-lab-aud-srcbadge.is-muted {
  --ver-col: #fb7185;
  color: #fecdd3;
}
.dev-lab-aud-topselect {
  height: 26px;
  padding: 0 7px;
  border-radius: 6px;
  border: 1px solid rgba(34, 211, 238, 0.55);
  background: rgba(15, 23, 42, 0.92);
  color: #e0f2fe;
  font: 700 11px/1 system-ui, "PingFang SC", sans-serif;
  cursor: pointer;
}
.dev-lab-aud-snap-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
  padding: 4px 6px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.16);
  font-size: 10px;
}
.dev-lab-aud-focus {
  padding: 6px 7px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(251, 191, 36, 0.28);
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.dev-lab-aud-focus-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 10.5px;
}
.dev-lab-aud-cmpbar {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
}
.dev-lab-aud-cmpbar .dev-lab-aud-vpill {
  flex: 1 1 36px;
  padding: 3.5px 2px;
}
.dev-lab-aud-pickbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 9.8px;
  color: #94a3b8;
}
.dev-lab-aud-pickbtns {
  display: flex;
  flex-wrap: wrap;
  gap: 2.5px;
}
.dev-lab-aud-focus-acts {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}
.dev-lab-aud-pill-sm {
  height: 20px;
  padding: 0 5px;
  border-radius: 5px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(15, 23, 42, 0.88);
  color: #cbd5e1;
  font-size: 9.5px;
  font-weight: 800;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.1s ease;
}
.dev-lab-aud-pill-sm:hover {
  border-color: rgba(248, 250, 252, 0.55);
  color: #ffffff;
}
.dev-lab-aud-pill-sm.solo-on {
  border-color: #fbbf24;
  background: rgba(245, 158, 11, 0.3);
  color: #fef08a;
  box-shadow: 0 0 8px rgba(245, 158, 11, 0.45);
}
.dev-lab-aud-pill-sm.mute-on {
  border-color: #fb7185;
  background: rgba(244, 63, 94, 0.28);
  color: #fecdd3;
}
.dev-lab-aud-pill-sm.dsp-open {
  border-color: rgba(56, 189, 248, 0.55);
  color: #7dd3fc;
}
.dev-lab-aud-dsp-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 8px;
  padding-top: 4px;
  border-top: 1px dashed rgba(148, 163, 184, 0.2);
}
.dev-lab-aud-dsp-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.dev-lab-aud-dsp-lbl {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 9.4px;
  color: #94a3b8;
}
.dev-lab-aud-dsp-lbl b {
  font: 800 9.4px/1 ui-monospace, Consolas, monospace;
  color: #e2e8f0;
}
.dev-lab-aud-dsp-lbl b.mod {
  color: #34d399;
}
.dev-lab-aud-dsp-cell input[type='range'] {
  width: 100%;
  height: 12px;
  margin: 0;
  accent-color: #34d399;
  cursor: pointer;
}
.dev-lab-aud-dsp-tag {
  flex-shrink: 0;
  padding: 1px 4px;
  border-radius: 4px;
  font-size: 8.8px;
  font-weight: 800;
  background: rgba(56, 189, 248, 0.18);
  border: 1px solid rgba(56, 189, 248, 0.5);
  color: #7dd3fc;
}
.dev-lab-aud-dsp-tag.solo {
  background: rgba(245, 158, 11, 0.26);
  border-color: #fbbf24;
  color: #fde68a;
}
.dev-lab-aud-dsp-tag.muted {
  background: rgba(244, 63, 94, 0.24);
  border-color: #fb7185;
  color: #fecdd3;
}
.dev-lab-aud-subtabs {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 3px;
}
.dev-lab-aud-vu {
  height: 5px;
  width: 100%;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.9);
  border: 1px solid rgba(148, 163, 184, 0.16);
  overflow: hidden;
}
.dev-lab-aud-vu-fill {
  height: 100%;
  width: 0%;
  border-radius: 999px;
  background: linear-gradient(90deg, #34d399 0%, #38bdf8 55%, #fbbf24 82%, #f43f5e 100%);
  transition: width 0.045s linear;
}
.dev-lab-aud-subtab {
  padding: 5px 2px;
  border-radius: 7px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(15, 23, 42, 0.72);
  color: #94a3b8;
  font-size: 10.2px;
  font-weight: 700;
  cursor: pointer;
}
.dev-lab-aud-subtab.active {
  background: rgba(56, 189, 248, 0.2);
  border-color: rgba(56, 189, 248, 0.65);
  color: #e0f2fe;
}
.dev-lab-aud-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dev-lab-aud-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 5px;
  padding: 5px 7px;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(15, 23, 42, 0.62);
  cursor: pointer;
  transition: border-color 0.12s ease, background 0.12s ease;
}
.dev-lab-aud-row:hover {
  border-color: rgba(56, 189, 248, 0.45);
  background: rgba(15, 23, 42, 0.88);
}
.dev-lab-aud-row.focused {
  border-color: rgba(251, 191, 36, 0.7);
  background: rgba(30, 41, 59, 0.88);
  box-shadow: inset 2px 0 0 #fbbf24;
}
.dev-lab-aud-row.flash {
  border-color: rgba(52, 211, 153, 0.85);
}
.dev-lab-aud-row-info {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.dev-lab-aud-row-name {
  font-size: 11px;
  font-weight: 700;
  color: #f1f5f9;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dev-lab-aud-row-pick {
  flex-shrink: 0;
  padding: 1px 4px;
  border-radius: 4px;
  font-size: 9px;
  font-weight: 800;
  background: rgba(52, 211, 153, 0.2);
  border: 1px solid rgba(52, 211, 153, 0.55);
  color: #6ee7b7;
}
.dev-lab-aud-row-btns {
  display: flex;
  align-items: center;
  gap: 2.5px;
}
.dev-lab-aud-mini {
  min-width: 20px;
  height: 22px;
  padding: 0 3.5px;
  border-radius: 5px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(15, 23, 42, 0.9);
  color: #cbd5e1;
  font-size: 10px;
  font-weight: 800;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.1s ease;
}
.dev-lab-aud-mini:hover {
  transform: translateY(-1px);
  color: #fff;
}
.dev-lab-aud-mini.v-a:hover, .dev-lab-aud-mini.v-a.picked { border-color: #cbd5e1; background: rgba(148, 163, 184, 0.26); color: #fff; }
.dev-lab-aud-mini.v-b:hover, .dev-lab-aud-mini.v-b.picked { border-color: #f59e0b; background: rgba(245, 158, 11, 0.24); color: #fde68a; }
.dev-lab-aud-mini.v-c:hover, .dev-lab-aud-mini.v-c.picked { border-color: #c084fc; background: rgba(192, 132, 252, 0.24); color: #f3e8ff; }
.dev-lab-aud-mini.v-d:hover, .dev-lab-aud-mini.v-d.picked { border-color: #38bdf8; background: rgba(56, 189, 248, 0.24); color: #e0f2fe; }
.dev-lab-aud-mini.v-none {
  color: #94a3b8;
  border-color: rgba(244, 63, 94, 0.24);
}
.dev-lab-aud-mini.v-none:hover {
  border-color: #fb7185;
  background: rgba(244, 63, 94, 0.22);
  color: #fecdd3;
}
.dev-lab-aud-mini.v-none.picked {
  border-color: #fb7185;
  background: rgba(244, 63, 94, 0.34);
  color: #fff1f2;
  box-shadow: 0 0 8px rgba(244, 63, 94, 0.45);
}
.dev-lab-aud-row.is-muted .dev-lab-aud-row-name {
  color: #94a3b8;
  text-decoration: line-through;
  text-decoration-color: rgba(251, 113, 133, 0.72);
}
.dev-lab-aud-live-tag.is-muted {
  background: rgba(244, 63, 94, 0.26);
  border-color: rgba(251, 113, 133, 0.75);
  color: #fecdd3;
}
.dev-lab-aud-mini.v-try {
  border-color: rgba(52, 211, 153, 0.36);
  color: #6ee7b7;
  padding: 0 5px;
}
.dev-lab-aud-mini.v-try:hover {
  border-color: #34d399;
  background: rgba(52, 211, 153, 0.22);
}
.dev-lab-aud-mini.v-try.live-on {
  border-color: #34d399;
  background: rgba(16, 185, 129, 0.34);
  color: #ecfdf5;
  box-shadow: 0 0 10px rgba(52, 211, 153, 0.55);
}
.dev-lab-aud-mini.just-played {
  box-shadow: 0 0 0 1.5px #fde047, 0 0 10px rgba(251, 191, 36, 0.65);
  color: #fff !important;
  transform: scale(1.06);
}
.dev-lab-aud-mini.live-col {
  border-bottom-width: 2px;
  border-bottom-color: rgba(56, 189, 248, 0.85);
}
.dev-lab-aud-row.live-equipped {
  border-color: rgba(52, 211, 153, 0.72);
  background: linear-gradient(90deg, rgba(16, 185, 129, 0.16), rgba(15, 23, 42, 0.82));
}
.dev-lab-aud-live-tag {
  flex-shrink: 0;
  padding: 1px 5px;
  border-radius: 999px;
  font-size: 9px;
  font-weight: 800;
  background: rgba(16, 185, 129, 0.26);
  border: 1px solid rgba(52, 211, 153, 0.7);
  color: #a7f3d0;
  white-space: nowrap;
}
.dev-lab-aud-stagebar {
  position: absolute;
  left: 50%;
  bottom: 50px;
  transform: translateX(-50%);
  z-index: 8;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-radius: 12px;
  background: rgba(5, 10, 24, 0.92);
  border: 1px solid rgba(56, 189, 248, 0.45);
  box-shadow: 0 10px 28px rgba(2, 6, 23, 0.78);
  backdrop-filter: blur(8px);
  pointer-events: auto;
  max-width: calc(100% - 220px);
  flex-wrap: wrap;
}
.dev-lab-aud-stagebar.hidden {
  display: none;
}
.dev-lab-aud-stagebar.is-paused {
  border-color: rgba(251, 191, 36, 0.5);
}
.dev-lab-aud-pulse-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #34d399;
  box-shadow: 0 0 10px #34d399;
  flex-shrink: 0;
}
.dev-lab-aud-stagebar.is-paused .dev-lab-aud-pulse-dot {
  background: #fbbf24;
  box-shadow: 0 0 8px #fbbf24;
}
.dev-lab-aud-stage-ver {
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 800;
  border: 1px solid currentColor;
  white-space: nowrap;
}
.dev-lab-hud.shift-dock #dev-lab-active-info {
  max-width: 520px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 实机同款英雄主动技能图标 + 环形 CD HUD（右下角，自动避让遥测面板） */
.dev-lab-skill-hud {
  position: absolute;
  right: 22px;
  bottom: 50px;
  z-index: 7;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  transition: right 0.18s ease;
  pointer-events: auto;
}
.dev-lab-skill-hud.shift-dock {
  right: 348px;
}
.dev-lab-skill-btn {
  --skill-glow: #38bdf8;
  --skill-glow-2: #818cf8;
  position: relative;
  width: 74px;
  height: 74px;
  border-radius: 50%;
  border: 1.5px solid rgba(148, 163, 184, 0.36);
  background: radial-gradient(circle at 32% 28%, rgba(30, 41, 59, 0.96), rgba(7, 11, 22, 0.96));
  color: #f8fafc;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 8px 24px rgba(2, 6, 23, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  transition: transform 0.12s ease, box-shadow 0.16s ease, border-color 0.16s ease, filter 0.16s ease;
  padding: 0;
}
.dev-lab-skill-btn:hover {
  transform: translateY(-1px) scale(1.03);
}
.dev-lab-skill-btn:active {
  transform: scale(0.95);
}
.dev-lab-skill-btn.ready {
  border-color: var(--skill-glow);
  box-shadow: 0 0 22px color-mix(in srgb, var(--skill-glow) 55%, transparent), 0 8px 24px rgba(2, 6, 23, 0.75);
}
.dev-lab-skill-btn.active-ult {
  border-color: #fbbf24;
  box-shadow: 0 0 26px rgba(251, 191, 36, 0.62), 0 8px 24px rgba(2, 6, 23, 0.75);
}
.dev-lab-skill-btn.on-cd {
  border-color: rgba(148, 163, 184, 0.25);
}
.dev-lab-skill-btn.on-cd .dev-lab-skill-icon {
  opacity: 0.44;
  filter: grayscale(0.3);
}
.dev-lab-skill-svg {
  position: absolute;
  inset: -2px;
  width: calc(100% + 4px);
  height: calc(100% + 4px);
  transform: rotate(-90deg);
  pointer-events: none;
}
.dev-lab-skill-track {
  fill: none;
  stroke: rgba(148, 163, 184, 0.18);
  stroke-width: 3.5;
}
.dev-lab-skill-ring {
  fill: none;
  stroke: var(--skill-glow);
  stroke-width: 3.8;
  stroke-linecap: round;
  transition: stroke-dashoffset 0.06s linear, stroke 0.15s ease;
}
.dev-lab-skill-btn.active-ult .dev-lab-skill-ring {
  stroke: #fbbf24;
}
.dev-lab-skill-btn.on-cd .dev-lab-skill-ring {
  stroke: rgba(125, 211, 252, 0.78);
}
.dev-lab-skill-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #f8fafc;
  filter: drop-shadow(0 0 8px var(--skill-glow));
  transition: opacity 0.12s ease;
}
.dev-lab-skill-cdnum {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font: 900 18px/1 ui-monospace, Consolas, monospace;
  color: #f8fafc;
  text-shadow: 0 2px 8px rgba(2, 6, 23, 0.95);
  pointer-events: none;
}
.dev-lab-skill-cdnum.hidden {
  display: none;
}
.dev-lab-skill-hotkey {
  position: absolute;
  top: -5px;
  right: -5px;
  padding: 2px 5px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.95);
  border: 1px solid rgba(148, 163, 184, 0.42);
  color: #e2e8f0;
  font: 800 9px/1 ui-monospace, Consolas, monospace;
  pointer-events: none;
}
.dev-lab-skill-label {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(2, 6, 23, 0.86);
  border: 1px solid rgba(56, 189, 248, 0.34);
  color: #f8fafc;
  font: 800 10.8px/1.15 system-ui, "PingFang SC", sans-serif;
  white-space: nowrap;
  box-shadow: 0 4px 12px rgba(2, 6, 23, 0.55);
}
.dev-lab-skill-label.active-ult {
  border-color: rgba(251, 191, 36, 0.65);
  color: #fde68a;
}
.dev-lab-skill-mode {
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(15, 23, 42, 0.86);
  color: #94a3b8;
  font: 700 9.8px/1.2 ui-monospace, Consolas, monospace;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.12s ease;
}
.dev-lab-skill-mode:hover {
  border-color: rgba(125, 211, 252, 0.6);
  color: #e0f2fe;
}
.dev-lab-skill-mode.real-cd {
  border-color: rgba(56, 189, 248, 0.48);
  color: #7dd3fc;
}

/* 🔊 音效试听台 & 混音器 & 实时音频事件流样式 */
.dev-lab-bus-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}
.dev-lab-bus-chip {
  background: rgba(6, 10, 22, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.15);
  border-radius: 6px;
  padding: 5px 7px;
  font-size: 10px;
  color: #94a3b8;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dev-lab-bus-chip b {
  font: 800 11.5px/1.15 ui-monospace, Consolas, monospace;
  color: #e0f2fe;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dev-lab-slider-row {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 10.8px;
  color: #cbd5e1;
}
.dev-lab-slider-row label {
  min-width: 66px;
  font-weight: 700;
}
.dev-lab-slider-row input[type='range'] {
  flex: 1;
  accent-color: #38bdf8;
  cursor: pointer;
}
.dev-lab-slider-val {
  min-width: 34px;
  text-align: right;
  font: 800 10.8px/1 ui-monospace, Consolas, monospace;
  color: #fde047;
}
.dev-lab-sfx-pad {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 2px;
  padding: 5px 6px;
  border-radius: 7px;
  border: 1px solid rgba(148, 163, 184, 0.18);
  background: rgba(20, 30, 50, 0.72);
  color: #e2e8f0;
  cursor: pointer;
  text-align: left;
  transition: transform 0.08s ease, border-color 0.12s ease, background 0.12s ease, box-shadow 0.14s ease;
  min-width: 0;
}
.dev-lab-sfx-pad:hover {
  border-color: rgba(125, 211, 252, 0.65);
  background: rgba(30, 46, 74, 0.92);
  color: #ffffff;
}
.dev-lab-sfx-pad:active,
.dev-lab-sfx-pad.flash {
  transform: scale(0.96);
  border-color: #38bdf8;
  background: rgba(14, 165, 233, 0.3);
  box-shadow: 0 0 12px rgba(56, 189, 248, 0.42);
  color: #ffffff;
}
.dev-lab-sfx-lbl {
  font-size: 10.6px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.dev-lab-sfx-id {
  font: 600 9px/1 ui-monospace, Consolas, monospace;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.dev-lab-audio-log {
  max-height: 186px;
  overflow-y: auto;
  background: rgba(4, 8, 18, 0.84);
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 7px;
  padding: 4px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-family: ui-monospace, Consolas, monospace;
}
.dev-lab-audio-row {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 3px 5px;
  border-radius: 5px;
  background: rgba(15, 23, 42, 0.72);
  font-size: 10px;
  line-height: 1.2;
}
.dev-lab-audio-ts {
  color: #64748b;
  flex-shrink: 0;
}
.dev-lab-audio-src {
  padding: 1px 4px;
  border-radius: 3px;
  font-weight: 800;
  font-size: 9px;
  flex-shrink: 0;
}
.dev-lab-audio-src.combat {
  background: rgba(14, 165, 233, 0.22);
  color: #7dd3fc;
}
.dev-lab-audio-src.audition {
  background: rgba(245, 158, 11, 0.22);
  color: #fde68a;
}
.dev-lab-audio-name {
  color: #f1f5f9;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}
.dev-lab-audio-cnt {
  padding: 1px 5px;
  border-radius: 999px;
  background: rgba(56, 189, 248, 0.22);
  color: #7dd3fc;
  font-weight: 800;
  font-size: 9px;
  flex-shrink: 0;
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
        <button class="dev-lab-btn active" id="dev-lab-sfx-toggle" title="开关实验室实机战斗/技能音效">🔊 音效</button>
        <select class="dev-lab-aud-topselect" id="dev-lab-audio-ver-select" title="实时切换全局音源版本（可扩展多版本注册表）">
          ${LAB_AUDIO_VERSIONS.map((v) => `<option value="${v.id}"${v.id === 'v144_default' ? ' selected' : ''}>${v.name}</option>`).join('')}
        </select>
        <button class="dev-lab-btn" id="dev-lab-ab-flip" title="在两个对照版本间一键盲听切换（快捷键 X）">⇄ A/B</button>
        <button class="dev-lab-btn active" id="dev-lab-bgm-toggle" title="开关实验室配乐（关闭可纯听战斗 SFX）">♪ 配乐</button>
        <span style="width:1px;height:15px;background:rgba(148,163,184,0.22);margin:0 1px;"></span>
        <button class="dev-lab-btn" id="dev-lab-rec-btn" title="纯画布 60fps + 游戏原声直录（无调试界面/无边框，导 WebM）">🎥 录画布</button>
        <button class="dev-lab-btn accent" id="dev-lab-promo-btn" title="自动编排录制 24 秒三段式高燃实机视频（夜竹割草 → 神殿双王 → 虚空星仪大招）">🎬 24s实机片</button>
        <span style="width:1px;height:15px;background:rgba(148,163,184,0.22);margin:0 1px;"></span>
        <button class="dev-lab-btn danger" id="dev-lab-close">✕ 退出 (ESC)</button>
      </div>
    </div>
    <div class="dev-lab-body">
      <aside class="dev-lab-sidebar">
        <div class="dev-lab-profile-bar" id="dev-lab-profile-box"></div>
        <div class="dev-lab-tabs">
          <button class="dev-lab-tab active" data-tab="weapons">🗡️武器</button>
          <button class="dev-lab-tab" data-tab="heroes">🌟英雄</button>
          <button class="dev-lab-tab" data-tab="enemies">👹妖灵</button>
          <button class="dev-lab-tab" data-tab="balance">📊数值</button>
          <button class="dev-lab-tab" data-tab="audio">🔊音效</button>
        </div>
        <div class="dev-lab-panel" id="dev-lab-panel"></div>
      </aside>
      <main class="dev-lab-stage" id="dev-lab-stage">
        <canvas class="dev-lab-canvas" id="dev-lab-canvas"></canvas>
        <div class="dev-lab-hud">
          <div class="dev-lab-stat" id="dev-lab-fps">120 FPS</div>
          <div class="dev-lab-stat" id="dev-lab-counts">敌 0 · 弹 0 · 粒 0 · 刀光 0</div>
          <div class="dev-lab-stat audio-ticker" id="dev-lab-audio-ticker">🔊 实机音效就绪</div>
          <div class="dev-lab-stat" id="dev-lab-active-info">加载中...</div>
        </div>
        <div class="dev-lab-aud-stagebar hidden" id="dev-lab-audio-stagebar"></div>
        <div class="dev-lab-skill-hud" id="dev-lab-skill-hud">
          <button type="button" class="dev-lab-skill-btn ready" id="dev-lab-skill-btn" title="点击或按空格释放英雄主动技能">
            <svg class="dev-lab-skill-svg" viewBox="0 0 74 74" aria-hidden="true">
              <circle class="dev-lab-skill-track" cx="37" cy="37" r="${LAB_SKILL_RING_R}"></circle>
              <circle class="dev-lab-skill-ring" id="dev-lab-skill-ring" cx="37" cy="37" r="${LAB_SKILL_RING_R}" stroke-dasharray="${LAB_SKILL_RING_C.toFixed(1)}" stroke-dashoffset="0"></circle>
            </svg>
            <span class="dev-lab-skill-icon" id="dev-lab-skill-icon"></span>
            <span class="dev-lab-skill-cdnum hidden" id="dev-lab-skill-cdnum">0.0</span>
            <span class="dev-lab-skill-hotkey">Space</span>
          </button>
          <div class="dev-lab-skill-label" id="dev-lab-skill-label">英雄奥义</div>
          <button type="button" class="dev-lab-skill-mode" id="dev-lab-skill-mode" title="切换靶场 0CD 连放 / 真实冷却计时">0CD 无限</button>
        </div>
        <div class="dev-lab-arenabar" id="dev-lab-arenabar">
          <span class="dev-lab-perf-lbl" style="color:#6ee7b7;">🗺️ 场地</span>
          <button class="dev-lab-btn" data-arena="1800x1380" title="旧版紧凑竞技场（1800×1380）">1800 紧凑</button>
          <button class="dev-lab-btn active" data-arena="2200x1720" title="V1.47 黄金甜点默认值（2200×1720，比原版面积 +52%）">2200 默认</button>
          <button class="dev-lab-btn" data-arena="2400x1880" title="大风筝流竞技场（2400×1880，面积 +81%）">2400 大图</button>
          <button class="dev-lab-btn" data-arena="2800x2200" title="超大试验竞技场（2800×2200，适合极限双王拉扯）">2800 超大</button>
          <button class="dev-lab-btn" data-arena-step="-1" title="缩小场地（-200×160）">－</button>
          <button class="dev-lab-btn" data-arena-step="1" title="扩大场地（+200×160）">＋</button>
          <span class="dev-lab-arena-readout" id="dev-lab-arena-readout">${ARENA_W}×${ARENA_H}</span>
          <button class="dev-lab-btn accent" id="dev-lab-arena-sync" title="将该场地尺寸同步到外侧主游戏对局，退出实验室即可直接实机试玩！">📌 同步实战</button>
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
        <div class="dev-lab-hint" id="dev-lab-hint">WASD 移动 · 空格 / 右下技能键放奥义 · 左键武器追加 · 右键卸下 · 点画布刷怪</div>
      </main>
    </div>
  `;
  document.body.appendChild(overlay);

  const stageEl = overlay.querySelector<HTMLElement>('#dev-lab-stage')!;
  const canvas = overlay.querySelector<HTMLCanvasElement>('#dev-lab-canvas')!;
  const hudBarEl = overlay.querySelector<HTMLDivElement>('.dev-lab-hud')!;
  const profileBoxEl = overlay.querySelector<HTMLDivElement>('#dev-lab-profile-box')!;
  const panelEl = overlay.querySelector<HTMLDivElement>('#dev-lab-panel')!;
  const fpsEl = overlay.querySelector<HTMLDivElement>('#dev-lab-fps')!;
  const countsEl = overlay.querySelector<HTMLDivElement>('#dev-lab-counts')!;
  const infoEl = overlay.querySelector<HTMLDivElement>('#dev-lab-active-info')!;
  const audioTickerEl = overlay.querySelector<HTMLDivElement>('#dev-lab-audio-ticker')!;
  const sfxToggleBtn = overlay.querySelector<HTMLButtonElement>('#dev-lab-sfx-toggle')!;
  const audioVerSelect = overlay.querySelector<HTMLSelectElement>('#dev-lab-audio-ver-select')!;
  const abFlipTopBtn = overlay.querySelector<HTMLButtonElement>('#dev-lab-ab-flip')!;
  const bgmToggleBtn = overlay.querySelector<HTMLButtonElement>('#dev-lab-bgm-toggle')!;
  const skillHudEl = overlay.querySelector<HTMLDivElement>('#dev-lab-skill-hud')!;
  const skillBtnEl = overlay.querySelector<HTMLButtonElement>('#dev-lab-skill-btn')!;
  const skillRingEl = overlay.querySelector<SVGCircleElement>('#dev-lab-skill-ring')!;
  const skillIconEl = overlay.querySelector<HTMLSpanElement>('#dev-lab-skill-icon')!;
  const skillCdNumEl = overlay.querySelector<HTMLSpanElement>('#dev-lab-skill-cdnum')!;
  const skillLabelEl = overlay.querySelector<HTMLDivElement>('#dev-lab-skill-label')!;
  const skillModeBtn = overlay.querySelector<HTMLButtonElement>('#dev-lab-skill-mode')!;
  const audioStageBarEl = overlay.querySelector<HTMLDivElement>('#dev-lab-audio-stagebar')!;
  const labSound = hooks.sound ?? null;
  const audioComparator = labSound ? new DevAudioComparator(labSound) : null;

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
    sceneTab: 'weapons' as SceneTab,
    chapterId: 'bamboo' as ChapterId,
    timeScale: 1,
    paused: false,
    quality: 'native' as 'eco' | 'hd' | 'native',
    targetFps: 120 as 0 | 60 | 90 | 120,
    arenaW: ARENA_W,
    arenaH: ARENA_H,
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
    sandboxRealCd: false,
    // Tab 3: Enemies & Bosses
    enemyKind: 'boss_samurai' as EnemyKind,
    enemyAffix: 'none' as 'none' | EliteAffix,
    enemyBatchCount: 1,
    observeOnly: true,
    // Tab 5: Audio Lab & Real Combat Audio（可扩展多版本注册表 + A/B 盲听 + 搜索过滤 + 方案快照）
    audioVersion: 'v144_default' as LabAudioVersionId,
    audioAbSlotA: 'v144_default' as LabAudioVersionId,
    audioAbSlotB: 'material_impact' as LabAudioVersionId,
    audioSubTab: 'weapons' as 'weapons' | 'impact' | 'enemy_boss' | 'player' | 'mix_bgm',
    audioSearch: '',
    audioFilterMode: 'all' as 'all' | 'modified' | 'muted',
    audioSoloSilenceCombat: false,
    audioPureWeaponOnly: false,
    audioDspOpen: true,
    audioLiveImpactMode: 'none' as 'none' | 'hit' | 'crit' | 'kill' | 'elite_kill',
    audioSavedCritChance: null as number | null,
    audioEliteRespawnTimer: 0,
    audioMomentaryMuteUntil: 0,
    audioCompareFocus: 'laser' as AuditionTargetKey,
    audioLastPlayed: null as { key: AuditionTargetKey; ver: AuditionBaseVersionId } | null,
    audioComparePlayingTag: null as string | null,
    audioSfxEnabled: true,
    audioBgmEnabled: true,
    audioBgmFollowScene: true,
    audioBgmMode: 'combat' as BgmMode,
    audioBgmTheme: 'bamboo' as BgmTheme,
    audioBossPhase: 1 as 1 | 2 | 3,
    audioFilterSpam: false,
    audioTotalEvents: 0,
  };

  interface AudioLogEntry {
    ts: string;
    ev: SoundEvent;
    label: string;
    cat: AudioCategoryId;
    source: 'combat' | 'audition';
    count: number;
    timeMs: number;
  }

  const audioLog: AudioLogEntry[] = [];
  let audioLogListEl: HTMLDivElement | null = null;
  let audioLogCountEl: HTMLSpanElement | null = null;
  let audioBusTelemetryEl: HTMLDivElement | null = null;
  let audioVuFillEl: HTMLDivElement | null = null;
  let audioVuBins: Uint8Array<ArrayBuffer> | null = null;
  let audioLastMusicKey = '';
  let audioLastBusFlush = 0;
  let bossMacroTimers: number[] = [];

  const skillHudCache = {
    skillKind: '',
    glow1: '',
    glow2: '',
    ready: true,
    activeUlt: false,
    onCd: false,
    cdText: '',
    cdHidden: true,
    labelText: '',
    labelActive: false,
    modeText: '',
    modeRealCd: false,
    dashOffset: '',
    shiftDock: false,
  };

  function clearBossMacroTimers(): void {
    for (const id of bossMacroTimers) window.clearTimeout(id);
    bossMacroTimers = [];
  }

  function formatLogTs(): string {
    const d = new Date();
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    const ms = String(Math.floor(d.getMilliseconds() / 10)).padStart(2, '0');
    return `${mm}:${ss}.${ms}`;
  }

  function flashSoundboardPad(ev: SoundEvent): void {
    if (state.tab !== 'audio') return;
    const pad = panelEl.querySelector<HTMLButtonElement>(`[data-sfx-pad="${ev}"]`);
    if (!pad) return;
    pad.classList.add('flash');
    window.setTimeout(() => pad.classList.remove('flash'), 170);
  }

  function renderAudioLogRows(): void {
    if (audioLogCountEl) {
      audioLogCountEl.textContent = `累计 ${state.audioTotalEvents} 次`;
    }
    if (!audioLogListEl) return;
    const filtered = state.audioFilterSpam
      ? audioLog.filter((item) => item.ev !== 'hit' && item.ev !== 'gold')
      : audioLog;
    if (filtered.length === 0) {
      audioLogListEl.innerHTML = `<div style="padding:10px;text-align:center;color:#64748b;font-size:10.5px;">等待实机战斗触发或点击上方音效试听垫...</div>`;
      return;
    }
    audioLogListEl.innerHTML = filtered
      .slice(0, 42)
      .map((item) => {
        const col = SOUND_CAT_COLOR[item.cat];
        return `<div class="dev-lab-audio-row">
          <span class="dev-lab-audio-ts">${item.ts}</span>
          <span class="dev-lab-audio-src ${item.source}">${item.source === 'combat' ? '实战' : '试听'}</span>
          <span class="dev-lab-audio-name" style="color:${col}">${item.label} <span style="color:#64748b;font-weight:500;">${item.ev}</span></span>
          ${item.count > 1 ? `<span class="dev-lab-audio-cnt">×${item.count}</span>` : ''}
        </div>`;
      })
      .join('');
  }

  function updateAudioTicker(ev: SoundEvent | null, source: 'combat' | 'audition' = 'combat'): void {
    const sfxActive = state.audioSfxEnabled && (labSound?.isSfxEnabled() ?? true);
    audioTickerEl.classList.toggle('muted', !sfxActive);
    if (!sfxActive) {
      audioTickerEl.textContent = '🔇 实验室音效已静音';
      return;
    }
    const activeMeta = LAB_AUDIO_VERSIONS.find((v) => v.id === state.audioVersion) ?? LAB_AUDIO_VERSIONS[3];
    if (!ev) {
      audioTickerEl.textContent = state.audioSoloSilenceCombat
        ? `⏸ 静听模式 · [${activeMeta.shortLabel}]`
        : `🔊 [${activeMeta.shortLabel}] 音效就绪`;
      return;
    }
    const meta = SOUND_EVENT_META.get(ev);
    const prefix = source === 'audition' ? `🎹${activeMeta.shortTag}` : `🔊${activeMeta.shortTag}`;
    audioTickerEl.textContent = `${prefix}: ${meta?.label ?? ev}`;
  }

  function recordAudioEvent(ev: SoundEvent, source: 'combat' | 'audition'): void {
    state.audioTotalEvents += 1;
    const now = performance.now();
    const meta = SOUND_EVENT_META.get(ev);
    const label = meta?.label ?? ev;
    const cat: AudioCategoryId = meta?.cat ?? 'player';
    const top = audioLog[0];
    if (top && top.ev === ev && top.source === source && now - top.timeMs < 350) {
      top.count += 1;
      top.ts = formatLogTs();
      top.timeMs = now;
    } else {
      audioLog.unshift({
        ts: formatLogTs(),
        ev,
        label,
        cat,
        source,
        count: 1,
        timeMs: now,
      });
      if (audioLog.length > 60) audioLog.length = 60;
    }
    updateAudioTicker(ev, source);
    flashSoundboardPad(ev);
    if (state.tab === 'audio') {
      renderAudioLogRows();
    }
  }

  function clearLiveImpactMode(): void {
    if (state.audioLiveImpactMode === 'none') return;
    state.audioLiveImpactMode = 'none';
    state.audioEliteRespawnTimer = 0;
    if (labEngine && state.audioSavedCritChance !== null) {
      labEngine.stats.critBonus = state.audioSavedCritChance;
      state.audioSavedCritChance = null;
    }
  }

  function spawnLowHpImpactMob(eng: GameEngine, angle: number, radius: number, elite: boolean): void {
    const ex = Math.max(64, Math.min(state.arenaW - 64, eng.playerX + Math.cos(angle) * radius));
    const ey = Math.max(64, Math.min(state.arenaH - 64, eng.playerY + Math.sin(angle) * radius));
    const kind: EnemyKind = elite ? 'samurai' : (['slime', 'samurai', 'parasol'] as EnemyKind[])[Math.floor(Math.random() * 3)];
    const e = eng.spawnEnemyAt(kind, ex, ey, elite);
    e.maxHp = elite ? 32 : 1;
    e.hp = elite ? 32 : 1;
    e.speed = 18;
    e.damage = 0;
    e.aiTimer = 9999;
  }

  function launchImpactLiveTest(mode: 'hit' | 'crit' | 'kill' | 'elite_kill'): void {
    state.audioCompareFocus = mode;
    state.audioMomentaryMuteUntil = 0;
    state.audioPureWeaponOnly = false;
    state.audioSoloSilenceCombat = false;
    state.paused = false;
    overlay.querySelector('#dev-lab-pause')?.classList.remove('active');

    if (!labEngine) {
      auditionInSpecificVersion(state.audioVersion, mode);
      return;
    }

    if (state.audioSavedCritChance === null) {
      state.audioSavedCritChance = labEngine.stats.critBonus;
    }
    state.audioLiveImpactMode = mode;
    state.audioEliteRespawnTimer = 0;
    state.sceneTab = 'weapons';

    // 选一把高频顺手的近战/电弧武器打靶，保证打击感节奏密集清晰
    const curWeaponId = state.loadout[0]?.id ?? 'katana';
    state.loadout = [{ id: curWeaponId, tier: state.weaponTier }];
    labEngine.playerX = state.arenaW / 2;
    labEngine.playerY = state.arenaH / 2;
    clearWorldEntities(labEngine);
    equipWeaponLoadout(labEngine, state.loadout);

    const def = WEAPONS[curWeaponId];
    const ringRadius = Math.max(82, Math.min(185, Math.round((def?.range ?? 165) * 0.68)));
    if (mode === 'hit' || mode === 'crit') {
      state.invincibleDummies = true;
      labEngine.stats.critBonus = mode === 'crit' ? 1 : -1;
      const kinds: EnemyKind[] = ['samurai', 'parasol', 'golem', 'slime'];
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const d = labEngine.spawnEnemyAt(
          kinds[i % kinds.length],
          labEngine.playerX + Math.cos(ang) * ringRadius,
          labEngine.playerY + Math.sin(ang) * ringRadius,
          false,
        );
        d.maxHp = 999999;
        d.hp = 999999;
        d.speed = 0;
        d.damage = 0;
        d.aiTimer = 9999;
      }
    } else if (mode === 'kill') {
      state.invincibleDummies = false;
      labEngine.stats.critBonus = state.audioSavedCritChance ?? 0;
      for (let i = 0; i < 6; i++) {
        spawnLowHpImpactMob(labEngine, (i / 6) * Math.PI * 2, ringRadius, false);
      }
    } else {
      state.invincibleDummies = false;
      labEngine.stats.critBonus = state.audioSavedCritChance ?? 0;
      spawnLowHpImpactMob(labEngine, 0, Math.min(120, ringRadius), true);
    }

    updateHudLabel();
    updateAudioTicker(null);
    syncAudioStageBar();
    if (state.tab === 'audio') renderPanel();
  }

  function getEffectiveLiveWeaponKey(): AuditionTargetKey | null {
    if (state.audioLiveImpactMode !== 'none') return state.audioLiveImpactMode;
    if (state.loadout.length !== 1) return null;
    const wid = state.loadout[0].id;
    for (const [ev, id] of Object.entries(WEAPON_SOUND_TO_ID)) {
      if (id === wid) return ev as SoundEvent;
    }
    return null;
  }

  function syncAudioStageBar(): void {
    const show = isOpen && state.tab === 'audio';
    audioStageBarEl.classList.toggle('hidden', !show);
    if (!show) return;
    audioStageBarEl.classList.toggle('is-paused', state.audioSoloSilenceCombat || state.paused);

    const activeBoss = labEngine?.getActiveBoss() ?? null;
    const impactStageName: Record<Exclude<typeof state.audioLiveImpactMode, 'none'>, string> = {
      hit: '💥 命中微触 (0%暴击靶场)',
      crit: '💥 暴击破甲 (100%暴击靶场)',
      kill: '💥 妖灵消散 (1血连斩靶场)',
      elite_kill: '💥 精英斩首 (残血精英靶场)',
    };
    const liveWeaponName =
      state.audioLiveImpactMode !== 'none'
        ? impactStageName[state.audioLiveImpactMode]
        : activeBoss
          ? `👑 ${ENEMIES[activeBoss.kind].name}`
          : state.loadout.length === 1
            ? WEAPONS[state.loadout[0].id]?.name ?? state.loadout[0].id
            : summarizeLoadout();

    const focusKey = getEffectiveLiveWeaponKey() ?? state.audioCompareFocus;
    const focusMuted =
      (audioComparator?.getSoundDsp(focusKey)?.muted ?? false) ||
      (audioComparator?.isDefaultMutedInVersion(focusKey, state.audioVersion) ?? false);
    const resolvedBase = audioComparator?.resolveVersionFor(focusKey, state.audioVersion) ?? 'v144_default';
    const verMeta = VERSION_META_BY_ID[state.audioVersion] ?? LAB_AUDIO_VERSIONS[0];
    const baseMeta = VERSION_META_BY_ID[resolvedBase] ?? LAB_AUDIO_VERSIONS[0];
    const verDisplay = focusMuted
      ? '🔇 无音效（已关闭该行为音效）'
      : state.audioVersion === 'custom_mix'
        ? `★混搭 → 当前用 ${baseMeta.shortLabel}`
        : verMeta.name;

    const statusText = state.audioSoloSilenceCombat || state.paused ? '已静听暂停' : '实战试听中';
    audioStageBarEl.innerHTML = '';

    const dot = document.createElement('span');
    dot.className = 'dev-lab-aud-pulse-dot';

    const txt = document.createElement('span');
    txt.style.cssText = 'font-size:11px;font-weight:700;color:#e2e8f0;white-space:nowrap;';
    txt.innerHTML = `${statusText}：<b style="color:#fde047">${liveWeaponName}</b>`;

    const vBadge = document.createElement('span');
    vBadge.className = 'dev-lab-aud-stage-ver';
    vBadge.style.color = focusMuted ? '#fb7185' : verMeta.accent;
    vBadge.style.background = 'rgba(15,23,42,0.88)';
    vBadge.textContent = verDisplay;

    const btnWrap = document.createElement('div');
    btnWrap.style.cssText = 'display:flex;align-items:center;gap:3px;flex-wrap:wrap;';
    for (const vm of LAB_AUDIO_VERSIONS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `dev-lab-aud-vpill${state.audioVersion === vm.id ? ' active' : ''}`;
      b.style.setProperty('--ver-col', vm.accent);
      b.style.cssText += ';flex:0 0 auto;padding:2px 6px;font-size:10px;';
      b.textContent = vm.shortLabel;
      b.title = `实战立刻切换为 ${vm.name}`;
      b.onclick = (e) => {
        e.stopPropagation();
        setLabAudioVersion(vm.id, true);
      };
      btnWrap.appendChild(b);
    }

    const bAb = document.createElement('button');
    bAb.type = 'button';
    bAb.className = 'dev-lab-btn accent';
    bAb.style.cssText = 'padding:3px 7px;font-size:10px;white-space:nowrap;';
    const nextSlot = state.audioVersion === state.audioAbSlotA ? state.audioAbSlotB : state.audioAbSlotA;
    bAb.textContent = `⇄ 切${VERSION_META_BY_ID[nextSlot]?.shortLabel ?? 'B'}`;
    bAb.title = '一键在 A/B 对照槽之间盲听切换（快捷键 X）';
    bAb.onclick = (e) => {
      e.stopPropagation();
      toggleAbCompare();
    };

    const soloKey = audioComparator?.getSoloKey() ?? null;
    if (soloKey) {
      const bSoloOff = document.createElement('button');
      bSoloOff.type = 'button';
      bSoloOff.className = 'dev-lab-aud-pill-sm solo-on';
      bSoloOff.style.cssText = 'height:22px;padding:0 7px;font-size:10px;white-space:nowrap;';
      bSoloOff.textContent = `S 独奏:${getAuditionTargetLabel(soloKey)} ×`;
      bSoloOff.title = '当前实战仅播放此单条音效，点击取消独奏';
      bSoloOff.onclick = (e) => {
        e.stopPropagation();
        audioComparator?.clearSolo();
        syncAudioStageBar();
        if (state.tab === 'audio') renderPanel();
      };
      audioStageBarEl.append(dot, txt, vBadge, bSoloOff, btnWrap, bAb);
    } else {
      audioStageBarEl.append(dot, txt, vBadge, btnWrap, bAb);
    }

    const bPure = document.createElement('button');
    bPure.type = 'button';
    bPure.className = `dev-lab-btn${state.audioPureWeaponOnly ? ' active' : ''}`;
    bPure.style.cssText = 'padding:3px 7px;font-size:10px;white-space:nowrap;';
    bPure.textContent = state.audioPureWeaponOnly ? '🗡️ 纯听武器:开' : '🗡️ 纯听武器';
    bPure.title = '开启后屏蔽实战中的命中/暴击/击杀底噪，纯粹听清武器本身的开火音色';
    bPure.onclick = (e) => {
      e.stopPropagation();
      state.audioPureWeaponOnly = !state.audioPureWeaponOnly;
      syncAudioStageBar();
      if (state.tab === 'audio') renderPanel();
    };

    const bPause = document.createElement('button');
    bPause.type = 'button';
    bPause.className = `dev-lab-btn${state.audioSoloSilenceCombat ? ' danger' : ''}`;
    bPause.style.cssText = 'padding:3px 7px;font-size:10px;white-space:nowrap;';
    bPause.textContent = state.audioSoloSilenceCombat ? '▶ 恢复' : '⏸ 静听';
    bPause.onclick = (e) => {
      e.stopPropagation();
      toggleSoloSilenceCombat();
    };

    audioStageBarEl.append(bPure, bPause);
  }

  function setLabAudioVersion(ver: LabAudioVersionId, rerender = true): void {
    state.audioVersion = ver;
    audioComparator?.setVersion(ver);
    audioVerSelect.value = ver;
    const nextSlot = ver === state.audioAbSlotA ? state.audioAbSlotB : state.audioAbSlotA;
    abFlipTopBtn.textContent = `⇄ ${VERSION_META_BY_ID[nextSlot]?.shortLabel ?? 'A/B'}`;
    updateAudioTicker(null);
    updateAudioBusTelemetry(true);
    syncAudioStageBar();
    if (rerender && state.tab === 'audio') {
      renderPanel();
    }
  }

  function toggleAbCompare(): void {
    const next = state.audioVersion === state.audioAbSlotA ? state.audioAbSlotB : state.audioAbSlotA;
    setLabAudioVersion(next, true);
  }

  function toggleSoloSilenceCombat(force?: boolean): void {
    const next = force ?? !state.audioSoloSilenceCombat;
    state.audioSoloSilenceCombat = next;
    state.paused = next;
    if (next) audioComparator?.syncContinuousLaser(false);
    overlay.querySelector('#dev-lab-pause')?.classList.toggle('active', state.paused);
    updateAudioTicker(null);
    syncAudioStageBar();
    if (state.tab === 'audio') renderPanel();
  }

  function auditionInSpecificVersion(ver: LabAudioVersionId, target: AuditionTargetKey, respectMuted = false): void {
    state.audioCompareFocus = target;
    const isMutedNow =
      (audioComparator?.getSoundDsp(target).muted ?? false) ||
      (respectMuted && (audioComparator?.isDefaultMutedInVersion(target, ver) ?? false));
    if (respectMuted && isMutedNow) {
      audioTickerEl.textContent = `🔇 ${getAuditionTargetLabel(target)}：当前为无音效`;
      syncAudioStageBar();
      if (state.tab === 'audio') renderPanel();
      return;
    }
    // 暂避右侧实战声，给点按试听留出完整的收束时间。
    state.audioMomentaryMuteUntil = performance.now() + (target === 'laser' ? (LASER_PREVIEW_SECONDS + 0.15) * 1000 : 1250);
    audioComparator?.syncContinuousLaser(false);
    const resolvedBase = audioComparator?.resolveVersionFor(target, ver) ?? 'v144_default';
    state.audioLastPlayed = { key: target, ver: resolvedBase };
    if (labSound) {
      labSound.unlockAudio();
      if (!labSound.isSfxEnabled()) labSound.toggleSfx();
    }
    if (target === 'boss_warning') {
      audioComparator?.playBossWarningInVersion(ver);
      recordAudioEvent('boss_telegraph', 'audition');
    } else if (target === 'ui_click') {
      audioComparator?.playUiClickInVersion(ver);
      recordAudioEvent('buy', 'audition');
    } else {
      audioComparator?.playInVersion(ver, target, true, labEngine?.lastHitMaterial ?? 'blade');
      recordAudioEvent(target, 'audition');
    }
    syncAudioTopbarButtons();
    syncAudioStageBar();
    if (state.tab === 'audio') {
      renderPanel();
    }
  }

  function runSequentialAbcdCompare(target: AuditionTargetKey): void {
    clearBossMacroTimers();
    audioComparator?.warmUpDevBanks();
    audioComparator?.syncContinuousLaser(false);
    state.audioCompareFocus = target;
    const seq = LAB_BASE_VERSIONS.filter((v) => !audioComparator?.isDefaultMutedInVersion(target, v.id));
    const list = seq.length > 0 ? seq : LAB_BASE_VERSIONS;
    const gap = target === 'laser' ? (LASER_PREVIEW_SECONDS + 0.15) * 1000
      : target === 'boss_warning' || target === 'boss_death' || target === 'boss_supernova' || target === 'boss_phase' ? 1100
      : 520;
    state.audioMomentaryMuteUntil = performance.now() + gap * list.length + 450;
    list.forEach((step, idx) => {
      const tid = window.setTimeout(() => {
        state.audioComparePlayingTag = step.shortTag;
        state.audioLastPlayed = { key: target, ver: step.id };
        if (state.tab === 'audio') renderPanel();
        if (labSound) {
          labSound.unlockAudio();
          if (!labSound.isSfxEnabled()) labSound.toggleSfx();
        }
        if (target === 'boss_warning') {
          audioComparator?.playBossWarningInVersion(step.id);
          recordAudioEvent('boss_telegraph', 'audition');
        } else if (target === 'ui_click') {
          audioComparator?.playUiClickInVersion(step.id);
          recordAudioEvent('buy', 'audition');
        } else {
          audioComparator?.playInVersion(step.id, target, true, labEngine?.lastHitMaterial ?? 'blade');
          recordAudioEvent(target, 'audition');
        }
      }, idx * gap);
      bossMacroTimers.push(tid);
    });
    bossMacroTimers.push(
      window.setTimeout(() => {
        state.audioComparePlayingTag = null;
        if (state.tab === 'audio') renderPanel();
      }, list.length * gap + 120),
    );
  }

  function syncAudioTopbarButtons(): void {
    const sfxOn = state.audioSfxEnabled && (labSound?.isSfxEnabled() ?? true);
    const bgmOn = state.audioBgmEnabled && (labSound?.isBgmEnabled() ?? true) && state.audioBgmMode !== 'silent';
    sfxToggleBtn.classList.toggle('active', sfxOn);
    sfxToggleBtn.textContent = sfxOn ? '🔊 音效' : '🔇 音效';
    bgmToggleBtn.classList.toggle('active', bgmOn);
    bgmToggleBtn.textContent = bgmOn ? '♪ 配乐' : '♪ 静音';
    if (!sfxOn) {
      audioTickerEl.classList.add('muted');
      audioTickerEl.textContent = '🔇 实验室音效已静音';
    } else if (audioTickerEl.classList.contains('muted')) {
      updateAudioTicker(null);
    }
  }

  function syncLabMusic(force = false): void {
    if (!isOpen || !labSound) return;
    if (!state.audioBgmEnabled || !labSound.isBgmEnabled()) {
      if (force || audioLastMusicKey !== 'silent') {
        audioLastMusicKey = 'silent';
        labSound.setMusicMode('silent');
      }
      return;
    }
    let theme: BgmTheme = state.audioBgmTheme;
    let mode: BgmMode = state.audioBgmMode;
    let bossPhase: 1 | 2 | 3 = state.audioBossPhase;

    if (state.audioBgmFollowScene && labEngine) {
      const boss = labEngine.getActiveBoss();
      if (state.sceneTab === 'balance') {
        const cfg = balanceLab.getConfig();
        theme = cfg.endless ? 'endless' : cfg.chapterId;
        mode = boss ? 'boss' : 'combat';
        bossPhase = (boss?.bossPhase ?? 1) as 1 | 2 | 3;
      } else {
        theme = state.chapterId;
        mode = boss ? 'boss' : 'combat';
        bossPhase = (boss?.bossPhase ?? 1) as 1 | 2 | 3;
      }
      state.audioBgmTheme = theme;
      state.audioBgmMode = mode;
      state.audioBossPhase = bossPhase;
    }

    const key = `${theme}:${mode}:${bossPhase}`;
    if (!force && key === audioLastMusicKey) return;
    audioLastMusicKey = key;
    if (mode === 'silent') {
      labSound.setMusicMode('silent');
    } else {
      labSound.setMusicState(theme, mode, bossPhase);
    }
  }

  function ensureLabSoundHook(): void {
    if (!labEngine) return;
    labEngine.onSound = (ev: SoundEvent) => {
      if (!isOpen) return;
      if (state.audioSoloSilenceCombat) return;
      if (performance.now() < state.audioMomentaryMuteUntil) return;
      if (state.audioPureWeaponOnly && (ev === 'hit' || ev === 'crit' || ev === 'kill' || ev === 'gold')) {
        return;
      }
      if (audioComparator) {
        const solo = audioComparator.getSoloKey();
        if (solo !== null && solo !== ev) return;
        if (audioComparator.getSoundDsp(ev).muted) return;
        if (audioComparator.isDefaultMutedInVersion(ev)) return;
      }
      recordAudioEvent(ev, 'combat');
      if (state.audioSfxEnabled && labSound) {
        labSound.setActiveHeroId(labEngine?.getActiveHero().id);
        const activeBoss = labEngine?.getActiveBoss();
        if (activeBoss) labSound.setActiveBossKind(activeBoss.kind);
        labSound.unlockAudio();
        if (audioComparator) {
          audioComparator.playActive(ev, labEngine?.lastHitMaterial ?? 'blade');
        } else {
          labSound.play(ev);
        }
      }
    };
  }

  function updateAudioVuMeter(): void {
    if (state.tab !== 'audio' || !audioVuFillEl || !labSound) return;
    const an = labSound.getSfxAnalyser();
    if (!an) return;
    if (!audioVuBins || audioVuBins.length !== an.fftSize) {
      audioVuBins = new Uint8Array(an.fftSize);
    }
    an.getByteTimeDomainData(audioVuBins);
    let peak = 0;
    for (let i = 0; i < audioVuBins.length; i++) {
      const v = Math.abs(audioVuBins[i] - 128) / 128;
      if (v > peak) peak = v;
    }
    const pct = Math.min(100, Math.round(Math.pow(peak, 0.65) * 145));
    audioVuFillEl.style.width = `${pct}%`;
  }

  function updateAudioBusTelemetry(force = false): void {
    if (state.tab !== 'audio' || !audioBusTelemetryEl) return;
    const now = performance.now();
    if (!force && now - audioLastBusFlush < 250) return;
    audioLastBusFlush = now;
    if (!labSound) {
      audioBusTelemetryEl.textContent = '未挂载 SoundEngine';
      return;
    }
    const counts = audioComparator?.getBankCounts() ?? { cc0Loaded: 0, cc0Total: 40, midLoaded: 0, midTotal: 32 };
    const tuned = audioComparator?.getTunedSoundCount() ?? 0;
    const soloKey = audioComparator?.getSoloKey();
    const soloPart = soloKey ? ` · <b style="color:#fbbf24">S独奏</b>` : '';
    audioBusTelemetryEl.innerHTML = `开源 <b>${counts.cc0Loaded}/${counts.cc0Total}</b> · 母带 <b>${counts.midLoaded}/${counts.midTotal}</b> · 已调音 <b style="color:#34d399">${tuned}</b> 条${soloPart}`;
  }

  function syncSkillHud(force = false): void {
    if (!labEngine) return;
    const hero = labEngine.getActiveHero();
    const skin = labEngine.getActiveSkin();
    const isBalance = state.sceneTab === 'balance';
    const realCdActive = isBalance || state.sandboxRealCd;
    const shiftDock = isBalance && !balanceLab.isDockCollapsed();

    if (force || skillHudCache.shiftDock !== shiftDock) {
      skillHudCache.shiftDock = shiftDock;
      skillHudEl.classList.toggle('shift-dock', shiftDock);
      hudBarEl.classList.toggle('shift-dock', shiftDock);
    }
    if (force || skillHudCache.skillKind !== hero.skill.kind) {
      skillHudCache.skillKind = hero.skill.kind;
      skillIconEl.innerHTML = getSkillIconSvg(hero.skill.kind, 28);
    }
    if (force || skillHudCache.glow1 !== skin.palette.skillPrimary) {
      skillHudCache.glow1 = skin.palette.skillPrimary;
      skillBtnEl.style.setProperty('--skill-glow', skin.palette.skillPrimary);
    }
    if (force || skillHudCache.glow2 !== skin.palette.skillSecondary) {
      skillHudCache.glow2 = skin.palette.skillSecondary;
      skillBtnEl.style.setProperty('--skill-glow-2', skin.palette.skillSecondary);
    }

    const activeUlt = labEngine.getActiveUltRemaining();
    const activeUltFlag = Boolean(activeUlt);
    const cdRem = realCdActive ? Math.max(0, labEngine.dashCooldown) : 0;
    const onCd = !activeUltFlag && cdRem > 0.04;
    const ready = !activeUltFlag && !onCd;
    const maxCd = Math.max(0.1, labEngine.getEffectiveSkillCooldown());

    if (force || skillHudCache.ready !== ready) {
      skillHudCache.ready = ready;
      skillBtnEl.classList.toggle('ready', ready);
    }
    if (force || skillHudCache.activeUlt !== activeUltFlag) {
      skillHudCache.activeUlt = activeUltFlag;
      skillBtnEl.classList.toggle('active-ult', activeUltFlag);
    }
    if (force || skillHudCache.onCd !== onCd) {
      skillHudCache.onCd = onCd;
      skillBtnEl.classList.toggle('on-cd', onCd);
    }

    const cdHidden = !onCd;
    if (force || skillHudCache.cdHidden !== cdHidden) {
      skillHudCache.cdHidden = cdHidden;
      skillCdNumEl.classList.toggle('hidden', cdHidden);
    }
    if (!cdHidden) {
      const cdText = cdRem >= 10 ? cdRem.toFixed(0) : cdRem.toFixed(1);
      if (force || skillHudCache.cdText !== cdText) {
        skillHudCache.cdText = cdText;
        skillCdNumEl.textContent = cdText;
      }
    }

    const ratio = activeUlt
      ? Math.max(0, Math.min(1, activeUlt.life / Math.max(0.1, activeUlt.maxLife)))
      : ready
        ? 1
        : Math.max(0, Math.min(1, 1 - cdRem / maxCd));
    const dashOffset = (LAB_SKILL_RING_C * (1 - ratio)).toFixed(1);
    if (force || skillHudCache.dashOffset !== dashOffset) {
      skillHudCache.dashOffset = dashOffset;
      skillRingEl.setAttribute('stroke-dashoffset', dashOffset);
    }

    const labelText = activeUlt
      ? `${hero.skill.name} · ${activeUlt.life.toFixed(1)}s`
      : onCd
        ? `${hero.skill.name} · 冷却`
        : `${hero.skill.name} · 就绪`;
    if (force || skillHudCache.labelText !== labelText) {
      skillHudCache.labelText = labelText;
      skillLabelEl.textContent = labelText;
    }
    if (force || skillHudCache.labelActive !== activeUltFlag) {
      skillHudCache.labelActive = activeUltFlag;
      skillLabelEl.classList.toggle('active-ult', activeUltFlag);
    }

    const modeText = isBalance
      ? `真实CD · ${maxCd.toFixed(1)}s`
      : state.sandboxRealCd
        ? `真实CD · ${maxCd.toFixed(1)}s ↺`
        : `0CD 无限 (原${maxCd.toFixed(1)}s)`;
    if (force || skillHudCache.modeText !== modeText) {
      skillHudCache.modeText = modeText;
      skillModeBtn.textContent = modeText;
    }
    if (force || skillHudCache.modeRealCd !== realCdActive) {
      skillHudCache.modeRealCd = realCdActive;
      skillModeBtn.classList.toggle('real-cd', realCdActive);
      skillModeBtn.title = isBalance
        ? '无尽/数值模拟模式强制采用实机真实冷却计时'
        : '点击切换：靶场 0CD 连放 ↔ 真实冷却计时';
    }
  }

  function triggerLabActiveSkill(): void {
    if (!labEngine) return;
    if (labSound) {
      labSound.unlockAudio();
    }
    if (state.sceneTab === 'balance' || state.sandboxRealCd) {
      labEngine.triggerActiveSkill(getMoveInput());
    } else {
      triggerHeroUltNow();
    }
    syncSkillHud(true);
  }

  const keys = new Set<string>();

  const balanceLab = createDevBalanceLab({
    stageEl,
    getEngine: () => labEngine,
    onSyncChapter: (ch) => {
      state.chapterId = ch;
      overlay.querySelectorAll<HTMLButtonElement>('[data-ch]').forEach((b) => {
        b.classList.toggle('active', b.dataset.ch === ch);
      });
      ensureLabSoundHook();
      syncLabMusic(true);
      syncSkillHud(true);
    },
    onStatusChanged: () => {
      ensureLabSoundHook();
      updateHudLabel();
      syncSkillHud(true);
    },
    onDockToggle: () => {
      syncSkillHud(true);
    },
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
    eng.astrolabeZones.length = 0;
    eng.supplyCrates.length = 0;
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
        const ex = Math.max(56, Math.min(state.arenaW - 56, eng.playerX + Math.cos(ang) * radius));
        const ey = Math.max(56, Math.min(state.arenaH - 56, eng.playerY + Math.sin(ang) * radius));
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
    ensureLabSoundHook();
    updateHudLabel();
    syncSkillHud(true);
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
        ex = Math.max(56, Math.min(state.arenaW - 56, (atX ?? labEngine.playerX) + Math.cos(ang) * dist));
        ey = Math.max(56, Math.min(state.arenaH - 56, (atY ?? labEngine.playerY) + Math.sin(ang) * dist));
      }
      const e = labEngine.spawnEnemyAt(state.enemyKind, ex, ey, isElite, {
        allowedAffixes: state.enemyAffix !== 'none' ? [state.enemyAffix] : undefined,
      });
      if (e.aiTimer > 0.7) e.aiTimer = 0.65;
      // 霓虹乐伎在实验室召唤时附带 3 名友军护卫，方便立刻肉眼检视「金弦护佑连线」实战效果！
      if (isElite && state.enemyAffix === 'neon_musician' && i === 0) {
        const escortKinds: EnemyKind[] = ['samurai', 'wolf', 'parasol'];
        for (let k = 0; k < escortKinds.length; k++) {
          const ea = (k / escortKinds.length) * Math.PI * 2 + 0.5;
          labEngine.spawnEnemyAt(
            escortKinds[k],
            Math.max(56, Math.min(state.arenaW - 56, ex + Math.cos(ea) * 92)),
            Math.max(56, Math.min(state.arenaH - 56, ey + Math.sin(ea) * 92)),
            false,
          );
        }
      }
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
    if (state.sceneTab === 'weapons') {
      infoEl.textContent = `${summarizeLoadout()} · ${vpTag}`;
    } else if (state.sceneTab === 'heroes') {
      const h = HEROES[state.heroId];
      infoEl.textContent = `${h.name} · 奥义「${h.skill.name}」 · ${vpTag}`;
    } else if (state.sceneTab === 'balance') {
      infoEl.textContent = balanceLab.getHudSummary();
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

  const WEAPON_SOUND_TO_ID: Partial<Record<SoundEvent, string>> = {
    slash: 'katana',
    slash_heavy: 'scythe',
    dagger: 'dagger',
    thrust: 'spear',
    arc_zap: 'arc_coil',
    shoot: 'smg',
    crossbow: 'crossbow',
    shotgun: 'shotgun',
    bomb_launch: 'thunder_bomb',
    bomb_explode: 'thunder_bomb',
    laser: 'laser_prism',
    magic_cast: 'wand',
    chakram: 'chakram',
  };

  function getAuditionTargetLabel(key: AuditionTargetKey): string {
    if (key === 'boss_warning') return '🚨 首领入场警报';
    if (key === 'ui_click') return '🖱️ UI 按钮点击';
    return SOUND_EVENT_META.get(key)?.label ?? key;
  }

  /** 为非武器条目提供「🎯 实机演示」：直接在画布触发对应的打击靶场/受击/护盾/闪避/怪物预警/共鸣/英雄大招画面 + 当前版本音效！ */
  function triggerLiveVisualDemo(key: AuditionTargetKey): void {
    if (key === 'hit' || key === 'crit' || key === 'kill' || key === 'elite_kill') {
      launchImpactLiveTest(key);
      return;
    }
    state.audioCompareFocus = key;
    state.audioMomentaryMuteUntil = 0;
    if (!labEngine) {
      auditionInSpecificVersion(state.audioVersion, key);
      return;
    }
    state.audioSoloSilenceCombat = false;
    state.paused = false;
    overlay.querySelector('#dev-lab-pause')?.classList.remove('active');

    if (key === 'boss_warning') {
      spawnBossForLiveAudioTest(labSound?.getActiveBossKind() ?? 'boss');
      return;
    }
    if (key === 'enemy_charge' || key === 'enemy_cast' || key === 'enemy_explode') {
      clearLiveImpactMode();
      state.sceneTab = 'enemies';
      labEngine.playerX = state.arenaW / 2 - 80;
      labEngine.playerY = state.arenaH / 2;
      clearWorldEntities(labEngine);
      labEngine.weapons.length = 0;
      const mobKind: EnemyKind = key === 'enemy_charge' ? 'wolf' : key === 'enemy_cast' ? 'mage' : 'lantern';
      const dist = key === 'enemy_explode' ? 92 : 170;
      const e = labEngine.spawnEnemyAt(mobKind, labEngine.playerX + dist, labEngine.playerY, false);
      e.aiTimer = 0.05;
      if (key === 'enemy_cast') {
        e.aiState = 'charge';
        e.aiTimer = 0.08;
      }
      if (key === 'enemy_explode') {
        e.aiState = 'charge';
        e.aiTimer = 0.25;
      }
      updateHudLabel();
      syncAudioStageBar();
      renderPanel();
      return;
    }
    if (key === 'boss_atk' || key === 'boss_telegraph' || key === 'boss_phase' || key === 'boss_death' || key === 'boss_burst' || key === 'boss_supernova') {
      clearLiveImpactMode();
      const kind = labSound?.getActiveBossKind() ?? 'boss';
      let boss = labEngine.getActiveBoss();
      if (!boss || boss.kind !== kind) {
        spawnBossForLiveAudioTest(kind);
        boss = labEngine.getActiveBoss();
      }
      if (boss) {
        if (key === 'boss_telegraph') labEngine.triggerBossUltimate(boss);
        else if (key === 'boss_death' || key === 'boss_burst' || key === 'boss_supernova') labEngine.triggerBossDeathDemo(boss);
        else auditionInSpecificVersion(state.audioVersion, key);
      }
      return;
    }
    if (key === 'ult') {
      clearLiveImpactMode();
      labSound?.setActiveHeroId(state.heroId);
      if (labEngine.getActiveHero().id !== state.heroId) {
        applyHeroSetup();
      }
      triggerHeroUltNow();
      syncSkillHud(true);
      syncAudioStageBar();
      renderPanel();
      return;
    }
    const pushLabFloat = (x: number, y: number, text: string, color: string, crit = true) => {
      labEngine!.floatingTexts.push({ x, y, vy: -52, text, color, crit, life: 0.78, maxLife: 0.78 });
    };
    const pushLabWave = (
      x: number,
      y: number,
      maxRadius: number,
      color: string,
      accentColor: string,
      kind: 'emp_blast' | 'react_overload' | 'react_quench' | 'react_maglock' = 'emp_blast',
    ) => {
      labEngine!.shockwaves.push({ x, y, maxRadius, color, accentColor, kind, life: 0.36, maxLife: 0.36, rotation: 0 });
    };
    if (key === 'dash') {
      pushLabWave(labEngine.playerX, labEngine.playerY, 64, '#38bdf8', '#e0f2fe', 'emp_blast');
      pushLabFloat(labEngine.playerX, labEngine.playerY - 26, '💨 疾步冲刺!', '#7dd3fc', false);
      auditionInSpecificVersion(state.audioVersion, 'dash', true);
      return;
    }
    if (key === 'hurt' || key === 'low_hp') {
      labEngine.playerHurtFlash = 0.26;
      labEngine.triggerShake(0.22, 6.5);
      pushLabFloat(labEngine.playerX, labEngine.playerY - 28, key === 'low_hp' ? '❤️‍🩹 濒死警报!' : '-24', '#fb7185', true);
      auditionInSpecificVersion(state.audioVersion, key, true);
      return;
    }
    if (key === 'shield_block') {
      pushLabWave(labEngine.playerX, labEngine.playerY, 88, '#38bdf8', '#67e8f9', 'emp_blast');
      labEngine.triggerShake(0.14, 4);
      pushLabFloat(labEngine.playerX, labEngine.playerY - 30, '相位抵挡!', '#67e8f9', true);
      auditionInSpecificVersion(state.audioVersion, 'shield_block', true);
      return;
    }
    if (key === 'player_dodge') {
      pushLabWave(labEngine.playerX, labEngine.playerY, 68, '#34d399', '#a7f3d0', 'emp_blast');
      pushLabFloat(labEngine.playerX, labEngine.playerY - 28, '闪避!', '#34d399', false);
      auditionInSpecificVersion(state.audioVersion, 'player_dodge', true);
      return;
    }
    if (key === 'heal') {
      pushLabWave(labEngine.playerX, labEngine.playerY, 74, '#34d399', '#a7f3d0', 'emp_blast');
      pushLabFloat(labEngine.playerX, labEngine.playerY - 28, '+25 HP', '#34d399', false);
      auditionInSpecificVersion(state.audioVersion, 'heal', true);
      return;
    }
    if (key === 'crate_break' || key === 'altar_pact' || key === 'gold' || key === 'buy' || key === 'merge' || key === 'wave_clear') {
      const fxMap: Record<string, { col: string; acc: string; txt: string }> = {
        crate_break: { col: '#fbbf24', acc: '#fef08a', txt: '📦 补给开启!' },
        altar_pact: { col: '#f43f5e', acc: '#c084fc', txt: '🕯️ 血契达成!' },
        gold: { col: '#fde047', acc: '#fef9c3', txt: '+18 金币' },
        buy: { col: '#38bdf8', acc: '#bae6fd', txt: '🛒 购入装备!' },
        merge: { col: '#c084fc', acc: '#fde047', txt: '⚒️ 神兵升阶!' },
        wave_clear: { col: '#34d399', acc: '#fde047', txt: '🏆 波次清场!' },
      };
      const fx = fxMap[key];
      pushLabWave(labEngine.playerX, labEngine.playerY, key === 'wave_clear' ? 120 : 76, fx.col, fx.acc, 'emp_blast');
      pushLabFloat(labEngine.playerX, labEngine.playerY - 28, fx.txt, fx.col, true);
      auditionInSpecificVersion(state.audioVersion, key, true);
      return;
    }
    if (key === 'res_plasma' || key === 'res_shatter' || key === 'res_maglock') {
      const tx = labEngine.enemies[0]?.x ?? labEngine.playerX + 115;
      const ty = labEngine.enemies[0]?.y ?? labEngine.playerY;
      const cfg =
        key === 'res_plasma'
          ? { color: '#fb923c', acc: '#fde047', kind: 'react_overload' as const, txt: '⚡电浆爆!' }
          : key === 'res_shatter'
            ? { color: '#f43f5e', acc: '#67e8f9', kind: 'react_quench' as const, txt: '🔥淬裂!' }
            : { color: '#67e8f9', acc: '#fde047', kind: 'react_maglock' as const, txt: '❄️磁锁!' };
      pushLabWave(tx, ty, 118, cfg.color, cfg.acc, cfg.kind);
      pushLabFloat(tx, ty - 24, cfg.txt, cfg.color, true);
      auditionInSpecificVersion(state.audioVersion, key, true);
      return;
    }
    auditionInSpecificVersion(state.audioVersion, key, true);
  }

  function equipSingleWeaponForLiveAudioTest(weaponId: string): void {
    clearLiveImpactMode();
    state.selectedWeaponId = weaponId;
    state.loadout = [{ id: weaponId, tier: state.weaponTier }];
    state.sceneTab = 'weapons';
    state.invincibleDummies = true;
    state.audioSoloSilenceCombat = false;
    state.paused = false;
    overlay.querySelector('#dev-lab-pause')?.classList.remove('active');
    if (labEngine) {
      // 自动回正猫咪到竞技场中心 + 按该武器真实射程刷一圈贴身木桩，保证第 1 帧立刻开打发声！
      labEngine.playerX = state.arenaW / 2;
      labEngine.playerY = state.arenaH / 2;
      clearWorldEntities(labEngine);
      equipWeaponLoadout(labEngine, state.loadout);
      const def = WEAPONS[weaponId];
      const ringRadius = Math.max(88, Math.min(215, Math.round((def?.range ?? 180) * 0.72)));
      const kinds: EnemyKind[] = ['samurai', 'parasol', 'golem', 'slime'];
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const ex = labEngine.playerX + Math.cos(ang) * ringRadius;
        const ey = labEngine.playerY + Math.sin(ang) * ringRadius;
        const d = labEngine.spawnEnemyAt(kinds[i % kinds.length], ex, ey, false);
        d.maxHp = 999999;
        d.hp = 999999;
        d.speed = 0;
        d.damage = 0;
        d.aiTimer = 9999;
      }
    }
    updateHudLabel();
    updateAudioTicker(null);
    syncAudioStageBar();
    if (state.tab === 'audio') renderPanel();
  }

  function spawnBossForLiveAudioTest(kind: 'boss_samurai' | 'boss_fox' | 'boss_catgod' | 'boss'): void {
    clearLiveImpactMode();
    labSound?.setActiveBossKind(kind);
    state.enemyKind = kind;
    state.sceneTab = 'enemies';
    state.observeOnly = true;
    state.audioSoloSilenceCombat = false;
    state.paused = false;
    overlay.querySelector('#dev-lab-pause')?.classList.remove('active');
    if (labEngine) {
      labEngine.playerX = state.arenaW / 2 - 110;
      labEngine.playerY = state.arenaH / 2;
      clearWorldEntities(labEngine);
      labEngine.weapons.length = 0;
      const b = labEngine.spawnEnemyAt(kind, state.arenaW / 2 + 120, state.arenaH / 2, false);
      labEngine.replayBossIntro(b);
      audioComparator?.playBossWarningActive(kind);
    }
    updateHudLabel();
    syncAudioStageBar();
    if (state.tab === 'audio') renderPanel();
  }

  function renderAudioPanel(): void {
    audioLogListEl = null;
    audioLogCountEl = null;
    audioBusTelemetryEl = null;

    // ===== Zone 1：紧凑常驻顶部对比工作台（永远不滚出视线！） =====
    const deck = document.createElement('div');
    deck.className = 'dev-lab-aud-deck';

    // Row 1：静听模式(暂停右侧) + 仅听SFX + SFX 音量
    const topRow = document.createElement('div');
    topRow.className = 'dev-lab-aud-toprow';

    const bSilence = document.createElement('button');
    bSilence.type = 'button';
    bSilence.className = `dev-lab-btn${state.audioSoloSilenceCombat ? ' danger' : ''}`;
    bSilence.style.cssText = 'padding:4px 6px;font-size:10px;white-space:nowrap;';
    bSilence.textContent = state.audioSoloSilenceCombat ? '▶ 恢复实战 (Q)' : '⏸ 静听模式 (Q)';
    bSilence.title = '一键暂停并静音右侧实战杂音，纯净对比单条音效（快捷键 Q）';
    bSilence.onclick = () => toggleSoloSilenceCombat();

    const bSoloBgm = document.createElement('button');
    bSoloBgm.type = 'button';
    bSoloBgm.className = `dev-lab-btn${!state.audioBgmEnabled ? ' active' : ''}`;
    bSoloBgm.style.cssText = 'padding:4px 6px;font-size:10px;white-space:nowrap;';
    bSoloBgm.textContent = state.audioBgmEnabled ? '🎧 关BGM' : '♪ 开BGM';
    bSoloBgm.title = '静音或恢复背景音乐';
    bSoloBgm.onclick = () => {
      state.audioBgmEnabled = !state.audioBgmEnabled;
      syncLabMusic(true);
      syncAudioTopbarButtons();
      renderPanel();
    };

    const sfxPct = Math.round((labSound?.getSfxVolume() ?? 0.9) * 100);
    const volWrap = document.createElement('div');
    volWrap.style.cssText = 'display:flex;align-items:center;gap:4px;flex:1;min-width:0;';
    volWrap.innerHTML = `<input type="range" id="dev-lab-sfx-vol" min="0" max="100" value="${sfxPct}" style="width:100%;accent-color:#38bdf8;cursor:pointer;"/><span id="dev-lab-sfx-val" style="font:700 10px/1 monospace;color:#fbbf24;width:28px;text-align:right;">${sfxPct}%</span>`;
    const sfxSlider = volWrap.querySelector<HTMLInputElement>('#dev-lab-sfx-vol')!;
    const sfxVal = volWrap.querySelector<HTMLSpanElement>('#dev-lab-sfx-val')!;
    sfxSlider.addEventListener('input', () => {
      const v = Number(sfxSlider.value) || 0;
      sfxVal.textContent = `${v}%`;
      if (labSound) {
        labSound.unlockAudio();
        labSound.setSfxVolume(v / 100, true);
        if (v > 0) state.audioSfxEnabled = true;
        syncAudioTopbarButtons();
      }
    });
    topRow.append(bSilence, bSoloBgm, volWrap);
    deck.appendChild(topRow);

    // Row 2：无限扩展多版本音源注册表（flex-wrap 自动适配任意数量版本！）
    const verBar = document.createElement('div');
    verBar.className = 'dev-lab-aud-verbar';
    const tunedCount = audioComparator?.getTunedSoundCount() ?? 0;
    for (const vm of LAB_AUDIO_VERSIONS) {
      const vb = document.createElement('button');
      vb.type = 'button';
      vb.className = `dev-lab-aud-vpill${state.audioVersion === vm.id ? ' active' : ''}`;
      vb.style.setProperty('--ver-col', vm.accent);
      vb.textContent = vm.id === 'custom_mix' && tunedCount > 0 ? `★混搭(${tunedCount})` : vm.shortLabel;
      vb.title = vm.desc;
      vb.onclick = () => setLabAudioVersion(vm.id, true);
      verBar.appendChild(vb);
    }
    deck.appendChild(verBar);

    // Row 2.5：Metric AB 风格一键 A/B 对照切换条（任意挑 2 个版本实时盲听对比！）
    const abBar = document.createElement('div');
    abBar.className = 'dev-lab-aud-abbar';
    const abLbl = document.createElement('span');
    abLbl.style.cssText = 'color:#94a3b8;font-weight:700;white-space:nowrap;';
    abLbl.textContent = '对照:';
    const selA = document.createElement('select');
    selA.id = 'dev-lab-ab-slot-a';
    const selB = document.createElement('select');
    selB.id = 'dev-lab-ab-slot-b';
    for (const vm of LAB_AUDIO_VERSIONS) {
      const oA = document.createElement('option');
      oA.value = vm.id;
      oA.textContent = vm.shortLabel;
      if (state.audioAbSlotA === vm.id) oA.selected = true;
      selA.appendChild(oA);
      const oB = document.createElement('option');
      oB.value = vm.id;
      oB.textContent = vm.shortLabel;
      if (state.audioAbSlotB === vm.id) oB.selected = true;
      selB.appendChild(oB);
    }
    selA.onchange = () => {
      state.audioAbSlotA = selA.value as LabAudioVersionId;
      syncAudioStageBar();
    };
    selB.onchange = () => {
      state.audioAbSlotB = selB.value as LabAudioVersionId;
      syncAudioStageBar();
    };
    const bFlip = document.createElement('button');
    bFlip.type = 'button';
    bFlip.id = 'dev-lab-ab-flip-deck';
    bFlip.className = 'dev-lab-btn accent';
    bFlip.style.cssText = 'padding:2.5px 6px;font-size:9.8px;white-space:nowrap;';
    const flipTarget = state.audioVersion === state.audioAbSlotA ? state.audioAbSlotB : state.audioAbSlotA;
    bFlip.textContent = `⇄ 切${VERSION_META_BY_ID[flipTarget]?.shortLabel ?? 'B'} (X)`;
    bFlip.title = '在左侧两个选定版本之间瞬间切换实战音频（快捷键 X）';
    bFlip.onclick = () => toggleAbCompare();
    abBar.append(abLbl, selA, selB, bFlip);
    deck.appendChild(abBar);

    const statusLine = document.createElement('div');
    statusLine.style.cssText = 'display:flex;align-items:center;justify-content:space-between;font-size:9.6px;color:#94a3b8;';
    const telemetrySpan = document.createElement('div');
    audioBusTelemetryEl = telemetrySpan;
    const hotkeyHint = document.createElement('span');
    hotkeyHint.style.color = '#64748b';
    hotkeyHint.textContent = '1-6听 · 0无音 · X切AB · E独奏';
    statusLine.append(telemetrySpan, hotkeyHint);
    deck.appendChild(statusLine);

    const vuWrap = document.createElement('div');
    vuWrap.className = 'dev-lab-aud-vu';
    vuWrap.title = '实时 SFX 总线响度 VU 表';
    const vuFill = document.createElement('div');
    vuFill.className = 'dev-lab-aud-vu-fill';
    audioVuFillEl = vuFill;
    vuWrap.appendChild(vuFill);
    deck.appendChild(vuWrap);

    // Row 3：常驻「多版本音源实时切换 + FMOD/Wwise 级实时 DSP 调音器」卡
    const focusCard = document.createElement('div');
    focusCard.className = 'dev-lab-aud-focus';
    const focusKey = state.audioCompareFocus;
    const focusLabel = getAuditionTargetLabel(focusKey);
    const curPick = audioComparator?.getCustomPick(focusKey) ?? null;
    const curDsp = audioComparator?.getSoundDsp(focusKey) ?? {
      gain: 1,
      pitch: 1,
      lowpassHz: 16000,
      cooldownMs: 0,
      muted: false,
    };
    const isDefaultSilent = audioComparator?.isDefaultMutedInVersion(focusKey, state.audioVersion) ?? false;
    const isDspMod = audioComparator?.isDspModified(curDsp) ?? false;
    const isSoloFocus = audioComparator?.getSoloKey() === focusKey;
    const lastVerOnFocus = state.audioLastPlayed?.key === focusKey ? state.audioLastPlayed.ver : null;

    const focusHead = document.createElement('div');
    focusHead.className = 'dev-lab-aud-focus-head';
    const focusTitle = document.createElement('span');
    focusTitle.id = 'dev-lab-abc-focus-label';
    focusTitle.style.cssText = 'color:#fde047;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1;';
    focusTitle.textContent = lastVerOnFocus ? `${focusLabel} · 刚听${VERSION_SHORT_TAG[lastVerOnFocus]}` : focusLabel;

    const focusActs = document.createElement('div');
    focusActs.className = 'dev-lab-aud-focus-acts';

    const bSolo = document.createElement('button');
    bSolo.type = 'button';
    bSolo.id = 'dev-lab-aud-solo-btn';
    bSolo.className = `dev-lab-aud-pill-sm${isSoloFocus ? ' solo-on' : ''}`;
    bSolo.textContent = isSoloFocus ? 'S 独奏中' : 'S 独奏';
    bSolo.title = '实战中仅独奏当前这一条音效（屏蔽其他所有杂音，快捷键 E）';
    bSolo.onclick = () => {
      audioComparator?.toggleSoloKey(focusKey);
      updateAudioBusTelemetry(true);
      syncAudioStageBar();
      renderPanel();
    };

    const bDspToggle = document.createElement('button');
    bDspToggle.type = 'button';
    bDspToggle.className = `dev-lab-aud-pill-sm${state.audioDspOpen ? ' dsp-open' : ''}`;
    bDspToggle.textContent = state.audioDspOpen ? '🎛️▴' : '🎛️▾';
    bDspToggle.title = '展开/收起实时音色微调（音量/音高/低通截止/触发冷却）';
    bDspToggle.onclick = () => {
      state.audioDspOpen = !state.audioDspOpen;
      renderPanel();
    };

    focusActs.append(bSolo);
    if (isDspMod) {
      const bReset = document.createElement('button');
      bReset.type = 'button';
      bReset.className = 'dev-lab-aud-pill-sm';
      bReset.textContent = '↺';
      bReset.title = '还原此音效的音量/音高/低通截止/冷却/无音效状态为默认';
      bReset.onclick = () => {
        audioComparator?.resetSoundDsp(focusKey);
        updateAudioBusTelemetry(true);
        syncAudioStageBar();
        renderPanel();
      };
      focusActs.appendChild(bReset);
    }
    focusActs.appendChild(bDspToggle);
    focusHead.append(focusTitle, focusActs);
    focusCard.appendChild(focusHead);

    // 自动换行的全版本试听条（无论未来扩到 6、8、12 个版本都不会挤爆！）
    const cmpBar = document.createElement('div');
    cmpBar.className = 'dev-lab-aud-cmpbar';
    LAB_BASE_VERSIONS.forEach((vm, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isLit = state.audioComparePlayingTag === vm.shortTag || lastVerOnFocus === vm.id;
      const defSilent = audioComparator?.isDefaultMutedInVersion(focusKey, vm.id) ?? false;
      btn.className = `dev-lab-aud-vpill${isLit ? ' active' : ''}`;
      btn.style.setProperty('--ver-col', vm.accent);
      if (defSilent) btn.style.opacity = '0.52';
      btn.textContent = defSilent ? `${vm.shortTag}(无)` : `听${vm.shortTag}`;
      btn.title = `${vm.name}（快捷键 ${idx + 1}）${defSilent ? ' · 该版本默认静默此行为' : ''}`;
      btn.onclick = () => auditionInSpecificVersion(vm.id, focusKey);
      cmpBar.appendChild(btn);
    });
    const bSeq = document.createElement('button');
    bSeq.type = 'button';
    bSeq.className = `dev-lab-btn${state.audioComparePlayingTag ? ' active' : ' accent'}`;
    bSeq.style.cssText = 'flex:1.4 1 64px;padding:3px 4px;font-size:9.8px;';
    bSeq.textContent = state.audioComparePlayingTag ? `▶ 播 ${state.audioComparePlayingTag}` : '🔁 连播';
    bSeq.title = '依次自动播放当前音效在各可用版本中的听感（快捷键 R）';
    bSeq.onclick = () => runSequentialAbcdCompare(focusKey);
    cmpBar.appendChild(bSeq);
    focusCard.appendChild(cmpBar);

    // 实时换源条：点击任意注册版本立刻写入★混搭并实时生效；点击「无」直接设为无音效！
    const pickBar = document.createElement('div');
    pickBar.className = 'dev-lab-aud-pickbar';
    const pickLbl = document.createElement('span');
    if (curDsp.muted) {
      pickLbl.textContent = '实战实时：🔇 无音效';
      pickLbl.style.color = '#fb7185';
    } else if (curPick) {
      pickLbl.textContent = `实战实时：${VERSION_META_BY_ID[curPick]?.shortLabel ?? curPick}`;
      pickLbl.style.color = '#6ee7b7';
    } else if (isDefaultSilent) {
      pickLbl.textContent = '当前版默认：🔇 无音效';
      pickLbl.style.color = '#fda4af';
    } else {
      pickLbl.textContent = '实时改用：';
    }
    const pickBtns = document.createElement('div');
    pickBtns.className = 'dev-lab-aud-pickbtns';
    for (const vm of LAB_BASE_VERSIONS) {
      const pb = document.createElement('button');
      pb.type = 'button';
      pb.dataset.livePick = vm.id;
      const isPickedNow = !curDsp.muted && curPick === vm.id;
      pb.className = `dev-lab-aud-mini${isPickedNow ? ' picked' : ''}`;
      if (isPickedNow) {
        pb.style.borderColor = vm.accent;
        pb.style.background = `color-mix(in srgb, ${vm.accent} 26%, rgba(15,23,42,0.92))`;
        pb.style.color = '#ffffff';
      }
      pb.textContent = isPickedNow ? `✓${vm.shortTag}` : vm.shortTag;
      pb.title = `立刻将「${focusLabel}」的实战音源改为 ${vm.name}（自动启用★混搭实时生效）`;
      pb.onclick = () => {
        const nextPick = isPickedNow ? null : vm.id;
        if (curDsp.muted) {
          audioComparator?.updateSoundDsp(focusKey, { muted: false });
        }
        audioComparator?.setCustomPick(focusKey, nextPick);
        if (nextPick !== null && state.audioVersion !== 'custom_mix') {
          setLabAudioVersion('custom_mix', false);
        }
        if (state.audioSoloSilenceCombat || state.paused) {
          auditionInSpecificVersion(nextPick ?? state.audioVersion, focusKey);
        } else {
          state.audioMomentaryMuteUntil = 0;
          updateAudioBusTelemetry(true);
          syncAudioStageBar();
          renderPanel();
        }
      };
      pickBtns.appendChild(pb);
    }
    const pbNone = document.createElement('button');
    pbNone.type = 'button';
    pbNone.id = 'dev-lab-aud-mute-btn';
    pbNone.dataset.livePick = 'none';
    pbNone.className = `dev-lab-aud-mini v-none${curDsp.muted ? ' picked' : ''}`;
    pbNone.style.padding = '0 5px';
    pbNone.textContent = curDsp.muted ? '✓无' : '无';
    pbNone.title = '设为无音效：实战中彻底关闭该行为音效（快捷键 0 或 M）';
    pbNone.onclick = () => {
      const nextMuted = !curDsp.muted;
      audioComparator?.updateSoundDsp(focusKey, { muted: nextMuted });
      state.audioMomentaryMuteUntil = 0;
      updateAudioBusTelemetry(true);
      syncAudioStageBar();
      renderPanel();
    };
    pickBtns.appendChild(pbNone);
    pickBar.append(pickLbl, pickBtns);
    focusCard.appendChild(pickBar);

    if (focusKey === 'laser') {
      const resolvedLaserVer = audioComparator?.resolveVersionFor('laser', state.audioVersion) ?? 'v144_default';
      const isLaserUsingB = resolvedLaserVer === 'cc0_raw';
      const isLaserUsingE = resolvedLaserVer === 'v144_default' || resolvedLaserVer === 'material_impact';

      const synthBox = document.createElement('div');
      synthBox.style.cssText = 'display:flex;flex-direction:column;gap:3px;padding-top:4px;border-top:1px dashed rgba(34,211,238,0.42);';
      const synthHdr = document.createElement('div');
      synthHdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;font-size:9.4px;color:#67e8f9;font-weight:700;';
      synthHdr.innerHTML = '<span>⚡ E默认 · 脉冲能量炮光束</span><span style="color:#94a3b8;font-weight:500;">脉冲能量炮声学建模</span>';
      const synthRow = document.createElement('div');
      synthRow.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px;';
      const useProd = labSound?.getLaserUseProdSample() ?? false;
      const curStyle = labSound?.getLaserStyle() ?? DEFAULT_LASER_STYLE;

      for (const st of LASER_BEAM_STYLES) {
        const sb = document.createElement('button');
        sb.type = 'button';
        sb.dataset.laserStyle = st.id;
        const isSel = !useProd && curStyle === st.id && isLaserUsingE;
        sb.className = `dev-lab-aud-vpill${isSel ? ' active' : ''}`;
        sb.style.setProperty('--ver-col', '#22d3ee');
        sb.style.cssText += ';padding:3.5px 4px;font-size:9.3px;';
        sb.textContent = st.label;
        sb.title = st.desc;
        sb.onclick = () => {
          labSound?.setLaserStyle(st.id);
          if (isLaserUsingB) {
            // 跨 B开源 → E默认 切换时自动清除旧版遗留的音高/低通截止偏移，保证听到 1.00× 真实原声
            audioComparator?.resetSoundDsp('laser');
          } else {
            audioComparator?.updateSoundDsp('laser', { muted: false });
          }
          if (!isLaserUsingE) {
            audioComparator?.setCustomPick('laser', 'v144_default');
            if (state.audioVersion !== 'custom_mix') setLabAudioVersion('custom_mix', false);
          }
          auditionInSpecificVersion('v144_default', 'laser');
        };
        synthRow.appendChild(sb);
      }

      const prodBtn = document.createElement('button');
      prodBtn.type = 'button';
      prodBtn.dataset.laserStyle = 'prod_plasma';
      prodBtn.className = `dev-lab-aud-vpill${useProd && isLaserUsingE ? ' active' : ''}`;
      prodBtn.style.setProperty('--ver-col', '#22d3ee');
      prodBtn.style.cssText += ';padding:3.5px 4px;font-size:9.3px;';
      prodBtn.textContent = '★ 脉动能量涡流·默认';
      prodBtn.title = '正式版默认 CC0 1.0 脉动能量涡流母带（Freesound #524165，48Hz 高通除闷 + 45ms 平滑防破音）';
      prodBtn.onclick = () => {
        labSound?.setLaserUseProdSample(true);
        if (isLaserUsingB) {
          audioComparator?.resetSoundDsp('laser');
        } else {
          audioComparator?.updateSoundDsp('laser', { muted: false });
        }
        if (!isLaserUsingE) {
          audioComparator?.setCustomPick('laser', 'v144_default');
          if (state.audioVersion !== 'custom_mix') setLabAudioVersion('custom_mix', false);
        }
        auditionInSpecificVersion('v144_default', 'laser');
      };
      synthRow.prepend(prodBtn);

      synthBox.append(synthHdr, synthRow);
      focusCard.appendChild(synthBox);

      const cc0Box = document.createElement('div');
      cc0Box.style.cssText = 'display:flex;flex-direction:column;gap:3px;padding-top:4px;border-top:1px dashed rgba(245,158,11,0.34);';
      const cc0Hdr = document.createElement('div');
      cc0Hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;font-size:9.4px;color:#fcd34d;font-weight:700;';
      cc0Hdr.innerHTML = '<span>🔬 真实能量/脉冲炮库 (14选1 · CC0)</span><span style="color:#94a3b8;font-weight:500;">点选实时持续播放</span>';
      const cc0Row = document.createElement('div');
      cc0Row.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px;';
      const curLaserId = audioComparator?.getSelectedCc0LaserId() ?? 'cc0_beam_plasma_hybrid';
      for (const cand of CC0_LASER_CANDIDATES) {
        const cb = document.createElement('button');
        cb.type = 'button';
        cb.dataset.cc0Laser = cand.id;
        const isSel = curLaserId === cand.id;
        cb.className = `dev-lab-aud-vpill${isSel && isLaserUsingB ? ' active' : ''}`;
        cb.style.setProperty('--ver-col', '#f59e0b');
        cb.style.cssText += ';padding:3.5px 4px;font-size:9.3px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
        if (isSel && !isLaserUsingB) cb.style.borderColor = 'rgba(245,158,11,0.55)';
        cb.textContent = cand.label;
        cb.title = `${cand.desc}（点击立即实时持续播放，支持下方音高/低通截止/音量微调）`;
        cb.onclick = () => {
          audioComparator?.setSelectedCc0LaserId(cand.id);
          audioComparator?.updateSoundDsp('laser', { muted: false });
          audioComparator?.setCustomPick('laser', 'cc0_raw');
          if (state.audioVersion !== 'cc0_raw' && state.audioVersion !== 'custom_mix') {
            setLabAudioVersion('custom_mix', false);
          }
          if (state.audioSoloSilenceCombat || state.paused) {
            auditionInSpecificVersion('cc0_raw', 'laser');
          } else {
            state.audioMomentaryMuteUntil = 0;
            updateAudioBusTelemetry(true);
            syncAudioStageBar();
            renderPanel();
          }
        };
        cc0Row.appendChild(cb);
      }
      cc0Box.append(cc0Hdr, cc0Row);
      focusCard.appendChild(cc0Box);
    }

    if (focusKey === 'arc_zap') {
      const resolvedArcVer = audioComparator?.resolveVersionFor('arc_zap', state.audioVersion) ?? 'v144_default';
      const arcBox = document.createElement('div');
      arcBox.style.cssText = 'display:flex;flex-direction:column;gap:3px;padding-top:4px;border-top:1px dashed rgba(56,189,248,0.42);';
      const arcHdr = document.createElement('div');
      arcHdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;font-size:9.4px;color:#7dd3fc;font-weight:700;';
      arcHdr.innerHTML = '<span>⚡ 电弧圈拆轨 · 单音效独立试听</span><span style="color:#94a3b8;font-weight:500;">E默认 / B开源 / C母带 实时生效</span>';
      const arcRow = document.createElement('div');
      arcRow.style.cssText = 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;';
      const curArcMode = audioComparator?.getArcZapClipMode() ?? labSound?.getArcZapClipMode() ?? 'only_b';
      for (const m of ARC_ZAP_CLIP_MODES) {
        const ab = document.createElement('button');
        ab.type = 'button';
        ab.dataset.arcZapMode = m.id;
        const isSel = curArcMode === m.id;
        ab.className = `dev-lab-aud-vpill${isSel ? ' active' : ''}`;
        ab.style.setProperty('--ver-col', m.id === 'only_a' ? '#38bdf8' : m.id === 'only_b' ? '#fbbf24' : '#94a3b8');
        ab.style.cssText += ';padding:4px 4px;font-size:9.3px;';
        ab.textContent = m.label;
        ab.title = m.desc;
        ab.onclick = () => {
          audioComparator?.setArcZapClipMode(m.id);
          labSound?.setArcZapClipMode(m.id);
          audioComparator?.updateSoundDsp('arc_zap', { muted: false });
          auditionInSpecificVersion(resolvedArcVer, 'arc_zap');
        };
        arcRow.appendChild(ab);
      }
      arcBox.append(arcHdr, arcRow);
      focusCard.appendChild(arcBox);
    }

    // FMOD/Wwise 级 2×2 实时音色 DSP 调音滑块（全 44 类音效拖拽即刻生效！支持单滑块双击复原 + 一键恢复默认）
    if (state.audioDspOpen) {
      const dspHdr = document.createElement('div');
      dspHdr.style.cssText =
        'display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:4px;border-top:1px dashed rgba(148,163,184,0.28);font-size:9.3px;';
      const dspHdrTitle = document.createElement('span');
      dspHdrTitle.style.cssText = 'color:#94a3b8;font-weight:600;';
      dspHdrTitle.textContent = '🎛️ 参数微调（双击滑块可单项复原）';

      const bDspReset = document.createElement('button');
      bDspReset.type = 'button';
      bDspReset.id = 'dev-lab-dsp-reset-btn';
      bDspReset.className = 'dev-lab-aud-pill-sm';
      const hasAnyDspChange =
        Math.abs(curDsp.gain - 1) >= 0.015 ||
        Math.abs(curDsp.pitch - 1) >= 0.015 ||
        curDsp.lowpassHz < 15500 ||
        curDsp.cooldownMs > 0 ||
        curDsp.muted;
      bDspReset.textContent = '↺ 恢复默认';
      bDspReset.title = '一键还原当前音效的音量(100%) / 音高(1.00×) / 低通截止(全频) / 冷却(默认)';
      bDspReset.disabled = !hasAnyDspChange;
      bDspReset.style.cssText = hasAnyDspChange
        ? 'padding:2px 7px;font-size:9.3px;font-weight:700;color:#fde68a;border-color:rgba(245,158,11,0.68);background:rgba(245,158,11,0.16);cursor:pointer;'
        : 'padding:2px 7px;font-size:9.3px;opacity:0.42;cursor:default;';
      bDspReset.onclick = () => {
        audioComparator?.resetSoundDsp(focusKey);
        updateAudioBusTelemetry(true);
        syncAudioStageBar();
        if (state.audioSoloSilenceCombat || state.paused) {
          const tuningPreview =
            focusKey === 'laser' && labSound?.tuneLaserPreview(audioComparator?.getSoundDsp('laser'));
          if (!tuningPreview) auditionInSpecificVersion(state.audioVersion, focusKey);
        }
        renderPanel();
      };
      dspHdr.append(dspHdrTitle, bDspReset);
      focusCard.appendChild(dspHdr);

      const dspGrid = document.createElement('div');
      dspGrid.className = 'dev-lab-aud-dsp-grid';

      const makeDspSlider = (
        id: string,
        label: string,
        min: number,
        max: number,
        step: number,
        val: number,
        defaultVal: number,
        fmt: (v: number) => string,
        isMod: (v: number) => boolean,
        onInput: (v: number) => void,
        tooltip?: string,
      ) => {
        const cell = document.createElement('div');
        cell.className = 'dev-lab-aud-dsp-cell';
        const lbl = document.createElement('div');
        lbl.className = 'dev-lab-aud-dsp-lbl';
        lbl.title = tooltip ?? '双击恢复该项默认值';
        const nameEl = document.createElement('span');
        nameEl.textContent = label;
        const valEl = document.createElement('b');
        valEl.textContent = fmt(val);
        valEl.classList.toggle('mod', isMod(val));
        lbl.append(nameEl, valEl);

        const inp = document.createElement('input');
        inp.type = 'range';
        inp.id = id;
        inp.min = String(min);
        inp.max = String(max);
        inp.step = String(step);
        inp.value = String(val);
        const applySingleReset = () => {
          inp.value = String(defaultVal);
          valEl.textContent = fmt(defaultVal);
          valEl.classList.toggle('mod', isMod(defaultVal));
          onInput(defaultVal);
          updateAudioBusTelemetry(true);
          if (state.audioSoloSilenceCombat || state.paused) {
            const tuningPreview =
              focusKey === 'laser' && labSound?.tuneLaserPreview(audioComparator?.getSoundDsp('laser'));
            if (!tuningPreview) auditionInSpecificVersion(state.audioVersion, focusKey);
          } else {
            syncAudioStageBar();
          }
          renderPanel();
        };
        lbl.addEventListener('dblclick', applySingleReset);
        inp.addEventListener('dblclick', applySingleReset);
        inp.addEventListener('input', () => {
          const num = Number(inp.value);
          valEl.textContent = fmt(num);
          valEl.classList.toggle('mod', isMod(num));
          onInput(num);
          bDspReset.disabled = false;
          bDspReset.style.cssText =
            'padding:2px 7px;font-size:9.3px;font-weight:700;color:#fde68a;border-color:rgba(245,158,11,0.68);background:rgba(245,158,11,0.16);cursor:pointer;';
          if (!state.audioSoloSilenceCombat && !state.paused) {
            state.audioMomentaryMuteUntil = 0;
          }
          updateAudioBusTelemetry(true);
        });
        inp.addEventListener('change', () => {
          if (state.audioSoloSilenceCombat || state.paused) {
            const tuningPreview = focusKey === 'laser' && labSound?.tuneLaserPreview(audioComparator?.getSoundDsp('laser'));
            if (!tuningPreview) auditionInSpecificVersion(state.audioVersion, focusKey);
          } else {
            syncAudioStageBar();
            renderPanel();
          }
        });
        cell.append(lbl, inp);
        return cell;
      };

      dspGrid.append(
        makeDspSlider(
          'dev-lab-dsp-gain',
          '🔊 音量',
          0,
          200,
          5,
          Math.round(curDsp.gain * 100),
          100,
          (v) => `${v}%`,
          (v) => Math.abs(v - 100) >= 2,
          (v) => {
            audioComparator?.updateSoundDsp(focusKey, { gain: v / 100 });
          },
        ),
        makeDspSlider(
          'dev-lab-dsp-pitch',
          '🎵 音高',
          60,
          160,
          5,
          Math.round(curDsp.pitch * 100),
          100,
          (v) => `${(v / 100).toFixed(2)}×`,
          (v) => Math.abs(v - 100) >= 2,
          (v) => {
            audioComparator?.updateSoundDsp(focusKey, { pitch: v / 100 });
          },
        ),
        makeDspSlider(
          'dev-lab-dsp-lp',
          '〰 低通截止',
          800,
          16000,
          200,
          Math.round(curDsp.lowpassHz),
          16000,
          (v) => (v >= 15600 ? '全频' : `${(v / 1000).toFixed(1)}kHz`),
          (v) => v < 15500,
          (v) => {
            audioComparator?.updateSoundDsp(focusKey, { lowpassHz: v });
          },
          '低通滤波截止频率 (LPF Cutoff)：往左切掉高频更柔和沉闷，拉满 16kHz 为全频直通（双击恢复默认）',
        ),
        makeDspSlider(
          'dev-lab-dsp-cd',
          '⏱ 间隔',
          0,
          400,
          10,
          Math.round(curDsp.cooldownMs),
          0,
          (v) => (v <= 0 ? '默认' : `${v}ms`),
          (v) => v > 0,
          (v) => {
            audioComparator?.updateSoundDsp(focusKey, { cooldownMs: v });
          },
        ),
      );
      focusCard.appendChild(dspGrid);
    }
    deck.appendChild(focusCard);

    // 5 分类子页签（武器 / 打击共鸣 / 怪物首领 / 角色技能 / 混搭与配乐 — 一屏看全！）
    const subTabs = document.createElement('div');
    subTabs.className = 'dev-lab-aud-subtabs';
    const subTabSpecs: Array<{ id: typeof state.audioSubTab; label: string }> = [
      { id: 'weapons', label: '🗡️武器' },
      { id: 'impact', label: '💥打击' },
      { id: 'enemy_boss', label: '👹怪/王' },
      { id: 'player', label: '🛡️角/技' },
      { id: 'mix_bgm', label: '★混搭' },
    ];
    for (const st of subTabSpecs) {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = `dev-lab-aud-subtab${state.audioSubTab === st.id ? ' active' : ''}`;
      tb.textContent = st.label;
      tb.onclick = () => {
        state.audioSubTab = st.id;
        renderPanel();
      };
      subTabs.appendChild(tb);
    }
    deck.appendChild(subTabs);
    panelEl.appendChild(deck);

    // 辅助函数：未来无限版本兼容的极简高可读单行项（再加 20 个版本也绝不挤爆！）
    const matchesAudioFilter = (key: AuditionTargetKey, label: string): boolean => {
      const q = state.audioSearch.trim().toLowerCase();
      if (q && !label.toLowerCase().includes(q) && !key.toLowerCase().includes(q)) return false;
      const dsp = audioComparator?.getSoundDsp(key);
      const isMuted = Boolean(dsp?.muted) || (audioComparator?.isDefaultMutedInVersion(key, state.audioVersion) ?? false);
      if (state.audioFilterMode === 'muted') return isMuted;
      if (state.audioFilterMode === 'modified') return audioComparator?.hasSoundCustomization(key) ?? false;
      return true;
    };

    const appendSearchFilterBar = (): void => {
      const bar = document.createElement('div');
      bar.className = 'dev-lab-aud-filterbar';
      const inp = document.createElement('input');
      inp.type = 'search';
      inp.id = 'dev-lab-aud-search';
      inp.className = 'dev-lab-aud-search';
      inp.placeholder = '🔍 搜音效名 / 事件ID...';
      inp.value = state.audioSearch;
      inp.oninput = () => {
        state.audioSearch = inp.value;
        const pos = inp.selectionStart ?? inp.value.length;
        renderPanel();
        const nextInp = panelEl.querySelector<HTMLInputElement>('#dev-lab-aud-search');
        if (nextInp) {
          nextInp.focus();
          nextInp.setSelectionRange(pos, pos);
        }
      };
      bar.appendChild(inp);
      const modes: Array<{ id: typeof state.audioFilterMode; label: string }> = [
        { id: 'all', label: '全' },
        { id: 'modified', label: '已改' },
        { id: 'muted', label: '无音' },
      ];
      for (const m of modes) {
        const mb = document.createElement('button');
        mb.type = 'button';
        mb.className = `dev-lab-aud-pill-sm${state.audioFilterMode === m.id ? ' dsp-open' : ''}`;
        mb.textContent = m.label;
        mb.onclick = () => {
          state.audioFilterMode = m.id;
          renderPanel();
        };
        bar.appendChild(mb);
      }
      panelEl.appendChild(bar);
    };

    const renderCompareRow = (
      key: AuditionTargetKey,
      label: string,
      opts?: { weaponId?: string; liveDemo?: boolean },
    ): HTMLDivElement => {
      const weaponId = opts?.weaponId;
      const row = document.createElement('div');
      const isLiveImpact = state.audioLiveImpactMode !== 'none' && state.audioLiveImpactMode === key;
      const isLiveEquipped =
        isLiveImpact ||
        Boolean(
          state.audioLiveImpactMode === 'none' &&
            weaponId &&
            state.sceneTab === 'weapons' &&
            state.loadout.length === 1 &&
            state.loadout[0].id === weaponId,
        );
      const picked = audioComparator?.getCustomPick(key) ?? null;
      const rowDsp = audioComparator?.getSoundDsp(key);
      const isUserMuted = Boolean(rowDsp?.muted);
      const isDefSilent = audioComparator?.isDefaultMutedInVersion(key, state.audioVersion) ?? false;
      const isRowMuted = isUserMuted || isDefSilent;
      const rowDspMod = audioComparator?.isDspModified(rowDsp) ?? false;
      const isRowSolo = audioComparator?.getSoloKey() === key;
      const liveResolvedVer = audioComparator?.resolveVersionFor(key, state.audioVersion) ?? 'v144_default';
      const liveVerMeta = VERSION_META_BY_ID[liveResolvedVer] ?? LAB_AUDIO_VERSIONS[0];
      row.className = `dev-lab-aud-row${state.audioCompareFocus === key ? ' focused' : ''}${isLiveEquipped ? ' live-equipped' : ''}${isRowMuted ? ' is-muted' : ''}`;
      row.dataset.sfxPad = key;

      const info = document.createElement('div');
      info.className = 'dev-lab-aud-row-info';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'dev-lab-aud-row-name';
      nameSpan.textContent = label;
      info.appendChild(nameSpan);
      if (isRowSolo) {
        const soloTag = document.createElement('span');
        soloTag.className = 'dev-lab-aud-dsp-tag solo';
        soloTag.textContent = 'S';
        info.appendChild(soloTag);
      }
      if (!isRowMuted && rowDspMod) {
        const dspTag = document.createElement('span');
        dspTag.className = 'dev-lab-aud-dsp-tag';
        dspTag.textContent = '🎛️';
        info.appendChild(dspTag);
      }
      if (isLiveEquipped) {
        const liveTag = document.createElement('span');
        liveTag.className = `dev-lab-aud-live-tag${isRowMuted ? ' is-muted' : ''}`;
        liveTag.textContent = isRowMuted ? '●实战·无' : `●实战·${liveVerMeta.shortTag}`;
        info.appendChild(liveTag);
      } else if (picked && !isUserMuted) {
        const badge = document.createElement('span');
        badge.className = 'dev-lab-aud-row-pick';
        badge.textContent = `★${VERSION_SHORT_TAG[picked]}`;
        info.appendChild(badge);
      }

      row.onclick = () => {
        if (isRowMuted) {
          state.audioCompareFocus = key;
          audioTickerEl.textContent = `🔇 ${label}：当前为无音效`;
          syncAudioStageBar();
          renderPanel();
          return;
        }
        auditionInSpecificVersion(state.audioVersion, key, true);
      };

      const btns = document.createElement('div');
      btns.className = 'dev-lab-aud-row-btns';

      // 当前实战音源彩色徽标（点击聚焦并试听；彻底解耦版本数量，未来 20 版也能优雅显示！）
      const srcBadge = document.createElement('button');
      srcBadge.type = 'button';
      srcBadge.className = `dev-lab-aud-srcbadge${isRowMuted ? ' is-muted' : ''}`;
      srcBadge.style.setProperty('--ver-col', isRowMuted ? '#fb7185' : liveVerMeta.accent);
      srcBadge.textContent = isRowMuted ? '无音' : liveVerMeta.shortLabel;
      srcBadge.title = isRowMuted
        ? `「${label}」当前为无音效，点击聚焦到上方调音台可切换任意版本`
        : `「${label}」当前使用 ${liveVerMeta.name}，点击试听并聚焦到上方调音台对比所有版本`;
      srcBadge.onclick = (e) => {
        e.stopPropagation();
        if (isRowMuted) {
          state.audioCompareFocus = key;
          syncAudioStageBar();
          renderPanel();
        } else {
          auditionInSpecificVersion(state.audioVersion, key, true);
        }
      };
      btns.appendChild(srcBadge);

      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'dev-lab-aud-mini';
      playBtn.textContent = '▶';
      playBtn.title = `试听「${label}」当前版本（若为默认无音则试听 D 参考声）`;
      playBtn.onclick = (e) => {
        e.stopPropagation();
        auditionInSpecificVersion(isDefSilent && !isUserMuted ? 'current_refined' : state.audioVersion, key, false);
      };
      btns.appendChild(playBtn);

      const noneBtn = document.createElement('button');
      noneBtn.type = 'button';
      noneBtn.dataset.rowNone = key;
      noneBtn.className = `dev-lab-aud-mini v-none${isUserMuted ? ' picked live-col' : ''}`;
      noneBtn.textContent = '无';
      noneBtn.title = isUserMuted
        ? `「${label}」已手动关闭，点击恢复发声`
        : `一键将「${label}」设为无音效`;
      noneBtn.onclick = (e) => {
        e.stopPropagation();
        state.audioCompareFocus = key;
        audioComparator?.updateSoundDsp(key, { muted: !isUserMuted });
        state.audioMomentaryMuteUntil = 0;
        updateAudioBusTelemetry(true);
        syncAudioStageBar();
        renderPanel();
      };
      btns.appendChild(noneBtn);

      if (weaponId) {
        const tryBtn = document.createElement('button');
        tryBtn.type = 'button';
        tryBtn.className = `dev-lab-aud-mini v-try${isLiveEquipped ? ' live-on' : ''}`;
        tryBtn.textContent = '🎯';
        tryBtn.title = isLiveEquipped
          ? `当前右侧正在实战试打「${label}」（${liveVerMeta.name}）`
          : `右侧单装「${label}」并居中刷怪立刻实战试打`;
        tryBtn.onclick = (e) => {
          e.stopPropagation();
          state.audioCompareFocus = key;
          equipSingleWeaponForLiveAudioTest(weaponId);
        };
        btns.appendChild(tryBtn);
      } else if (opts?.liveDemo) {
        const demoBtn = document.createElement('button');
        demoBtn.type = 'button';
        demoBtn.className = `dev-lab-aud-mini v-try${isLiveImpact ? ' live-on' : ''}`;
        demoBtn.textContent = '🎯';
        demoBtn.title = isLiveImpact
          ? `当前右侧正在「${label}」专属实战靶场（${liveVerMeta.name}）`
          : `在右侧画布实机演练「${label}」画面 + 实时音效`;
        demoBtn.onclick = (e) => {
          e.stopPropagation();
          triggerLiveVisualDemo(key);
        };
        btns.appendChild(demoBtn);
      }
      row.append(info, btns);
      return row;
    };

    // ===== Zone 2：按 5 个子页签清晰分组 + 搜索过滤 + 材质打击试听 + 方案快照 =====
    if (state.audioSubTab === 'weapons') {
      appendSearchFilterBar();
      const list = document.createElement('div');
      list.className = 'dev-lab-aud-list';
      for (const item of SOUNDBOARD_GROUPS[0].items) {
        if (!matchesAudioFilter(item.ev, item.label)) continue;
        list.appendChild(renderCompareRow(item.ev, item.label, { weaponId: WEAPON_SOUND_TO_ID[item.ev] }));
      }
      if (list.childElementCount === 0) {
        list.innerHTML = `<div style="padding:12px;text-align:center;color:#64748b;font-size:10.5px;">无匹配条目，可清空搜索或切回「全」</div>`;
      }
      panelEl.appendChild(list);
    } else if (state.audioSubTab === 'impact') {
      // AAA 分材质打击试听卡（解决所有武器共用同一打击音的痛点！）
      const matBox = document.createElement('div');
      matBox.className = 'dev-lab-sec';
      const isFActive = state.audioVersion === 'material_impact';
      matBox.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title" style="color:#fb7185">🎛️ 分材质打击试听 (AAA 方案 · F版)</span></div>`;
      const matGrid = document.createElement('div');
      matGrid.className = 'dev-lab-grid-4';
      const mats: Array<{ id: HitMaterialKind; label: string }> = [
        { id: 'blade', label: '🗡️刃切' },
        { id: 'bullet', label: '🔫弹丸' },
        { id: 'energy', label: '⚡电浆' },
        { id: 'heavy', label: '💣重击' },
      ];
      for (const m of mats) {
        const mb = document.createElement('button');
        mb.type = 'button';
        mb.className = 'dev-lab-btn';
        mb.style.cssText = 'padding:4px 2px;font-size:9.8px;';
        mb.textContent = m.label;
        mb.title = `试听 ${m.label} 专属命中材质（不与其他武器混为一谈）`;
        mb.onclick = () => {
          labSound?.unlockAudio();
          audioComparator?.playMaterialSample(m.id, false);
        };
        matGrid.appendChild(mb);
      }
      const bToggleF = document.createElement('button');
      bToggleF.type = 'button';
      bToggleF.className = `dev-lab-btn${isFActive ? ' active' : ' accent'}`;
      bToggleF.style.cssText = 'width:100%;margin-top:4px;padding:4px;font-size:10px;';
      bToggleF.textContent = isFActive ? '✓ 当前实战已是 F 分材质打击（点击切回 E 默认无打击）' : '⚡ 一键切到 F 版实战体验“按武器分材质打击”';
      bToggleF.onclick = () => setLabAudioVersion(isFActive ? 'v144_default' : 'material_impact', true);
      matBox.append(matGrid, bToggleF);
      panelEl.appendChild(matBox);

      appendSearchFilterBar();
      const list = document.createElement('div');
      list.className = 'dev-lab-aud-list';
      for (const item of SOUNDBOARD_GROUPS[1].items) {
        if (!matchesAudioFilter(item.ev, item.label)) continue;
        list.appendChild(renderCompareRow(item.ev, item.label, { liveDemo: true }));
      }
      panelEl.appendChild(list);
    } else if (state.audioSubTab === 'enemy_boss') {
      // 四大 Boss 专属切换栏 + 实机召唤/奥义/阵亡
      const bossBox = document.createElement('div');
      bossBox.className = 'dev-lab-sec';
      bossBox.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title" style="color:#fbbf24">👑 选择首领声场</span><span style="font-size:9.5px;color:#94a3b8;">影响下方首领条目</span></div>`;
      const bossRow = document.createElement('div');
      bossRow.style.cssText = 'display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:5px;';
      const bossChoices: Array<{ kind: 'boss_samurai' | 'boss_fox' | 'boss_catgod' | 'boss'; name: string }> = [
        { kind: 'boss_samurai', name: '🎋影武' },
        { kind: 'boss_fox', name: '🦊炎狐' },
        { kind: 'boss_catgod', name: '⚡猫神' },
        { kind: 'boss', name: '👑猫王' },
      ];
      const curBossVoice = labSound?.getActiveBossKind() ?? 'boss';
      for (const bc of bossChoices) {
        const bb = document.createElement('button');
        bb.type = 'button';
        bb.className = `dev-lab-btn${curBossVoice === bc.kind ? ' active' : ''}`;
        bb.style.cssText = 'padding:4px 2px;font-size:10px;';
        bb.textContent = bc.name;
        bb.onclick = () => {
          labSound?.setActiveBossKind(bc.kind);
          renderPanel();
        };
        bossRow.appendChild(bb);
      }
      const bossActRow = document.createElement('div');
      bossActRow.className = 'dev-lab-grid-3';
      const bSpawn = document.createElement('button');
      bSpawn.type = 'button';
      bSpawn.className = 'dev-lab-btn accent';
      bSpawn.style.cssText = 'padding:4px 2px;font-size:10px;';
      bSpawn.textContent = '🎯 实机召唤';
      bSpawn.onclick = () => spawnBossForLiveAudioTest(curBossVoice);

      const bUlt = document.createElement('button');
      bUlt.type = 'button';
      bUlt.className = 'dev-lab-btn';
      bUlt.style.cssText = 'padding:4px 2px;font-size:10px;';
      bUlt.textContent = '⚡ 实机奥义';
      bUlt.onclick = () => triggerLiveVisualDemo('boss_telegraph');

      const bMacro = document.createElement('button');
      bMacro.type = 'button';
      bMacro.className = 'dev-lab-btn danger';
      bMacro.style.cssText = 'padding:4px 2px;font-size:10px;';
      bMacro.textContent = '💀 3段阵亡';
      bMacro.onclick = () => {
        const activeBoss = labEngine?.getActiveBoss();
        if (activeBoss && labEngine && !state.audioSoloSilenceCombat) {
          labEngine.triggerBossDeathDemo(activeBoss);
        } else {
          clearBossMacroTimers();
          auditionInSpecificVersion(state.audioVersion, 'boss_death');
          bossMacroTimers.push(window.setTimeout(() => auditionInSpecificVersion(state.audioVersion, 'boss_burst'), 420));
          bossMacroTimers.push(window.setTimeout(() => auditionInSpecificVersion(state.audioVersion, 'boss_supernova'), 860));
        }
      };
      bossActRow.append(bSpawn, bUlt, bMacro);
      bossBox.append(bossRow, bossActRow);
      panelEl.appendChild(bossBox);

      appendSearchFilterBar();
      const list = document.createElement('div');
      list.className = 'dev-lab-aud-list';
      if (matchesAudioFilter('boss_warning', '🚨 首领入场警报')) {
        list.appendChild(renderCompareRow('boss_warning', '🚨 首领入场警报', { liveDemo: true }));
      }
      for (const item of SOUNDBOARD_GROUPS[2].items) {
        if (!matchesAudioFilter(item.ev, item.label)) continue;
        list.appendChild(renderCompareRow(item.ev, item.label, { liveDemo: true }));
      }
      panelEl.appendChild(list);
    } else if (state.audioSubTab === 'player') {
      // 6 位英雄大招音色快速切换条
      const heroBox = document.createElement('div');
      heroBox.className = 'dev-lab-sec';
      heroBox.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title" style="color:#c084fc">🌟 选择英雄（影响「主动奥义」音色与实机演示）</span></div>`;
      const heroGrid = document.createElement('div');
      heroGrid.className = 'dev-lab-grid-3';
      const curHeroId = labSound?.getActiveHeroId() ?? state.heroId;
      for (const h of HERO_LIST) {
        const hb = document.createElement('button');
        hb.type = 'button';
        hb.className = `dev-lab-btn${curHeroId === h.id ? ' active' : ''}`;
        hb.style.cssText = 'padding:3px 2px;font-size:10px;';
        hb.textContent = h.name;
        hb.onclick = () => {
          state.heroId = h.id;
          state.skinId = h.defaultSkinId;
          labSound?.setActiveHeroId(h.id);
          renderPanel();
        };
        heroGrid.appendChild(hb);
      }
      heroBox.appendChild(heroGrid);
      panelEl.appendChild(heroBox);

      appendSearchFilterBar();
      const list = document.createElement('div');
      list.className = 'dev-lab-aud-list';
      for (const item of SOUNDBOARD_GROUPS[3].items) {
        if (!matchesAudioFilter(item.ev, item.label)) continue;
        list.appendChild(renderCompareRow(item.ev, item.label, { liveDemo: true }));
      }
      if (matchesAudioFilter('ui_click', '🖱️ UI 按钮点击')) {
        list.appendChild(renderCompareRow('ui_click', '🖱️ UI 按钮点击'));
      }
      panelEl.appendChild(list);
    } else {
      // ★ 混搭批量基准 + 方案快照管理 + 清单/JSON 导出导入 + BGM 配乐试听 + 实时事件流
      const mutedCount = audioComparator?.getMutedSoundCount() ?? 0;
      const secMix = document.createElement('div');
      secMix.className = 'dev-lab-sec';
      secMix.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title" style="color:#34d399">★ 实时混搭与方案快照 (${tunedCount}/${ALL_AUDITION_KEYS.length}${mutedCount > 0 ? ` · ${mutedCount}无音` : ''})</span></div>`;

      const batchRow = document.createElement('div');
      batchRow.className = 'dev-lab-aud-verbar';
      batchRow.style.marginBottom = '6px';
      for (const vm of LAB_BASE_VERSIONS) {
        const bAll = document.createElement('button');
        bAll.type = 'button';
        bAll.className = 'dev-lab-aud-vpill';
        bAll.style.setProperty('--ver-col', vm.accent);
        bAll.textContent = `全设 ${vm.shortTag}`;
        bAll.title = `先将全部 ${ALL_AUDITION_KEYS.length} 条音效一键设为 ${vm.name} 基准，再单独微调`;
        bAll.onclick = () => {
          audioComparator?.applyBatchBaseline(vm.id, ALL_AUDITION_KEYS);
          if (state.audioVersion !== 'custom_mix') setLabAudioVersion('custom_mix', false);
          syncAudioStageBar();
          renderPanel();
        };
        batchRow.appendChild(bAll);
      }
      secMix.appendChild(batchRow);

      // 命名方案快照（支持保存多套测试方案随时一键对比切换！）
      const snapAddRow = document.createElement('div');
      snapAddRow.style.cssText = 'display:flex;gap:4px;margin-bottom:5px;';
      const snapInput = document.createElement('input');
      snapInput.type = 'text';
      snapInput.id = 'dev-lab-snap-name';
      snapInput.className = 'dev-lab-aud-search';
      snapInput.placeholder = '方案名（如：光剑+分材质）';
      const bSaveSnap = document.createElement('button');
      bSaveSnap.type = 'button';
      bSaveSnap.className = 'dev-lab-btn active';
      bSaveSnap.style.cssText = 'padding:3px 7px;font-size:10px;white-space:nowrap;';
      bSaveSnap.textContent = '💾 存快照';
      bSaveSnap.onclick = () => {
        audioComparator?.saveSnapshot(snapInput.value);
        renderPanel();
      };
      snapAddRow.append(snapInput, bSaveSnap);
      secMix.appendChild(snapAddRow);

      const snaps = audioComparator?.listSnapshots() ?? [];
      if (snaps.length > 0) {
        const snapList = document.createElement('div');
        snapList.style.cssText = 'display:flex;flex-direction:column;gap:3px;margin-bottom:6px;';
        for (const sp of snaps) {
          const sr = document.createElement('div');
          sr.className = 'dev-lab-aud-snap-row';
          sr.innerHTML = `<span style="color:#e2e8f0;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;">📂 ${sp.name} <span style="color:#64748b;font-weight:500;">${sp.createdAt}</span></span>`;
          const bLoad = document.createElement('button');
          bLoad.type = 'button';
          bLoad.className = 'dev-lab-aud-pill-sm dsp-open';
          bLoad.textContent = '加载';
          bLoad.onclick = () => {
            const loaded = audioComparator?.loadSnapshot(sp.id);
            if (loaded) setLabAudioVersion(loaded.activeVersion, true);
          };
          const bDel = document.createElement('button');
          bDel.type = 'button';
          bDel.className = 'dev-lab-aud-pill-sm';
          bDel.textContent = '×';
          bDel.onclick = () => {
            audioComparator?.deleteSnapshot(sp.id);
            renderPanel();
          };
          sr.append(bLoad, bDel);
          snapList.appendChild(sr);
        }
        secMix.appendChild(snapList);
      }

      const mixPreview = document.createElement('pre');
      mixPreview.style.cssText = 'margin:0 0 6px;padding:6px;border-radius:6px;background:rgba(2,6,23,0.75);border:1px solid rgba(52,211,153,0.22);color:#cbd5e1;font:600 9.8px/1.45 monospace;white-space:pre-wrap;max-height:110px;overflow-y:auto;';
      mixPreview.textContent = audioComparator?.exportCustomMixText(getAuditionTargetLabel) ?? '';
      secMix.appendChild(mixPreview);

      const mixBtns = document.createElement('div');
      mixBtns.style.cssText = 'display:grid;grid-template-columns:1.4fr 1fr 0.9fr;gap:4px;';
      const bCopy = document.createElement('button');
      bCopy.type = 'button';
      bCopy.className = 'dev-lab-btn accent';
      bCopy.style.cssText = 'padding:5px;font-size:10px;';
      bCopy.textContent = '📋 复制清单';
      bCopy.onclick = () => {
        const txt = audioComparator?.exportCustomMixText(getAuditionTargetLabel) ?? '';
        void navigator.clipboard?.writeText(txt);
        bCopy.textContent = '✅ 已复制';
        window.setTimeout(() => {
          bCopy.textContent = '📋 复制清单';
        }, 1600);
      };
      const bJson = document.createElement('button');
      bJson.type = 'button';
      bJson.className = 'dev-lab-btn';
      bJson.style.cssText = 'padding:5px;font-size:10px;';
      bJson.textContent = '📦 导JSON';
      bJson.title = '复制完整 JSON 预设（可导入还原）';
      bJson.onclick = () => {
        const txt = audioComparator?.exportPresetJson() ?? '';
        void navigator.clipboard?.writeText(txt);
        bJson.textContent = '✅ JSON';
        window.setTimeout(() => {
          bJson.textContent = '📦 导JSON';
        }, 1600);
      };
      const bClr = document.createElement('button');
      bClr.type = 'button';
      bClr.className = 'dev-lab-btn ghost';
      bClr.style.cssText = 'padding:5px;font-size:10px;';
      bClr.textContent = '🗑 重置';
      bClr.onclick = () => {
        audioComparator?.clearCustomPicks();
        setLabAudioVersion('v144_default', true);
      };
      mixBtns.append(bCopy, bJson, bClr);
      secMix.appendChild(mixBtns);
      panelEl.appendChild(secMix);

      // BGM 配乐试听
      const secBgm = document.createElement('div');
      secBgm.className = 'dev-lab-sec';
      const lufsGain = labSound
        ? getMeasuredTrackBgmGain(labSound.getMusicTheme(), labSound.getMusicMode(), labSound.getBossPhase())
        : 1;
      const bgmHead = document.createElement('div');
      bgmHead.className = 'dev-lab-sec-head';
      bgmHead.innerHTML = `<span class="dev-lab-sec-title">🎵 BGM 配乐 (×${lufsGain.toFixed(2)})</span>`;
      const bFollow = document.createElement('button');
      bFollow.type = 'button';
      bFollow.className = `dev-lab-btn ghost${state.audioBgmFollowScene ? ' active' : ''}`;
      bFollow.textContent = state.audioBgmFollowScene ? '🔗 跟随' : '✋ 手动';
      bFollow.onclick = () => {
        state.audioBgmFollowScene = !state.audioBgmFollowScene;
        syncLabMusic(true);
        renderPanel();
      };
      bgmHead.appendChild(bFollow);
      secBgm.appendChild(bgmHead);

      const bgmPct = Math.round((labSound?.getBgmVolume() ?? 0.48) * 100);
      const bgmRow = document.createElement('div');
      bgmRow.className = 'dev-lab-slider-row';
      bgmRow.innerHTML = `<label>♪ 音量</label><input type="range" id="dev-lab-bgm-vol" min="0" max="100" value="${bgmPct}"/><span class="dev-lab-slider-val" id="dev-lab-bgm-val">${bgmPct}%</span>`;
      const bgmSlider = bgmRow.querySelector<HTMLInputElement>('#dev-lab-bgm-vol')!;
      const bgmVal = bgmRow.querySelector<HTMLSpanElement>('#dev-lab-bgm-val')!;
      bgmSlider.addEventListener('input', () => {
        const v = Number(bgmSlider.value) || 0;
        bgmVal.textContent = `${v}%`;
        if (labSound) {
          labSound.unlockAudio();
          labSound.setBgmVolume(v / 100, true);
          if (v > 0 && !state.audioBgmEnabled) {
            state.audioBgmEnabled = true;
            syncLabMusic(true);
          }
          syncAudioTopbarButtons();
        }
      });
      secBgm.appendChild(bgmRow);

      const gTheme = document.createElement('div');
      gTheme.className = 'dev-lab-grid-3';
      const themeOpts: Array<{ id: BgmTheme; label: string }> = [
        { id: 'bamboo', label: '夜竹' },
        { id: 'shrine', label: '绯社' },
        { id: 'void', label: '虚空' },
        { id: 'endless', label: '无尽' },
        { id: 'neon_rush', label: '霓虹疾走' },
        { id: 'crimson_storm', label: '绯刃狂澜' },
      ];
      for (const t of themeOpts) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `dev-lab-btn${state.audioBgmTheme === t.id ? ' active' : ''}`;
        b.style.cssText = 'padding:4px 2px;font-size:10px;';
        b.textContent = t.label;
        b.onclick = () => {
          state.audioBgmFollowScene = false;
          state.audioBgmTheme = t.id;
          state.audioBgmEnabled = true;
          if (state.audioBgmMode === 'silent') state.audioBgmMode = 'combat';
          if (labSound && !labSound.isBgmEnabled()) labSound.toggleBgm();
          syncLabMusic(true);
          syncAudioTopbarButtons();
          renderPanel();
        };
        gTheme.appendChild(b);
      }
      secBgm.appendChild(gTheme);
      panelEl.appendChild(secBgm);

      // 实时事件流
      const secLog = document.createElement('div');
      secLog.className = 'dev-lab-sec';
      const logHead = document.createElement('div');
      logHead.className = 'dev-lab-sec-head';
      logHead.innerHTML = `<span class="dev-lab-sec-title">📜 实时事件流</span>`;
      const logRight = document.createElement('div');
      logRight.style.cssText = 'display:flex;align-items:center;gap:6px;';
      const cntSpan = document.createElement('span');
      cntSpan.style.cssText = 'font:700 10px/1 monospace;color:#7dd3fc;';
      cntSpan.textContent = `累计 ${state.audioTotalEvents} 次`;
      audioLogCountEl = cntSpan;
      const bClrLog = document.createElement('button');
      bClrLog.type = 'button';
      bClrLog.className = 'dev-lab-btn ghost';
      bClrLog.textContent = '清空';
      bClrLog.onclick = () => {
        audioLog.length = 0;
        state.audioTotalEvents = 0;
        renderAudioLogRows();
      };
      logRight.append(cntSpan, bClrLog);
      logHead.appendChild(logRight);
      secLog.appendChild(logHead);

      const logBox = document.createElement('div');
      logBox.className = 'dev-lab-audio-log';
      logBox.id = 'dev-lab-audio-log';
      audioLogListEl = logBox;
      secLog.appendChild(logBox);
      panelEl.appendChild(secLog);
    }

    updateAudioBusTelemetry(true);
    renderAudioLogRows();
    syncAudioStageBar();
  }

  function renderPanel(): void {
    const prevScrollTop = panelEl.scrollTop;
    audioLogListEl = null;
    audioLogCountEl = null;
    audioBusTelemetryEl = null;
    panelEl.innerHTML = '';
    if (state.tab === 'audio') {
      renderAudioPanel();
      panelEl.scrollTop = prevScrollTop;
      return;
    }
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

      // 3.5 场地道具 & 祭坛实机演播（一键测试主角同源图标、飞星归心、真乘区攻速过载与血契连线）
      const secProps = document.createElement('div');
      secProps.className = 'dev-lab-sec';
      const propHead = document.createElement('div');
      propHead.className = 'dev-lab-sec-head';
      propHead.innerHTML = `<span class="dev-lab-sec-title">🎁 场地道具 & 祭坛演播</span><span class="dev-lab-sec-meta">点选刷在前方</span>`;
      secProps.appendChild(propHead);

      const propGrid = document.createElement('div');
      propGrid.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;';
      const propBtns: Array<{
        id: 'heal' | 'overdrive' | 'magnet' | 'altar' | 'pickup_heal' | 'showcase';
        label: string;
        accent: string;
      }> = [
        { id: 'overdrive', label: '⚡ 过载超频箱', accent: '#fbbf24' },
        { id: 'heal', label: '💚 纳米修复箱', accent: '#34d399' },
        { id: 'magnet', label: '🧲 星涡磁铁箱', accent: '#38bdf8' },
        { id: 'altar', label: '✦ 星契祭坛', accent: '#c084fc' },
        { id: 'pickup_heal', label: '💊 地面回血珠', accent: '#6ee7b7' },
        { id: 'showcase', label: '✨ 5件并排展示', accent: '#f472b6' },
      ];
      for (const pb of propBtns) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.spawnArenaProp = pb.id;
        b.className = 'dev-lab-btn';
        b.style.cssText = `padding:5px 4px;font-size:10.5px;border-color:${pb.accent}66;color:${pb.accent};`;
        b.textContent = pb.label;
        b.onclick = () => {
          if (!labEngine) return;
          if (pb.id === 'showcase') {
            labEngine.supplyCrates = [];
            labEngine.riskAltar = null;
            const cx = labEngine.playerX;
            const cy = labEngine.playerY;
            const kinds: Array<'heal' | 'overdrive' | 'magnet'> = ['heal', 'overdrive', 'magnet'];
            kinds.forEach((rk, idx) => {
              labEngine!.supplyCrates.push({
                id: 90000 + idx,
                x: cx - 150 + idx * 150,
                y: cy - 125,
                hp: 9999,
                maxHp: 9999,
                radius: 22,
                reward: rk,
                lifeSec: 45,
                maxLifeSec: 45,
                pulsePhase: idx * 1.4,
                flashTimer: 0,
              });
            });
            labEngine.riskAltar = {
              x: cx + 185,
              y: cy + 55,
              radius: 64,
              hpCostPct: 0.15,
              goldReward: 80,
              holdSec: 0,
              targetHoldSec: 1.8,
              activated: false,
              lifeSec: 45,
            };
            labEngine.pushHealPickup(cx - 170, cy + 55, 25);
          } else {
            labEngine.devSpawnArenaProp(pb.id);
          }
        };
        propGrid.appendChild(b);
      }
      secProps.appendChild(propGrid);
      panelEl.appendChild(secProps);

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

    // Tab 3: Enemies & Bosses（V1.46 全 10 大正式首领 + 9 大独立骨骼战将 + 黄金盗宝怪！）
    const allEnemies = Object.values(ENEMIES);
    const labBossSet = new Set<EnemyKind>(LAB_BOSS_KINDS);
    const labSpecialSet = new Set<EnemyKind>(LAB_SPECIAL_KINDS);
    const mobs = allEnemies.filter((e) => !e.isBoss && !labSpecialSet.has(e.kind));
    const prodBosses = allEnemies.filter((e) => e.isBoss && !labBossSet.has(e.kind));
    const labBosses = LAB_BOSS_KINDS.map((k) => ENEMIES[k]);
    const labSpecials = LAB_SPECIAL_KINDS.map((k) => ENEMIES[k]);

    const buildEnemyCard = (def: (typeof allEnemies)[number], subLabel?: string): HTMLButtonElement => {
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
      meta.innerHTML = `<span class="dev-lab-card-name">${def.name}</span><span class="dev-lab-card-sub">${subLabel ?? (def.isBoss ? '👑 首领' : `HP ${def.baseHp}`)}</span>`;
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

    // 🐉 神话生态首领（6 位已转正：CH.01~03 中段首领 + 无尽 W25~50！）
    const labBossTagMap: Record<string, string> = {
      boss_taotie: 'CH.01 中段 · 撞墙',
      boss_zhulong: 'CH.01 中段 · 物理链',
      boss_spider: 'CH.02 中段 · 六足IK',
      boss_twins: 'CH.02 中段 · 日月双体',
      boss_astrolabe: 'CH.03 中段 · 十二宫',
      boss_xuanwu: 'CH.03 中段 · 绕背核',
    };
    const secLabBoss = document.createElement('div');
    secLabBoss.className = 'dev-lab-sec';
    secLabBoss.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title" style="color:#67e8f9;">🐉 神话生态首领 (${labBosses.length})</span><span style="font-size:10px;color:#34d399;">已转正 · 中段/无尽</span></div>`;
    const gLabBoss = document.createElement('div');
    gLabBoss.className = 'dev-lab-grid-2';
    for (const lbDef of labBosses) {
      gLabBoss.appendChild(buildEnemyCard(lbDef, labBossTagMap[lbDef.kind] ?? '👑 神话首领'));
    }
    secLabBoss.appendChild(gLabBoss);

    // ⚡ 新晋战将 & 黄金盗宝怪（5 位已全部转正进正式波次池！）
    const secLabElites = document.createElement('div');
    secLabElites.className = 'dev-lab-sec';
    secLabElites.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title" style="color:#fde047;">⚡ 新晋战将 & 盗宝怪 (${labSpecials.length + LAB_ELITE_AFFIX_LIST.length})</span><span style="font-size:10px;color:#34d399;">已全部转正</span></div>`;
    const gLabElites = document.createElement('div');
    gLabElites.className = 'dev-lab-grid-2';
    for (const spDef of labSpecials) {
      gLabElites.appendChild(buildEnemyCard(spDef, '💰 追击爆箱'));
    }
    for (const aff of LAB_ELITE_AFFIX_LIST) {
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
        if (ENEMIES[state.enemyKind]?.isBoss || state.enemyKind === 'loot_goblin') state.enemyKind = 'samurai';
        state.enemyAffix = aff;
        state.enemyBatchCount = 1;
        if (labEngine) {
          clearWorldEntities(labEngine);
          spawnSelectedEnemy();
        }
        renderPanel();
      };
      gLabElites.appendChild(b);
    }
    secLabElites.appendChild(gLabElites);

    const secBoss = document.createElement('div');
    secBoss.className = 'dev-lab-sec';
    secBoss.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title">👑 现网首领 (${prodBosses.length})</span><span style="font-size:10px;color:#94a3b8;">点击召唤</span></div>`;
    const gBoss = document.createElement('div');
    gBoss.className = 'dev-lab-grid-2';
    for (const bDef of prodBosses) gBoss.appendChild(buildEnemyCard(bDef));
    secBoss.appendChild(gBoss);

    // 首领专属入场降临 / 终极大招 / 超新星击败 + P1·P2·P3 一键切阶段控制条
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
        if (!ENEMIES[state.enemyKind]?.isBoss) state.enemyKind = 'boss_zhulong';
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
        if (!ENEMIES[state.enemyKind]?.isBoss) state.enemyKind = 'boss_astrolabe';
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
        if (!ENEMIES[state.enemyKind]?.isBoss) state.enemyKind = 'boss_zhulong';
        clearWorldEntities(labEngine);
        spawnSelectedEnemy();
        boss = labEngine.enemies.find((e) => e.isBoss);
      }
      if (boss) {
        labEngine.triggerBossDeathDemo(boss);
      }
    };
    gBossFx.append(bIntro, bUlt, bDefeat);

    const gBossPhase = document.createElement('div');
    gBossPhase.className = 'dev-lab-grid-3';
    gBossPhase.style.marginTop = '4px';
    ([1, 2, 3] as const).forEach((ph) => {
      const bp = document.createElement('button');
      bp.type = 'button';
      bp.className = 'dev-lab-btn';
      bp.textContent = ph === 1 ? 'P1 常规' : ph === 2 ? 'P2 觉醒' : 'P3 狂暴';
      bp.onclick = () => {
        if (!labEngine) return;
        let boss = labEngine.enemies.find((e) => e.isBoss);
        if (!boss) {
          if (!ENEMIES[state.enemyKind]?.isBoss) state.enemyKind = 'boss_zhulong';
          clearWorldEntities(labEngine);
          spawnSelectedEnemy();
          boss = labEngine.enemies.find((e) => e.isBoss);
        }
        if (boss) labEngine.forceBossPhase(boss, ph);
      };
      gBossPhase.appendChild(bp);
    });
    secLabBoss.appendChild(gBossFx);
    secLabBoss.appendChild(gBossPhase);

    // V1.47 双王协战黄金 CP 试打区（支持 Attack Token 错峰大招与斩杀残存狂暴演播）
    const secDuoBoss = document.createElement('div');
    secDuoBoss.className = 'dev-lab-sec';
    secDuoBoss.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title">⚔️ 双王协战 (${DUO_BOSS_PAIRS.length} 组黄金 CP)</span><span style="font-size:10px;color:#fb7185;">D5/W50/W55+</span></div>`;
    const gDuo = document.createElement('div');
    gDuo.className = 'dev-lab-grid-2';
    for (const pair of DUO_BOSS_PAIRS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dev-lab-btn';
      b.style.textAlign = 'left';
      b.style.padding = '5px 7px';
      b.innerHTML = `<div style="font-weight:700;color:${pair.accentColor};font-size:11px;">⚔️ ${pair.title}</div><div style="font-size:9px;color:#94a3b8;margin-top:1px;">${ENEMIES[pair.primary].name} × ${ENEMIES[pair.secondary].name}</div>`;
      b.onclick = () => {
        if (!labEngine) return;
        clearWorldEntities(labEngine);
        labEngine.spawnDuoBossPair(pair.id);
      };
      gDuo.appendChild(b);
    }
    const gDuoCtrl = document.createElement('div');
    gDuoCtrl.className = 'dev-lab-grid-2';
    gDuoCtrl.style.marginTop = '4px';
    const bDuoUlt = document.createElement('button');
    bDuoUlt.type = 'button';
    bDuoUlt.className = 'dev-lab-btn accent';
    bDuoUlt.textContent = '⚡ 测错峰令牌';
    bDuoUlt.onclick = () => {
      if (!labEngine) return;
      let bosses = labEngine.getActiveBosses();
      if (bosses.length < 2) {
        clearWorldEntities(labEngine);
        bosses = labEngine.spawnDuoBossPair('bamboo_twin');
      }
      if (bosses[0]) labEngine.triggerBossUltimate(bosses[0]);
      if (bosses[1]) labEngine.triggerBossUltimate(bosses[1]);
    };
    const bDuoSurv = document.createElement('button');
    bDuoSurv.type = 'button';
    bDuoSurv.className = 'dev-lab-btn danger';
    bDuoSurv.textContent = '🔥 测残存狂暴';
    bDuoSurv.onclick = () => {
      if (!labEngine) return;
      let bosses = labEngine.getActiveBosses();
      if (bosses.length < 2) {
        clearWorldEntities(labEngine);
        bosses = labEngine.spawnDuoBossPair('bamboo_twin');
      }
      if (bosses[0]) bosses[0].hp = 0;
    };
    gDuoCtrl.append(bDuoUlt, bDuoSurv);
    secDuoBoss.appendChild(gDuo);
    secDuoBoss.appendChild(gDuoCtrl);

    panelEl.appendChild(secLabBoss);
    panelEl.appendChild(secDuoBoss);
    panelEl.appendChild(secLabElites);
    panelEl.appendChild(secBoss);

    // 5 大经典独立小 Boss 级精英战将专属一键召唤区（4 大新晋战将已在上方独立分区展示，避免重复）
    const classicElites = ELITE_AFFIX_LIST.filter((a) => !LAB_ELITE_AFFIX_LIST.includes(a));
    const secElites = document.createElement('div');
    secElites.className = 'dev-lab-sec';
    secElites.innerHTML = `<div class="dev-lab-sec-head"><span class="dev-lab-sec-title">⚡ 经典精英战将 (${classicElites.length})</span><span style="font-size:10px;color:#fbbf24;">独立小 Boss</span></div>`;
    const gElites = document.createElement('div');
    gElites.className = 'dev-lab-grid-2';
    for (const aff of classicElites) {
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
    if (state.sceneTab === 'balance') {
      const t0 = performance.now();
      // 复用 DevBalanceLab 内部共享 FixedStepAccumulator（仅在启动/重开时 reset，60/90/120Hz 与慢速播放完全确定性推进且绝不卡死在 t=0）
      balanceLab.stepLive(dt, getMoveInput);
      const t1 = performance.now();
      labRenderer.render(labEngine, Math.min(dt, 0.05));
      const t2 = performance.now();
      countsEl.textContent = `敌 ${labEngine.enemies.length} · 弹 ${labEngine.projectiles.length} · 粒 ${labEngine.particles.length} · 电弧/刀光 ${labEngine.lightningBolts.length + labEngine.slashBursts.length + labEngine.shockwaves.length}`;
      const balLaser = labEngine.getActiveLaserBeamState();
      const canLaserSound =
        state.audioSfxEnabled &&
        !state.audioSoloSilenceCombat &&
        performance.now() >= state.audioMomentaryMuteUntil;
      audioComparator?.syncContinuousLaser(canLaserSound && balLaser.active, balLaser.intensity);
      syncSkillHud();
      syncLabMusic();
      updateAudioBusTelemetry();
      return { stepMs: t1 - t0, renderMs: t2 - t1 };
    }
    if (state.audioLiveImpactMode === 'hit') {
      labEngine.stats.critBonus = -1;
    } else if (state.audioLiveImpactMode === 'crit') {
      labEngine.stats.critBonus = 1;
    } else if (state.audioLiveImpactMode === 'kill') {
      if (labEngine.enemies.length < 3) {
        const wid = state.loadout[0]?.id ?? 'katana';
        const r = Math.max(82, Math.min(180, Math.round((WEAPONS[wid]?.range ?? 165) * 0.68)));
        const need = 6 - labEngine.enemies.length;
        for (let i = 0; i < need; i++) {
          spawnLowHpImpactMob(labEngine, Math.random() * Math.PI * 2, r, false);
        }
      }
    } else if (state.audioLiveImpactMode === 'elite_kill') {
      if (labEngine.enemies.length === 0) {
        state.audioEliteRespawnTimer -= dt;
        if (state.audioEliteRespawnTimer <= 0) {
          spawnLowHpImpactMob(labEngine, Math.random() * Math.PI * 2, 118, true);
          state.audioEliteRespawnTimer = 1.35;
        }
      }
    }
    if (state.sceneTab !== 'enemies' && state.invincibleDummies) {
      for (const e of labEngine.enemies) {
        e.hp = e.maxHp;
        e.vx = 0;
        e.vy = 0;
        e.aiTimer = 9999;
      }
    }
    if (state.sceneTab === 'heroes' && state.autoUlt) {
      state.autoUltTimer -= dt;
      if (state.autoUltTimer <= 0) {
        triggerHeroUltNow();
        state.autoUltTimer = 2.6;
      }
    }
    const moveInp = promoState.active ? stepPromoDirector(dt) : getMoveInput();
    const t0 = performance.now();
    labEngine.step(dt, moveInp);
    const t1 = performance.now();
    labRenderer.render(labEngine, dt);
    const t2 = performance.now();
    if (!promoState.active) {
      countsEl.textContent = `敌 ${labEngine.enemies.length} · 弹 ${labEngine.projectiles.length} · 粒 ${labEngine.particles.length} · 电弧/刀光 ${labEngine.lightningBolts.length + labEngine.slashBursts.length + labEngine.shockwaves.length}`;
    }
    const laserSt = labEngine.getActiveLaserBeamState();
    const canLaserSound =
      state.audioSfxEnabled &&
      !state.audioSoloSilenceCombat &&
      performance.now() >= state.audioMomentaryMuteUntil;
    audioComparator?.syncContinuousLaser(canLaserSound && laserSt.active, laserSt.intensity);
    if (!promoState.active) {
      syncSkillHud();
      syncLabMusic();
      updateAudioBusTelemetry();
    }
    return { stepMs: t1 - t0, renderMs: t2 - t1 };
  }

  function loop(now: number): void {
    if (!isOpen) return;

    if (state.targetFps > 0 && !promoState.active) {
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
      audioComparator?.syncContinuousLaser(false);
      const t0 = performance.now();
      labRenderer.render(labEngine, 0);
      perfRenderMs += performance.now() - t0;
      if (!promoState.active) {
        syncSkillHud();
        updateAudioBusTelemetry();
      }
    }
    if (!promoState.active) {
      updateAudioVuMeter();
    }

    perfFrames += 1;
    const elapsed = now - perfLastFlush;
    if (elapsed >= 300) {
      if (!promoState.active) {
        const fps = Math.round((perfFrames * 1000) / Math.max(1, elapsed));
        const avgStep = (perfStepMs / perfFrames).toFixed(1);
        const avgRender = (perfRenderMs / perfFrames).toFixed(1);
        const capTag = state.targetFps === 0 ? '不限' : `${state.targetFps}限`;
        fpsEl.textContent = `${fps} FPS (${capTag}) · 逻辑 ${avgStep}ms · 渲染 ${avgRender}ms · ${canvas.width}×${canvas.height}`;
      }
      perfFrames = 0;
      perfStepMs = 0;
      perfRenderMs = 0;
      perfLastFlush = now;
    }

    rafId = requestAnimationFrame(loop);
  }

  function syncCanvasSize(): void {
    if (!labRenderer) return;
    if (studioRecorder || promoState.active) {
      labRenderer.nativeSharpness = false;
      labRenderer.syncViewport(1280, 720, false);
      return;
    }
    const isEco = state.quality === 'eco';
    labRenderer.nativeSharpness = state.quality === 'native';
    if (labEngine) labEngine.ecoMode = isEco;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      labRenderer.syncViewport(rect.width, rect.height, isEco);
    }
  }

  // ===== 🎬 纯净画布 60fps 实机直录摄影棚（DEV ONLY，0 字节进正式包） =====
  const recBtn = overlay.querySelector<HTMLButtonElement>('#dev-lab-rec-btn');
  const promoBtn = overlay.querySelector<HTMLButtonElement>('#dev-lab-promo-btn');
  let studioRecorder: MediaRecorder | null = null;
  let studioRecChunks: Blob[] = [];
  let studioRecFilename = 'cat-blade-brawl-gameplay-v150.webm';

  const promoState = {
    active: false,
    t: 0,
    sceneIdx: -1,
    nextMobTopUp: 0,
    firedFlags: new Set<string>(),
  };

  function setupPromoScene(sceneIdx: number): void {
    if (!labEngine) return;
    promoState.sceneIdx = sceneIdx;
    promoState.nextMobTopUp = 0;
    state.sceneTab = 'enemies';
    state.observeOnly = false;
    state.invincibleDummies = false;
    state.timeScale = 1;
    state.paused = false;
    clearWorldEntities(labEngine);

    const cx = labEngine.arenaW / 2;
    const cy = labEngine.arenaH / 2;

    if (sceneIdx === 0) {
      // Scene 1 (0~8s)：夜竹幽林 · 星刃猫侠 6 神装割草怪潮 + 黄金盗宝怪
      state.chapterId = 'bamboo';
      state.heroId = 'star_cat';
      state.skinId = HEROES.star_cat.defaultSkinId;
      state.loadout = [
        { id: 'katana', tier: 4 },
        { id: 'laser_prism', tier: 4 },
        { id: 'arc_coil', tier: 4 },
        { id: 'chakram', tier: 4 },
        { id: 'crossbow', tier: 4 },
        { id: 'shotgun', tier: 4 },
      ];
      labEngine.startNewRun(state.heroId, state.skinId, {}, { chapterId: 'bamboo' });
      labEngine.sandboxMode = true;
      labEngine.setArenaSize(2200, 1720);
      labEngine.playerX = cx;
      labEngine.playerY = cy;
      labEngine.stats.damageMult = 2.4;
      labEngine.stats.attackSpeedMult = 1.45;
      labEngine.stats.critBonus = 0.55;
      labEngine.stats.moveSpeed = 310;
      equipWeaponLoadout(labEngine, state.loadout);
      const mobKinds: EnemyKind[] = ['slime', 'bat', 'samurai', 'frost_archer', 'assassin'];
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2;
        const r = 175 + (i % 4) * 58;
        labEngine.spawnEnemyAt(mobKinds[i % mobKinds.length], cx + Math.cos(a) * r, cy + Math.sin(a) * r, false, {
          hpMultOverride: 2.3,
        });
      }
      const elite = labEngine.spawnEnemyAt('samurai', cx + 230, cy - 105, true, {
        allowedAffixes: ['berserk'],
        hpMultOverride: 2.2,
      });
      elite.hp = elite.maxHp;
      labEngine.spawnEnemyAt('loot_goblin', cx - 210, cy + 90, false, { hpMultOverride: 1.8 });
    } else if (sceneIdx === 1) {
      // Scene 2 (8~16s)：霓虹神殿 · 雷霆机甲猫激战「赤狐织命」生态双王（九尾炎灵狐 × 盘丝织命姬）
      state.chapterId = 'shrine';
      state.heroId = 'mecha_cat';
      state.skinId = HEROES.mecha_cat.defaultSkinId;
      state.loadout = [
        { id: 'shotgun', tier: 4 },
        { id: 'spear', tier: 4 },
        { id: 'arc_coil', tier: 4 },
        { id: 'laser_prism', tier: 4 },
        { id: 'thunder_bomb', tier: 4 },
        { id: 'wand', tier: 4 },
      ];
      labEngine.startNewRun(state.heroId, state.skinId, {}, { chapterId: 'shrine' });
      labEngine.sandboxMode = true;
      labEngine.setArenaSize(2200, 1720);
      labEngine.playerX = cx;
      labEngine.playerY = cy + 60;
      labEngine.stats.damageMult = 2.6;
      labEngine.stats.attackSpeedMult = 1.4;
      labEngine.stats.critBonus = 0.5;
      labEngine.stats.moveSpeed = 315;
      equipWeaponLoadout(labEngine, state.loadout);
      const bosses = labEngine.spawnDuoBossPair('shrine_twin');
      for (const b of bosses) {
        b.bossIntroTimer = 0;
        b.aiTimer = 0.6;
      }
      const mobKinds: EnemyKind[] = ['parasol', 'lantern', 'samurai', 'bat'];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        labEngine.spawnEnemyAt(mobKinds[i % mobKinds.length], cx + Math.cos(a) * 320, cy + Math.sin(a) * 260, false);
      }
    } else {
      // Scene 3 (16~24s)：赛博虚空 · 影皇灵猫对决「浑天星仪」（十二宫翡翠生门 + 紫金黑洞大招 + 终结超新星）
      state.chapterId = 'void';
      state.heroId = 'shadow_king';
      state.skinId = HEROES.shadow_king.defaultSkinId;
      state.loadout = [
        { id: 'katana', tier: 4 },
        { id: 'dagger', tier: 4 },
        { id: 'laser_prism', tier: 4 },
        { id: 'arc_coil', tier: 4 },
        { id: 'chakram', tier: 4 },
        { id: 'wand', tier: 4 },
      ];
      labEngine.startNewRun(state.heroId, state.skinId, {}, { chapterId: 'void' });
      labEngine.sandboxMode = true;
      labEngine.setArenaSize(2200, 1720);
      labEngine.playerX = cx - 120;
      labEngine.playerY = cy + 80;
      labEngine.stats.damageMult = 2.8;
      labEngine.stats.attackSpeedMult = 1.5;
      labEngine.stats.critBonus = 0.6;
      labEngine.stats.moveSpeed = 325;
      equipWeaponLoadout(labEngine, state.loadout);
      const astrolabe = labEngine.spawnEnemyAt('boss_astrolabe', cx + 80, cy - 50, false);
      astrolabe.bossIntroTimer = 0;
      astrolabe.aiTimer = 0.8;
      const mobKinds: EnemyKind[] = ['splitter', 'turret', 'assassin', 'bat'];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        labEngine.spawnEnemyAt(mobKinds[i % mobKinds.length], cx + Math.cos(a) * 310, cy + Math.sin(a) * 240, false);
      }
    }
    syncLabMusic(true);
  }

  function stepPromoDirector(dt: number): InputState {
    if (!labEngine) return { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };
    promoState.t += dt;
    const t = promoState.t;

    const targetScene = t < 8 ? 0 : t < 16 ? 1 : 2;
    if (promoState.sceneIdx !== targetScene) {
      setupPromoScene(targetScene);
    }

    // 录屏防冻帧铁律：严禁精英星辰宝箱切到 blessing 暂停态，全程锁死 combat！
    if (labEngine.pickups.some((pk) => pk.kind === 'chest')) {
      labEngine.pickups = labEngine.pickups.filter((pk) => pk.kind !== 'chest');
    }
    if (labEngine.phase !== 'combat') {
      labEngine.phase = 'combat';
      labEngine.pendingBlessings = [];
      labEngine.blessingPicksRemaining = 0;
    }

    const cx = labEngine.arenaW / 2;
    const cy = labEngine.arenaH / 2;

    // 定时平滑补怪（小批次高频补位，兼顾满屏割草密度与零 GC/渲染尖峰）
    promoState.nextMobTopUp -= dt;
    if (promoState.nextMobTopUp <= 0) {
      promoState.nextMobTopUp = targetScene === 0 ? 0.42 : 0.95;
      const minCount = targetScene === 0 ? 22 : 11;
      const need = Math.max(0, minCount - labEngine.enemies.length);
      const pool: EnemyKind[] =
        targetScene === 0
          ? ['slime', 'bat', 'samurai', 'frost_archer', 'assassin']
          : targetScene === 1
            ? ['parasol', 'lantern', 'samurai']
            : ['splitter', 'assassin', 'bat'];
      const batchMax = targetScene === 0 ? 5 : 4;
      for (let i = 0; i < Math.min(need, batchMax); i++) {
        const a = Math.random() * Math.PI * 2;
        const r = targetScene === 0 ? 210 + Math.random() * 140 : 250 + Math.random() * 130;
        labEngine.spawnEnemyAt(
          pool[i % pool.length],
          Math.max(90, Math.min(labEngine.arenaW - 90, labEngine.playerX + Math.cos(a) * r)),
          Math.max(90, Math.min(labEngine.arenaH - 90, labEngine.playerY + Math.sin(a) * r)),
          false,
          targetScene === 0 ? { hpMultOverride: 2.3 } : { hpMultOverride: 1.5 },
        );
      }
    }

    // 定时触发招牌主动大招与首领演出
    const fireOnce = (key: string, atSec: number, fn: () => void): void => {
      if (t >= atSec && !promoState.firedFlags.has(key)) {
        promoState.firedFlags.add(key);
        fn();
      }
    };
    fireOnce('s1_ult1', 2.0, () => triggerHeroUltNow());
    fireOnce('s1_ult2', 5.4, () => triggerHeroUltNow());
    fireOnce('s2_ult1', 9.2, () => triggerHeroUltNow());
    fireOnce('s2_boss_ult', 10.8, () => {
      const fox = labEngine?.getActiveBosses().find((b) => b.kind === 'boss_fox') ?? labEngine?.getActiveBoss();
      if (fox && labEngine) labEngine.triggerBossUltimate(fox);
    });
    fireOnce('s2_ult2', 13.6, () => triggerHeroUltNow());
    fireOnce('s3_boss_ult', 17.0, () => {
      const astro = labEngine?.getActiveBoss();
      if (astro && labEngine) labEngine.triggerBossUltimate(astro);
    });
    fireOnce('s3_ult1', 19.6, () => triggerHeroUltNow());
    fireOnce('s3_ult2', 21.8, () => triggerHeroUltNow());
    fireOnce('s3_finish_boss', 22.8, () => {
      const astro = labEngine?.getActiveBoss();
      if (astro) {
        astro.bossPhase = 3;
        astro.hp = 0;
      }
    });

    // 在收尾高潮前保持 Boss 血量可见演出，避免提早蒸发
    if (t < 22.7) {
      for (const b of labEngine.getActiveBosses()) {
        if (b.hp < b.maxHp * 0.22) b.hp = Math.round(b.maxHp * 0.22);
      }
    }

    // 走位 AI：有浑天十二宫生门时精准冲入翡翠生门，否则顺滑风筝走位
    let targetX = cx + Math.cos(t * 1.15) * 210;
    let targetY = cy + Math.sin(t * 0.85) * 145;
    const activeZone = labEngine.astrolabeZones.find((z) => !z.detonated);
    if (activeZone) {
      targetX = activeZone.x + Math.cos(activeZone.safeAngle) * 195;
      targetY = activeZone.y + Math.sin(activeZone.safeAngle) * 195;
    }
    const dx = targetX - labEngine.playerX;
    const dy = targetY - labEngine.playerY;
    const d = Math.hypot(dx, dy);
    const moveX = d > 18 ? dx / d : 0;
    const moveY = d > 18 ? dy / d : 0;

    if (t >= 24.0) {
      promoState.active = false;
      stopStudioRecording();
    }

    return { moveX, moveY, aimWorldX: null, aimWorldY: null, manualAim: false };
  }

  function startStudioRecording(filename = 'cat-blade-brawl-gameplay-v150.webm'): boolean {
    if (studioRecorder || typeof MediaRecorder === 'undefined') return false;
    if (!labRenderer || !labEngine) return false;
    studioRecFilename = filename;
    studioRecChunks = [];
    labRenderer.nativeSharpness = false;
    labRenderer.syncViewport(1280, 720, false);

    const videoStream = canvas.captureStream(60);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    const audioStream = labSound?.getRecordingStream();
    if (audioStream) {
      tracks.push(...audioStream.getAudioTracks());
    }
    const combined = new MediaStream(tracks);
    // 优先使用硬件/高速编码（H.264 / VP8），避免软件 VP9 实时编码拖垮 CPU 导致掉帧卡顿；
    // 后续再通过本地 FFmpeg slow crf 18 转码输出高画质 MP4。
    const mimeCandidates = [
      'video/webm;codecs=h264,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9,opus',
      'video/webm',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
    const rec = new MediaRecorder(combined, mimeType ? { mimeType, videoBitsPerSecond: 10_000_000 } : undefined);
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) studioRecChunks.push(ev.data);
    };
    rec.onstop = () => {
      const blob = new Blob(studioRecChunks, { type: mimeType || 'video/webm' });
      const mb = (blob.size / (1024 * 1024)).toFixed(1);
      studioRecorder = null;
      if (recBtn) {
        recBtn.textContent = '🎥 录画布';
        recBtn.classList.remove('danger');
      }
      syncCanvasSize();
      const notifyDone = (saved: boolean): void => {
        const w = window as unknown as {
          __promoRecordingDone?: { bytes: number; filename: string; mimeType: string; saved: boolean };
        };
        w.__promoRecordingDone = { bytes: blob.size, filename: studioRecFilename, mimeType, saved };
        window.dispatchEvent(new CustomEvent('promo-recording-done', { detail: w.__promoRecordingDone }));
      };
      const fallbackBrowserDownload = (): void => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = studioRecFilename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      };
      void fetch(`/__dev/save-recording?name=${encodeURIComponent(studioRecFilename)}`, {
        method: 'POST',
        body: blob,
      })
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          if (promoBtn) {
            promoBtn.textContent = `✅ 已落盘 ${mb}MB`;
            promoBtn.disabled = false;
          }
          notifyDone(true);
        })
        .catch(() => {
          fallbackBrowserDownload();
          if (promoBtn) {
            promoBtn.textContent = '🎬 24s实机片';
            promoBtn.disabled = false;
          }
          notifyDone(false);
        });
    };
    studioRecorder = rec;
    rec.start(1000);
    if (recBtn) {
      recBtn.textContent = '⏹ 停止录制';
      recBtn.classList.add('danger');
    }
    return true;
  }

  function stopStudioRecording(): void {
    promoState.active = false;
    if (studioRecorder && studioRecorder.state !== 'inactive') {
      studioRecorder.stop();
    }
  }

  function startPromoShowcase(): boolean {
    if (!isOpen) openLab();
    if (studioRecorder) stopStudioRecording();
    state.targetFps = 0;
    nextFrameAt = performance.now();
    lastTs = 0;
    promoState.active = true;
    promoState.t = 0;
    promoState.sceneIdx = -1;
    promoState.firedFlags.clear();
    const w = window as unknown as { __promoRecordingDone?: unknown };
    w.__promoRecordingDone = undefined;
    setupPromoScene(0);
    if (promoBtn) {
      promoBtn.textContent = '⏺ 录制中 24s...';
      promoBtn.disabled = true;
    }
    return startStudioRecording('cat-blade-brawl-gameplay-v150.webm');
  }

  recBtn?.addEventListener('click', () => {
    if (studioRecorder) {
      stopStudioRecording();
    } else {
      startStudioRecording(`cat-blade-brawl-lab-${Date.now()}.webm`);
    }
  });
  promoBtn?.addEventListener('click', () => {
    startPromoShowcase();
  });
  (window as unknown as { __startPromoShowcase?: () => boolean }).__startPromoShowcase = startPromoShowcase;

  function openLab(): void {
    if (isOpen) return;
    isOpen = true;
    hooks.onOpen?.();
    overlay.classList.remove('hidden');

    if (!labEngine) {
      labEngine = new GameEngine();
      labEngine.startNewRun(state.heroId, state.skinId, {}, { chapterId: state.chapterId });
      labEngine.setArenaSize(state.arenaW, state.arenaH);
      labEngine.sandboxMode = true;
      labEngine.playerX = labEngine.arenaW / 2;
      labEngine.playerY = labEngine.arenaH / 2;
      clearWorldEntities(labEngine);
      labRenderer = new RigRenderer(canvas);
      ensureLabSoundHook();
      applyWeaponSetup();
    } else {
      ensureLabSoundHook();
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
    syncAudioTopbarButtons();
    audioComparator?.warmUpDevBanks();
    updateAudioTicker(null);
    audioLastMusicKey = '';
    syncLabMusic(true);
    syncSkillHud(true);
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
    clearBossMacroTimers();
    clearLiveImpactMode();
    audioComparator?.syncContinuousLaser(false);
    labSound?.stopLaserPreview();
    audioComparator?.clearSolo();
    audioLastMusicKey = '';
    keys.clear();
    state.overclockSim = false;
    state.fxAtomOverride = null;
    setWeaponFxDebugOverride(null);
    overlay.classList.add('hidden');
    hooks.onClose?.();
  }

  fab.addEventListener('click', openLab);
  overlay.querySelector('#dev-lab-close')!.addEventListener('click', closeLab);

  audioVerSelect.addEventListener('change', () => {
    const ver = audioVerSelect.value as LabAudioVersionId;
    if (ver) setLabAudioVersion(ver, true);
  });
  abFlipTopBtn.addEventListener('click', () => toggleAbCompare());
  window.addEventListener('resize', () => {
    if (isOpen) syncCanvasSize();
  });

  sfxToggleBtn.addEventListener('click', () => {
    if (labSound) {
      labSound.unlockAudio();
      if (!labSound.isSfxEnabled()) {
        labSound.toggleSfx();
        state.audioSfxEnabled = true;
      } else {
        state.audioSfxEnabled = !state.audioSfxEnabled;
      }
      if (state.audioSfxEnabled) labSound.playUiClick();
    } else {
      state.audioSfxEnabled = !state.audioSfxEnabled;
    }
    syncAudioTopbarButtons();
    updateAudioBusTelemetry(true);
  });

  bgmToggleBtn.addEventListener('click', () => {
    if (labSound) {
      labSound.unlockAudio();
      if (!labSound.isBgmEnabled()) {
        labSound.toggleBgm();
        state.audioBgmEnabled = true;
        if (state.audioBgmMode === 'silent') state.audioBgmMode = 'combat';
      } else {
        state.audioBgmEnabled = !state.audioBgmEnabled;
        if (state.audioBgmEnabled && state.audioBgmMode === 'silent') {
          state.audioBgmMode = 'combat';
        }
      }
    } else {
      state.audioBgmEnabled = !state.audioBgmEnabled;
    }
    syncLabMusic(true);
    syncAudioTopbarButtons();
    if (state.tab === 'audio') renderPanel();
  });

  skillHudEl.addEventListener('click', (e) => e.stopPropagation());
  audioStageBarEl.addEventListener('click', (e) => e.stopPropagation());
  skillBtnEl.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerLabActiveSkill();
  });
  skillModeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (state.sceneTab === 'balance') return;
    state.sandboxRealCd = !state.sandboxRealCd;
    if (!state.sandboxRealCd && labEngine) {
      labEngine.dashCooldown = 0;
    }
    syncSkillHud(true);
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
      syncLabMusic(true);
    });
  });

  const perfBar = overlay.querySelector<HTMLDivElement>('#dev-lab-perfbar')!;
  const arenaBar = overlay.querySelector<HTMLDivElement>('#dev-lab-arenabar')!;
  const arenaReadoutEl = overlay.querySelector<HTMLSpanElement>('#dev-lab-arena-readout')!;
  const arenaSyncBtn = overlay.querySelector<HTMLButtonElement>('#dev-lab-arena-sync')!;
  const applyLabArenaSize = (w: number, h: number): void => {
    const nextW = Math.max(ARENA_MIN_W, Math.min(ARENA_MAX_W, Math.round(w)));
    const nextH = Math.max(ARENA_MIN_H, Math.min(ARENA_MAX_H, Math.round(h)));
    state.arenaW = nextW;
    state.arenaH = nextH;
    labEngine?.setArenaSize(nextW, nextH);
    arenaReadoutEl.textContent = `${nextW}×${nextH}`;
    const key = `${nextW}x${nextH}`;
    arenaBar.querySelectorAll<HTMLButtonElement>('[data-arena]').forEach((b) => {
      b.classList.toggle('active', b.dataset.arena === key);
    });
  };
  arenaBar.addEventListener('click', (e) => e.stopPropagation());
  arenaBar.querySelectorAll<HTMLButtonElement>('[data-arena]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [wStr, hStr] = (btn.dataset.arena || '').split('x');
      const w = Number(wStr);
      const h = Number(hStr);
      if (w > 0 && h > 0) applyLabArenaSize(w, h);
    });
  });
  arenaBar.querySelectorAll<HTMLButtonElement>('[data-arena-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dir = Number(btn.dataset.arenaStep) >= 0 ? 1 : -1;
      applyLabArenaSize(state.arenaW + dir * 200, state.arenaH + dir * 160);
    });
  });
  arenaSyncBtn.addEventListener('click', () => {
    hooks.onArenaSizeChange?.(state.arenaW, state.arenaH);
    const prev = arenaSyncBtn.textContent;
    arenaSyncBtn.textContent = '✅ 已同步';
    window.setTimeout(() => {
      arenaSyncBtn.textContent = prev || '📌 同步实战';
    }, 1300);
  });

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
      const prevScene = state.sceneTab;
      const tab = (btn.dataset.tab as LabTab) || 'weapons';
      state.tab = tab;
      overlay.querySelectorAll<HTMLButtonElement>('.dev-lab-tab').forEach((b) => b.classList.toggle('active', b === btn));

      // 切到「🔊音效」标签时保留右侧当前实战/无尽模拟现场，方便边打边看实时音频事件流与调混音！
      if (tab !== 'audio') {
        clearLiveImpactMode();
        state.sceneTab = tab;
        if (prevScene === 'balance' && tab !== 'balance') {
          balanceLab.deactivate();
        }
        if (labEngine) {
          ensureLabSoundHook();
          if (tab === 'balance') {
            if (prevScene !== 'balance') {
              balanceLab.activate();
            }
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
      }
      renderPanel();
      updateHudLabel();
      syncLabMusic(true);
      syncSkillHud(true);
      syncAudioStageBar();
    });
  });

  canvas.addEventListener('click', (ev) => {
    if (!labEngine || !labRenderer) return;
    if (state.sceneTab === 'balance') return;
    const rect = canvas.getBoundingClientRect();
    const wx = labRenderer.camX + ((ev.clientX - rect.left) / rect.width) * labRenderer.viewW;
    const wy = labRenderer.camY + ((ev.clientY - rect.top) / rect.height) * labRenderer.viewH;
    const clampedX = Math.max(48, Math.min(state.arenaW - 48, wx));
    const clampedY = Math.max(48, Math.min(state.arenaH - 48, wy));
    if (state.sceneTab === 'enemies') {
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
      triggerLabActiveSkill();
      return;
    }
    if (state.tab === 'audio') {
      const digitMatch = /^Digit([1-9])$/.exec(e.code);
      if (digitMatch) {
        const idx = Number(digitMatch[1]) - 1;
        const targetBank = LAB_BASE_VERSIONS[idx];
        if (targetBank) {
          e.preventDefault();
          auditionInSpecificVersion(targetBank.id, state.audioCompareFocus);
          return;
        }
      }
      if (e.code === 'KeyX') {
        e.preventDefault();
        toggleAbCompare();
        return;
      }
      if (e.code === 'KeyR') {
        e.preventDefault();
        runSequentialAbcdCompare(state.audioCompareFocus);
        return;
      }
      if (e.code === 'KeyQ') {
        e.preventDefault();
        toggleSoloSilenceCombat();
        return;
      }
      if (e.code === 'KeyE') {
        e.preventDefault();
        audioComparator?.toggleSoloKey(state.audioCompareFocus);
        updateAudioBusTelemetry(true);
        syncAudioStageBar();
        renderPanel();
        return;
      }
      if (e.code === 'KeyM' || e.code === 'Digit0') {
        e.preventDefault();
        const cur = audioComparator?.getSoundDsp(state.audioCompareFocus);
        audioComparator?.updateSoundDsp(state.audioCompareFocus, { muted: !cur?.muted });
        state.audioMomentaryMuteUntil = 0;
        updateAudioBusTelemetry(true);
        syncAudioStageBar();
        renderPanel();
        return;
      }
      if (e.code === 'Enter') {
        e.preventDefault();
        const target = state.audioCompareFocus;
        const pickVer =
          state.audioLastPlayed?.key === target
            ? state.audioLastPlayed.ver
            : audioComparator?.resolveVersionFor(target, state.audioVersion) ?? 'v144_default';
        audioComparator?.updateSoundDsp(target, { muted: false });
        audioComparator?.setCustomPick(target, pickVer);
        if (state.audioVersion !== 'custom_mix') {
          setLabAudioVersion('custom_mix', false);
        }
        state.audioMomentaryMuteUntil = 0;
        updateAudioBusTelemetry(true);
        syncAudioStageBar();
        renderPanel();
        return;
      }
      if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
        e.preventDefault();
        const listKeys: AuditionTargetKey[] =
          state.audioSubTab === 'weapons'
            ? SOUNDBOARD_GROUPS[0].items.map((it) => it.ev)
            : state.audioSubTab === 'impact'
              ? SOUNDBOARD_GROUPS[1].items.map((it) => it.ev)
              : state.audioSubTab === 'enemy_boss'
                ? (['boss_warning', ...SOUNDBOARD_GROUPS[2].items.map((it) => it.ev)] as AuditionTargetKey[])
                : state.audioSubTab === 'player'
                  ? ([...SOUNDBOARD_GROUPS[3].items.map((it) => it.ev), 'ui_click'] as AuditionTargetKey[])
                  : [];
        if (listKeys.length > 0) {
          const curIdx = listKeys.indexOf(state.audioCompareFocus);
          const dir = e.code === 'ArrowDown' ? 1 : -1;
          const nextIdx = curIdx < 0 ? 0 : (curIdx + dir + listKeys.length) % listKeys.length;
          auditionInSpecificVersion(state.audioVersion, listKeys[nextIdx]);
        }
        return;
      }
    }
    keys.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });
}
