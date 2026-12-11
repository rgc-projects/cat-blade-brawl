import './styles.css';

import {
  ELEMENT_META,
  ELITE_AFFIX_META,
  ENEMIES,
  ENEMY_CODEX_META,
  ITEMS,
  RESONANCE_RECIPES,
  SYNERGIES,
  SYNERGY_LIST,
  TIER_META,
  WEAPON_LIST,
  WEAPONS,
} from '@core/catalog';
import {
  BLESSINGS,
  CHAPTER_LIST,
  CHAPTERS,
  CRISIS_LEVEL_LIST,
  CRISIS_LEVELS,
  ENDLESS_APEX_BLESSINGS,
  getWavePreviewInfo,
} from '@core/chapters';
import {
  calculateDailyChallengeScore,
  getDailyChallengeGrade,
  getDailyChallengeSpec,
} from '@core/dailyChallenge';
import { getSkinsForHero, HERO_LIST, HEROES, SKIN_BY_ID } from '@core/heroes';
import { BlessingNextPreview, GameEngine, InputState, MAX_WEAPONS } from '@core/GameEngine';
import {
  calculateRunStardust,
  formatTalentBonus,
  getTalentUpgradeCost,
  MILESTONE_CATEGORY_META,
  MILESTONE_CATEGORY_ORDER,
  MILESTONE_TIER_META,
  MilestoneCategory,
  MilestoneDef,
  MilestoneTier,
  TalentId,
  TALENTS,
  TALENT_LIST,
} from '@core/meta';
import { ChapterId, CrisisLevel, ElementType, EnemyKind, HeroId, ItemDef, WeaponTag, WeaponTier } from '@core/types';
import { sdk } from 'virtual:rgc-sdk';
import { adManager } from '@platform/AdManager';
import { CloudSaveService } from '@platform/CloudSaveService';
import {
  DAILY_HERO_TRIAL_LIMIT,
  MilestoneProgressItem,
  progressStore,
  QualityMode,
  RunUnlockResult,
  TargetFps,
  WEAPON_MASTERY_KILL_MILESTONES,
  WEAPON_MASTERY_MAX_LEVEL,
} from '@platform/ProgressStore';
import {
  AGE_RATING_CONTENT,
  AGE_RATING_TITLE,
  HapticLevel,
  HEALTH_GAME_NOTICE,
  PRIVACY_POLICY_CONTENT,
  PRIVACY_POLICY_TITLE,
  tapPlatform,
} from '@platform/TapPlatform';
import { renderHeroPortrait, renderWeaponThumb, RigRenderer } from '@render/RigRenderer';
import { downloadSharePosterPng } from '@render/SharePoster';
import {
  BgmMode,
  BgmTheme,
  BONUS_COMBAT_CATALOG,
  ENDLESS_COMBAT_RADIO_POOL,
  listAllBgmTrackSpecs,
  MUSIC_CATALOG,
  SoundEngine,
} from '@render/SoundEngine';
import { TouchJoystick } from '@render/TouchJoystick';
import {
  getBlessingIconSvg,
  getChapterEmblemSvg,
  getSkillIconSvg,
  getSynergyIconSvg,
  getTalentIconSvg,
  ICONS,
} from '@render/UiIcons';
import { getVisualProfile } from '@render/visualProfile';

const stageRoot = document.getElementById('stage-root')!;
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudLayer = document.getElementById('hud-layer')!;
const overlayRoot = document.getElementById('overlay-root')!;
const hpText = document.getElementById('hud-hp-text')!;
const shieldBadgeEl = document.getElementById('hud-shield-badge')!;
const shieldCountEl = document.getElementById('hud-shield-count')!;
const hpFill = document.getElementById('hud-hp-fill')!;
const goldText = document.getElementById('hud-gold')!;
const killsText = document.getElementById('hud-kills')!;
const comboBox = document.getElementById('hud-combo-box')!;
const comboCountEl = document.getElementById('hud-combo-count')!;
const comboBonusEl = document.getElementById('hud-combo-bonus')!;
const hudStatusStrip = document.getElementById('hud-status-strip')!;
const waveTitle = document.getElementById('hud-wave-title')!;
const waveTimer = document.getElementById('hud-wave-timer')!;
const bossBar = document.getElementById('hud-boss-bar')!;
const bossSlot1El = document.getElementById('hud-boss-slot-1')!;
const bossSlot2El = document.getElementById('hud-boss-slot-2')!;
const bossNameEl = document.getElementById('hud-boss-name')!;
const bossHpEl = document.getElementById('hud-boss-hp')!;
const bossFillEl = document.getElementById('hud-boss-fill')!;
const bossNameEl2 = document.getElementById('hud-boss-name-2')!;
const bossHpEl2 = document.getElementById('hud-boss-hp-2')!;
const bossFillEl2 = document.getElementById('hud-boss-fill-2')!;
const bossWarnEl = document.getElementById('hud-boss-warning')!;
const bossWarnNameEl = document.getElementById('hud-boss-warning-name')!;
const swarmBannerEl = document.getElementById('hud-swarm-banner')!;
const arenaBannerEl = document.getElementById('hud-arena-banner')!;
const ftueCombatTipEl = document.getElementById('hud-ftue-tip')!;
const dismissFtueBtn = document.getElementById('btn-dismiss-ftue')!;
const hudSynergies = document.getElementById('hud-synergies')!;
const weaponsBar = document.getElementById('hud-weapons-bar')!;
const dashBtn = document.getElementById('btn-dash')!;
const dashSkillTitle = document.getElementById('dash-skill-title')!;
const dashSkillIcon = document.getElementById('dash-skill-icon')!;
const dashCdNum = document.getElementById('dash-cd-num')!;
const dashCdRing = document.getElementById('dash-cd-ring') as unknown as SVGCircleElement;
const dashHotkeyBadge = document.getElementById('dash-hotkey-badge')!;
const SKILL_RING_CIRCUMFERENCE = 2 * Math.PI * 38;
const aimModeBtn = document.getElementById('btn-aim-mode')!;
const bgmBtn = document.getElementById('btn-bgm')!;
const muteBtn = document.getElementById('btn-mute')!;
const pauseBtn = document.getElementById('btn-pause')!;
const perfPillEl = document.getElementById('hud-perf-pill')!;

const engine = new GameEngine();
const renderer = new RigRenderer(canvas);
const sound = new SoundEngine();
const joystick = new TouchJoystick(stageRoot, () => engine.phase === 'combat' && !engine.paused);

function triggerHaptic(level: HapticLevel = 'light'): void {
  if (!progressStore.getHapticsEnabled()) return;
  tapPlatform.vibrate(level);
}

engine.onSound = (ev) => {
  sound.setActiveHeroId(engine.getActiveHero().id);
  const activeBoss = engine.getActiveBoss();
  if (activeBoss) sound.setActiveBossKind(activeBoss.kind);
  sound.play(ev);
  if (ev === 'boss_death' || ev === 'boss_supernova' || ev === 'wave_clear' || ev === 'boss_phase') {
    triggerHaptic('heavy');
  } else if (
    ev === 'ult' ||
    ev === 'merge' ||
    ev === 'elite_kill' ||
    ev === 'shield_block' ||
    ev === 'boss_telegraph' ||
    ev === 'enemy_explode'
  ) {
    triggerHaptic('medium');
  } else if (
    ev === 'buy' ||
    ev === 'hurt' ||
    ev === 'boss_burst' ||
    ev === 'player_dodge' ||
    ev === 'crate_break' ||
    ev === 'altar_pact'
  ) {
    triggerHaptic('light');
  }
};
if (import.meta.env.DEV) {
  const devWin = window as unknown as {
    __soundDebug?: () => ReturnType<SoundEngine['getAudioDebugState']>;
    __playTestSfx?: (ev: Parameters<SoundEngine['play']>[0]) => void;
  };
  devWin.__soundDebug = () => sound.getAudioDebugState();
  devWin.__playTestSfx = (ev) => sound.play(ev);
}
engine.onDiscover = (kind, id) => progressStore.recordDiscovery(kind, id);
const adLoadingMaskEl = document.getElementById('ad-loading-mask');
function setAdLoadingMaskVisible(visible: boolean): void {
  adLoadingMaskEl?.classList.toggle('hidden', !visible);
}
function showAdFailureToast(): void {
  const reason = adManager.getLastFailureReason();
  if (reason === 'busy' || reason === 'cooldown') return;
  if (reason === 'incomplete') {
    showToast('完整观看激励视频才能领取奖励哦', true);
  } else if (reason === 'timeout') {
    showToast('激励视频加载超时，请稍后再试', true);
  } else {
    showToast('激励视频暂未就绪，请稍后再试', true);
  }
}
adManager.setHooks({
  onLoadingChange: (loading) => setAdLoadingMaskVisible(loading),
  onBeforeShow: () => {
    keys.clear();
    joystick.reset();
    sound.setAdMuted(true);
  },
  onAfterClose: () => {
    sound.setAdMuted(false);
    syncMusicMode();
  },
});

const isTouchMode = tapPlatform.isTouchDevice();

function applySafeAreaCssVars(): void {
  const insets = tapPlatform.getSafeInsets();
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--mini-safe-top', `${insets.top}px`);
  rootStyle.setProperty('--mini-safe-bottom', `${insets.bottom}px`);
  rootStyle.setProperty('--mini-safe-left', `${insets.left}px`);
  rootStyle.setProperty('--mini-safe-right', `${insets.right}px`);
  rootStyle.setProperty('--mini-capsule-right', `${insets.capsuleRight}px`);
  rootStyle.setProperty('--mini-capsule-bottom', `${insets.capsuleBottom}px`);
  document.documentElement.classList.toggle(
    'has-capsule',
    insets.capsuleRight > 0 || tapPlatform.isMiniGameEnv(),
  );
}

let lastWidePortraitPool = false;
let isUiBootstrapped = false;
function syncStageViewport(): void {
  applySafeAreaCssVars();
  const vv = window.visualViewport;
  const appW = Math.round(vv?.width || window.innerWidth);
  const appH = Math.round(vv?.height || window.innerHeight);
  const rootStyle = document.documentElement.style;
  if (appW > 0) rootStyle.setProperty('--app-w', `${appW}px`);
  if (appH > 0) rootStyle.setProperty('--app-h', `${appH}px`);
  if (isTouchMode && (window.scrollX !== 0 || window.scrollY !== 0)) {
    window.scrollTo(0, 0);
  }
  document.documentElement.classList.toggle('is-touch', isTouchMode);
  const cw = stageRoot.clientWidth || appW;
  const ch = stageRoot.clientHeight || appH;
  const vp = renderer.syncViewport(cw, ch, progressStore.getQualityMode() === 'eco');
  const portrait = vp.orientation === 'portrait';
  document.documentElement.classList.toggle('is-portrait', portrait);
  document.documentElement.classList.toggle('is-landscape', !portrait);
  aimModeBtn.classList.toggle('hidden', isTouchMode);
  const widePool = cw >= 500;
  if (widePool !== lastWidePortraitPool) {
    lastWidePortraitPool = widePool;
    if (isUiBootstrapped && engine.phase === 'menu') {
      renderOverlay();
    }
  }
}

let orientationTimers: number[] = [];
function scheduleOrientationViewportSync(): void {
  for (const id of orientationTimers) window.clearTimeout(id);
  orientationTimers = [80, 240, 460].map((delay) =>
    window.setTimeout(() => {
      syncStageViewport();
      if (isUiBootstrapped && engine.phase === 'menu') {
        renderOverlay();
      }
    }, delay),
  );
}

function applyQualityMode(mode: QualityMode): void {
  progressStore.setQualityMode(mode);
  engine.ecoMode = mode === 'eco';
  syncStageViewport();
}
function applySkillHand(): void {
  document.documentElement.classList.toggle('skill-left', progressStore.getSkillHand() === 'left');
}
applyQualityMode(progressStore.getQualityMode());
applySkillHand();
engine.showDamageNumbers = progressStore.getShowDamageNumbers();
engine.screenShakeEnabled = progressStore.getScreenShakeEnabled();
window.addEventListener('resize', () => syncStageViewport());
window.addEventListener('orientationchange', scheduleOrientationViewportSync);
window.visualViewport?.addEventListener('resize', () => syncStageViewport());
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => syncStageViewport()).observe(stageRoot);
}

const initSnap = progressStore.getSnapshot();
sound.setVolumes(initSnap.bgmVolume, initSnap.sfxVolume);

let toastTimer: number | null = null;
function hideBgmTrackToast(): void {
  const el = document.getElementById('bgm-now-toast');
  if (el) el.classList.remove('visible');
  if (bgmToastTimer !== null) {
    window.clearTimeout(bgmToastTimer);
    bgmToastTimer = null;
  }
}

function showToast(msg: string, warn = false): void {
  hideBgmTrackToast();
  let el = stageRoot.querySelector<HTMLDivElement>('.toast-banner');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast-banner';
    stageRoot.appendChild(el);
  }
  el.textContent = msg;
  el.classList.toggle('warn', warn);
  el.classList.toggle('in-combat', engine.phase === 'combat' && !engine.paused);
  el.classList.remove('hidden');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el?.classList.add('hidden');
  }, 2400);
}

let bossWarnTimer: number | null = null;
function triggerBossWarningIfPresent(): void {
  const bosses = engine.getActiveBosses();
  if (bosses.length === 0) return;
  const spec = engine.getCurrentWaveSpec();
  if (bosses.length >= 2) {
    const pairPrefix = spec.duoTitle ? `双王 · ${spec.duoTitle}：` : '双王降临：';
    bossWarnNameEl.textContent = `${pairPrefix}${ENEMIES[bosses[0].kind].name} × ${ENEMIES[bosses[1].kind].name}`;
  } else {
    bossWarnNameEl.textContent = ENEMIES[bosses[0].kind].name;
  }
  bossWarnEl.classList.remove('hidden');
  sound.playBossWarning(bosses[0].kind);
  if (bossWarnTimer !== null) window.clearTimeout(bossWarnTimer);
  bossWarnTimer = window.setTimeout(() => {
    bossWarnEl.classList.add('hidden');
  }, 2400);
}

let ftueCombatTimer: number | null = null;
function maybeShowCombatFtue(): void {
  if (progressStore.getSnapshot().tutorialSeenCombat) return;
  ftueCombatTipEl.classList.remove('hidden');
  if (ftueCombatTimer !== null) window.clearTimeout(ftueCombatTimer);
  ftueCombatTimer = window.setTimeout(() => {
    ftueCombatTipEl.classList.add('hidden');
    progressStore.markTutorialSeen('combat');
  }, 7000);
}

dismissFtueBtn.addEventListener('click', () => {
  sound.playUiClick();
  ftueCombatTipEl.classList.add('hidden');
  progressStore.markTutorialSeen('combat');
});

// 初始化 @rgc/game-kit 平台与云服务底座（幂等、含崩溃兜底与远程配置后台刷新）
void sdk.init().then(() => {
  sdk.platform.signalGameReady();
});

// 切后台/切标签页自动暂停战斗并静音（满足 TapTap 审核“后台与退出”规范）
function handleAppBackground(hidden: boolean): void {
  sound.setBackgroundMuted(hidden);
  if (hidden) {
    keys.clear();
    joystick.reset();
    if (engine.phase === 'combat' && !engine.paused) {
      engine.togglePause(true);
      syncMusicMode();
      renderOverlay();
    }
  } else {
    adManager.handleAppResume();
    if (!adManager.isBusy()) {
      syncMusicMode();
    }
  }
}

document.addEventListener('visibilitychange', () => {
  handleAppBackground(document.hidden);
});
tapPlatform.bindMiniLifecycle({
  onHide: () => handleAppBackground(true),
  onShow: () => handleAppBackground(false),
});
window.addEventListener('blur', () => {
  if (engine.phase === 'combat' && !engine.paused) {
    keys.clear();
    joystick.reset();
    engine.togglePause(true);
    syncMusicMode();
    renderOverlay();
  }
});

const keys = new Set<string>();
const input: InputState = {
  moveX: 0,
  moveY: 0,
  aimWorldX: null,
  aimWorldY: null,
  manualAim: false,
};

type LobbyTab = 'heroes' | 'talents' | 'quests' | 'codex';
type CodexSubTab = 'weapons' | 'enemies' | 'blessings' | 'music';
type CodexWeaponFilter = 'all' | 'melee' | 'ranged' | 'fire' | 'ice' | 'thunder';
type CodexEnemyFilter = 'all' | 'melee' | 'special' | 'boss';
type CodexBlessingFilter = 'all' | 'offense' | 'defense' | 'utility';
type CodexMusicFilter = 'all' | 'chapter' | 'endless';
type SettingsTab = 'graphics' | 'audio' | 'controls' | 'account';
type PauseSettingsTab = 'graphics' | 'audio' | 'controls';
type QuestSubTab = 'daily' | 'milestones' | 'endless' | 'career';
type MilestoneStatusFilter = 'all' | 'claimable' | 'active' | 'completed';
let lobbyTab: LobbyTab = 'heroes';
let codexSubTab: CodexSubTab = 'weapons';
let codexWeaponFilter: CodexWeaponFilter = 'all';
let codexEnemyFilter: CodexEnemyFilter = 'all';
let codexBlessingFilter: CodexBlessingFilter = 'all';
let codexMusicFilter: CodexMusicFilter = 'all';
let questSubTab: QuestSubTab = 'daily';
let milestoneCategoryFilter: 'all' | MilestoneCategory = 'all';
let milestoneStatusFilter: MilestoneStatusFilter = 'all';
let milestoneChainCollapsed = true;
let titlePickerOpen = false;
let endlessRadioDeck: BgmTheme[] = [...ENDLESS_COMBAT_RADIO_POOL];
let lastAnnouncedBgmKey = '';
let bgmToastTimer: number | null = null;
let jukeboxPreview: { theme: BgmTheme; mode: Exclude<BgmMode, 'silent'>; bossPhase: 1 | 2 | 3 } | null = null;
let settingsOpen = false;
let checkInModalOpen = false;
let skinUnlockModalId: string | null = null;
let settingsTab: SettingsTab = 'graphics';
let pauseView: 'dps' | 'build' | 'settings' | 'confirm_quit' = 'dps';
let pauseSettingsTab: PauseSettingsTab = 'graphics';
let legalModal: 'age' | 'privacy' | null = null;
let loadoutPickerSlot: 0 | 1 | null = null;
let inspectedEnemyKind: EnemyKind | null = null;
let inspectedWeaponId: string | null = null;
let resonanceGuideOpen = false;
let resonanceGuideTab: 'elements' | 'synergies' = 'elements';
let mobileDrawer: 'heroes' | 'skins' | 'chapters' | null = null;
let shopStatsOpen = false;
let selectedSellUid: number | null = null;
let confirmResetPending = false;
let confirmAbandonRunPending = false;
let confirmRespecTalentsPending = false;
let pendingNewRunOverwrite: { heroId: HeroId; skinId: string; isTrial: boolean } | null = null;
let saveCodePanelMode: 'none' | 'export' | 'import' = 'none';
let currentRunIsTrial = false;
let resultDetailsOpen = false;
let inspectedHeroId: HeroId = progressStore.getSelectedHeroId();
let inspectedSkinId: string = progressStore.getSelectedSkinId(inspectedHeroId);
let selectedChapterId: ChapterId = progressStore.getSelectedChapterId();
let selectedEndless = false;
let selectedDailyChallenge = false;
let selectedCrisisLevel: CrisisLevel = progressStore.getSelectedCrisisLevel();
let lastPhase = engine.phase;
let runRecorded = false;
let recordedRunCounted = false;
let recordedKills = 0;
let recordedElites = 0;
let recordedBosses = 0;
let recordedStardust = 0;
let recordedWeaponKills: Record<string, number> = {};
let doubledStardustThisRun = false;
let lastRunUnlocks: RunUnlockResult = { newHeroes: [], newSkins: [], stardustEarned: 0, masteryUps: [] };

/** V1.33 局内实时成就弹窗队列（顶部非阻塞微弹窗，单屏最多 1 条依次播放 3.6 秒） */
const notifiedMilestoneIds = new Set<string>(
  progressStore
    .getMilestoneStates()
    .filter((m) => m.completed)
    .map((m) => m.def.id),
);

function formatClockTime(tsMs: number): string {
  if (!tsMs) return '';
  const d = new Date(tsMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

const cloudSave = new CloudSaveService(progressStore, {
  onRemoteApplied: () => {
    inspectedHeroId = progressStore.getSelectedHeroId();
    inspectedSkinId = progressStore.getSelectedSkinId(inspectedHeroId);
    selectedChapterId = progressStore.getSelectedChapterId();
    selectedCrisisLevel = progressStore.getSelectedCrisisLevel();
    for (const m of progressStore.getMilestoneStates()) {
      if (m.completed) notifiedMilestoneIds.add(m.def.id);
    }
    if (isUiBootstrapped && engine.phase === 'menu') {
      engine.setPreviewHero(inspectedHeroId, inspectedSkinId);
      renderLobbyOverlay();
      showToast('☁️ 已自动同步 TapTap 云存档进度');
    }
  },
});

cloudSave.subscribe(() => {
  if (isUiBootstrapped && engine.phase === 'menu' && settingsOpen && settingsTab === 'account') {
    renderLobbyOverlay();
  }
});
const achievementToastQueue: MilestoneDef[] = [];
let achievementToastActive = false;
let lastAchievementPollTs = 0;

function formatCompactCount(n: number): string {
  const v = Math.max(0, Math.floor(n));
  if (v >= 10_000_000) return `${Math.round(v / 10_000).toLocaleString('zh-CN')}万`;
  if (v >= 1_000_000) return `${(v / 10_000).toFixed(v % 10_000 === 0 ? 0 : 1)}万`;
  if (v >= 100_000) return `${(v / 10_000).toFixed(v % 10_000 === 0 ? 0 : 1)}万`;
  return v.toLocaleString('zh-CN');
}

function flushNextAchievementToast(): void {
  if (achievementToastActive || achievementToastQueue.length === 0) return;
  const def = achievementToastQueue.shift();
  if (!def) return;
  achievementToastActive = true;

  let el = document.getElementById('ach-unlock-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ach-unlock-toast';
    el.className = 'ach-unlock-toast';
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  const tierMeta = MILESTONE_TIER_META[def.tier];
  el.style.setProperty('--ach-tier-color', tierMeta.color);
  el.innerHTML = `
    <div class="ach-toast-icon">${def.secret ? '✦' : '🏆'}</div>
    <div class="ach-toast-body">
      <div class="ach-toast-kicker">
        <span>${def.secret ? '神秘功勋破译' : '星穹功勋达成'}</span>
        <span class="ach-toast-tier" style="color:${tierMeta.color};border-color:${tierMeta.color}66;background:${tierMeta.color}1c;">${tierMeta.label} +${tierMeta.points}点</span>
      </div>
      <div class="ach-toast-title">${def.title}</div>
      <div class="ach-toast-desc">${def.desc}</div>
    </div>
    <div class="ach-toast-reward">+${def.rewardStardust} 星尘</div>
  `;
  el.classList.remove('visible');
  void el.offsetWidth;
  el.classList.add('visible');

  sound.play('merge');
  triggerHaptic('medium');

  window.setTimeout(() => {
    el?.classList.remove('visible');
    window.setTimeout(() => {
      achievementToastActive = false;
      flushNextAchievementToast();
    }, 240);
  }, 3600);
}

function enqueueAchievementToast(def: MilestoneDef): void {
  achievementToastQueue.push(def);
  flushNextAchievementToast();
}

function notifyNewMilestonesFromList(items: MilestoneProgressItem[]): void {
  for (const m of items) {
    if (m.completed && !notifiedMilestoneIds.has(m.def.id)) {
      notifiedMilestoneIds.add(m.def.id);
      enqueueAchievementToast(m.def);
    }
  }
}

function pollLiveAchievements(nowMs: number, force = false): void {
  if (engine.phase === 'menu') return;
  if (!force && nowMs - lastAchievementPollTs < 900) return;
  lastAchievementPollTs = nowMs;
  const metrics = engine.getRunAchievementMetrics();
  const overlay = {
    liveDeltaKills: Math.max(0, engine.totalKills - recordedKills),
    liveDeltaElites: Math.max(0, metrics.elitesKilled - recordedElites),
    liveDeltaBosses: Math.max(0, metrics.bossesKilled - recordedBosses),
  };
  const states = progressStore.syncLiveRunAchievements(metrics, engine.maxCombo, overlay);
  notifyNewMilestonesFromList(states);
}

interface PortraitTarget {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  heroId: HeroId;
  skinId: string;
  scale: number;
}
let portraitTargets: PortraitTarget[] = [];

interface EnemyPortraitTarget {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  kind: EnemyKind;
  silhouette: boolean;
  detailStage: boolean;
}
let enemyPortraitTargets: EnemyPortraitTarget[] = [];

function pulseHudToggleButton(btn: HTMLElement): void {
  btn.classList.remove('is-popping');
  // 强制回流以保证连续快速点击每次都能触发微弹反馈
  void btn.offsetWidth;
  btn.classList.add('is-popping');
}

function syncTopHudButtons(): void {
  const bgmOn = sound.isBgmEnabled();
  const sfxOn = sound.isSfxEnabled();
  aimModeBtn.innerHTML = `${ICONS.target(13)} ${input.manualAim ? '鼠标瞄准' : '自动瞄准'}`;
  bgmBtn.innerHTML = `${bgmOn ? ICONS.music(14) : ICONS.musicOff(14)} ${bgmOn ? '音乐开' : '音乐关'}`;
  bgmBtn.classList.toggle('is-audio-on', bgmOn);
  bgmBtn.classList.toggle('is-audio-off', !bgmOn);
  bgmBtn.setAttribute('aria-pressed', String(bgmOn));
  bgmBtn.setAttribute('aria-label', bgmOn ? '背景音乐：开启（点击关闭）' : '背景音乐：已关闭（点击开启）');
  bgmBtn.title = bgmOn ? '背景音乐已开启（点击关闭）' : '背景音乐已关闭（点击开启）';

  muteBtn.innerHTML = `${sfxOn ? ICONS.soundOn(14) : ICONS.soundOff(14)} ${sfxOn ? '音效开' : '音效关'}`;
  muteBtn.classList.toggle('is-audio-on', sfxOn);
  muteBtn.classList.toggle('is-audio-off', !sfxOn);
  muteBtn.setAttribute('aria-pressed', String(sfxOn));
  muteBtn.setAttribute('aria-label', sfxOn ? '战斗音效：开启（点击关闭）' : '战斗音效：已关闭（点击开启）');
  muteBtn.title = sfxOn ? '战斗音效已开启（点击关闭）' : '战斗音效已关闭（点击开启）';

  pauseBtn.innerHTML = `${ICONS.pause(12)} 暂停`;
}
syncTopHudButtons();

function shuffleEndlessRadioDeck(): void {
  const pool = [...ENDLESS_COMBAT_RADIO_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  endlessRadioDeck = pool;
  lastAnnouncedBgmKey = '';
}

function showBgmTrackToast(title: string, bpm: number, badge = '正在播放'): void {
  if (!sound.isBgmEnabled() || sound.isMuted()) return;
  let el = document.getElementById('bgm-now-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'bgm-now-toast';
    el.className = 'bgm-now-toast';
    document.body.appendChild(el);
  }
  el.innerHTML = `<span class="bgm-toast-badge">♪ ${badge}</span> · <strong class="bgm-toast-title">《${title}》</strong> <span class="bgm-toast-bpm">${bpm} BPM</span>`;
  el.classList.add('visible');
  if (bgmToastTimer !== null) window.clearTimeout(bgmToastTimer);
  bgmToastTimer = window.setTimeout(() => {
    el?.classList.remove('visible');
  }, 2800);
}

function resolveCombatBgmTheme(): BgmTheme {
  if (engine.endlessMode) {
    // V1.30 无尽智能 5 波轮播电台：每 5 层不重复切一首战曲（6 首高燃战曲随机洗牌轮播）
    const block = Math.floor(Math.max(0, engine.waveIndex) / 5);
    return endlessRadioDeck[block % endlessRadioDeck.length] ?? 'endless';
  }
  const spec = engine.getCurrentWaveSpec();
  const isClimaxWave = spec.isHorde || (engine.chapterId === 'bamboo' ? engine.waveIndex >= 7 : engine.waveIndex >= 8);
  if (isClimaxWave) {
    return engine.chapterId === 'shrine' ? 'crimson_storm' : 'neon_rush';
  }
  return engine.chapterId;
}

function resolveBossBgmTheme(bossKind?: EnemyKind): BgmTheme {
  if (!engine.endlessMode) return engine.chapterId;
  // 无尽 Boss 按实际降临的首领匹配专属主题曲，并每第 4 轮 Boss 插入《星穹霸主》
  const bossCycle = Math.floor(Math.max(0, engine.waveIndex) / 5);
  if (bossCycle % 4 === 3) return 'endless';
  if (bossKind === 'boss_samurai') return 'bamboo';
  if (bossKind === 'boss_fox') return 'shrine';
  if (bossKind === 'boss_catgod') return 'void';
  return 'endless';
}

function syncMusicMode(): void {
  if (engine.phase === 'menu' && jukeboxPreview !== null) {
    sound.setMusicState(jukeboxPreview.theme, jukeboxPreview.mode, jukeboxPreview.bossPhase);
    return;
  }

  const menuTheme: BgmTheme =
    engine.phase === 'menu'
      ? selectedEndless
        ? 'endless'
        : selectedChapterId
      : engine.endlessMode
        ? 'endless'
        : engine.chapterId;

  if (engine.phase === 'combat') {
    const boss = engine.getActiveBoss();
    if (boss !== null) {
      const bTheme = resolveBossBgmTheme(boss.kind);
      const key = `${bTheme}:boss`;
      sound.setMusicState(bTheme, 'boss', boss.bossPhase ?? 1);
      if (!engine.paused && key !== lastAnnouncedBgmKey) {
        lastAnnouncedBgmKey = key;
        showBgmTrackToast(sound.getCurrentTrackTitle(), sound.getCurrentBpm(), '首领决战');
      }
    } else {
      const cTheme = resolveCombatBgmTheme();
      const key = `${cTheme}:combat`;
      sound.setMusicState(cTheme, 'combat');
      if (!engine.paused && key !== lastAnnouncedBgmKey) {
        lastAnnouncedBgmKey = key;
        showBgmTrackToast(
          sound.getCurrentTrackTitle(),
          sound.getCurrentBpm(),
          engine.endlessMode ? '无尽轮播' : '战斗配乐',
        );
      }
    }
    // 暂停期间保持战斗原声不断流（非音频设置页采用柔和低通幕布，切入「🔊 音频」设置页时全亮实时试听音量！）
    const isAudioPreviewing = engine.paused && pauseView === 'settings' && pauseSettingsTab === 'audio';
    sound.setPausedMuffle(engine.paused && !isAudioPreviewing);
  } else if (engine.phase === 'blessing' && engine.blessingReturnPhase === 'combat') {
    sound.setPausedMuffle(false);
    // 战斗中途拾取精英宝箱三选一祝福：保持当前战斗/Boss 曲不断流，避免切回大厅曲 2 秒后再从头重播战斗曲
    const boss = engine.getActiveBoss();
    if (boss !== null) {
      sound.setMusicState(resolveBossBgmTheme(boss.kind), 'boss', boss.bossPhase ?? 1);
    } else {
      sound.setMusicState(resolveCombatBgmTheme(), 'combat');
    }
  } else {
    sound.setPausedMuffle(false);
    sound.setMusicState(menuTheme, 'menu');
    // 预拉取当前地图的大厅与下一波战斗静态 MP3 字节流，首触毫秒级出声、开战 0ms 秒切
    sound.warmUpStaticTrack(menuTheme, 'menu');
    const nextCombatTheme = engine.phase === 'menu' ? menuTheme : resolveCombatBgmTheme();
    sound.warmUpStaticTrack(nextCombatTheme, 'combat');
    // 若商店/祝福界面下一波就是首领战（如无尽第 5/10/15 层或主线关底），提前预载 Boss P1/P2 确保进场 0ms 无缝接轨
    if (engine.phase === 'shop' || engine.phase === 'blessing') {
      const nextSpec = engine.getNextWaveSpec();
      if (nextSpec.bossKind) {
        const nextBossTheme = resolveBossBgmTheme(nextSpec.bossKind);
        sound.warmUpStaticTrack(nextBossTheme, 'boss', 1);
        sound.warmUpStaticTrack(nextBossTheme, 'boss', 2);
      }
    }
  }
}

// 微信/iOS/Android WebView 音频自动唤醒：任意手势或 WeixinJSBridgeReady 均可在被系统挂起/中断后瞬间恢复 BGM 与音效
const ensureAudioAwake = (): void => {
  if (adManager.isBusy()) return;
  const wasRunning = sound.isRunning();
  sound.recoverAudioOnGesture();
  if (!wasRunning) {
    syncMusicMode();
  }
};
window.addEventListener('pointerdown', ensureAudioAwake, { passive: true });
window.addEventListener('touchstart', ensureAudioAwake, { passive: true });
window.addEventListener('click', ensureAudioAwake, { passive: true });
window.addEventListener('keydown', ensureAudioAwake);
document.addEventListener('WeixinJSBridgeReady', ensureAudioAwake, false);

// ===== 输入绑定 =====
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Escape' && !e.repeat && engine.phase === 'menu' && pendingNewRunOverwrite) {
    e.preventDefault();
    pendingNewRunOverwrite = null;
    renderLobbyOverlay();
    return;
  }
  if (e.code === 'Escape' && !e.repeat && engine.phase === 'combat') {
    e.preventDefault();
    if (engine.paused && pauseView === 'confirm_quit') {
      pauseView = 'dps';
      renderPauseOverlay();
      return;
    }
    pauseView = 'dps';
    engine.togglePause();
    joystick.reset();
    syncMusicMode();
    renderOverlay();
    return;
  }
  if (e.code === 'Space' && !e.repeat && engine.phase === 'combat' && !engine.paused) {
    e.preventDefault();
    engine.triggerActiveSkill(input);
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

canvas.addEventListener('pointermove', (e) => {
  const world = renderer.screenToWorld(e.clientX, e.clientY);
  input.aimWorldX = world.x;
  input.aimWorldY = world.y;
});

canvas.addEventListener('pointerdown', (e) => {
  if (engine.phase !== 'combat' || engine.paused || e.button !== 0) return;
  // 触屏端避免右手轻碰画布误放技能，统一通过右下角专属大招键释放
  if (e.pointerType === 'touch') return;
  const world = renderer.screenToWorld(e.clientX, e.clientY);
  input.aimWorldX = world.x;
  input.aimWorldY = world.y;
  engine.triggerActiveSkill(input);
});

let lastDashPointerTrigger = 0;
dashBtn.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return;
  e.preventDefault();
  e.stopPropagation();
  lastDashPointerTrigger = performance.now();
  sound.unlockAudio();
  if (engine.phase === 'combat' && !engine.paused) engine.triggerActiveSkill(input);
});

dashBtn.addEventListener('click', () => {
  if (performance.now() - lastDashPointerTrigger < 320) return;
  if (engine.phase === 'combat' && !engine.paused) engine.triggerActiveSkill(input);
});

aimModeBtn.addEventListener('click', () => {
  input.manualAim = !input.manualAim;
  syncTopHudButtons();
});

bgmBtn.addEventListener('click', () => {
  const on = sound.toggleBgm();
  if (on) {
    progressStore.setAudioVolumes(sound.getBgmVolume(), sound.getSfxVolume());
    syncMusicMode();
  } else {
    hideBgmTrackToast();
  }
  if (sound.isSfxEnabled()) sound.playUiClick();
  triggerHaptic('light');
  pulseHudToggleButton(bgmBtn);
  syncTopHudButtons();
  showToast(on ? '♪ 背景音乐已开启' : '♪ 背景音乐已关闭');
});

muteBtn.addEventListener('click', () => {
  const wasOn = sound.isSfxEnabled();
  if (wasOn) sound.playUiClick();
  const on = sound.toggleSfx();
  if (on) {
    progressStore.setAudioVolumes(sound.getBgmVolume(), sound.getSfxVolume());
    sound.playUiClick();
  }
  triggerHaptic('light');
  pulseHudToggleButton(muteBtn);
  syncTopHudButtons();
  showToast(on ? '🔊 战斗音效已开启' : '🔇 战斗音效已关闭');
});

pauseBtn.addEventListener('click', () => {
  if (engine.phase !== 'combat') return;
  pauseView = 'dps';
  engine.togglePause();
  joystick.reset();
  syncMusicMode();
  renderOverlay();
});

function pollMoveInput(): void {
  let x = 0;
  let y = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
  if (x === 0 && y === 0 && joystick.active) {
    x = joystick.moveX;
    y = joystick.moveY;
  }
  input.moveX = x;
  input.moveY = y;
}

function persistCurrentRunCheckpoint(): void {
  if (engine.phase === 'menu' || engine.phase === 'victory' || engine.phase === 'defeat') return;
  if (engine.phase === 'combat' && engine.waveIndex <= 0) return;
  const cp = engine.exportRunCheckpoint();
  if (!cp) return;
  progressStore.saveRunCheckpoint(cp, {
    runCounted: recordedRunCounted,
    recordedKills,
    recordedElites,
    recordedBosses,
    recordedStardust,
    recordedWeaponKills: { ...recordedWeaponKills },
    doubledStardust: doubledStardustThisRun,
    isTrial: currentRunIsTrial,
  });
}

/** 是否支持「暂存回大厅」（商店/祝福随时无损暂存；战斗中第 2 波起复用本波开战前断点防 SL） */
function canSuspendCurrentRun(): boolean {
  if (engine.phase === 'shop' || engine.phase === 'blessing') return true;
  if (engine.phase === 'combat' && engine.waveIndex >= 1) return true;
  return false;
}

/** 精确预估当前局立即放弃时将自动结算入账的增量星尘与击杀数 */
function getPendingAbandonSettlementPreview(): {
  deltaKills: number;
  pendingStardust: number;
  willSettle: boolean;
} {
  const deltaKills = Math.max(0, engine.totalKills - recordedKills);
  const willSettle = deltaKills > 0 || engine.waveIndex > 0;
  const pendingStardust = willSettle
    ? Math.max(0, calculateRunStardust(engine.totalKills, engine.waveIndex + 1, false) - recordedStardust)
    : 0;
  return { deltaKills, pendingStardust, willSettle };
}

/** 暂存当前对局进度并返回大厅（防 SL：战斗中途绝不用波内击杀/金币覆盖开战前断点） */
function suspendCurrentRunToLobby(): void {
  if (adManager.isBusy() || !canSuspendCurrentRun()) return;
  const waveNum = engine.waveIndex + 1;
  const modeLabel = engine.endlessMode ? `∞ 无尽第 ${waveNum} 层` : `${CHAPTERS[engine.chapterId].name} · 第 ${waveNum} 波`;
  const phaseKind = engine.phase;

  if (phaseKind === 'shop' || phaseKind === 'blessing') {
    persistCurrentRunCheckpoint();
  } else {
    // 战斗中途仅保留已写入的本波开战前断点；若极端场景缺失（如直跳波次），再补写兜底
    const existing = progressStore.loadRunCheckpoint()?.checkpoint;
    const hasMatchingWaveStart =
      existing &&
      existing.resumePhase === 'combat_wave_start' &&
      existing.waveIndex === engine.waveIndex &&
      existing.chapterId === engine.chapterId &&
      existing.endlessMode === engine.endlessMode &&
      existing.activeHeroId === engine.activeHeroId;
    if (!hasMatchingWaveStart) {
      persistCurrentRunCheckpoint();
    }
  }

  pauseView = 'dps';
  shopStatsOpen = false;
  resonanceGuideOpen = false;
  selectedSellUid = null;
  confirmAbandonRunPending = false;
  engine.paused = false;
  engine.phase = 'menu';
  lastPhase = 'menu';
  selectedDailyChallenge = false;
  selectedChapterId = progressStore.getSelectedChapterId();
  joystick.reset();
  inspectedHeroId = progressStore.getSelectedHeroId();
  inspectedSkinId = progressStore.getSelectedSkinId(inspectedHeroId);
  syncMusicMode();
  renderOverlay();
  syncHud();

  const stageTip =
    phaseKind === 'shop'
      ? `已暂存「${modeLabel} · 军械库」进度，随时可在大厅点击「继续突围」`
      : phaseKind === 'blessing'
        ? `已暂存「${modeLabel} · 金色祝福」进度，随时可在大厅点击「继续突围」`
        : `已暂存进度 · 续战将从「${modeLabel}」开战前继续`;
  showToast(stageTip);
}

function resumeSavedRun(): boolean {
  const saved = progressStore.loadRunCheckpoint();
  if (!saved) return false;
  if (!engine.restoreRunCheckpoint(saved.checkpoint)) {
    progressStore.clearRunCheckpoint();
    return false;
  }
  inspectedHeroId = engine.activeHeroId;
  inspectedSkinId = engine.activeSkinId;
  if (!engine.dailyChallenge && progressStore.isChapterUnlocked(engine.chapterId)) {
    selectedChapterId = engine.chapterId;
  }
  selectedEndless = engine.endlessMode;
  selectedDailyChallenge = Boolean(engine.dailyChallenge);
  selectedCrisisLevel = engine.crisisLevel;
  runRecorded = false;
  recordedRunCounted = saved.settlement.runCounted;
  recordedKills = saved.settlement.recordedKills;
  recordedElites = saved.settlement.recordedElites ?? 0;
  recordedBosses = saved.settlement.recordedBosses ?? 0;
  recordedStardust = saved.settlement.recordedStardust;
  recordedWeaponKills = { ...saved.settlement.recordedWeaponKills };
  doubledStardustThisRun = saved.settlement.doubledStardust;
  currentRunIsTrial = saved.settlement.isTrial;
  lastRunUnlocks = { newHeroes: [], newSkins: [], stardustEarned: 0, masteryUps: [] };
  confirmAbandonRunPending = false;
  pendingNewRunOverwrite = null;
  resultDetailsOpen = false;
  loadoutPickerSlot = null;
  mobileDrawer = null;
  jukeboxPreview = null;
  joystick.reset();
  lastPhase = engine.phase;
  syncMusicMode();
  renderOverlay();
  syncHud();
  triggerBossWarningIfPresent();
  const waveNum = engine.waveIndex + 1;
  const modeLabel = engine.endlessMode ? `∞ 无尽第 ${waveNum} 层` : `${CHAPTERS[engine.chapterId].name} · 第 ${waveNum} 波`;
  showToast(`已恢复上次突围进度（${modeLabel}）`);
  return true;
}

function abandonSavedRunAndSettle(silent = false): number {
  const saved = progressStore.loadRunCheckpoint();
  if (!saved) {
    confirmAbandonRunPending = false;
    pendingNewRunOverwrite = null;
    return 0;
  }
  const cp = saved.checkpoint;
  const s = saved.settlement;
  let settledDust = 0;
  const deltaKills = Math.max(0, cp.totalKills - s.recordedKills);
  if (deltaKills > 0 || cp.waveIndex > 0) {
    const deltaWeaponKills: Record<string, number> = {};
    for (const [wid, count] of Object.entries(cp.weaponKillsThisRun)) {
      const delta = Math.max(0, count - (s.recordedWeaponKills[wid] ?? 0));
      if (delta > 0) deltaWeaponKills[wid] = delta;
    }
    const heroName = HEROES[cp.activeHeroId]?.name ?? '星刃猫侠';
    const res = progressStore.recordRunResult(deltaKills, cp.waveIndex + 1, false, cp.maxCombo, {
      chapterId: cp.chapterId,
      endless: cp.endlessMode,
      heroId: cp.activeHeroId,
      heroName,
      weaponKills: deltaWeaponKills,
      weaponMaxTier: cp.weaponMaxTierThisRun,
      incremental: s.runCounted,
      stardustAlreadyAwarded: s.recordedStardust,
      totalRunKillsForStardust: cp.totalKills,
    });
    settledDust = res.stardustEarned;
    notifyNewMilestonesFromList(progressStore.getMilestoneStates());
  }
  progressStore.clearRunCheckpoint();
  confirmAbandonRunPending = false;
  pendingNewRunOverwrite = null;
  if (!silent) {
    showToast(settledDust > 0 ? `已放弃上次进度，结算获得 +${settledDust} 星尘` : '已清除上次未完成进度');
  }
  return settledDust;
}

/** 大厅开新局统一入口：存在未完成断点时弹出清晰确认弹窗，防手滑覆盖并确保旧局星尘自动结清 */
function requestLaunchRunWith(heroId: HeroId, skinId: string, isTrial = false): void {
  const saved = progressStore.loadRunCheckpoint();
  if (saved) {
    confirmAbandonRunPending = false;
    pendingNewRunOverwrite = { heroId, skinId, isTrial };
    renderLobbyOverlay();
    return;
  }
  if (isTrial) {
    if (!progressStore.consumeHeroTrial()) return;
    showToast(`已开启今日免费试玩：体验强力英雄「${HEROES[heroId].name}」！`);
  }
  launchRunWith(heroId, skinId, isTrial);
}

function launchRunWith(heroId: HeroId, skinId: string, isTrial = false): void {
  const finalHero =
    isTrial || progressStore.isHeroUnlocked(heroId) ? heroId : progressStore.getSelectedHeroId();
  const finalSkin =
    isTrial || progressStore.isSkinUnlocked(skinId)
      ? skinId
      : progressStore.getSelectedSkinId(finalHero);
  if (!isTrial) {
    progressStore.selectHero(finalHero);
    progressStore.selectSkin(finalHero, finalSkin);
  }
  // 兜底防吞奖励：若仍有未清理断点，自动先结清旧局星尘与击败，绝不静默丢弃
  if (progressStore.loadRunCheckpoint()) {
    abandonSavedRunAndSettle(true);
  } else {
    progressStore.clearRunCheckpoint();
  }
  confirmAbandonRunPending = false;
  pendingNewRunOverwrite = null;
  resultDetailsOpen = false;
  currentRunIsTrial = isTrial;
  inspectedHeroId = finalHero;
  inspectedSkinId = finalSkin;
  runRecorded = false;
  recordedRunCounted = false;
  recordedKills = 0;
  recordedElites = 0;
  recordedBosses = 0;
  recordedStardust = 0;
  lastAchievementPollTs = 0;
  recordedWeaponKills = {};
  doubledStardustThisRun = false;
  lastRunUnlocks = { newHeroes: [], newSkins: [], stardustEarned: 0, masteryUps: [] };
  loadoutPickerSlot = null;
  mobileDrawer = null;
  jukeboxPreview = null;

  shuffleEndlessRadioDeck();
  engine.startNewRun(finalHero, finalSkin, progressStore.getTalentLevels(), {
    chapterId: selectedChapterId,
    endless: selectedEndless && progressStore.isEndlessUnlocked(),
    crisisLevel: selectedEndless ? 0 : selectedCrisisLevel,
    customStarterWeaponIds: progressStore.getHeroLoadout(finalHero),
    weaponMastery: progressStore.getWeaponMasteryLevelMap(),
  });
  joystick.reset();
  lastPhase = engine.phase;
  syncMusicMode();
  renderOverlay();
  syncHud();
  maybeShowCombatFtue();
  triggerBossWarningIfPresent();
}

/** V1.35 每日异变特训直达入口（零后端确定性种子 + 今日指定英雄免费体验） */
function launchDailyChallengeRun(): void {
  const today = progressStore.getSnapshot().daily.dateKey;
  const spec = getDailyChallengeSpec(today);
  if (progressStore.loadRunCheckpoint()) {
    abandonSavedRunAndSettle(true);
  } else {
    progressStore.clearRunCheckpoint();
  }
  confirmAbandonRunPending = false;
  pendingNewRunOverwrite = null;
  resultDetailsOpen = false;
  currentRunIsTrial = true;
  inspectedHeroId = spec.heroId;
  inspectedSkinId = progressStore.getSelectedSkinId(spec.heroId);
  runRecorded = false;
  recordedRunCounted = false;
  recordedKills = 0;
  recordedElites = 0;
  recordedBosses = 0;
  recordedStardust = 0;
  recordedWeaponKills = {};
  lastAchievementPollTs = 0;
  doubledStardustThisRun = false;
  lastRunUnlocks = { newHeroes: [], newSkins: [], stardustEarned: 0, masteryUps: [] };
  loadoutPickerSlot = null;
  mobileDrawer = null;
  jukeboxPreview = null;

  shuffleEndlessRadioDeck();
  engine.startNewRun(spec.heroId, inspectedSkinId, progressStore.getTalentLevels(), {
    chapterId: spec.chapterId,
    endless: false,
    crisisLevel: 0,
    dailyChallenge: spec,
    weaponMastery: progressStore.getWeaponMasteryLevelMap(),
  });
  joystick.reset();
  lastPhase = engine.phase;
  syncMusicMode();
  renderOverlay();
  syncHud();
  showToast(`⚡ 已进入每日异变特训：${spec.boon.name} × ${spec.risk.name}`);
  triggerBossWarningIfPresent();
}

/** V1.35 聚合渲染当前局内已购道具与祝福明细（供暂停页与商店属性弹层复用） */
function renderOwnedBuildSummaryHtml(): string {
  const itemEntries = engine.getOwnedItemSummary();
  const blessingCounts = new Map<string, number>();
  for (const bid of engine.ownedBlessings) {
    blessingCounts.set(bid, (blessingCounts.get(bid) ?? 0) + 1);
  }
  const allBlessings = [...BLESSINGS, ...ENDLESS_APEX_BLESSINGS];
  const blessingEntries = Array.from(blessingCounts.entries())
    .map(([bid, count]) => ({ def: allBlessings.find((b) => b.id === bid), count }))
    .filter((x): x is { def: (typeof allBlessings)[number]; count: number } => Boolean(x.def));

  const itemsHtml =
    itemEntries.length > 0
      ? itemEntries
          .map(
            ({ def, count }) => `
            <div class="build-inv-chip ${def.rarity ? `rarity-${def.rarity}` : ''}">
              <span class="build-inv-ico">${def.icon}</span>
              <div class="build-inv-meta">
                <div class="build-inv-name">${def.name} <b>×${count}</b>${def.maxStacks ? `<em>/${def.maxStacks}</em>` : ''}</div>
                <div class="build-inv-desc">${def.passiveSummary ?? def.description}</div>
              </div>
            </div>
          `,
          )
          .join('')
      : `<div class="build-inv-empty">本局尚未购入军械库模组道具</div>`;

  const blessingsHtml =
    blessingEntries.length > 0
      ? blessingEntries
          .map(
            ({ def, count }) => `
            <div class="build-inv-chip is-blessing" style="border-color:${def.color}66;">
              <span class="build-inv-ico" style="color:${def.color};">✦</span>
              <div class="build-inv-meta">
                <div class="build-inv-name" style="color:${def.color};">${def.name} <b>×${count}</b></div>
                <div class="build-inv-desc">${def.description}</div>
              </div>
            </div>
          `,
          )
          .join('')
      : `<div class="build-inv-empty">尚未获得金色祝福或无尽圣遗物</div>`;

  const modeRulesHtml = engine.dailyChallenge
    ? `
      <div class="build-rules-bar">
        <span class="daily-run-badge">⚡ 每日特训</span>
        <span class="mutator-chip boon" style="color:${engine.dailyChallenge.boon.color};border-color:${engine.dailyChallenge.boon.color}66;">${engine.dailyChallenge.boon.icon} ${engine.dailyChallenge.boon.name}：${engine.dailyChallenge.boon.desc}</span>
        <span class="mutator-chip risk" style="color:${engine.dailyChallenge.risk.color};border-color:${engine.dailyChallenge.risk.color}66;">${engine.dailyChallenge.risk.icon} ${engine.dailyChallenge.risk.name}：${engine.dailyChallenge.risk.desc}</span>
      </div>
    `
    : !engine.endlessMode && engine.crisisLevel > 0
      ? `
        <div class="build-rules-bar">
          <span class="hud-status-chip" style="color:${CRISIS_LEVELS[engine.crisisLevel].color};">${CRISIS_LEVELS[engine.crisisLevel].name} · ${CRISIS_LEVELS[engine.crisisLevel].summary}</span>
        </div>
      `
      : '';

  const weaponsSummaryHtml = engine.weapons
    .map((w) => {
      const wd = WEAPONS[w.defId];
      const tm = TIER_META[w.tier];
      const col = w.overclockLevel > 0 ? '#fbbf24' : tm.color;
      const tierStr = w.overclockLevel > 0 ? `✦+${w.overclockLevel}` : `T${w.tier}`;
      return `<div class="build-weapon-pill" style="border-color:${col}66;"><span>${wd?.name ?? w.defId}</span><span style="color:${col};">${tierStr}</span></div>`;
    })
    .join('');

  return `
    <div class="build-inv-wrap">
      ${modeRulesHtml}
      <div class="side-section-title" style="margin-bottom:4px;">当前装备武器（${engine.weapons.length}/${MAX_WEAPONS}）</div>
      <div class="build-weapons-row">${weaponsSummaryHtml}</div>
      <div class="side-section-title" style="margin-top:4px;margin-bottom:4px;">已购道具模组（${engine.ownedItems.length} 件 / ${itemEntries.length} 种）</div>
      <div class="build-inv-grid">${itemsHtml}</div>
      <div class="side-section-title" style="margin-top:8px;margin-bottom:4px;">已获祝福与圣遗物（${engine.ownedBlessings.length} 层）</div>
      <div class="build-inv-grid">${blessingsHtml}</div>
    </div>
  `;
}

// ===== 辅助：提取道具绿/红前置数值标签（《土豆兄弟》核心正负博弈体验 + V1.34 机制标签） =====
const HD_ITEM_ART_IDS = new Set([
  'catnip',
  'whetstone',
  'boots',
  'heart',
  'fang',
  'lucky_bell',
  'plate',
  'magnet_core',
  'chrono_chip',
  'dodge_cloak',
  'gold_magnet',
  'berserk_core',
  'vamp_ring',
  'overclock_battery',
  'titan_shell',
  'prism_lens',
  'greed_coin',
  'frost_amulet',
  'storm_capacitor',
  'ninja_scroll',
]);

function formatItemDeltas(item: ItemDef): string {
  const eff = item.effects;
  const rows: Array<{ label: string; text: string; neg?: boolean }> = [];
  const pushSignedPct = (label: string, val: number | undefined, invertNeg = false) => {
    if (!val) return;
    const pct = Math.round(val * 100);
    const isNeg = invertNeg ? val > 0 : val < 0;
    const text = invertNeg ? `${pct > 0 ? '-' : '+'}${Math.abs(pct)}%` : `${pct > 0 ? '+' : ''}${pct}%`;
    rows.push({ label, text, neg: isNeg });
  };
  const pushSignedNum = (label: string, val: number | undefined) => {
    if (!val) return;
    rows.push({ label, text: val > 0 ? `+${val}` : `${val}`, neg: val < 0 });
  };

  pushSignedPct('全武器伤害', eff.damagePct);
  pushSignedPct('攻击速度', eff.attackSpeedPct);
  pushSignedNum('最大生命', eff.maxHp);
  pushSignedPct('移动速度', eff.moveSpeedPct);
  pushSignedPct('暴击率', eff.critPct);
  pushSignedNum('暴击回血', eff.lifesteal);
  pushSignedNum('护甲减伤', eff.armor);
  pushSignedPct('闪避率', eff.dodgePct);
  if (eff.skillCdPct) {
    const pct = Math.round(eff.skillCdPct * 100);
    rows.push({ label: '技能冷却', text: pct > 0 ? `-${pct}%` : `+${Math.abs(pct)}%`, neg: pct < 0 });
  }
  pushSignedPct('拾取范围', eff.pickupRangePct);
  pushSignedPct('金币掉落', eff.goldBonusPct);
  pushSignedNum('弹道穿透', eff.bonusPierce);
  pushSignedNum('过波赏金', eff.waveBonusGold);

  const statRowsHtml = rows
    .map(
      (r) => `
      <div class="delta-row">
        <span>${r.label}</span>
        <span class="${r.neg ? 'delta-neg' : 'delta-pos'}">${r.text}</span>
      </div>
    `,
    )
    .join('');

  const passiveHtml = item.passiveSummary
    ? `<div class="delta-passive-pill">✦ ${item.passiveSummary}</div>`
    : '';

  return `${statRowsHtml}${passiveHtml}`;
}

/** 渲染 DOM 中所有武器缩略图 Canvas */
function paintWeaponThumbs(root: ParentNode): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  root.querySelectorAll<HTMLCanvasElement>('[data-weapon-thumb]').forEach((el) => {
    const defId = el.dataset.weaponThumb!;
    const tier = (Number(el.dataset.weaponTier ?? '1') || 1) as WeaponTier;
    const w = Number(el.dataset.w ?? '120');
    const h = Number(el.dataset.h ?? '76');
    el.width = w * dpr;
    el.height = h * dpr;
    if (el.classList.length === 0 && !el.style.width) {
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
    }
    const ctx = el.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderWeaponThumb(ctx, w, h, defId, tier);
    }
  });
}

/** 渲染妖灵图鉴卡片中的高清实体图标/未解锁剪影 Canvas */
function paintEnemyThumbs(root: ParentNode): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const t = performance.now() / 1000;
  root.querySelectorAll<HTMLCanvasElement>('[data-enemy-thumb]').forEach((el) => {
    const kind = el.dataset.enemyThumb as EnemyKind;
    const seen = el.dataset.enemySeen === '1';
    const w = Number(el.dataset.w ?? '76');
    const h = Number(el.dataset.h ?? '56');
    el.width = w * dpr;
    el.height = h * dpr;
    if (el.classList.length === 0 && !el.style.width) {
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
    }
    const ctx = el.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderer.renderEnemyPortrait(ctx, w, h, kind, t, { silhouette: !seen, detailStage: false });
    }
  });
}

// ===== 战斗 HUD 渲染（V1.17 全字段脏值缓存，消除高刷下每帧无意义 DOM 与 CSS 变量重算） =====
const hudCache = {
  showHud: false,
  hpStr: '',
  shieldText: '',
  hpWidth: '',
  hpPulseState: '',
  goldStr: '',
  killsStr: '',
  showCombo: false,
  comboCountStr: '',
  comboBonusStr: '',
  waveTitleStr: '',
  waveTimerStr: '',
  waveTimerColor: '',
  showBoss: false,
  bossBarIsElite: false,
  bossBarIsDuo: false,
  bossBarIsSurvivor: false,
  bossSlot1Cast: false,
  bossSlot2Cast: false,
  arenaBannerId: 0,
  arenaBannerVisible: false,
  bossNameStr: '',
  bossHpStr: '',
  bossWidth: '',
  bossNameStr2: '',
  bossHpStr2: '',
  bossWidth2: '',
  showSwarm: false,
  swarmTextStr: '',
  skillGlow: '',
  skillGlow2: '',
  hotkeyHidden: false,
  dashReady: false,
  dashActiveUlt: false,
  dashTitleStr: '',
  cdHidden: true,
  cdStr: '',
  dashArraySet: false,
  dashOffsetStr: '',
  statusStripHtml: '',
};

function syncHud(): void {
  const showHud = engine.phase === 'combat';
  if (hudCache.showHud !== showHud) {
    hudCache.showHud = showHud;
    hudLayer.classList.toggle('hidden', !showHud);
  }
  if (!showHud) return;

  const hpStr = `${Math.ceil(engine.playerHp)}/${engine.stats.maxHp}`;
  if (hudCache.hpStr !== hpStr) {
    hudCache.hpStr = hpStr;
    hpText.textContent = hpStr;
  }
  const shieldCharges = Math.max(0, Math.floor(engine.playerShieldCharges));
  const shieldMax = engine.stats.phaseShieldMax + Math.min(2, engine.getItemStackCount('guardian_aegis'));
  const shieldText =
    shieldCharges <= 0
      ? ''
      : shieldMax > 0
        ? `${shieldCharges}/${shieldMax}`
        : `×${shieldCharges}`;
  if (hudCache.shieldText !== shieldText) {
    hudCache.shieldText = shieldText;
    shieldBadgeEl.classList.toggle('hidden', shieldText === '');
    if (shieldText) {
      shieldCountEl.textContent = shieldText;
    }
  }
function getArenaPropSvg(kind: 'heal' | 'overdrive' | 'magnet' | 'altar', size = 15): string {
  if (kind === 'heal') {
    return `<svg class="arena-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" rx="5" fill="#10b981" stroke="#0f172a" stroke-width="2"/><path d="M12 7v10M7 12h10" stroke="#ffffff" stroke-width="3" stroke-linecap="square"/></svg>`;
  }
  if (kind === 'overdrive') {
    return `<svg class="arena-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="#f59e0b" stroke="#0f172a" stroke-width="2"/><polygon points="13.5,5.5 7,13 11.5,13 10,18.5 17,11 12.5,11" fill="#ffffff" stroke="#7c2d12" stroke-width="1"/></svg>`;
  }
  if (kind === 'magnet') {
    return `<svg class="arena-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9.5" fill="#0284c7" stroke="#0f172a" stroke-width="2"/><path d="M8 14v-3a4 4 0 0 1 4-4" stroke="#f43f5e" stroke-width="3.2" stroke-linecap="butt"/><path d="M16 14v-3a4 4 0 0 0-4-4" stroke="#38bdf8" stroke-width="3.2" stroke-linecap="butt"/><rect x="6.4" y="13.8" width="3.2" height="2.8" fill="#ffffff"/><rect x="14.4" y="13.8" width="3.2" height="2.8" fill="#ffffff"/></svg>`;
  }
  return `<svg class="arena-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"><polygon points="12,2.5 19,12 12,21.5 5,12" fill="#7e22ce" stroke="#0f172a" stroke-width="2"/><polygon points="12,7 15.5,12 12,17 8.5,12" fill="#f43f5e"/><circle cx="12" cy="12" r="2" fill="#fef08a"/></svg>`;
}

  const hpWidth = `${Math.max(0, (engine.playerHp / engine.stats.maxHp) * 100).toFixed(1)}%`;
  if (hudCache.hpWidth !== hpWidth) {
    hudCache.hpWidth = hpWidth;
    hpFill.style.width = hpWidth;
  }
  const hpPulseState =
    engine.playerHealFlashTimer > 0 ? 'heal' : engine.playerAltarFlashTimer > 0 ? 'pact' : '';
  if (hudCache.hpPulseState !== hpPulseState) {
    hudCache.hpPulseState = hpPulseState;
    hpFill.classList.toggle('heal-pulse', hpPulseState === 'heal');
    hpFill.classList.toggle('pact-pulse', hpPulseState === 'pact');
  }
  const goldStr = `${engine.gold}`;
  if (hudCache.goldStr !== goldStr) {
    hudCache.goldStr = goldStr;
    goldText.textContent = goldStr;
  }
  const killsStr = `${engine.totalKills}`;
  if (hudCache.killsStr !== killsStr) {
    hudCache.killsStr = killsStr;
    killsText.textContent = killsStr;
  }

  const showCombo = engine.comboCount >= 2;
  if (hudCache.showCombo !== showCombo) {
    hudCache.showCombo = showCombo;
    comboBox.classList.toggle('hidden', !showCombo);
  }
  if (showCombo) {
    const comboCountStr = `${engine.comboCount}`;
    if (hudCache.comboCountStr !== comboCountStr) {
      hudCache.comboCountStr = comboCountStr;
      comboCountEl.textContent = comboCountStr;
    }
    const bonus = Math.round(engine.getComboGoldBonusPct() * 100);
    const comboBonusStr = bonus > 0 ? `金币 +${bonus}%` : '';
    if (hudCache.comboBonusStr !== comboBonusStr) {
      hudCache.comboBonusStr = comboBonusStr;
      comboBonusEl.textContent = comboBonusStr;
    }
  }

  // V1.36 战斗 HUD 持久模式徽章（每日异变 / 星穹危机）+ 实时被动增益状态条
  const statusChips: string[] = [];
  if (engine.dailyChallenge) {
    statusChips.push(
      `<span class="hud-status-chip" style="color:${engine.dailyChallenge.boon.color};">${engine.dailyChallenge.boon.icon}${engine.dailyChallenge.boon.name}</span>`,
    );
    statusChips.push(
      `<span class="hud-status-chip" style="color:${engine.dailyChallenge.risk.color};">${engine.dailyChallenge.risk.icon}${engine.dailyChallenge.risk.name}</span>`,
    );
  } else if (!engine.endlessMode && engine.crisisLevel > 0) {
    const cd = CRISIS_LEVELS[engine.crisisLevel];
    statusChips.push(`<span class="hud-status-chip" style="color:${cd.color};">${cd.badgeText}</span>`);
  }
  if (engine.bunkerActiveTimer > 0) {
    statusChips.push(`<span class="hud-status-chip" style="color:#c084fc;">🛰️阵地架设</span>`);
  }
  if (engine.momentumCharged) {
    statusChips.push(`<span class="hud-status-chip" style="color:#fde047;">⚡动能满能</span>`);
  }
  if (engine.ultEchoTimer > 0) {
    statusChips.push(`<span class="hud-status-chip" style="color:#38bdf8;">🌀回响 ${engine.ultEchoTimer.toFixed(0)}s</span>`);
  }
  if (engine.playerOverdriveTimer > 0) {
    const odPct = Math.max(0, Math.min(100, (engine.playerOverdriveTimer / Math.max(1, engine.playerOverdriveMax)) * 100));
    const endingCls = engine.playerOverdriveTimer < 1.5 ? ' ending' : '';
    statusChips.push(
      `<span class="hud-buff-pill overdrive${endingCls}">${getArenaPropSvg('overdrive', 13)}<span>过载 ×1.50</span><strong>${engine.playerOverdriveTimer.toFixed(1)}s</strong><i class="hud-buff-bar" style="width:${odPct.toFixed(0)}%;"></i></span>`,
    );
  }
  if (engine.playerTempShieldTimer > 0) {
    const shPct = Math.max(0, Math.min(100, (engine.playerTempShieldTimer / 8.0) * 100));
    const endingCls = engine.playerTempShieldTimer < 1.5 ? ' ending' : '';
    statusChips.push(
      `<span class="hud-buff-pill nanoshield${endingCls}">${getArenaPropSvg('heal', 13)}<span>纳米护盾</span><strong>${engine.playerTempShieldTimer.toFixed(1)}s</strong><i class="hud-buff-bar" style="width:${shPct.toFixed(0)}%;"></i></span>`,
    );
  }
  const nextStatusHtml = statusChips.join('');
  if (hudCache.statusStripHtml !== nextStatusHtml) {
    hudCache.statusStripHtml = nextStatusHtml;
    hudStatusStrip.innerHTML = nextStatusHtml;
    hudStatusStrip.classList.toggle('hidden', nextStatusHtml.length === 0);
  }

  // V1.45 场地道具/祭坛顶部非阻塞微横幅（1.55s 自动淡出，确保远程流弹击碎也能一眼看清收益）
  const banner = engine.lastArenaBanner;
  const bannerVisible = Boolean(banner && engine.elapsedSec - banner.createdAt < 1.55);
  if (banner && bannerVisible && hudCache.arenaBannerId !== banner.id) {
    hudCache.arenaBannerId = banner.id;
    arenaBannerEl.style.setProperty('--ab-accent', banner.accent);
    arenaBannerEl.innerHTML = `${getArenaPropSvg(banner.kind, 18)}<div class="ab-copy"><strong class="ab-title">${banner.title}</strong><span class="ab-detail">${banner.detail}</span></div>`;
    arenaBannerEl.classList.remove('pop');
    void arenaBannerEl.offsetWidth;
    arenaBannerEl.classList.add('pop');
  }
  if (hudCache.arenaBannerVisible !== bannerVisible) {
    hudCache.arenaBannerVisible = bannerVisible;
    arenaBannerEl.classList.toggle('hidden', !bannerVisible);
  }

  const spec = engine.getCurrentWaveSpec();
  const totalW = engine.getTotalWavesInChapter();
  const waveTitleStr = engine.endlessMode
    ? `∞ 无尽第 ${spec.wave} 层 · 烈度 Lv.${engine.endlessBossKills + 1}`
    : `${CHAPTERS[engine.chapterId].code} W${String(spec.wave).padStart(2, '0')}/${totalW} · ${spec.title}`;
  if (hudCache.waveTitleStr !== waveTitleStr) {
    hudCache.waveTitleStr = waveTitleStr;
    waveTitle.textContent = waveTitleStr;
  }
  const isEnraged = Boolean(spec.bossKind && engine.bossEnraged);
  const waveTimerStr = isEnraged ? '狂暴' : `${Math.ceil(engine.waveTimeLeft)}`;
  const waveTimerColor = isEnraged ? '#fb7185' : '';
  if (hudCache.waveTimerStr !== waveTimerStr) {
    hudCache.waveTimerStr = waveTimerStr;
    waveTimer.textContent = waveTimerStr;
  }
  if (hudCache.waveTimerColor !== waveTimerColor) {
    hudCache.waveTimerColor = waveTimerColor;
    waveTimer.style.color = waveTimerColor;
  }

  // Boss（单王/双王并排） & 独立精英战将顶部血条（双王持令牌放大招自动金色高亮；无 Boss 时展示战将琥珀血条！）
  const activeBosses = engine.getActiveBosses();
  const boss = activeBosses[0] ?? null;
  const boss2 = activeBosses[1] ?? null;
  const eliteChamp = boss ? null : engine.getActiveEliteChampion();
  const barTarget = boss ?? eliteChamp;
  const showBoss = Boolean(barTarget);
  const barIsElite = Boolean(!boss && eliteChamp);
  const barIsDuo = Boolean(boss && boss2);
  const barIsSurvivor = Boolean(boss && !boss2 && boss.survivorBoosted);
  if (hudCache.showBoss !== showBoss) {
    hudCache.showBoss = showBoss;
    bossBar.classList.toggle('hidden', !showBoss);
  }
  if (hudCache.bossBarIsElite !== barIsElite) {
    hudCache.bossBarIsElite = barIsElite;
    bossBar.classList.toggle('is-elite-bar', barIsElite);
  }
  if (hudCache.bossBarIsDuo !== barIsDuo) {
    hudCache.bossBarIsDuo = barIsDuo;
    bossBar.classList.toggle('is-duo-bar', barIsDuo);
    bossSlot2El.classList.toggle('hidden', !barIsDuo);
  }
  if (hudCache.bossBarIsSurvivor !== barIsSurvivor) {
    hudCache.bossBarIsSurvivor = barIsSurvivor;
    bossBar.classList.toggle('is-survivor-bar', barIsSurvivor);
  }

  const formatBossBarLabel = (b: typeof boss, compact: boolean): string => {
    if (!b) return '';
    const isCastingUlt = engine.bossUltTokenOwnerId === b.id && (b.bossUltTimer ?? 0) > 0;
    const ltActive = !compact && engine.hasActiveBossLieutenant();
    const breakActive = Boolean(b.bossBreakTimer && b.bossBreakTimer > 0);
    const phaseTag = isCastingUlt
      ? ' · ⚡奥义'
      : b.survivorBoosted
        ? ' · 🔥残存暴走'
        : b.kind === 'boss_catgod' && engine.hasActiveBossPylon()
          ? compact
            ? ' · 🛡护盾塔'
            : ' · 🛡护盾塔(40%减伤)'
          : b.kind === 'boss_twins' && b.twinShieldSide === 'sun'
            ? ' · 🛡曦和启盾(转打望舒)'
            : b.kind === 'boss_twins' && b.twinShieldSide === 'moon'
              ? ' · 🛡望舒启盾(集火曦和)'
              : b.kind === 'boss_xuanwu' && (b.overheatTimer ?? 0) > 0
                ? compact
                  ? ' · 🔥开壳破核'
                  : ' · 🔥散热开壳(+45%破核)'
                : ltActive
                  ? ' · ⚔护卫副官在场(击破破防)'
                  : breakActive
                    ? compact
                      ? ' · ⚡破防'
                      : ' · ⚡破防易伤(+22%)'
                    : b.isMidBoss
                      ? b.bossPhase === 2
                        ? ' · ⚔中段 P2'
                        : ' · ⚔中段首领'
                      : b.bossPhase === 3
                        ? compact
                          ? ' · P3'
                          : ' · ★P3 终焉狂暴'
                        : b.bossPhase === 2
                          ? compact
                            ? ' · P2'
                            : ' · ★P2 阶段觉醒'
                          : ' · P1';
    return `${ENEMIES[b.kind].name}${phaseTag}`;
  };

  if (boss) {
    if (engine.phase === 'combat' && !engine.paused) {
      const activeTheme = engine.endlessMode ? 'endless' : engine.chapterId;
      sound.setActiveBossKind(boss.kind);
      const maxPhase = Math.max(boss.bossPhase ?? 1, boss2?.bossPhase ?? 1) as 1 | 2 | 3;
      sound.setMusicState(activeTheme, 'boss', maxPhase);
    }
    const bossNameStr = formatBossBarLabel(boss, barIsDuo);
    if (hudCache.bossNameStr !== bossNameStr) {
      hudCache.bossNameStr = bossNameStr;
      bossNameEl.textContent = bossNameStr;
    }
    const bossHpStr = `${Math.max(0, Math.ceil(boss.hp))}/${boss.maxHp}`;
    if (hudCache.bossHpStr !== bossHpStr) {
      hudCache.bossHpStr = bossHpStr;
      bossHpEl.textContent = bossHpStr;
    }
    const bossWidth = `${Math.max(0, (boss.hp / boss.maxHp) * 100).toFixed(1)}%`;
    if (hudCache.bossWidth !== bossWidth) {
      hudCache.bossWidth = bossWidth;
      bossFillEl.style.width = bossWidth;
    }
    const slot1Cast = barIsDuo && engine.bossUltTokenOwnerId === boss.id && (boss.bossUltTimer ?? 0) > 0;
    if (hudCache.bossSlot1Cast !== slot1Cast) {
      hudCache.bossSlot1Cast = slot1Cast;
      bossSlot1El.classList.toggle('is-casting-ult', slot1Cast);
    }

    if (boss2) {
      const bossNameStr2 = formatBossBarLabel(boss2, true);
      if (hudCache.bossNameStr2 !== bossNameStr2) {
        hudCache.bossNameStr2 = bossNameStr2;
        bossNameEl2.textContent = bossNameStr2;
      }
      const bossHpStr2 = `${Math.max(0, Math.ceil(boss2.hp))}/${boss2.maxHp}`;
      if (hudCache.bossHpStr2 !== bossHpStr2) {
        hudCache.bossHpStr2 = bossHpStr2;
        bossHpEl2.textContent = bossHpStr2;
      }
      const bossWidth2 = `${Math.max(0, (boss2.hp / boss2.maxHp) * 100).toFixed(1)}%`;
      if (hudCache.bossWidth2 !== bossWidth2) {
        hudCache.bossWidth2 = bossWidth2;
        bossFillEl2.style.width = bossWidth2;
      }
      const slot2Cast = engine.bossUltTokenOwnerId === boss2.id && (boss2.bossUltTimer ?? 0) > 0;
      if (hudCache.bossSlot2Cast !== slot2Cast) {
        hudCache.bossSlot2Cast = slot2Cast;
        bossSlot2El.classList.toggle('is-casting-ult', slot2Cast);
      }
    }
  } else if (eliteChamp) {
    if (hudCache.bossSlot1Cast) {
      hudCache.bossSlot1Cast = false;
      bossSlot1El.classList.remove('is-casting-ult');
    }
    const em = eliteChamp.eliteAffix ? ELITE_AFFIX_META[eliteChamp.eliteAffix] : null;
    const eliteNameStr = em
      ? `⚡ 战将 · ${em.championName} [${em.label}]`
      : `⚡ 金冠战将 · ${ENEMIES[eliteChamp.kind].name}`;
    if (hudCache.bossNameStr !== eliteNameStr) {
      hudCache.bossNameStr = eliteNameStr;
      bossNameEl.textContent = eliteNameStr;
    }
    const eliteHpStr = `${Math.max(0, Math.ceil(eliteChamp.hp))}/${eliteChamp.maxHp}`;
    if (hudCache.bossHpStr !== eliteHpStr) {
      hudCache.bossHpStr = eliteHpStr;
      bossHpEl.textContent = eliteHpStr;
    }
    const eliteWidth = `${Math.max(0, (eliteChamp.hp / eliteChamp.maxHp) * 100).toFixed(1)}%`;
    if (hudCache.bossWidth !== eliteWidth) {
      hudCache.bossWidth = eliteWidth;
      bossFillEl.style.width = eliteWidth;
    }
  }

  // 怪潮来袭预警横幅（狂潮波开局与常规终段怪潮自动区分文案）
  const showSwarm = engine.swarmRushBannerTimer > 0;
  if (hudCache.showSwarm !== showSwarm) {
    hudCache.showSwarm = showSwarm;
    swarmBannerEl.classList.toggle('hidden', !showSwarm);
  }
  if (showSwarm) {
    const swarmTextStr = spec.isHorde
      ? '⚡ 妖灵狂潮 · 海量低血怪海来袭！'
      : '⚡ 怪潮来袭 · 注意走位清屏！';
    if (hudCache.swarmTextStr !== swarmTextStr) {
      hudCache.swarmTextStr = swarmTextStr;
      swarmBannerEl.textContent = swarmTextStr;
    }
  }

  const hero = engine.getActiveHero();
  const skin = engine.getActiveSkin();
  if (dashSkillIcon.dataset.skillKind !== hero.skill.kind) {
    dashSkillIcon.dataset.skillKind = hero.skill.kind;
    dashSkillIcon.innerHTML = getSkillIconSvg(hero.skill.kind, 28);
  }
  if (hudCache.skillGlow !== skin.palette.skillPrimary) {
    hudCache.skillGlow = skin.palette.skillPrimary;
    dashBtn.style.setProperty('--skill-glow', skin.palette.skillPrimary);
  }
  if (hudCache.skillGlow2 !== skin.palette.skillSecondary) {
    hudCache.skillGlow2 = skin.palette.skillSecondary;
    dashBtn.style.setProperty('--skill-glow-2', skin.palette.skillSecondary);
  }
  if (hudCache.hotkeyHidden !== isTouchMode) {
    hudCache.hotkeyHidden = isTouchMode;
    dashHotkeyBadge.classList.toggle('hidden', isTouchMode);
  }

  const activeUlt = engine.getActiveUltRemaining();
  const ready = !activeUlt && engine.dashCooldown <= 0;
  const activeUltFlag = Boolean(activeUlt);
  if (hudCache.dashReady !== ready) {
    hudCache.dashReady = ready;
    dashBtn.classList.toggle('ready', ready);
  }
  if (hudCache.dashActiveUlt !== activeUltFlag) {
    hudCache.dashActiveUlt = activeUltFlag;
    dashBtn.classList.toggle('active-ult', activeUltFlag);
  }
  const dashTitleStr = activeUlt ? '生效中' : hero.skill.name;
  if (hudCache.dashTitleStr !== dashTitleStr) {
    hudCache.dashTitleStr = dashTitleStr;
    dashSkillTitle.textContent = dashTitleStr;
  }
  // 持续大招生效期间仅保留外圈金色进度环倒计时，隐藏按钮中间数字，彻底避免与冷却 CD 混淆
  const hideCdNum = ready || activeUltFlag;
  if (hudCache.cdHidden !== hideCdNum) {
    hudCache.cdHidden = hideCdNum;
    dashCdNum.classList.toggle('hidden', hideCdNum);
  }
  if (!hideCdNum) {
    const cdStr = engine.dashCooldown.toFixed(1);
    if (hudCache.cdStr !== cdStr) {
      hudCache.cdStr = cdStr;
      dashCdNum.textContent = cdStr;
    }
  }
  const maxCd = engine.getEffectiveSkillCooldown();
  const ratio = activeUlt
    ? Math.max(0, Math.min(1, activeUlt.life / Math.max(0.1, activeUlt.maxLife)))
    : ready
      ? 1
      : Math.max(0, Math.min(1, 1 - engine.dashCooldown / Math.max(0.1, maxCd)));
  if (!hudCache.dashArraySet) {
    hudCache.dashArraySet = true;
    dashCdRing.style.strokeDasharray = `${SKILL_RING_CIRCUMFERENCE}`;
  }
  const dashOffsetStr = `${(SKILL_RING_CIRCUMFERENCE * (1 - ratio)).toFixed(1)}`;
  if (hudCache.dashOffsetStr !== dashOffsetStr) {
    hudCache.dashOffsetStr = dashOffsetStr;
    dashCdRing.style.strokeDashoffset = dashOffsetStr;
  }
}

function renderWeaponsDock(): void {
  const isCompactViewport = window.innerWidth <= 960 || window.innerHeight <= 560;
  // 手机战斗时只显示真正已激活的羁绊，不堆砌未激活的 1/2 灰条遮挡战场视野
  const visibleSyns = engine
    .getSynergyStates()
    .filter((s) => (isCompactViewport ? s.activeLevel > 0 : s.count > 0));
  hudSynergies.innerHTML = visibleSyns
    .map(
      (s) => `
      <span class="syn-badge ${s.activeLevel > 0 ? 'active' : ''}" style="border-color:${s.activeLevel > 0 ? s.def.color : 'rgba(148,163,184,0.28)'};color:${s.activeLevel > 0 ? s.def.color : '#94a3b8'}">
        ${getSynergyIconSvg(s.def.tag, 12)} ${s.def.name} ${s.count}${s.activeLevel > 0 ? ` · ${s.activeLevel}阶` : '/2'}
      </span>
    `,
    )
    .join('');

  const slotsHtml: string[] = [];
  for (let i = 0; i < MAX_WEAPONS; i++) {
    const w = engine.weapons[i];
    if (!w) {
      slotsHtml.push(`<div class="w-slot w-slot-empty"></div>`);
      continue;
    }
    const tm = TIER_META[w.tier];
    const isOc = w.overclockLevel > 0;
    const tierBadge = isOc ? `✦+${w.overclockLevel}` : `T${w.tier}`;
    slotsHtml.push(`
      <div class="w-slot ${isOc ? 'is-overclock' : ''}" ${isOc ? '' : `style="border-color:${tm.color}"`}>
        <canvas class="w-slot-canvas" data-weapon-thumb="${w.defId}" data-weapon-tier="${w.tier}" data-w="46" data-h="36"></canvas>
        <span class="w-slot-tier-dot ${isOc ? 'is-overclock' : ''}" ${isOc ? '' : `style="color:${tm.color}"`}>${tierBadge}</span>
      </div>
    `);
  }
  weaponsBar.innerHTML = slotsHtml.join('');
  paintWeaponThumbs(weaponsBar);
}

// ===== 60fps 角色与妖灵实时动画头像绑定 =====
function bindPortraitCanvases(): void {
  portraitTargets = [];
  enemyPortraitTargets = [];
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  overlayRoot.querySelectorAll<HTMLCanvasElement>('[data-portrait-hero]').forEach((el) => {
    const heroId = el.dataset.portraitHero as HeroId;
    const skinId = el.dataset.portraitSkin ?? HEROES[heroId].defaultSkinId;
    const scale = Number(el.dataset.portraitScale ?? '1.2');
    const logicalW = Number(el.dataset.w ?? '140');
    const logicalH = Number(el.dataset.h ?? '86');
    el.width = logicalW * dpr;
    el.height = logicalH * dpr;
    const ctx = el.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      portraitTargets.push({ canvas: el, ctx, heroId, skinId, scale });
    }
  });
  overlayRoot.querySelectorAll<HTMLCanvasElement>('[data-portrait-enemy]').forEach((el) => {
    const kind = el.dataset.portraitEnemy as EnemyKind;
    const silhouette = el.dataset.enemySeen !== '1';
    const detailStage = el.dataset.detailStage === '1';
    const logicalW = Number(el.dataset.w ?? '220');
    const logicalH = Number(el.dataset.h ?? '148');
    el.width = logicalW * dpr;
    el.height = logicalH * dpr;
    const ctx = el.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      enemyPortraitTargets.push({ canvas: el, ctx, kind, silhouette, detailStage });
    }
  });
}

function renderPortraits(t: number): void {
  if (portraitTargets.length === 0 && enemyPortraitTargets.length === 0) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  for (const item of portraitTargets) {
    renderHeroPortrait(
      item.ctx,
      item.canvas.width / dpr,
      item.canvas.height / dpr,
      item.heroId,
      item.skinId,
      t,
      item.scale,
    );
  }
  for (const item of enemyPortraitTargets) {
    renderer.renderEnemyPortrait(
      item.ctx,
      item.canvas.width / dpr,
      item.canvas.height / dpr,
      item.kind,
      t,
      { silhouette: item.silhouette, detailStage: item.detailStage },
    );
  }
}

// ===== 全局覆盖层滚动位置保护（防止同页面/同弹窗重绘时列表跳回顶部或最左侧） =====
interface ScrollPos {
  top: number;
  left: number;
}

const PAGE_SCROLL_SELECTORS = [
  '.screen-shell',
  '.lobby-body',
  '.jukebox-grid',
  '.codex-grid',
  '.talent-grid',
  '.quest-list',
  '.roster-grid',
  '.chapter-strip',
  '.armory-layout',
  '.armory-cards',
  '.side-stats',
  '.dps-list',
  '.result-body',
] as const;

const MODAL_SCROLL_SELECTORS = [
  '.modal-card',
  '.loadout-grid',
  '.mob-drawer-sheet',
  '.mob-stats-sheet',
  '.result-detail-scroll',
  '.legal-body',
] as const;

let lastOverlayPageKey = '';
let lastOverlayModalKey = '';

function captureScrollPositions(selectors: readonly string[]): Map<string, ScrollPos> {
  const map = new Map<string, ScrollPos>();
  for (const sel of selectors) {
    overlayRoot.querySelectorAll<HTMLElement>(sel).forEach((el, idx) => {
      if (el.scrollTop > 0 || el.scrollLeft > 0) {
        map.set(`${sel}#${idx}`, { top: el.scrollTop, left: el.scrollLeft });
      }
    });
  }
  return map;
}

function restoreScrollPositions(selectors: readonly string[], saved: Map<string, ScrollPos>): void {
  if (saved.size === 0) return;
  for (const sel of selectors) {
    overlayRoot.querySelectorAll<HTMLElement>(sel).forEach((el, idx) => {
      const pos = saved.get(`${sel}#${idx}`);
      if (!pos) return;
      el.scrollTop = pos.top;
      el.scrollLeft = pos.left;
    });
  }
}

function beginOverlayRender(pageKey: string, modalKey = ''): () => void {
  const pageSaved = pageKey === lastOverlayPageKey ? captureScrollPositions(PAGE_SCROLL_SELECTORS) : new Map<string, ScrollPos>();
  const modalSaved =
    modalKey !== '' && modalKey === lastOverlayModalKey
      ? captureScrollPositions(MODAL_SCROLL_SELECTORS)
      : new Map<string, ScrollPos>();
  lastOverlayPageKey = pageKey;
  lastOverlayModalKey = modalKey;
  return () => {
    restoreScrollPositions(PAGE_SCROLL_SELECTORS, pageSaved);
    restoreScrollPositions(MODAL_SCROLL_SELECTORS, modalSaved);
  };
}

function resetOverlayScrollKeys(): void {
  lastOverlayPageKey = '';
  lastOverlayModalKey = '';
}

/** 共享「属性刃相共鸣 & 武器羁绊」速查弹窗（大厅图鉴与局内星穹军械库均可一键打开，局内自动实时点亮已激活构筑） */
function buildResonanceGuideModalHtml(): string {
  if (!resonanceGuideOpen) return '';
  const inRun = engine.phase === 'shop' || engine.phase === 'combat';
  const equippedWeaponIds = new Set(inRun ? engine.weapons.map((w) => w.defId) : []);
  const elemCounts: Record<ElementType, number> = { fire: 0, ice: 0, thunder: 0 };
  if (inRun) {
    for (const w of engine.weapons) {
      const el = WEAPONS[w.defId]?.element;
      if (el) elemCounts[el] += 1;
    }
  }
  const synCounts = new Map<WeaponTag, { count: number; activeLevel: number }>();
  if (inRun) {
    for (const s of engine.getSynergyStates()) {
      synCounts.set(s.def.tag, { count: s.count, activeLevel: s.activeLevel });
    }
  }

  const readyResCount = inRun
    ? RESONANCE_RECIPES.filter((r) => elemCounts[r.elements[0]] > 0 && elemCounts[r.elements[1]] > 0).length
    : 0;
  const activeSynCount = inRun
    ? Array.from(synCounts.values()).filter((s) => s.activeLevel > 0).length
    : 0;

  const liveElemStripHtml = inRun
    ? `
      <div class="res-live-strip">
        <span class="res-live-label">当前已装配属性</span>
        <div class="res-live-pills">
          ${(['fire', 'ice', 'thunder'] as ElementType[])
            .map((el) => {
              const meta = ELEMENT_META[el];
              const cnt = elemCounts[el];
              return `<span class="res-live-elem ${cnt > 0 ? 'owned' : ''}" style="--el-col:${meta.color};--el-bg:${meta.bg}">${meta.short}·${meta.label} <strong>×${cnt}</strong></span>`;
            })
            .join('')}
        </div>
      </div>
    `
    : '';

  const recipesHtml = RESONANCE_RECIPES.map((r) => {
    const e1 = ELEMENT_META[r.elements[0]];
    const e2 = ELEMENT_META[r.elements[1]];
    const has1 = elemCounts[r.elements[0]] > 0;
    const has2 = elemCounts[r.elements[1]] > 0;
    const isReady = inRun && has1 && has2;
    const statusBadge = !inRun
      ? ''
      : isReady
        ? `<span class="res-status-pill ready">✓ 已可触发</span>`
        : has1 || has2
          ? `<span class="res-status-pill partial">差 ${has1 ? `${e2.short}·${e2.label}` : `${e1.short}·${e1.label}`}</span>`
          : `<span class="res-status-pill idle">未配齐</span>`;
    const relatedWeapons = WEAPON_LIST.filter(
      (w) => w.element === r.elements[0] || w.element === r.elements[1],
    );
    const weaponChipsHtml = relatedWeapons
      .map((w) => {
        const wEl = w.element ? ELEMENT_META[w.element] : null;
        const owned = equippedWeaponIds.has(w.id);
        return `<span class="res-weapon-chip ${owned ? 'owned' : ''}" style="--w-col:${wEl?.color ?? w.color}">${owned ? '✓ ' : ''}${w.name}</span>`;
      })
      .join('');
    return `
      <div class="resonance-recipe-card ${isReady ? 'is-ready' : ''}" style="--res-col:${r.color}">
        <div class="resonance-recipe-head">
          <div class="resonance-formula">
            <span class="elem-chip ${has1 ? 'owned' : ''}" style="color:${e1.color};background:${e1.bg};border-color:${e1.color}${has1 ? 'cc' : '55'}">${e1.short}·${e1.label}</span>
            <span class="formula-op">+</span>
            <span class="elem-chip ${has2 ? 'owned' : ''}" style="color:${e2.color};background:${e2.bg};border-color:${e2.color}${has2 ? 'cc' : '55'}">${e2.short}·${e2.label}</span>
          </div>
          ${statusBadge}
        </div>
        <div class="resonance-result-row">
          <strong class="resonance-result-badge" style="color:${r.color}">${r.badge}</strong>
        </div>
        <div class="resonance-summary">${r.summary}</div>
        <div class="resonance-detail">${r.detail}</div>
        <div class="resonance-tip">💡 ${r.tip}</div>
        <div class="res-weapons-wrap">
          <span class="res-weapons-label">适配武器</span>
          <div class="res-weapons-list">${weaponChipsHtml}</div>
        </div>
      </div>
    `;
  }).join('');

  const synCardsHtml = SYNERGY_LIST.map((s) => {
    const live = synCounts.get(s.tag);
    const count = live?.count ?? 0;
    const activeLv = live?.activeLevel ?? 0;
    const synWeapons = WEAPON_LIST.filter((w) => w.tags.includes(s.tag));
    const synHeaderBadge = inRun
      ? `<span class="res-syn-count ${activeLv > 0 ? 'active' : ''}" style="--syn-col:${s.color}">${count}/6${activeLv > 0 ? ' · 已激活' : ''}</span>`
      : `<span class="res-syn-count" style="--syn-col:${s.color}">2 / 4 / 6 件</span>`;
    const tierRowsHtml = s.tiers
      .map((t) => {
        const tierOn = inRun && count >= t.threshold;
        return `
          <div class="res-tier-row ${tierOn ? 'active' : ''}" style="--syn-col:${s.color}">
            <span class="res-tier-badge">${tierOn ? '✓ ' : ''}${t.threshold}件</span>
            <span class="res-tier-desc">${t.summary}</span>
          </div>
        `;
      })
      .join('');
    const synWeaponChips = synWeapons
      .map((w) => {
        const owned = equippedWeaponIds.has(w.id);
        return `<span class="res-weapon-chip ${owned ? 'owned' : ''}" style="--w-col:${s.color}">${owned ? '✓ ' : ''}${w.name}</span>`;
      })
      .join('');
    return `
      <div class="res-syn-card ${activeLv > 0 ? 'is-active' : ''}" style="--syn-col:${s.color}">
        <div class="res-syn-card-head">
          <span class="resonance-syn-name" style="color:${s.color}">${getSynergyIconSvg(s.tag, 15)} ${s.name}</span>
          ${synHeaderBadge}
        </div>
        <div class="res-tier-list">${tierRowsHtml}</div>
        <div class="res-weapons-list res-syn-weapons">${synWeaponChips}</div>
      </div>
    `;
  }).join('');

  return `
    <div class="modal-backdrop" id="resonance-guide-backdrop" style="z-index:54;">
      <div class="modal-card resonance-guide-modal">
        <div class="modal-header resonance-guide-header">
          <div class="resonance-guide-title-col">
            <div class="brand-title" style="font-size:19px;">⚡ 刃相共鸣与羁绊速查</div>
            <div class="resonance-guide-sub">${
              resonanceGuideTab === 'elements'
                ? '不同属性武器交替命中目标即可触发共鸣（单怪冷却 0.55 秒）'
                : '装配同标签武器凑齐 2 / 4 / 6 件解锁阶梯质变效果'
            }</div>
          </div>
          <button id="btn-close-resonance-guide" class="btn btn-ghost" style="padding:5px 12px;font-size:12px;flex-shrink:0;" type="button">关闭</button>
        </div>
        <div class="settings-tabs resonance-guide-tabs" role="tablist" aria-label="速查分类">
          <button class="settings-tab-btn ${resonanceGuideTab === 'elements' ? 'active' : ''}" type="button" role="tab" aria-selected="${resonanceGuideTab === 'elements'}" data-resonance-tab="elements">
            ⚡ 元素共鸣 (${inRun ? `${readyResCount}/3 就绪` : '3'})
          </button>
          <button class="settings-tab-btn ${resonanceGuideTab === 'synergies' ? 'active' : ''}" type="button" role="tab" aria-selected="${resonanceGuideTab === 'synergies'}" data-resonance-tab="synergies">
            ⚔️ 武器羁绊 (${inRun ? `${activeSynCount}/5 激活` : '5'})
          </button>
        </div>
        ${resonanceGuideTab === 'elements' ? liveElemStripHtml : ''}
        <div class="resonance-guide-body">
          ${
            resonanceGuideTab === 'elements'
              ? `<div class="resonance-recipe-grid">${recipesHtml}</div>`
              : `<div class="resonance-syn-grid">${synCardsHtml}</div>`
          }
        </div>
      </div>
    </div>
  `;
}

function bindResonanceGuideClose(rerender: () => void): void {
  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-resonance-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      resonanceGuideTab = btn.dataset.resonanceTab === 'synergies' ? 'synergies' : 'elements';
      rerender();
    });
  });
  document.getElementById('btn-close-resonance-guide')?.addEventListener('click', () => {
    sound.playUiClick();
    resonanceGuideOpen = false;
    rerender();
  });
  document.getElementById('resonance-guide-backdrop')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) {
      sound.playUiClick();
      resonanceGuideOpen = false;
      rerender();
    }
  });
}

// ===== 1. 全舞台英雄展示大厅 =====
function renderLobbyOverlay(): void {
  const lobbyPageKey =
    lobbyTab === 'codex'
      ? `lobby:codex:${codexSubTab}:${codexSubTab === 'weapons' ? codexWeaponFilter : codexSubTab === 'enemies' ? codexEnemyFilter : codexSubTab === 'blessings' ? codexBlessingFilter : codexMusicFilter}`
      : lobbyTab === 'quests'
        ? `lobby:quests:${questSubTab}`
        : `lobby:${lobbyTab}`;
  const lobbyModalKey = legalModal
    ? `legal:${legalModal}`
    : checkInModalOpen
      ? 'checkin'
      : skinUnlockModalId
        ? `skin-unlock:${skinUnlockModalId}`
        : resonanceGuideOpen
      ? `resonance-guide:${resonanceGuideTab}`
      : settingsOpen
        ? `settings:${settingsTab}`
        : loadoutPickerSlot !== null
          ? `loadout:${loadoutPickerSlot}`
          : inspectedEnemyKind !== null
            ? `enemy-detail:${inspectedEnemyKind}`
            : inspectedWeaponId !== null
              ? `weapon-detail:${inspectedWeaponId}`
              : mobileDrawer
                ? `drawer:${mobileDrawer}`
                : '';
  const restoreScroll = beginOverlayRender(lobbyPageKey, lobbyModalKey);

  const snap = progressStore.getSnapshot();
  const activeHero = HEROES[inspectedHeroId];
  const heroUnlocked = progressStore.isHeroUnlocked(inspectedHeroId);
  const heroInfo = progressStore.getHeroUnlockInfo(inspectedHeroId);
  const skins = getSkinsForHero(inspectedHeroId);
  if (!skins.some((s) => s.id === inspectedSkinId)) {
    inspectedSkinId = progressStore.getSelectedSkinId(inspectedHeroId);
  }
  const activeSkin = SKIN_BY_ID[inspectedSkinId];
  const skinUnlocked = progressStore.isSkinUnlocked(inspectedSkinId);
  const skinInfo = progressStore.getSkinUnlockInfo(inspectedSkinId);
  const checkInState = progressStore.getDailyCheckInState();
  const unclaimedCount = progressStore.getUnclaimedQuestCount();
  const upgradeableTalentCount = TALENT_LIST.filter((td) => progressStore.canUpgradeTalent(td.id)).length;
  const remainingTrials = progressStore.getRemainingHeroTrials();

  const heroLoadout = progressStore.getHeroLoadout(inspectedHeroId);
  const masteryMap = progressStore.getWeaponMasteryLevelMap();

  engine.chapterId = selectedChapterId;
  engine.setPreviewHero(inspectedHeroId, inspectedSkinId, heroLoadout, masteryMap);
  syncMusicMode();

  const endlessUnlocked = progressStore.isEndlessUnlocked();
  const curChapter = CHAPTERS[selectedChapterId];
  const dailySpec = getDailyChallengeSpec(snap.daily.dateKey);
  const dailyState = progressStore.getDailyChallengeState();
  const dailyHero = HEROES[dailySpec.heroId];
  const dailyChapter = CHAPTERS[dailySpec.chapterId];
  const dailyMidBossName = ENEMIES[dailySpec.midBossKind].name;
  const dailyFinalBossLabel = dailySpec.finalBossKind2
    ? `${dailySpec.duoTitle ?? '双王'}（${ENEMIES[dailySpec.finalBossKind].name} × ${ENEMIES[dailySpec.finalBossKind2].name}）`
    : ENEMIES[dailySpec.finalBossKind].name;
  const dailyBestGrade =
    dailyState.bestScoreToday > 0
      ? getDailyChallengeGrade(dailyState.bestScoreToday, dailyState.clearedToday)
      : null;

  const modeOptions: Array<{ key: ChapterId | 'endless' | 'daily'; unlocked: boolean; lockMsg: string }> = [
    ...CHAPTER_LIST.map((ch) => ({
      key: ch.id as ChapterId | 'endless' | 'daily',
      unlocked: progressStore.isChapterUnlocked(ch.id),
      lockMsg: `${ch.code} ${ch.name}：${ch.unlockLabel}`,
    })),
    {
      key: 'endless',
      unlocked: endlessUnlocked,
      lockMsg: '∞ 无尽突围：任意通关第 1 章后解锁',
    },
    {
      key: 'daily',
      unlocked: true,
      lockMsg: '',
    },
  ];
  const curModeIdx = selectedDailyChallenge
    ? modeOptions.length - 1
    : selectedEndless
      ? modeOptions.length - 2
      : Math.max(0, modeOptions.findIndex((m) => m.key === selectedChapterId));
  const mobStepperAccent = selectedDailyChallenge
    ? '#38bdf8'
    : selectedEndless
      ? '#fbbf24'
      : curChapter.accentColor;
  const mobChapterKey: ChapterId | 'endless' | 'daily' = selectedDailyChallenge
    ? 'daily'
    : selectedEndless
      ? 'endless'
      : curChapter.id;
  const mobModeTabsHtml = `
    <div class="mob-mode-tabs" role="tablist" aria-label="玩法模式切换">
      <button id="btn-mob-mode-story" class="mob-mode-tab ${!selectedEndless && !selectedDailyChallenge ? 'active' : ''}" type="button">主线章节</button>
      <button id="btn-mob-mode-endless" class="mob-mode-tab endless ${selectedEndless && !selectedDailyChallenge ? 'active' : ''} ${endlessUnlocked ? '' : 'locked'}" type="button">${endlessUnlocked ? '∞ 无尽突围' : `${ICONS.lock(10)} 无尽`}</button>
      <button id="btn-mob-mode-daily" class="mob-mode-tab daily ${selectedDailyChallenge ? 'active' : ''}" type="button">⚡ 每日特训${dailyState.clearedToday ? ' ✓' : ''}</button>
    </div>
  `;
  const mobChapterBannerHtml = `
    <div class="mob-chapter-banner" style="--ch-color:${mobStepperAccent}">
      <button id="btn-mob-ch-prev" class="mob-ch-arrow" type="button" aria-label="上一关">‹</button>
      <button id="btn-open-chapter-drawer" class="mob-ch-open-btn" type="button" aria-label="选择章节地图">
        <span class="mob-ch-emblem">${getChapterEmblemSvg(mobChapterKey, 38)}</span>
        <span class="mob-ch-center">
          <span class="mob-ch-top">
            <span class="mob-ch-badge" style="color:${mobStepperAccent};border-color:${mobStepperAccent}66">
              ${selectedDailyChallenge ? (dailyState.clearedToday ? 'DAILY · 已破' : 'DAILY · 免费') : selectedEndless ? 'ENDLESS · ∞' : `${curChapter.code} ${curChapter.difficultyStars}`}
            </span>
            <span class="mob-ch-title">${selectedDailyChallenge ? '每日特训' : selectedEndless ? '无尽突围' : curChapter.name}</span>
          </span>
          <span class="mob-ch-sub">${selectedDailyChallenge ? `${dailyChapter.name} · ${dailyHero.name} · ${dailySpec.boon.name} × ${dailySpec.risk.name}` : selectedEndless ? `最高第 ${snap.bestEndlessWave} 波 · 极限冲榜` : curChapter.subtitle}</span>
        </span>
        <span class="mob-ch-switch-chip">换图 ▾</span>
      </button>
      <button id="btn-mob-ch-next" class="mob-ch-arrow" type="button" aria-label="下一关">›</button>
    </div>
  `;

  const chapterStripHtml = `
    <div class="chapter-strip">
      ${CHAPTER_LIST.map((ch) => {
        const unlocked = progressStore.isChapterUnlocked(ch.id);
        const isActive = !selectedEndless && !selectedDailyChallenge && selectedChapterId === ch.id;
        return `
          <button class="chapter-pill ${isActive ? 'active' : ''}" style="--ch-color:${ch.accentColor}" type="button" data-select-chapter="${ch.id}" ${unlocked ? '' : 'disabled'}>
            <span class="chapter-code" style="color:${unlocked ? ch.accentColor : '#64748b'}">${ch.code} · ${unlocked ? `${ch.waves.length}波 · ${ch.difficultyLabel} ${ch.difficultyStars}` : ch.unlockLabel}</span>
            <span class="chapter-name">${unlocked ? ch.name : `${ICONS.lock(11)} ${ch.name}`}</span>
          </button>
        `;
      }).join('')}
      <button class="chapter-pill ${selectedEndless && !selectedDailyChallenge ? 'active' : ''}" style="--ch-color:#fbbf24" type="button" id="btn-select-endless" ${endlessUnlocked ? '' : 'disabled'}>
        <span class="chapter-code" style="color:${endlessUnlocked ? '#fbbf24' : '#64748b'}">ENDLESS · ${endlessUnlocked ? `纪录 ${snap.bestEndlessWave}波` : '任意通关解锁'}</span>
        <span class="chapter-name">${endlessUnlocked ? '∞ 无尽突围' : `${ICONS.lock(11)} 无尽突围`}</span>
      </button>
      <button class="chapter-pill daily-ch-pill ${selectedDailyChallenge ? 'active' : ''}" style="--ch-color:#38bdf8" type="button" id="btn-chapter-daily">
        <span class="chapter-code" style="color:#67e8f9">DAILY · ${dailyState.clearedToday ? '今日已破' : '免费试玩'}</span>
        <span class="chapter-name">⚡ 每日特训</span>
      </button>
    </div>
  `;

  const maxCrisisUnlocked = progressStore.getMaxCrisisUnlocked();
  if (selectedCrisisLevel > maxCrisisUnlocked) selectedCrisisLevel = maxCrisisUnlocked;
  const activeCrisisDef = CRISIS_LEVELS[selectedCrisisLevel];
  const crisisBarHtml = selectedDailyChallenge
    ? `
      <div class="crisis-selector-bar daily-lobby-bar">
        <div class="crisis-bar-left">
          <span class="daily-run-badge">⚡ 今日异变</span>
          <span class="mutator-chip boon" style="color:${dailySpec.boon.color};border-color:${dailySpec.boon.color}66;" title="${dailySpec.boon.desc}">${dailySpec.boon.icon} ${dailySpec.boon.name}</span>
          <span class="mutator-chip risk" style="color:${dailySpec.risk.color};border-color:${dailySpec.risk.color}66;" title="${dailySpec.risk.desc}">${dailySpec.risk.icon} ${dailySpec.risk.name}</span>
        </div>
        <span class="crisis-bar-desc" style="color:#fde047;">W6 ${dailyMidBossName} → W12 ${dailyFinalBossLabel} · ${dailyBestGrade ? `<b class="daily-grade-pill" style="color:${dailyBestGrade.color};border-color:${dailyBestGrade.color}88;">${dailyBestGrade.grade}</b> ${dailyState.bestScoreToday}分` : '三档共 +420 星尘'}</span>
      </div>
    `
    : !selectedEndless
    ? `
      <div class="crisis-selector-bar">
        <div class="crisis-bar-left">
          <span class="crisis-bar-label">星穹危机</span>
          <div class="crisis-pills">
            ${CRISIS_LEVEL_LIST.map((cd) => {
              const locked = cd.level > maxCrisisUnlocked;
              const active = cd.level === selectedCrisisLevel;
              return `
                <button class="crisis-pill ${active ? 'active' : ''} ${locked ? 'locked' : ''}" type="button" data-select-crisis="${cd.level}" style="--cr-color:${cd.color};" ${locked ? 'disabled' : ''} title="${locked ? `通关危机 Lv.${cd.level - 1} 解锁` : `${cd.name}：${cd.summary}`}">
                  ${locked ? '🔒' : cd.level === 5 ? '👑' : ''}${cd.code}
                </button>
              `;
            }).join('')}
          </div>
        </div>
        <span class="crisis-bar-desc" style="color:${activeCrisisDef.color};">${activeCrisisDef.summary}</span>
      </div>
    `
    : `
      <div class="crisis-selector-bar endless-lobby-bar">
        <div class="crisis-bar-left">
          <span class="endless-rule-badge">∞ 无尽规则</span>
          <span class="mutator-chip boon" style="color:#fbbf24;border-color:rgba(251,191,36,0.5);">⚡ 超限锻造开放</span>
          <span class="mutator-chip boon" style="color:#c084fc;border-color:rgba(192,132,252,0.5);">✦ 首领圣遗物</span>
        </div>
        <span class="crisis-bar-desc" style="color:#fde047;">历史最高第 ${snap.bestEndlessWave} 波 · W31+ 深渊平滑冲榜</span>
      </div>
    `;

  const rarityCls = activeHero.rarity === '稀有' ? 'rare' : activeHero.rarity === '强力' ? 'strong' : '';

  const rosterCardsHtml = HERO_LIST.map((hero) => {
    const unlocked = progressStore.isHeroUnlocked(hero.id);
    const info = progressStore.getHeroUnlockInfo(hero.id);
    const isSelected = hero.id === inspectedHeroId;
    // 选角图标始终保持角色经典原皮，切换皮肤只影响中间展示台与局内模型，避免图标变来变去分不清
    const displaySkin = hero.defaultSkinId;
    const heroMaxCrisis = progressStore.getHeroMaxCrisisCleared(hero.id);
    const heroMedalDef = heroMaxCrisis !== null ? CRISIS_LEVELS[heroMaxCrisis as CrisisLevel] : null;

    return `
      <div class="roster-card ${isSelected ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-select-hero="${hero.id}">
        <div class="roster-thumb-wrap">
          <canvas class="roster-thumb" data-portrait-hero="${hero.id}" data-portrait-skin="${displaySkin}" data-portrait-scale="0.92" data-w="74" data-h="70"></canvas>
          ${!unlocked ? `<span class="roster-lock-dot">${ICONS.lock(10)}</span>` : ''}
          ${heroMedalDef ? `<span class="roster-crisis-medal" style="color:${heroMedalDef.color};border-color:${heroMedalDef.color}77;" title="最高通关：${heroMedalDef.name}">${heroMedalDef.badgeText}</span>` : ''}
        </div>
        <div class="roster-info">
          <div class="roster-head">
            <span class="roster-name">${hero.name}</span>
            <span class="roster-status ${unlocked ? '' : 'locked'}">
              ${unlocked ? `${ICONS.check(11)} 已拥有` : `${ICONS.lock(11)} 未解锁`}
            </span>
          </div>
          <div class="roster-chips">
            <span class="stat-chip" style="color:#fef08a;border-color:rgba(251,191,36,0.35)">${hero.skill.name}</span>
            ${hero.statBadges.slice(0, 1).map((b) => `<span class="stat-chip">${b}</span>`).join('')}
          </div>
          ${
            unlocked
              ? `<div class="roster-tagline">${hero.tagline}</div>`
              : `
                <div class="prog-row" style="font-size:10px;"><span>${info.statusText}</span><span>${Math.round(info.ratio * 100)}%</span></div>
                <div class="prog-track"><div class="prog-fill" style="width:${Math.round(info.ratio * 100)}%"></div></div>
              `
          }
        </div>
      </div>
    `;
  }).join('');

  const skinSwatchesHtml = skins
    .map((skin) => {
      const sUnlocked = progressStore.isSkinUnlocked(skin.id);
      const sInfo = progressStore.getSkinUnlockInfo(skin.id);
      const isSelected = skin.id === inspectedSkinId;
      return `
        <div class="skin-swatch ${isSelected ? 'selected' : ''}" data-select-skin="${skin.id}">
          <canvas class="skin-swatch-canvas" data-portrait-hero="${skin.heroId}" data-portrait-skin="${skin.id}" data-portrait-scale="0.82" data-w="68" data-h="52"></canvas>
          <span class="skin-color-dot" style="background:linear-gradient(135deg,${skin.palette.armor},${skin.palette.skillPrimary})"></span>
          <div class="skin-swatch-text">
            <div class="skin-swatch-name">${skin.name}</div>
            <div class="skin-swatch-state" style="color:${sUnlocked ? '#34d399' : '#fbbf24'}">
              ${sUnlocked ? (isSelected ? '已穿戴' : '切换') : sInfo.statusText}
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  const savedRun = progressStore.loadRunCheckpoint();
  let ctaHtml = '';
  if (selectedDailyChallenge) {
    ctaHtml = `
      <button id="btn-start-daily-lobby" class="btn btn-primary" style="padding:12px 26px;font-size:15px;">
        ${ICONS.play(14)} ${dailyState.clearedToday ? '再战每日特训' : '开启每日特训'}
      </button>
    `;
  } else if (heroUnlocked && skinUnlocked) {
    ctaHtml = `
      <button id="btn-start-run" class="btn btn-primary" style="padding:12px 30px;font-size:15px;">
        ${ICONS.play(14)} ${savedRun ? '开启新突围' : '立即出战'}
      </button>
    `;
  } else if (!heroUnlocked) {
    ctaHtml = `
      <button id="btn-cta-ad-hero" class="btn btn-ad">
        ${ICONS.play(12)} 看广告激活 (${heroInfo.adDone}/${heroInfo.adNeeded})
      </button>
      ${
        remainingTrials > 0
          ? `<button id="btn-hero-trial" class="btn btn-cyan">免费试玩 1 局 (${remainingTrials}/${DAILY_HERO_TRIAL_LIMIT})</button>`
          : ''
      }
    `;
  } else {
    ctaHtml = `
      <button id="btn-open-skin-unlock" class="btn btn-ad" type="button">
        ${ICONS.stardust(13)} 获取皮肤
      </button>
      <button id="btn-start-fallback" class="btn btn-primary" type="button">
        ${ICONS.play(13)} ${savedRun ? '原皮开启新局' : '原皮直接出战'}
      </button>
    `;
  }

  const resumeBannerHtml = savedRun
    ? (() => {
        const cp = savedRun.checkpoint;
        const rHero = HEROES[cp.activeHeroId]?.name ?? '星刃猫侠';
        const rWave = cp.waveIndex + 1;
        const rCh = CHAPTERS[cp.chapterId];
        const rMode = cp.dailyDateKey
          ? `⚡ 每日特训 · ${rCh?.name ?? '主线'} · 第 ${rWave}/12 波`
          : cp.endlessMode
            ? `∞ 无尽第 ${rWave} 层`
            : `${rCh?.name ?? '主线'}${cp.crisisLevel && cp.crisisLevel > 0 ? ` [${CRISIS_LEVELS[cp.crisisLevel].code}]` : ''} · 第 ${rWave}/${rCh?.waves.length ?? 12} 波`;
        const rStage =
          cp.resumePhase === 'shop'
            ? '星穹军械库'
            : cp.resumePhase === 'blessing'
              ? '金色祝福选择'
              : '波次开战前';
        const savedDeltaKills = Math.max(0, cp.totalKills - savedRun.settlement.recordedKills);
        const savedWillSettle = savedDeltaKills > 0 || cp.waveIndex > 0;
        const savedPendingDust = savedWillSettle
          ? Math.max(
              0,
              calculateRunStardust(cp.totalKills, cp.waveIndex + 1, false) -
                savedRun.settlement.recordedStardust,
            )
          : 0;
        return `
          <div class="resume-run-banner">
            <div class="resume-run-meta">
              <span class="resume-run-tag">断点续战</span>
              <span class="resume-run-info"><strong>${rHero}</strong> · ${rMode} · ${rStage}</span>
            </div>
            <div class="resume-run-actions">
              <button id="btn-resume-saved-run" class="btn btn-cyan" type="button" style="padding:6px 12px;font-size:12px;">
                ${ICONS.play(11)} 继续突围
              </button>
              <button id="btn-abandon-saved-run" class="btn ${confirmAbandonRunPending ? 'btn-danger' : 'btn-ghost-danger'}" type="button" style="padding:6px 10px;font-size:11.5px;">
                ${
                  confirmAbandonRunPending
                    ? savedPendingDust > 0
                      ? `确认放弃 (+${savedPendingDust}星尘)`
                      : '确认放弃进度'
                    : '放弃'
                }
              </button>
            </div>
          </div>
        `;
      })()
    : '';

  const renderFlankSlot = (slotIdx: 0 | 1): string => {
    const wid = heroLoadout[slotIdx];
    const def = WEAPONS[wid];
    const m = progressStore.getWeaponMastery(wid);
    const isHeirloom = m.level >= WEAPON_MASTERY_MAX_LEVEL;
    const heroBaseTier = activeHero.starterWeapons[slotIdx]?.tier ?? 1;
    const tier: WeaponTier = Math.max(heroBaseTier, isHeirloom ? 2 : 1) as WeaponTier;
    const isTier2 = tier >= 2;
    const elem = def.element ? ELEMENT_META[def.element] : null;
    const elemColor = elem ? elem.color : def.color;
    return `
      <button class="flank-weapon-slot ${isTier2 ? 'heirloom' : ''}" style="--slot-accent:${elemColor}" type="button" data-open-loadout="${slotIdx}" title="点击更换${slotIdx === 0 ? '左' : '右'}手初始武器或强化熟练度">
        <span class="flank-slot-head">
          <span class="flank-slot-tag">${slotIdx === 0 ? '左武装' : '右武装'}</span>
          ${elem ? `<span class="flank-slot-elem" style="color:${elem.color};background:${elem.bg}">${elem.short}</span>` : ''}
        </span>
        <canvas class="flank-slot-canvas" data-weapon-thumb="${wid}" data-weapon-tier="${tier}" data-w="64" data-h="44"></canvas>
        <span class="flank-slot-name" style="color:${def.color}">${def.name}</span>
        <span class="flank-slot-lv ${isTier2 ? 'max' : ''}">${isHeirloom ? '★ 传家宝 二阶' : heroBaseTier >= 2 ? '★ 专属 二阶' : `熟练 Lv.${m.level}`}</span>
        <span class="flank-slot-swap">更换 ▾</span>
      </button>
    `;
  };

  const talentSummary = progressStore.getTalentLevelSummary();
  const talentInvestedStardust = progressStore.getTotalTalentInvestedStardust();
  if (talentSummary.investedLevels === 0) confirmRespecTalentsPending = false;

  const talentToolbarHtml = `
    <div class="talent-toolbar ${confirmRespecTalentsPending ? 'confirming' : ''}">
      <div class="talent-toolbar-meta">
        <span class="talent-stat-chip">已点等级 <strong>${talentSummary.investedLevels}/${talentSummary.maxLevels}</strong></span>
        <span class="talent-stat-chip">已投入 <strong>${ICONS.stardust(12)} ${talentInvestedStardust}</strong></span>
        <span class="talent-free-badge">100% 免费无损洗点</span>
      </div>
      <div class="talent-toolbar-actions">
        ${
          confirmRespecTalentsPending && talentSummary.investedLevels > 0
            ? `
              <span class="talent-respec-prompt">清空 ${talentSummary.investedLevels} 级并全额返还 <strong>+${talentInvestedStardust} 星尘</strong>？</span>
              <button id="btn-confirm-respec-talents" class="btn talent-respec-confirm-btn" type="button">确认洗点</button>
              <button id="btn-cancel-respec-talents" class="btn btn-ghost talent-respec-cancel-btn" type="button">取消</button>
            `
            : `
              <button id="btn-respec-all-talents" class="btn btn-ghost talent-respec-btn" type="button" ${talentSummary.investedLevels > 0 ? '' : 'disabled'} title="${talentSummary.investedLevels > 0 ? `免费重置全部 ${talentSummary.investedLevels} 级天赋，100% 返还 +${talentInvestedStardust} 星尘` : '当前暂无已强化天赋'}">
                ↺ 重置全部天赋${talentInvestedStardust > 0 ? `<span class="talent-respec-refund">+${talentInvestedStardust}</span>` : ''}
              </button>
            `
        }
      </div>
    </div>
  `;

  const talentsHtml = TALENT_LIST.map((td) => {
    const lv = progressStore.getTalentLevel(td.id);
    const maxed = lv >= td.maxLevel;
    const cost = getTalentUpgradeCost(td.id, lv);
    const refundCost = progressStore.getTalentRefundAmount(td.id);
    const canUp = progressStore.canUpgradeTalent(td.id);
    const curBonus = lv > 0 ? formatTalentBonus(td, lv) : '未激活';
    const nextBonus = !maxed ? formatTalentBonus(td, lv + 1) : '已满级';
    return `
      <div class="talent-card ${maxed ? 'maxed' : ''} ${canUp ? 'can-upgrade' : ''}">
        <div class="talent-top">
          <span class="talent-name-group">
            <span class="talent-ico-wrap" data-talent="${td.id}">${getTalentIconSvg(td.id, 18)}</span>
            <span>${td.name}</span>
          </span>
          <span style="font-family:var(--font-mono);color:${maxed ? '#fbbf24' : '#7dd3fc'};font-size:12px;">LV.${lv}/${td.maxLevel}</span>
        </div>
        <div class="talent-bonus">${curBonus} ${!maxed ? `→ ${nextBonus}` : ''}</div>
        <div class="talent-desc">${td.description}</div>
        <div class="prog-track"><div class="prog-fill" style="width:${Math.round((lv / td.maxLevel) * 100)}%"></div></div>
        <div class="talent-card-actions">
          <button class="btn ${maxed ? 'btn-ghost' : 'btn-cyan'} talent-up-btn" type="button" data-upgrade-talent="${td.id}" ${canUp ? '' : 'disabled'}>
            ${maxed ? '已满级' : `${ICONS.stardust(13)} ${cost} 星尘强化`}
          </button>
          ${
            lv > 0
              ? `<button class="btn btn-ghost talent-refund-btn" type="button" data-refund-talent="${td.id}" title="退回 1 级，100% 返还 +${refundCost} 星尘">↺ -1</button>`
              : ''
          }
        </div>
      </div>
    `;
  }).join('');

  const questItems = progressStore.getDailyQuestStates();
  const dailyChest = progressStore.getDailyBonusChestState();
  const milestoneItems = progressStore.getMilestoneStates();
  const dailyCompletedCount = questItems.filter((q) => q.completed).length;
  const dailyUnclaimedCount =
    questItems.filter((q) => q.completed && !q.claimed).length + (dailyChest.ready ? 1 : 0);
  const milestoneCompletedCount = milestoneItems.filter((m) => m.completed).length;
  const milestoneUnclaimedCount = milestoneItems.filter((m) => m.completed && !m.claimed).length;

  const sortedDailyQuests = [...questItems].sort((a, b) => {
    const score = (q: typeof a) => (q.completed && !q.claimed ? 0 : !q.claimed ? 1 : 2);
    return score(a) - score(b);
  });

  const dailyCheckInBannerHtml = `
    <div class="checkin-quest-banner ${checkInState.canClaimBaseToday ? 'is-ready' : checkInState.canCatchUpDoubleToday ? 'is-double' : ''}">
      <div class="checkin-quest-meta">
        <div class="checkin-quest-title">
          <span class="checkin-cycle-chip">第 ${checkInState.cycle} 轮 · 第 ${checkInState.activeDay}/7 天</span>
          <strong>每日 7 日循环签到</strong>
        </div>
        <div class="checkin-quest-sub">
          ${
            checkInState.canClaimBaseToday
              ? `今日可领 <strong style="color:#c4b5fd;">+${checkInState.todayReward.baseStardust} 星尘</strong>，看 1 次广告直接翻倍至 <strong style="color:#fde047;">+${checkInState.todayReward.baseStardust * 2} 星尘</strong>`
              : checkInState.canCatchUpDoubleToday
                ? `今日已领基础奖励 +${checkInState.todayReward.baseStardust} 星尘 · 仍可看 1 次广告补领 <strong style="color:#fde047;">+${checkInState.todayReward.baseStardust} 星尘</strong>`
                : `今日已完成双倍签到（共 +${checkInState.todayReward.baseStardust * 2} 星尘）· 累计签到不断签清零`
          }
        </div>
      </div>
      <button id="btn-open-checkin-from-quest" class="btn ${checkInState.canClaimBaseToday || checkInState.canCatchUpDoubleToday ? 'btn-ad' : 'btn-ghost'}" type="button">
        ${ICONS.gift(13)} ${checkInState.canClaimBaseToday ? '立即签到' : checkInState.canCatchUpDoubleToday ? '补领 ×2' : '查看签到'}
      </button>
    </div>
  `;

  const checkInModalHtml = checkInModalOpen
    ? (() => {
        const baseAmt = checkInState.todayReward.baseStardust;
        const doubleAmt = baseAmt * 2;
        const slotsHtml = checkInState.slots
          .map(({ def, status }) => {
            const isDay7 = def.day === 7;
            const stateBadge =
              status === 'past'
                ? '<span class="checkin-slot-state is-done">✓ 已领</span>'
                : status === 'today'
                  ? '<span class="checkin-slot-state is-today">今日可领</span>'
                  : status === 'claimed_can_double'
                    ? '<span class="checkin-slot-state is-can-double">✓ 已领 · 可补×2</span>'
                    : status === 'claimed_doubled'
                      ? '<span class="checkin-slot-state is-doubled">✓ 已双倍</span>'
                      : '<span class="checkin-slot-state is-upcoming">待解锁</span>';
            return `
              <div class="checkin-slot ${isDay7 ? 'is-day7' : ''} is-${status}">
                <div class="checkin-slot-head">
                  <span class="checkin-slot-day">${def.label}</span>
                  ${def.tag ? `<span class="checkin-slot-tag">${def.tag}</span>` : ''}
                </div>
                <div class="checkin-slot-reward">
                  ${ICONS.stardust(isDay7 ? 18 : 15)}
                  <span class="checkin-slot-amount">+${def.baseStardust}</span>
                  <span class="checkin-slot-double-hint">双倍 +${def.baseStardust * 2}</span>
                </div>
                ${stateBadge}
              </div>
            `;
          })
          .join('');

        const footerHtml = checkInState.canClaimBaseToday
          ? `
            <div class="checkin-actions is-dual">
              <button id="btn-checkin-base" class="btn btn-cyan" type="button">
                直接领取 +${baseAmt}
              </button>
              <button id="btn-checkin-double" class="btn btn-ad" type="button">
                ${ICONS.play(12)} 广告双倍 +${doubleAmt}
              </button>
            </div>
          `
          : checkInState.canCatchUpDoubleToday
            ? `
              <div class="checkin-actions is-single">
                <button id="btn-checkin-catchup" class="btn btn-ad" type="button">
                  ${ICONS.play(12)} 看 1 次广告补领双倍 (+${baseAmt} 星尘)
                </button>
                <div class="checkin-foot-note">今日已领取基础奖励 +${baseAmt} 星尘，看 1 次广告即可补领另一半双倍</div>
              </div>
            `
            : `
              <div class="checkin-actions is-done">
                <div class="checkin-done-pill">✓ 今日已完成双倍签到（共 +${doubleAmt} 星尘）· 明日继续第 ${(checkInState.activeDay % 7) + 1} 天</div>
              </div>
            `;

        return `
          <div class="modal-backdrop" id="checkin-modal-backdrop">
            <div class="modal-card checkin-modal-card">
              <div class="modal-header">
                <div>
                  <div class="brand-title" style="font-size:19px;">每日签到 · 第 ${checkInState.cycle} 轮</div>
                  <div class="brand-code">累计登录推进不断签清零 · 星尘可升星魂天赋或兑换心仪皮肤</div>
                </div>
                <button id="btn-close-checkin" class="btn btn-ghost" style="padding:5px 12px;font-size:12px;" type="button">关闭</button>
              </div>
              <div class="checkin-grid">${slotsHtml}</div>
              ${footerHtml}
            </div>
          </div>
        `;
      })()
    : '';

  const skinUnlockModalHtml = (() => {
    if (!skinUnlockModalId) return '';
    const mSkin = SKIN_BY_ID[skinUnlockModalId];
    if (!mSkin || progressStore.isSkinUnlocked(mSkin.id)) return '';
    const mHero = HEROES[mSkin.heroId];
    const mInfo = progressStore.getSkinUnlockInfo(mSkin.id);
    const mCanBuy = progressStore.canPurchaseSkinWithStardust(mSkin.id);
    const mMissing = Math.max(0, mInfo.stardustCost - snap.stardust);
    const hasFreeProgressPath =
      mSkin.unlock.killsRequired !== undefined ||
      mSkin.unlock.endlessWaveRequired !== undefined ||
      mSkin.unlock.chapterClearRequired !== undefined;
    const progressPct = Math.round(Math.max(0, Math.min(1, mInfo.ratio)) * 100);
    const adLabel =
      mInfo.adNeeded <= 1 ? '看 1 次广告免费解锁' : `看广告免费解锁 (${mInfo.adDone}/${mInfo.adNeeded})`;
    const rarityClass = mSkin.rarity === '传说' ? 'is-legend' : 'is-rare';
    const checkInShortcutHtml =
      !mCanBuy && (checkInState.canClaimBaseToday || checkInState.canCatchUpDoubleToday)
        ? `<button id="btn-skin-modal-go-checkin" class="skin-modal-checkin-link" type="button">${ICONS.gift(12)} ${checkInState.canClaimBaseToday ? `去每日签到领 +${checkInState.todayReward.baseStardust * 2} 星尘 ›` : `去签到补领 +${checkInState.todayReward.baseStardust} 星尘 ›`}</button>`
        : '';

    return `
      <div class="modal-backdrop" id="skin-unlock-backdrop">
        <div class="modal-card skin-unlock-modal-card">
          <div class="modal-header">
            <div class="skin-unlock-head-title">
              <span class="skin-rarity-pill ${rarityClass}">${mSkin.rarity}涂装</span>
              <span class="brand-title" style="font-size:19px;">${mSkin.name}</span>
              <span class="skin-unlock-hero-sub">${mHero.name}</span>
            </div>
            <button id="btn-close-skin-unlock" class="btn btn-ghost" style="padding:5px 12px;font-size:12px;" type="button">关闭</button>
          </div>

          <div class="skin-unlock-showcase">
            <canvas class="skin-unlock-canvas" data-portrait-hero="${mSkin.heroId}" data-portrait-skin="${mSkin.id}" data-portrait-scale="1.28" data-w="120" data-h="106"></canvas>
            <div class="skin-unlock-meta">
              <div class="skin-unlock-balance">
                当前拥有：<span>${ICONS.stardust(13)} <strong>${snap.stardust.toLocaleString('en-US')}</strong> 星尘</span>
              </div>
              <div class="skin-unlock-note">纯外观与专属技能特效配色 · 永久解锁不限时</div>
              ${
                hasFreeProgressPath
                  ? `
                    <div class="skin-unlock-prog-box">
                      <div class="skin-unlock-prog-row">
                        <span>实力免费解锁</span>
                        <strong>${mInfo.statusText}</strong>
                      </div>
                      <div class="prog-track"><div class="prog-fill" style="width:${progressPct}%"></div></div>
                    </div>
                  `
                  : ''
              }
            </div>
          </div>

          <div class="skin-unlock-actions">
            ${
              mInfo.stardustCost > 0
                ? `
                  <button id="btn-modal-buy-skin" class="btn btn-stardust ${mCanBuy ? 'is-ready' : 'is-short'}" type="button">
                    <span class="skin-act-main">${ICONS.stardust(14)} ${mInfo.stardustCost.toLocaleString('en-US')} 星尘兑换</span>
                    <span class="skin-act-sub">${mCanBuy ? '星尘充足 · 立即穿戴' : `还差 ${mMissing.toLocaleString('en-US')} 星尘`}</span>
                  </button>
                `
                : ''
            }
            <button id="btn-modal-ad-skin" class="btn btn-ad" type="button">
              <span class="skin-act-main">${ICONS.play(12)} ${adLabel}</span>
              <span class="skin-act-sub">${mInfo.adNeeded <= 1 ? '省下全部星尘 · 立即可用' : '进度永久保留 · 支持分天累计'}</span>
            </button>
          </div>
          ${checkInShortcutHtml}
        </div>
      </div>
    `;
  })();

  const dailyChestPct = Math.min(100, Math.round((dailyChest.completedCount / dailyChest.target) * 100));
  const dailyChestHtml = `
    <div class="daily-chest-card ${dailyChest.ready ? 'ready' : ''} ${dailyChest.claimed ? 'claimed' : ''}">
      <div class="quest-info">
        <div class="quest-title" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="daily-chest-badge">全勤宝箱</span>
          <span>每日全勤星辰宝箱</span>
          <span style="font-size:11.5px;font-weight:700;color:#fde047;">完成任意 ${dailyChest.target} 项每日悬赏可开启</span>
        </div>
        <div class="prog-row">
          <span>今日已完成 ${Math.min(dailyChest.completedCount, dailyChest.target)}/${dailyChest.target} 项</span>
          <span style="color:#fef08a;font-weight:800;">${ICONS.stardust(12)} +${dailyChest.reward} 星尘</span>
        </div>
        <div class="prog-track"><div class="prog-fill chest-fill" style="width:${dailyChestPct}%"></div></div>
      </div>
      <button id="btn-claim-daily-chest" class="btn ${dailyChest.claimed ? 'btn-ghost' : dailyChest.ready ? 'btn-ad' : 'btn-ghost'}" type="button" ${dailyChest.ready ? '' : 'disabled'}>
        ${dailyChest.claimed ? '已开启' : dailyChest.ready ? `开启 +${dailyChest.reward}` : `差 ${Math.max(0, dailyChest.target - dailyChest.completedCount)} 项`}
      </button>
    </div>
  `;

  const questsHtml = sortedDailyQuests
    .map((q) => {
      const pct = Math.round((q.current / q.def.target) * 100);
      return `
        <div class="quest-card ${q.completed && !q.claimed ? 'ready' : ''} ${q.claimed ? 'claimed' : ''}">
          <div class="quest-info">
            <div class="quest-title">${q.def.title}</div>
            <div class="prog-row">
              <span>进度 ${q.current}/${q.def.target}</span>
              <span style="color:#e9d5ff;">${ICONS.stardust(12)} +${q.def.rewardStardust} 星尘</span>
            </div>
            <div class="prog-track"><div class="prog-fill" style="width:${pct}%"></div></div>
          </div>
          <button class="btn ${q.claimed ? 'btn-ghost' : q.completed ? 'btn-ad' : 'btn-ghost'}" type="button" data-claim-quest="${q.def.id}" ${q.completed && !q.claimed ? '' : 'disabled'}>
            ${q.claimed ? '已领取' : q.completed ? `领取 +${q.def.rewardStardust}` : '进行中'}
          </button>
        </div>
      `;
    })
    .join('');

  const rankInfo = progressStore.getAchievementRankInfo();
  const rankSpanStart = rankInfo.currentRank.minPoints;
  const rankSpanEnd = rankInfo.nextRank ? rankInfo.nextRank.minPoints : rankInfo.maxPoints;
  const rankProgressPct = rankInfo.nextRank
    ? Math.max(0, Math.min(100, Math.round(((rankInfo.points - rankSpanStart) / Math.max(1, rankSpanEnd - rankSpanStart)) * 100)))
    : 100;
  const completionPct = Math.round((rankInfo.completedCount / Math.max(1, rankInfo.totalCount)) * 100);

  const tierDotSummaryHtml = (['bronze', 'silver', 'gold', 'legend', 'mythic'] as MilestoneTier[])
    .map((tier) => {
      const tm = MILESTONE_TIER_META[tier];
      const tc = rankInfo.tierCounts[tier];
      return `<span class="ach-tier-stat"><i class="ach-tier-dot" style="background:${tm.color};box-shadow:0 0 6px ${tm.color}99;"></i>${tm.label} <b>${tc.done}</b>/${tc.total}</span>`;
    })
    .join('');

  const titlePickerHtml = titlePickerOpen
    ? `
      <div class="ach-title-picker">
        <div class="ach-title-picker-head">
          <span>选择佩戴称号（随星穹功勋点数自动解锁，大厅与战报同步展示）</span>
          <button id="btn-close-title-picker" class="btn btn-ghost" style="padding:2px 8px;font-size:11px;" type="button">收起</button>
        </div>
        <div class="ach-title-grid">
          ${rankInfo.unlockedTitles
            .map((t) => {
              const isEquipped = t.titleId === rankInfo.equippedTitle.titleId;
              return `
                <button class="ach-title-chip unlocked ${isEquipped ? 'equipped' : ''}" type="button" data-equip-title="${t.titleId}" style="--t-color:${t.color};">
                  <span class="ach-title-chip-name">${t.icon} ${t.titleName}</span>
                  <span class="ach-title-chip-meta">${isEquipped ? '✓ 已佩戴' : `Rank ${t.rank}`}</span>
                </button>
              `;
            })
            .join('')}
          ${
            rankInfo.nextRank
              ? `<div class="ach-title-chip locked" style="--t-color:${rankInfo.nextRank.color};">
                  <span class="ach-title-chip-name">🔒 ${rankInfo.nextRank.icon} ${rankInfo.nextRank.titleName}</span>
                  <span class="ach-title-chip-meta">差 ${Math.max(0, rankInfo.nextRank.minPoints - rankInfo.points)} 功勋点</span>
                </div>`
              : ''
          }
        </div>
      </div>
    `
    : '';

  const milestoneOverviewBannerHtml = `
    <div class="ach-hero-banner">
      <div class="ach-hero-top">
        <div class="ach-rank-group">
          <div class="ach-rank-emblem" style="color:${rankInfo.equippedTitle.color};border-color:${rankInfo.equippedTitle.color}66;background:${rankInfo.equippedTitle.bg};">
            ${rankInfo.equippedTitle.icon}
          </div>
          <div class="ach-rank-meta">
            <div class="ach-rank-title-row">
              <span class="ach-rank-level" style="color:${rankInfo.currentRank.color};">Rank ${rankInfo.currentRank.rank}</span>
              <span class="ach-rank-title" style="color:${rankInfo.equippedTitle.color};">${rankInfo.equippedTitle.titleName}</span>
              <button id="btn-toggle-title-picker" class="btn btn-ghost ach-title-btn" type="button">
                更换称号 ${titlePickerOpen ? '▴' : '▾'}
              </button>
            </div>
            <div class="ach-rank-sub">
              ${
                rankInfo.nextRank
                  ? `功勋点数 <strong style="color:#fde047;">${rankInfo.points}</strong> / ${rankInfo.nextRank.minPoints}（下一段位：${rankInfo.nextRank.titleName}）`
                  : `功勋点数 <strong style="color:#fde047;">${rankInfo.points}</strong> / ${rankInfo.maxPoints} · 已登顶最高段位`
              }
            </div>
          </div>
        </div>
        <div class="ach-hero-right">
          <div class="ach-total-ratio">
            <strong>${rankInfo.completedCount}</strong><span>/${rankInfo.totalCount}</span>
            <em>${completionPct}%</em>
          </div>
          <button id="btn-toggle-chain-collapse" class="btn ${milestoneChainCollapsed ? 'btn-cyan' : 'btn-ghost'} ach-collapse-btn" type="button">
            ${milestoneChainCollapsed ? '折叠视图 · 展开全部 108 项' : '展开全部 · 切回链式折叠'}
          </button>
        </div>
      </div>
      <div class="ach-rank-track"><div class="ach-rank-fill" style="width:${rankProgressPct}%"></div></div>
      <div class="ach-tier-strip">${tierDotSummaryHtml}</div>
      ${titlePickerHtml}
    </div>
  `;

  const byCatMilestones =
    milestoneCategoryFilter === 'all'
      ? milestoneItems
      : milestoneItems.filter((m) => m.def.category === milestoneCategoryFilter);

  interface MilestoneDisplayEntry {
    item: MilestoneProgressItem;
    chainSteps?: MilestoneProgressItem[];
  }

  const displayPool: MilestoneDisplayEntry[] = [];
  if (milestoneChainCollapsed && milestoneStatusFilter !== 'completed' && milestoneStatusFilter !== 'claimable') {
    const chainMap = new Map<string, MilestoneProgressItem[]>();
    for (const m of byCatMilestones) {
      if (m.def.chainId) {
        const arr = chainMap.get(m.def.chainId) ?? [];
        arr.push(m);
        chainMap.set(m.def.chainId, arr);
      } else {
        displayPool.push({ item: m });
      }
    }
    for (const steps of chainMap.values()) {
      steps.sort((a, b) => (a.def.chainStep ?? 0) - (b.def.chainStep ?? 0));
      const rep =
        steps.find((s) => s.completed && !s.claimed) ??
        steps.find((s) => !s.completed) ??
        steps[steps.length - 1];
      displayPool.push({ item: rep, chainSteps: steps });
    }
  } else {
    for (const m of byCatMilestones) {
      displayPool.push({ item: m });
    }
  }

  const statusFilteredPool = displayPool.filter(({ item }) => {
    if (milestoneStatusFilter === 'claimable') return item.completed && !item.claimed;
    if (milestoneStatusFilter === 'active') return !item.completed;
    if (milestoneStatusFilter === 'completed') return item.completed;
    return true;
  });

  const sortedMilestones = [...statusFilteredPool].sort((a, b) => {
    const rankBucket = (m: MilestoneProgressItem): number => {
      if (m.completed && !m.claimed) return 0;
      if (!m.completed && !m.def.secret && m.current > 0) return 1;
      if (!m.completed && !m.def.secret) return 2;
      if (!m.completed && m.def.secret) return 3;
      return 4;
    };
    const diff = rankBucket(a.item) - rankBucket(b.item);
    if (diff !== 0) return diff;
    const ratioDiff = b.item.current / Math.max(1, b.item.def.target) - a.item.current / Math.max(1, a.item.def.target);
    if (Math.abs(ratioDiff) > 1e-4) return ratioDiff;
    return MILESTONE_TIER_META[a.item.def.tier].points - MILESTONE_TIER_META[b.item.def.tier].points;
  });

  const claimableInCatCount = byCatMilestones.filter((m) => m.completed && !m.claimed).length;
  const activeInCatCount = byCatMilestones.filter((m) => !m.completed).length;
  const doneInCatCount = byCatMilestones.filter((m) => m.completed).length;

  const milestoneFilterBarHtml = `
    <div class="ach-filter-shell">
      <div class="ach-cat-row">
        <button class="btn ${milestoneCategoryFilter === 'all' ? 'btn-cyan' : 'btn-ghost'} ach-cat-btn" type="button" data-ms-cat="all">
          全部 (${milestoneCompletedCount}/${milestoneItems.length})
        </button>
        ${MILESTONE_CATEGORY_ORDER.map((cat) => {
          const meta = MILESTONE_CATEGORY_META[cat];
          const inCat = milestoneItems.filter((m) => m.def.category === cat);
          const doneCat = inCat.filter((m) => m.completed).length;
          const readyCat = inCat.filter((m) => m.completed && !m.claimed).length;
          return `<button class="btn ${milestoneCategoryFilter === cat ? 'btn-cyan' : 'btn-ghost'} ach-cat-btn" type="button" data-ms-cat="${cat}">${meta.icon} ${meta.shortLabel} (${doneCat}/${inCat.length})${readyCat > 0 ? `<span class="ach-mini-dot">${readyCat}</span>` : ''}</button>`;
        }).join('')}
      </div>
      <div class="ach-status-row">
        <div class="ach-status-pills">
          <button class="ach-status-pill ${milestoneStatusFilter === 'all' ? 'active' : ''}" type="button" data-ms-status="all">全部</button>
          <button class="ach-status-pill ${milestoneStatusFilter === 'claimable' ? 'active' : ''} ${claimableInCatCount > 0 ? 'has-ready' : ''}" type="button" data-ms-status="claimable">待领取 (${claimableInCatCount})</button>
          <button class="ach-status-pill ${milestoneStatusFilter === 'active' ? 'active' : ''}" type="button" data-ms-status="active">进行中 (${activeInCatCount})</button>
          <button class="ach-status-pill ${milestoneStatusFilter === 'completed' ? 'active' : ''}" type="button" data-ms-status="completed">已完成 (${doneInCatCount})</button>
        </div>
        <span class="ach-showing-hint">显示 ${sortedMilestones.length} 项${milestoneChainCollapsed && milestoneStatusFilter !== 'completed' && milestoneStatusFilter !== 'claimable' ? '（阶梯链已折叠）' : ''}</span>
      </div>
    </div>
  `;

  const milestonesHtml =
    sortedMilestones.length > 0
      ? sortedMilestones
          .map(({ item: m, chainSteps }) => {
            const isHiddenSecret = Boolean(m.def.secret && !m.completed);
            const pct = isHiddenSecret ? 0 : Math.min(100, Math.round((m.current / Math.max(1, m.def.target)) * 100));
            const tierMeta = MILESTONE_TIER_META[m.def.tier];
            const catMeta = MILESTONE_CATEGORY_META[m.def.category];
            const chainPipsHtml =
              chainSteps && chainSteps.length > 1
                ? `
                  <span class="ach-chain-pips" title="阶梯成就链（展开全部可查看每一阶）">
                    ${chainSteps
                      .map(
                        (st) =>
                          `<i class="ach-chain-pip ${st.completed ? 'done' : st.def.id === m.def.id ? 'active' : ''}"></i>`,
                      )
                      .join('')}
                    <em>${m.def.chainStep ?? 1}/${m.def.chainTotal ?? chainSteps.length}阶</em>
                  </span>
                `
                : m.def.chainTotal && m.def.chainTotal > 1
                  ? `<span class="ach-chain-tag">${m.def.chainStep}/${m.def.chainTotal}阶</span>`
                  : '';

            return `
              <div class="quest-card milestone-card tier-${m.def.tier} ${m.completed && !m.claimed ? 'ready' : ''} ${m.claimed ? 'claimed' : ''} ${isHiddenSecret ? 'is-secret' : ''}" style="--ms-tier-color:${tierMeta.color};">
                <div class="quest-info">
                  <div class="quest-title milestone-title-row">
                    <span class="milestone-tag" style="color:${tierMeta.color};border-color:${tierMeta.color}66;background:${tierMeta.color}18;">${tierMeta.label} +${tierMeta.points}</span>
                    <span class="milestone-cat-chip">${catMeta.icon} ${catMeta.shortLabel}</span>
                    <span class="milestone-name">${isHiddenSecret ? '🔒 神秘功勋 · ???' : m.def.title}</span>
                    ${m.def.secret && m.completed ? `<span class="milestone-secret-badge">✦ 已破译</span>` : ''}
                    ${chainPipsHtml}
                  </div>
                  <div class="milestone-desc">${isHiddenSecret ? (m.def.secretHint ?? '线索：在深渊探索未知的极限打法…') : m.def.desc}</div>
                  <div class="prog-row">
                    <span>${isHiddenSecret ? '隐藏条件 · 达成后自动揭示' : `进度 ${formatCompactCount(m.current)}/${formatCompactCount(m.def.target)}`}</span>
                    <span style="color:#fde047;font-weight:800;">${ICONS.stardust(12)} +${m.def.rewardStardust} 星尘</span>
                  </div>
                  <div class="prog-track"><div class="prog-fill ${m.def.tier === 'mythic' ? 'mythic-fill' : m.def.tier === 'legend' ? 'legend-fill' : ''}" style="width:${pct}%"></div></div>
                </div>
                <button class="btn milestone-claim-btn ${m.claimed ? 'btn-ghost' : m.completed ? 'btn-ad' : 'btn-ghost'}" type="button" data-claim-milestone="${m.def.id}" ${m.completed && !m.claimed ? '' : 'disabled'}>
                  ${m.claimed ? '已领取' : m.completed ? `领取 +${m.def.rewardStardust}` : isHiddenSecret ? '未破译' : '未达成'}
                </button>
              </div>
            `;
          })
          .join('')
      : `<div class="ach-empty-state">当前筛选条件下暂无功勋记录，切换其他状态或分类查看全部 108 项星穹功勋</div>`;

  const dailyChallengeBannerHtml = `
    <div class="daily-run-banner">
      <div class="daily-run-info">
        <div class="daily-run-head">
          <span class="daily-run-badge">⚡ 每日异变特训</span>
          <strong>${dailyHero.name}（免费）· ${dailyChapter.name}（12波 · 固定种子）</strong>
          <span class="daily-run-score">${dailyBestGrade ? `<b class="daily-grade-pill" style="color:${dailyBestGrade.color};border-color:${dailyBestGrade.color}88;">${dailyBestGrade.grade} · ${dailyBestGrade.label}</b> ${dailyState.bestScoreToday} 分` : '三档奖励共 +420 星尘'}</span>
        </div>
        <div class="daily-boss-lineup">
          <span>⚔️ 中段 W6：<b>${dailyMidBossName}</b></span>
          <span class="daily-boss-sep">→</span>
          <span>👑 关底 W12：<b>${dailyFinalBossLabel}</b></span>
        </div>
        <div class="daily-run-mutators">
          <span class="mutator-chip boon" style="color:${dailySpec.boon.color};border-color:${dailySpec.boon.color}66;">${dailySpec.boon.icon} ${dailySpec.boon.name}：${dailySpec.boon.desc}</span>
          <span class="mutator-chip risk" style="color:${dailySpec.risk.color};border-color:${dailySpec.risk.color}66;">${dailySpec.risk.icon} ${dailySpec.risk.name}：${dailySpec.risk.desc}</span>
        </div>
        <div class="daily-stage-chips">
          <span class="daily-stage-chip ${dailyState.participationClaimedToday ? 'done' : ''}">${dailyState.participationClaimedToday ? '✓' : '①'} 参与特训 +80</span>
          <span class="daily-stage-chip ${dailyState.midRewardClaimedToday ? 'done' : ''}">${dailyState.midRewardClaimedToday ? '✓' : '②'} 破中段首领(W6) +100</span>
          <span class="daily-stage-chip ${dailyState.clearRewardClaimedToday ? 'done' : ''}">${dailyState.clearRewardClaimedToday ? '✓' : '③'} 关底通关(W12) +240</span>
        </div>
      </div>
      <button id="btn-launch-daily-challenge" class="btn btn-cyan daily-run-btn" type="button">
        ${ICONS.play(12)} ${dailyState.clearedToday ? '再刷高分' : '立即挑战'}
      </button>
    </div>
  `;

  const sevenDayStates = progressStore.getSevenDayStates();
  const sevenDayUnclaimed = sevenDayStates.filter((g) => g.completed && !g.claimed).length;
  const sevenDayDone = sevenDayStates.filter((g) => g.claimed).length;
  const sevenDayHtml =
    sevenDayDone < 7
      ? `
        <div class="seven-day-strip">
          <div class="seven-day-head">
            <span>✦ 新手 7 日星途目标（累计登录第 ${Math.min(7, snap.sevenDay.loginDates.length)} 天）</span>
            <span>已完成 ${sevenDayDone}/7</span>
          </div>
          <div class="seven-day-grid">
            ${sevenDayStates
              .map(
                (g) => `
                <button class="seven-day-cell ${g.claimed ? 'claimed' : g.completed ? 'ready' : g.unlocked ? 'active' : 'locked'}" type="button" data-claim-seven-day="${g.def.day}" ${g.completed && !g.claimed ? '' : 'disabled'} title="${g.def.desc}">
                  <span class="sd-day">Day ${g.def.day}</span>
                  <strong class="sd-title">${g.def.title}</strong>
                  <span class="sd-reward">${g.claimed ? '✓ 已领' : g.completed ? `领取 +${g.def.rewardStardust}` : !g.unlocked ? '未解锁' : `+${g.def.rewardStardust}`}</span>
                </button>
              `,
              )
              .join('')}
          </div>
        </div>
      `
      : '';

  const career = progressStore.getCareerStats();
  const winRatePct = career.totalRuns > 0 ? Math.round((career.totalVictories / career.totalRuns) * 100) : 0;
  const totalMin = Math.max(0, Math.round(career.totalPlaySec / 60));
  const favHeroEntry = Object.entries(career.heroRuns).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0];
  const favHeroName = favHeroEntry ? (HEROES[favHeroEntry[0] as HeroId]?.name ?? '星刃猫侠') : '暂无';
  const formatCareerDmg = (n: number): string => {
    if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(2)}亿`;
    if (n >= 100_000) return `${(n / 10_000).toFixed(1)}万`;
    return Math.round(n).toLocaleString('zh-CN');
  };
  const heroMedalWallHtml = HERO_LIST.map((h) => {
    const lv = progressStore.getHeroMaxCrisisCleared(h.id);
    const cd = lv !== null ? CRISIS_LEVELS[lv as CrisisLevel] : null;
    const runs = career.heroRuns[h.id] ?? 0;
    const endW = snap.heroBestEndlessWave[h.id] ?? 0;
    return `
      <div class="career-hero-cell">
        <div class="chc-name">${h.name}</div>
        <div class="chc-badge" style="color:${cd ? cd.color : '#64748b'};border-color:${cd ? `${cd.color}66` : 'rgba(148,163,184,0.2)'};">
          ${cd ? cd.badgeText : '未通关'}
        </div>
        <div class="chc-sub">${runs} 局 · 无尽 W${endW}</div>
      </div>
    `;
  }).join('');

  const recentRunsHtml =
    career.recentRuns.length > 0
      ? career.recentRuns
          .map((r, idx) => {
            const modeTxt =
              r.mode === 'daily'
                ? '⚡ 每日特训'
                : r.mode === 'endless'
                  ? `∞ 无尽 W${r.wave}`
                  : `${CHAPTERS[r.chapterId]?.name ?? r.chapterId}${r.crisisLevel > 0 ? ` ${CRISIS_LEVELS[r.crisisLevel].code}` : ''} W${r.wave}`;
            const wNames = r.weapons
              .slice(0, 4)
              .map((w) => WEAPONS[w.defId]?.name ?? w.defId)
              .join(' / ');
            return `
              <div class="career-run-row ${r.cleared ? 'win' : ''}">
                <div class="crr-main">
                  <div class="crr-title">
                    <span class="crr-res ${r.cleared ? 'win' : 'lose'}">${r.cleared ? '凯旋' : '落幕'}</span>
                    <strong>${r.heroName}</strong>
                    <span class="crr-mode">${modeTxt}</span>
                    <span class="crr-date">${r.dateKey}</span>
                  </div>
                  <div class="crr-sub">击败 ${r.kills} · 总伤 ${formatCareerDmg(r.totalDamage)}${wNames ? ` · ${wNames}` : ''}</div>
                </div>
                <button class="btn btn-ghost crr-poster-btn" type="button" data-career-poster-idx="${idx}">📸 海报</button>
              </div>
            `;
          })
          .join('')
      : `<div class="ach-empty-state">完成任意 1 场突围对局后，这里会自动记录你最近 10 局的神装构筑战报</div>`;

  const careerPanelHtml = `
    <div class="ach-page-scroll career-scroll">
      <div class="career-kpi-grid">
        <div class="career-kpi-card"><span>累计出战</span><strong>${career.totalRuns} 局</strong></div>
        <div class="career-kpi-card"><span>通关胜率</span><strong style="color:#34d399;">${winRatePct}%</strong></div>
        <div class="career-kpi-card"><span>最高单局输出</span><strong style="color:#fb7185;">${formatCareerDmg(career.bestRunDamage)}</strong></div>
        <div class="career-kpi-card"><span>总战时长 / 最爱</span><strong style="color:#fde047;">${totalMin}分 · ${favHeroName}</strong></div>
      </div>
      <div class="side-section-title" style="margin-top:2px;">HERO CRISIS WALL // 英雄星穹危机印记墙（Lv.0–Lv.5）</div>
      <div class="career-hero-grid">${heroMedalWallHtml}</div>
      <div class="side-section-title" style="margin-top:2px;">RECENT RUNS // 最近 10 局神装战报档案</div>
      <div class="career-runs-list">${recentRunsHtml}</div>
    </div>
  `;

  const endlessLbHtml =
    snap.endlessRecords.length > 0
      ? snap.endlessRecords
          .map(
            (rec, idx) => `
          <div class="lb-row">
            <span><strong style="color:#fbbf24">#${idx + 1}</strong> ${rec.heroName} · ${rec.chapterName}</span>
            <span style="font-family:var(--font-mono);color:#67e8f9;">第 ${rec.wave} 波 · ${rec.kills} 击败</span>
          </div>
        `,
          )
          .join('')
      : `<div style="font-size:12px;color:#64748b;">暂无无尽突围记录（通关第 1 章后即可解锁无尽模式冲榜）</div>`;

  const codexWeaponsCount = snap.codex.weapons.length;
  const codexEnemyKeys = Object.keys(ENEMIES).filter((k) => !ENEMIES[k as EnemyKind]?.labOnly);
  const codexEnemiesCount = codexEnemyKeys.filter((k) => snap.codex.enemies.includes(k)).length;
  const codexBlessingsCount = snap.codex.blessings.length;
  const codexTotalDiscovered = codexWeaponsCount + codexEnemiesCount + codexBlessingsCount;
  const codexTotalAll = WEAPON_LIST.length + codexEnemyKeys.length + BLESSINGS.length;
  const codexPct = codexTotalAll > 0 ? Math.round((codexTotalDiscovered / codexTotalAll) * 100) : 0;

  const isWeaponMelee = (w: (typeof WEAPON_LIST)[number]): boolean => w.style === 'slash' || w.style === 'thrust';
  const getEnemyCategory = (kind: EnemyKind): Exclude<CodexEnemyFilter, 'all'> => {
    if (ENEMIES[kind].isBoss) return 'boss';
    if (
      kind === 'mage' ||
      kind === 'parasol' ||
      kind === 'lantern' ||
      kind === 'turret' ||
      kind === 'splitter' ||
      kind === 'frost_archer' ||
      kind === 'loot_goblin'
    ) {
      return 'special';
    }
    return 'melee';
  };
  const getBlessingCategory = (id: string): Exclude<CodexBlessingFilter, 'all'> => {
    if (id === 'blessing_aegis' || id === 'blessing_vamp' || id === 'blessing_greed') return 'defense';
    if (id === 'blessing_echo' || id === 'blessing_magnet') return 'utility';
    return 'offense';
  };

  const filteredCodexWeapons = WEAPON_LIST.filter((w) => {
    if (codexWeaponFilter === 'all') return true;
    if (codexWeaponFilter === 'melee') return isWeaponMelee(w);
    if (codexWeaponFilter === 'ranged') return !isWeaponMelee(w);
    return w.element === codexWeaponFilter;
  });

  const filteredCodexEnemies = codexEnemyKeys.filter((k) => {
    if (codexEnemyFilter === 'all') return true;
    return getEnemyCategory(k as EnemyKind) === codexEnemyFilter;
  });

  const filteredCodexBlessings = BLESSINGS.filter((b) => {
    if (codexBlessingFilter === 'all') return true;
    return getBlessingCategory(b.id) === codexBlessingFilter;
  });

  const codexFilterBarHtml =
    codexSubTab === 'weapons'
      ? `
        <div class="codex-filter-bar" role="group" aria-label="武器分类筛选">
          ${(
            [
              { id: 'all', label: `全部 (${WEAPON_LIST.length})` },
              { id: 'melee', label: `⚔️ 近战 (${WEAPON_LIST.filter(isWeaponMelee).length})` },
              { id: 'ranged', label: `🏹 远程 (${WEAPON_LIST.filter((w) => !isWeaponMelee(w)).length})` },
              { id: 'fire', label: `🔥 灼烧 (${WEAPON_LIST.filter((w) => w.element === 'fire').length})` },
              { id: 'ice', label: `❄️ 冰缓 (${WEAPON_LIST.filter((w) => w.element === 'ice').length})` },
              { id: 'thunder', label: `⚡ 磁暴 (${WEAPON_LIST.filter((w) => w.element === 'thunder').length})` },
            ] as const
          )
            .map(
              (f) =>
                `<button class="codex-filter-chip ${codexWeaponFilter === f.id ? 'active' : ''}" type="button" data-codex-weapon-filter="${f.id}">${f.label}</button>`,
            )
            .join('')}
        </div>
      `
      : codexSubTab === 'enemies'
        ? `
          <div class="codex-filter-bar" role="group" aria-label="妖灵分类筛选">
            ${(
              [
                { id: 'all', label: `全部 (${codexEnemyKeys.length})` },
                { id: 'melee', label: `⚔️ 近战突袭 (${codexEnemyKeys.filter((k) => getEnemyCategory(k as EnemyKind) === 'melee').length})` },
                { id: 'special', label: `🔮 远程机制 (${codexEnemyKeys.filter((k) => getEnemyCategory(k as EnemyKind) === 'special').length})` },
                { id: 'boss', label: `👑 关底首领 (${codexEnemyKeys.filter((k) => getEnemyCategory(k as EnemyKind) === 'boss').length})` },
              ] as const
            )
              .map(
                (f) =>
                  `<button class="codex-filter-chip ${codexEnemyFilter === f.id ? 'active' : ''}" type="button" data-codex-enemy-filter="${f.id}">${f.label}</button>`,
              )
              .join('')}
          </div>
        `
        : codexSubTab === 'blessings'
          ? `
            <div class="codex-filter-bar" role="group" aria-label="祝福分类筛选">
              ${(
                [
                  { id: 'all', label: `全部 (${BLESSINGS.length})` },
                  { id: 'offense', label: `🔥 输出爆发 (${BLESSINGS.filter((b) => getBlessingCategory(b.id) === 'offense').length})` },
                  { id: 'defense', label: `🛡️ 生存续航 (${BLESSINGS.filter((b) => getBlessingCategory(b.id) === 'defense').length})` },
                  { id: 'utility', label: `⚡ 技能机动 (${BLESSINGS.filter((b) => getBlessingCategory(b.id) === 'utility').length})` },
                ] as const
              )
                .map(
                  (f) =>
                    `<button class="codex-filter-chip ${codexBlessingFilter === f.id ? 'active' : ''}" type="button" data-codex-blessing-filter="${f.id}">${f.label}</button>`,
                )
                .join('')}
            </div>
          `
          : `
            <div class="codex-filter-bar" role="group" aria-label="原声分类筛选">
              ${(
                [
                  { id: 'all', label: `全部专辑 (${MUSIC_CATALOG.length + BONUS_COMBAT_CATALOG.length})` },
                  { id: 'chapter', label: `🗺️ 章节主题 (${MUSIC_CATALOG.length})` },
                  { id: 'endless', label: `🔥 激燃战曲 (${BONUS_COMBAT_CATALOG.length})` },
                ] as const
              )
                .map(
                  (f) =>
                    `<button class="codex-filter-chip ${codexMusicFilter === f.id ? 'active' : ''}" type="button" data-codex-music-filter="${f.id}">${f.label}</button>`,
                )
                .join('')}
            </div>
          `;

  const codexCardsHtml =
    codexSubTab === 'weapons'
      ? filteredCodexWeapons.map((w) => {
          const seen = snap.codex.weapons.includes(w.id);
          const elem = w.element ? ELEMENT_META[w.element] : null;
          return `
            <div class="codex-card codex-weapon-card ${seen ? '' : 'undiscovered'}" role="button" tabindex="0" data-inspect-weapon="${w.id}">
              <div class="codex-weapon-art">
                <canvas class="codex-weapon-canvas" data-weapon-thumb="${w.id}" data-weapon-tier="2" data-w="84" data-h="46"></canvas>
                ${elem ? `<span class="codex-weapon-elem-pill" style="color:${elem.color};background:${elem.bg};border-color:${elem.color}55">${elem.short}·${elem.label}</span>` : ''}
              </div>
              <div class="codex-title" style="color:${seen ? w.color : '#94a3b8'}">
                <span>${seen ? w.name : '???'}</span>
                <span style="font-size:10px;">伤害 ${w.baseDamage}</span>
              </div>
              <div class="codex-desc">${seen ? w.description : '在星穹军械库购买或装备后解锁收录'}</div>
              <div class="codex-enemy-cta">${seen ? '点击查看 3/4 阶质变 ›' : '点击预览武器档案 ›'}</div>
            </div>
          `;
        }).join('')
      : codexSubTab === 'enemies'
        ? filteredCodexEnemies
            .map((k) => {
              const kind = k as EnemyKind;
              const def = ENEMIES[kind];
              const meta = ENEMY_CODEX_META[kind];
              const seen = snap.codex.enemies.includes(k);
              const cat = getEnemyCategory(kind);
              const badgeTxt = cat === 'boss' ? '首领' : cat === 'special' ? '机制' : '突袭';
              return `
                <div class="codex-card codex-enemy-card ${seen ? '' : 'undiscovered'} ${def.isBoss ? 'is-boss' : ''}" role="button" tabindex="0" data-inspect-enemy="${kind}">
                  <div class="codex-enemy-art">
                    <canvas class="codex-enemy-canvas" data-enemy-thumb="${kind}" data-enemy-seen="${seen ? '1' : '0'}" data-w="76" data-h="56"></canvas>
                    <span class="codex-enemy-badge ${def.isBoss ? 'boss' : ''}">${badgeTxt}</span>
                    ${!seen ? `<span class="codex-enemy-lock" aria-hidden="true">?</span>` : ''}
                  </div>
                  <div class="codex-title" style="color:${seen ? def.color : '#94a3b8'}">
                    <span class="codex-enemy-name">${seen ? def.name : '未知妖灵'}</span>
                    <span class="codex-enemy-role">${seen ? meta.role : '未收录'}</span>
                  </div>
                  <div class="codex-enemy-stats">
                    <span>生命 ${def.baseHp}</span>
                    <span>攻击 ${def.damage}</span>
                    <span>赏金 ${def.goldDrop}</span>
                  </div>
                  <div class="codex-enemy-cta">${seen ? '点击查看动态档案 ›' : '点击查看轮廓线索 ›'}</div>
                </div>
              `;
            })
            .join('')
        : filteredCodexBlessings.map((b) => {
            const seen = snap.codex.blessings.includes(b.id);
            return `
              <div class="codex-card ${seen ? '' : 'undiscovered'}" style="border-color:${seen ? b.color : 'rgba(148,163,184,0.18)'}">
                <div class="codex-title" style="color:${seen ? b.color : '#64748b'}">
                  <span style="display:inline-flex;align-items:center;gap:7px;">
                    <span style="display:inline-flex;${seen ? '' : 'filter:grayscale(1) opacity(0.42);'}">${getBlessingIconSvg(b.id, seen ? b.color : '#64748b', 28)}</span>
                    <span>${seen ? b.name : '未知祝福'}</span>
                  </span>
                  <span style="font-size:10px;">${b.tag}</span>
                </div>
                <div class="codex-desc">${seen ? b.description : '击败金冠精英拾取星辰宝箱后解锁'}</div>
              </div>
            `;
          }).join('');

  // 手机竖屏专属：1) 角色脚下 3 枚紧凑小图标皮肤快捷条  2) 清晰标题「选择英雄」+ 3 英雄预览 + 展开全部按钮
  const mobInlineSkinsHtml = `
    <div class="mob-inline-skins">
      ${skins
        .map((skin) => {
          const sUnlocked = progressStore.isSkinUnlocked(skin.id);
          const sInfo = progressStore.getSkinUnlockInfo(skin.id);
          const isSel = skin.id === inspectedSkinId;
          return `
            <button class="mob-mini-skin ${isSel ? 'selected' : ''} ${sUnlocked ? '' : 'locked'}" type="button" data-select-skin="${skin.id}">
              <canvas class="mob-mini-skin-ico" data-portrait-hero="${skin.heroId}" data-portrait-skin="${skin.id}" data-portrait-scale="0.56" data-w="36" data-h="32"></canvas>
              <span class="mob-mini-skin-meta">
                <span class="mob-mini-skin-name">${skin.name}</span>
                <span class="mob-mini-skin-state" style="color:${sUnlocked ? (isSel ? '#fde047' : '#34d399') : '#fbbf24'}">${sUnlocked ? (isSel ? '已穿戴' : '涂装') : sInfo.statusText}</span>
              </span>
            </button>
          `;
        })
        .join('')}
    </div>
  `;

  // 手机窄屏保留 3 预览 + 「+N 更多」；中宽竖屏（TapTap PC 竖窗 / iPad 竖屏 >=500px）直接单行展开全部 6 位英雄
  const isWidePortraitPool = (stageRoot.clientWidth || window.innerWidth) >= 500;
  const previewHeroes = isWidePortraitPool
    ? HERO_LIST
    : (() => {
        const firstThree = HERO_LIST.slice(0, 3);
        if (firstThree.some((h) => h.id === inspectedHeroId)) return firstThree;
        return [HERO_LIST[0], HERO_LIST[1], HEROES[inspectedHeroId]];
      })();
  const hiddenHeroCount = Math.max(0, HERO_LIST.length - previewHeroes.length);
  const mobHeroPoolHtml = `
    <div class="mob-hero-pool-box">
      <div class="mob-hero-pool-head">
        <span class="mob-hero-pool-title">选择英雄</span>
        <button id="btn-open-hero-drawer-head" class="mob-hero-pool-more" type="button">全部 ${HERO_LIST.length} 位 ›</button>
      </div>
      <div class="mob-hero-pool-row ${isWidePortraitPool ? 'is-wide-6' : ''}">
        ${previewHeroes
          .map((hero) => {
            const unlocked = progressStore.isHeroUnlocked(hero.id);
            const isSel = hero.id === inspectedHeroId;
            return `
              <button class="mob-hero-tile ${isSel ? 'selected' : ''} ${unlocked ? '' : 'locked'}" type="button" data-select-hero="${hero.id}">
                <canvas class="mob-hero-tile-ico" data-portrait-hero="${hero.id}" data-portrait-skin="${hero.defaultSkinId}" data-portrait-scale="0.72" data-w="48" data-h="44"></canvas>
                <span class="mob-hero-tile-name">${hero.name}</span>
                ${!unlocked ? `<span class="roster-lock-dot">${ICONS.lock(9)}</span>` : ''}
              </button>
            `;
          })
          .join('')}
        ${
          hiddenHeroCount > 0
            ? `<button id="btn-open-hero-drawer" class="mob-hero-tile mob-hero-expand-tile" type="button">
                <span class="mob-expand-plus">+${hiddenHeroCount}</span>
                <span class="mob-hero-tile-name">更多英雄</span>
              </button>`
            : ''
        }
      </div>
    </div>
  `;

  const unclaimedTotalReward = unclaimedCount > 0 ? progressStore.getUnclaimedRewardTotal() : 0;
  const claimAllBarHtml =
    unclaimedCount > 0
      ? `
        <div class="claim-all-bar">
          <span class="claim-all-meta">
            <strong>${unclaimedCount} 项奖励待领取</strong>
            <span class="claim-all-sub">每日悬赏 · 全勤宝箱 · 成就里程碑一键全领</span>
          </span>
          <button id="btn-claim-all-quests" class="btn btn-ad claim-all-btn" type="button">
            ${ICONS.stardust(13)} 一键领取 +${unclaimedTotalReward}
          </button>
        </div>
      `
      : '';

  const mainContentHtml =
    lobbyTab === 'heroes'
      ? `
        <div class="lobby-stage">
          <div class="hero-showcase">
            <div class="showcase-top">
              <div class="showcase-title-col">
                <div class="showcase-name">${activeHero.name}</div>
                <div class="showcase-chips">
                  <span class="showcase-skin-pill">${activeSkin.name}</span>
                  ${activeHero.statBadges.map((b) => `<span class="stat-chip">${b}</span>`).join('')}
                </div>
              </div>
              <span class="rarity-badge ${rarityCls}">${activeHero.rarity}</span>
            </div>

            <div class="showcase-pedestal">
              ${renderFlankSlot(0)}
              <div class="showcase-hero-stage">
                <canvas class="showcase-canvas" data-portrait-hero="${activeHero.id}" data-portrait-skin="${activeSkin.id}" data-portrait-scale="2.18" data-w="188" data-h="210"></canvas>
              </div>
              ${renderFlankSlot(1)}
            </div>

            ${mobInlineSkinsHtml}

            <div class="skill-spotlight">
              <div class="skill-spot-head">
                <span>${ICONS.tagThunder(13)} 主动技 · ${activeHero.skill.name}</span>
                <span class="skill-spot-cd">CD ${activeHero.skill.cooldownSec}s</span>
              </div>
              <div class="skill-spot-desc">${activeHero.skill.description}</div>
            </div>

            ${mobHeroPoolHtml}

            <div class="skin-rail-wrap">
              <div class="mob-section-label">皮肤涂装</div>
              <div class="skin-rail">${skinSwatchesHtml}</div>
            </div>
          </div>

          <div class="lobby-right">
            <div class="mob-section-label">选择英雄</div>
            <div class="roster-grid">${rosterCardsHtml}</div>
            ${chapterStripHtml}
            ${mobModeTabsHtml}
            ${crisisBarHtml}
            ${mobChapterBannerHtml}
            ${resumeBannerHtml}
            <div class="launch-dock">
              <div class="launch-hint">
                <strong style="color:#e2e8f0;">${
                  selectedDailyChallenge
                    ? `⚡ 每日异变特训 · ${dailyHero.name} × ${dailyChapter.name}（12波 · 固定种子）`
                    : selectedEndless
                      ? '∞ 无尽突围模式'
                      : `${CHAPTERS[selectedChapterId].name} · ${CHAPTERS[selectedChapterId].subtitle}`
                }</strong><span class="launch-ctrl-tip"><br/>${
                  selectedDailyChallenge
                    ? `${dailySpec.boon.name}（${dailySpec.boon.desc}）· ${dailySpec.risk.name}`
                    : !heroUnlocked
                      ? `解锁条件：${heroInfo.statusText}（${Math.round(heroInfo.ratio * 100)}%）`
                      : !skinUnlocked
                        ? `预览「${activeSkin.name}」：${skinInfo.statusText} · 点击左侧「获取皮肤」查看兑换方式`
                        : isTouchMode
                          ? '单指滑动走位 · 点击右下键释放主动技'
                          : 'WASD / 方向键走位 · 空格释放主动技'
                }</span>
              </div>
              <div class="btn-row">${ctaHtml}</div>
            </div>
          </div>
        </div>
      `
      : lobbyTab === 'talents'
        ? `
          ${talentToolbarHtml}
          <div class="talent-grid">${talentsHtml}</div>
          <div class="launch-dock subpage-back-dock">
            <div class="launch-hint">每局结算自动发放 <strong style="color:#f3e8ff;">星尘</strong>，支持随时免费单级回退或一键全洗重新分配</div>
            <button id="btn-back-heroes" class="btn btn-primary">${ICONS.play(13)} 返回选人出战</button>
          </div>
        `
        : lobbyTab === 'codex'
          ? `
            <div class="codex-bar">
              <div class="nav-tabs codex-subtabs">
                <button class="nav-tab ${codexSubTab === 'weapons' ? 'active' : ''}" type="button" data-codex-tab="weapons">武器 (${codexWeaponsCount}/${WEAPON_LIST.length})</button>
                <button class="nav-tab ${codexSubTab === 'enemies' ? 'active' : ''}" type="button" data-codex-tab="enemies">妖灵 (${codexEnemiesCount}/${codexEnemyKeys.length})</button>
                <button class="nav-tab ${codexSubTab === 'blessings' ? 'active' : ''}" type="button" data-codex-tab="blessings">祝福 (${codexBlessingsCount}/${BLESSINGS.length})</button>
                <button class="nav-tab ${codexSubTab === 'music' ? 'active' : ''}" type="button" data-codex-tab="music">${ICONS.music(12)} 原声 (${MUSIC_CATALOG.length * 3 + BONUS_COMBAT_CATALOG.length})</button>
              </div>
              <div class="codex-bar-right">
                <button id="btn-open-resonance-guide" class="btn btn-cyan codex-guide-btn" type="button">⚡ 共鸣配方</button>
                <span class="pill codex-progress-pill">收录 <strong>${codexTotalDiscovered}/${codexTotalAll}</strong> <span class="codex-pct-tag">${codexPct}%</span></span>
              </div>
            </div>
            ${codexFilterBarHtml}
            ${
              codexSubTab === 'music'
                ? (() => {
                    const curTheme = sound.getMusicTheme();
                    const curMode = sound.getMusicMode();
                    const curPhase = sound.getBossPhase();
                    const curTitle = sound.getCurrentTrackTitle();
                    const curBpm = sound.getCurrentBpm();
                    const modeTag =
                      curMode === 'boss'
                        ? `Boss P${curPhase}`
                        : curMode === 'combat'
                          ? '战斗'
                          : '大厅';
                    const cards = codexMusicFilter === 'endless'
                      ? ''
                      : MUSIC_CATALOG.map((entry) => {
                      const accent =
                        entry.theme === 'endless' ? '#fbbf24' : CHAPTERS[entry.theme].accentColor;
                      const btn = (
                        label: string,
                        mode: Exclude<BgmMode, 'silent'>,
                        phase: 1 | 2 | 3 = 1,
                      ) => {
                        const isPlaying =
                          curTheme === entry.theme &&
                          curMode === mode &&
                          (mode !== 'boss' || curPhase === phase);
                        return `<button class="btn ${isPlaying ? 'btn-cyan' : 'btn-ghost'} jukebox-track-btn ${isPlaying ? 'playing' : ''}" type="button" data-preview-theme="${entry.theme}" data-preview-mode="${mode}" data-preview-phase="${phase}">${isPlaying ? '▶ ' : ''}${label}</button>`;
                      };
                      return `
                        <div class="jukebox-card ${curTheme === entry.theme ? 'active' : ''}" style="--jb-accent:${accent}">
                          <div class="jukebox-head">
                            <span class="jukebox-emblem">${getChapterEmblemSvg(entry.theme, 40)}</span>
                            <div class="jukebox-meta">
                              <div class="jukebox-title-row">
                                <strong class="jukebox-map">${entry.mapName}</strong>
                                <span class="jukebox-style" style="color:${accent};border-color:${accent}55">${entry.styleTag}</span>
                              </div>
                              <div class="jukebox-inst">${entry.instruments}</div>
                            </div>
                          </div>
                          <div class="jukebox-boss-note">
                            <strong style="color:${accent}">★ ${entry.bossTitle}</strong>：${entry.bossDesc}
                          </div>
                          <div class="jukebox-btn-row">
                            ${btn(`大厅·${entry.menuTitle}`, 'menu')}
                            ${btn(`战斗·${entry.combatTitle}`, 'combat')}
                            ${btn('Boss P1', 'boss', 1)}
                            ${btn('Boss P2', 'boss', 2)}
                            ${btn('Boss P3', 'boss', 3)}
                          </div>
                        </div>
                      `;
                    }).join('');
                    const bonusCards = codexMusicFilter === 'chapter'
                      ? ''
                      : BONUS_COMBAT_CATALOG.map((bt) => {
                      const isPlaying = curTheme === bt.theme && curMode === 'combat';
                      return `
                        <div class="jukebox-card ${isPlaying ? 'active' : ''}" style="--jb-accent:${bt.accentColor}">
                          <div class="jukebox-head">
                            <span class="jukebox-emblem" style="display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:10px;background:${bt.accentColor}22;border:1px solid ${bt.accentColor}66;font-size:18px;">🎧</span>
                            <div class="jukebox-meta">
                              <div class="jukebox-title-row">
                                <strong class="jukebox-map">${bt.title}</strong>
                                <span class="jukebox-style" style="color:${bt.accentColor};border-color:${bt.accentColor}55">${bt.styleTag}</span>
                              </div>
                              <div class="jukebox-inst">${bt.instruments}</div>
                            </div>
                          </div>
                          <div class="jukebox-boss-note">
                            <strong style="color:${bt.accentColor}">★ ${bt.subtitle}</strong>：${bt.desc}
                          </div>
                          <div class="jukebox-btn-row">
                            <button class="btn ${isPlaying ? 'btn-cyan' : 'btn-ghost'} jukebox-track-btn ${isPlaying ? 'playing' : ''}" type="button" data-preview-theme="${bt.theme}" data-preview-mode="combat" data-preview-phase="1">${isPlaying ? '▶ ' : ''}试听 · ${bt.title}</button>
                          </div>
                        </div>
                      `;
                    }).join('');
                    return `
                      <div class="jukebox-now-bar">
                        <div class="jukebox-now-info">
                          <span class="jukebox-now-dot"></span>
                          <span>正在播放：<strong style="color:#fef08a;">《${curTitle}》</strong> · ${modeTag} · <span style="font-family:var(--font-mono);color:#67e8f9;">${curBpm} BPM</span> · <span style="color:#94a3b8;font-size:11px;">无尽模式每 5 层自动切换战曲</span></span>
                        </div>
                        <button id="btn-jukebox-reset" class="btn btn-ghost" style="padding:5px 11px;font-size:11.5px;" type="button">恢复默认大厅音乐</button>
                      </div>
                      <div class="jukebox-grid">${cards}${bonusCards}</div>
                    `;
                  })()
                : `<div class="codex-grid">${codexCardsHtml}</div>`
            }
          `
          : `
            <div class="codex-bar">
              <div class="nav-tabs codex-subtabs">
                <button class="nav-tab ${questSubTab === 'daily' ? 'active' : ''}" type="button" data-quest-tab="daily">
                  每日悬赏 (${dailyCompletedCount}/${questItems.length})${dailyUnclaimedCount + sevenDayUnclaimed > 0 ? `<span class="tab-dot">${dailyUnclaimedCount + sevenDayUnclaimed}</span>` : ''}
                </button>
                <button class="nav-tab ${questSubTab === 'milestones' ? 'active' : ''}" type="button" data-quest-tab="milestones">
                  成就 (${milestoneCompletedCount}/${milestoneItems.length})${milestoneUnclaimedCount > 0 ? `<span class="tab-dot">${milestoneUnclaimedCount}</span>` : ''}
                </button>
                <button class="nav-tab ${questSubTab === 'endless' ? 'active' : ''}" type="button" data-quest-tab="endless">
                  无尽榜
                </button>
                <button class="nav-tab ${questSubTab === 'career' ? 'active' : ''}" type="button" data-quest-tab="career">
                  生涯档案
                </button>
              </div>
              <span class="pill">今日刷新 <strong>${snap.daily.dateKey}</strong></span>
            </div>
            ${claimAllBarHtml}
            ${
              questSubTab === 'daily'
                ? `<div class="ach-page-scroll">${dailyCheckInBannerHtml}${dailyChallengeBannerHtml}${sevenDayHtml}${dailyChestHtml}<div class="quest-list">${questsHtml}</div></div>`
                : questSubTab === 'milestones'
                  ? `<div class="ach-page-scroll">${milestoneOverviewBannerHtml}${milestoneFilterBarHtml}<div class="quest-list milestone-list">${milestonesHtml}</div></div>`
                  : questSubTab === 'career'
                    ? careerPanelHtml
                    : `
                    <div class="lb-panel" style="flex:1;">
                      <div class="side-section-title" style="margin-bottom:4px;">ENDLESS LEADERBOARD // 无尽突围榜</div>
                      ${endlessLbHtml}
                    </div>
                  `
            }
            <div class="launch-dock subpage-back-dock">
              <div class="launch-hint">
                ${
                  questSubTab === 'milestones'
                    ? `星穹功勋已完成 <strong style="color:#fde047;">${milestoneCompletedCount}/${milestoneItems.length}</strong> 项 · 功勋点 <strong style="color:#c4b5fd;">${rankInfo.points}</strong> · 当前称号「${rankInfo.equippedTitle.titleName}」`
                    : `每日悬赏每日刷新（${snap.daily.dateKey}）· 今日剩余强力英雄免费试玩 <strong>${remainingTrials}/${DAILY_HERO_TRIAL_LIMIT}</strong> 次`
                }
              </div>
              <button id="btn-back-heroes" class="btn btn-primary">${ICONS.play(13)} 返回选人出战</button>
            </div>
          `;

  const bgmPct = Math.round(sound.getBgmVolume() * 100);
  const sfxPct = Math.round(sound.getSfxVolume() * 100);

  const settingsPaneHtml =
    settingsTab === 'graphics'
      ? `
        <div class="setting-row">
          <div class="setting-meta">
            <div class="setting-name">画面品质</div>
            <div class="setting-sub">低功耗或发热设备可切换流畅模式</div>
          </div>
          <button id="btn-toggle-quality" class="btn btn-cyan" style="padding:6px 12px;font-size:12px;" type="button">
            ${snap.qualityMode === 'eco' ? '流畅省电' : '高清画质'}
          </button>
        </div>
        <div class="setting-row setting-row-stack">
          <div class="setting-meta">
            <div class="setting-name">帧率上限</div>
            <div class="setting-sub">按屏幕刷新率选择更跟手的画面帧率</div>
          </div>
          <div class="fps-seg-group" role="group" aria-label="帧率上限">
            ${([60, 90, 120] as const)
              .map(
                (fps) =>
                  `<button class="btn ${snap.targetFps === fps ? 'btn-cyan' : 'btn-ghost'} fps-seg-btn" type="button" data-set-fps="${fps}">${fps}帧</button>`,
              )
              .join('')}
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-meta">
            <div class="setting-name">伤害数字显示</div>
            <div class="setting-sub">关闭后视野更清爽，仍保留共鸣与技能提示</div>
          </div>
          <button id="btn-toggle-dmg-num" class="btn ${progressStore.getShowDamageNumbers() ? 'btn-cyan' : 'btn-ghost'}" style="padding:6px 12px;font-size:12px;" type="button">
            ${progressStore.getShowDamageNumbers() ? '开启' : '已关闭'}
          </button>
        </div>
        <div class="setting-row">
          <div class="setting-meta">
            <div class="setting-name">打击镜头震动</div>
            <div class="setting-sub">暴击、大招与重武器命中时的镜头反馈</div>
          </div>
          <button id="btn-toggle-shake" class="btn ${progressStore.getScreenShakeEnabled() ? 'btn-cyan' : 'btn-ghost'}" style="padding:6px 12px;font-size:12px;" type="button">
            ${progressStore.getScreenShakeEnabled() ? '开启' : '已关闭'}
          </button>
        </div>
        <div class="setting-row">
          <div class="setting-meta">
            <div class="setting-name">显示实时帧率</div>
            <div class="setting-sub">战斗界面右上角显示当前帧率状态</div>
          </div>
          <button id="btn-toggle-perf" class="btn ${progressStore.getShowPerfOverlay() ? 'btn-cyan' : 'btn-ghost'}" style="padding:6px 12px;font-size:12px;" type="button">
            ${progressStore.getShowPerfOverlay() ? '开启' : '已关闭'}
          </button>
        </div>
      `
      : settingsTab === 'audio'
        ? `
          <div class="setting-row setting-row-stack">
            <div class="setting-meta">
              <div class="setting-name">背景音乐（<strong id="val-bgm-pct">${bgmPct}%</strong>）</div>
              <div class="setting-sub">大厅、关卡战斗与首领战专属配乐</div>
            </div>
            <div class="vol-control">
              <input id="slider-bgm" class="vol-slider" type="range" min="0" max="100" step="5" value="${bgmPct}" />
              <button id="btn-setting-bgm" class="btn ${sound.isBgmEnabled() ? 'btn-cyan' : 'btn-ghost'}" style="padding:5px 10px;font-size:11.5px;" type="button">
                ${sound.isBgmEnabled() ? '开启' : '关闭'}
              </button>
            </div>
          </div>
          <div class="setting-row setting-row-stack">
            <div class="setting-meta">
              <div class="setting-name">战斗与界面音效（<strong id="val-sfx-pct">${sfxPct}%</strong>）</div>
              <div class="setting-sub">挥砍打击、元素共鸣、拾取金币与点击反馈</div>
            </div>
            <div class="vol-control">
              <input id="slider-sfx" class="vol-slider" type="range" min="0" max="100" step="5" value="${sfxPct}" />
              <button id="btn-setting-sfx" class="btn ${sound.isSfxEnabled() ? 'btn-cyan' : 'btn-ghost'}" style="padding:5px 10px;font-size:11.5px;" type="button">
                ${sound.isSfxEnabled() ? '开启' : '关闭'}
              </button>
            </div>
          </div>
        `
        : settingsTab === 'controls'
          ? `
            <div class="setting-row">
              <div class="setting-meta">
                <div class="setting-name">大招按键位置</div>
                <div class="setting-sub">适配左手或右手拇指点击习惯</div>
              </div>
              <button id="btn-toggle-skill-hand" class="btn btn-cyan" style="padding:6px 12px;font-size:12px;" type="button">
                ${progressStore.getSkillHand() === 'left' ? '左手区域（左）' : '右手区域（右）'}
              </button>
            </div>
            <div class="setting-row">
              <div class="setting-meta">
                <div class="setting-name">触觉震动反馈</div>
                <div class="setting-sub">移动端释放大招、武器升阶与破盾轻震</div>
              </div>
              <button id="btn-toggle-haptics" class="btn ${progressStore.getHapticsEnabled() ? 'btn-cyan' : 'btn-ghost'}" style="padding:6px 12px;font-size:12px;" type="button">
                ${progressStore.getHapticsEnabled() ? '开启' : '已关闭'}
              </button>
            </div>
            <div class="setting-controls-card">
              <div class="setting-controls-title">操作说明</div>
              <div class="setting-controls-grid">
                <div><strong>键鼠 / 桌面端</strong><span>WASD 或方向键走位 · 空格释放奥义 · Esc 暂停</span></div>
                <div><strong>触屏 / 移动端</strong><span>单指滑动摇杆走位 · 点击大招键释放奥义</span></div>
              </div>
            </div>
          `
          : (() => {
              const cs = cloudSave.getStatusSnapshot();
              const csBadge =
                cs.status === 'synced'
                  ? { cls: 'is-synced', text: '已同步' }
                  : cs.status === 'syncing'
                    ? { cls: 'is-syncing', text: '同步中...' }
                    : cs.status === 'pending'
                      ? { cls: 'is-pending', text: '待同步' }
                      : cs.status === 'error'
                        ? { cls: 'is-error', text: '同步异常' }
                        : !cs.supported
                          ? { cls: 'is-local', text: '本地模式' }
                          : { cls: 'is-pending', text: '等待同步' };
              const csSub = !cs.supported
                ? '当前为网页环境；在 TapTap 客户端登录后自动开启手机 / iPad / 电脑三端云存档互通'
                : cs.status === 'error' && cs.lastError
                  ? `上次同步失败：${cs.lastError}（本地进度已安全保存，可手动重试）`
                  : cs.lastSyncedAtMs > 0
                    ? `最近同步 ${formatClockTime(cs.lastSyncedAtMs)} · ${cs.cloudSummary || cs.diagnosticNote || '同账号换机自动无损合并进度'}`
                    : cs.diagnosticNote
                      ? `${cs.diagnosticNote} · 请先在有进度的设备上点击「立即上传云端」`
                      : '同 TapTap 账号跨手机 / iPad / 电脑自动同步 · 永不覆盖已解锁英雄与皮肤';
              const csDisabled = !cs.supported || cs.status === 'syncing';
              return `
            <div class="setting-row setting-row-stack cloud-save-card">
              <div class="setting-meta">
                <div class="setting-name cloud-save-head">
                  <span>TapTap 云存档</span>
                  <span class="cloud-status-pill ${csBadge.cls}">${csBadge.text}</span>
                </div>
                <div class="setting-sub">${csSub}</div>
              </div>
              <div class="setting-btn-group">
                <button id="btn-cloud-upload" class="btn btn-cyan" style="padding:5px 10px;font-size:11.5px;" type="button" ${csDisabled ? 'disabled' : ''}>立即上传云端</button>
                <button id="btn-cloud-pull" class="btn btn-ghost" style="padding:5px 10px;font-size:11.5px;" type="button" ${csDisabled ? 'disabled' : ''}>拉取并合并</button>
              </div>
            </div>
            <div class="setting-row setting-row-stack">
              <div class="setting-meta">
                <div class="setting-name">存档备份与恢复</div>
                <div class="setting-sub">通过存档码在换机或清缓存后找回全部进度</div>
              </div>
              <div class="setting-btn-group">
                <button id="btn-export-save-code" class="btn ${saveCodePanelMode === 'export' ? 'btn-cyan' : 'btn-ghost'}" style="padding:5px 10px;font-size:11.5px;" type="button">导出存档码</button>
                <button id="btn-import-save-code-open" class="btn ${saveCodePanelMode === 'import' ? 'btn-cyan' : 'btn-ghost'}" style="padding:5px 10px;font-size:11.5px;" type="button">导入存档码</button>
              </div>
            </div>
            ${
              saveCodePanelMode === 'export'
                ? `
              <div class="save-code-panel">
                <div class="save-code-hint">复制下方存档码并妥善保存（如备忘录），换设备后可随时导入恢复进度：</div>
                <textarea id="save-code-export-box" class="save-code-textarea" readonly rows="3">${progressStore.exportSaveCode()}</textarea>
                <div class="save-code-actions">
                  <button id="btn-copy-save-code" class="btn btn-cyan" type="button" style="padding:6px 12px;font-size:12px;">一键复制存档码</button>
                  <button id="btn-close-save-code" class="btn btn-ghost" type="button" style="padding:6px 10px;font-size:12px;">收起</button>
                </div>
              </div>
            `
                : saveCodePanelMode === 'import'
                  ? `
              <div class="save-code-panel">
                <div class="save-code-hint">粘贴以 <code>CBB1:</code> 开头的完整存档码，校验通过后将覆盖当前进度：</div>
                <textarea id="save-code-import-box" class="save-code-textarea" rows="3" placeholder="在此粘贴 CBB1:... 存档码"></textarea>
                <div class="save-code-actions">
                  <button id="btn-apply-save-code" class="btn btn-primary" type="button" style="padding:6px 12px;font-size:12px;">校验并导入</button>
                  <button id="btn-close-save-code" class="btn btn-ghost" type="button" style="padding:6px 10px;font-size:12px;">取消</button>
                </div>
              </div>
            `
                  : ''
            }
            <div class="setting-row setting-row-stack">
              <div class="setting-meta">
                <div class="setting-name">适龄提示与隐私协议</div>
                <div class="setting-sub">猫刃突围 V1.50 · 本地进度自动保护</div>
              </div>
              <div class="setting-btn-group">
                <button id="btn-open-age-from-settings" class="btn btn-ghost" style="padding:5px 10px;font-size:11.5px;" type="button">12+ 说明</button>
                <button id="btn-open-privacy" class="btn btn-cyan" style="padding:5px 10px;font-size:11.5px;" type="button">隐私政策</button>
              </div>
            </div>
            <div class="setting-row setting-danger-row">
              <div class="setting-meta">
                <div class="setting-name" style="color:#fecdd3;">重置本地进度</div>
                <div class="setting-sub">清空所有英雄、天赋、图鉴与通关记录（不可撤销）</div>
              </div>
              <button id="btn-reset-save" class="btn ${confirmResetPending ? 'btn-danger' : 'btn-ghost'}" style="padding:6px 12px;font-size:12px;flex-shrink:0;" type="button">
                ${confirmResetPending ? '再次点击确认清空' : '重置存档'}
              </button>
            </div>
            <div class="health-notice">${HEALTH_GAME_NOTICE}</div>
          `;
            })();

  const overwriteRunModalHtml =
    pendingNewRunOverwrite && savedRun
      ? (() => {
          const cp = savedRun.checkpoint;
          const rHero = HEROES[cp.activeHeroId]?.name ?? '星刃猫侠';
          const rWave = cp.waveIndex + 1;
          const rCh = CHAPTERS[cp.chapterId];
          const rMode = cp.endlessMode
            ? `∞ 无尽第 ${rWave} 层`
            : `${rCh?.name ?? '主线'} · 第 ${rWave}/${rCh?.waves.length ?? 12} 波`;
          const rStage =
            cp.resumePhase === 'shop'
              ? '星穹军械库'
              : cp.resumePhase === 'blessing'
                ? '金色祝福选择'
                : '波次开战前';
          const savedDeltaKills = Math.max(0, cp.totalKills - savedRun.settlement.recordedKills);
          const savedWillSettle = savedDeltaKills > 0 || cp.waveIndex > 0;
          const savedPendingDust = savedWillSettle
            ? Math.max(
                0,
                calculateRunStardust(cp.totalKills, cp.waveIndex + 1, false) -
                  savedRun.settlement.recordedStardust,
              )
            : 0;
          const targetHeroName = HEROES[pendingNewRunOverwrite.heroId]?.name ?? '星刃猫侠';
          const targetModeLabel =
            selectedEndless && progressStore.isEndlessUnlocked()
              ? '∞ 无尽突围'
              : `${CHAPTERS[selectedChapterId].name}（${CHAPTERS[selectedChapterId].waves.length}波）`;
          return `
            <div id="overwrite-run-backdrop" class="modal-backdrop">
              <div class="modal-card overwrite-run-modal">
                <div class="modal-header">
                  <div style="min-width:0;">
                    <div class="brand-title overwrite-modal-title">检测到未完成进度</div>
                    <div class="brand-code">开启新对局将覆盖已暂存的旧局断点</div>
                  </div>
                  <button id="btn-cancel-overwrite-run" class="btn btn-ghost" style="padding:5px 12px;font-size:12px;white-space:nowrap;flex-shrink:0;" type="button">取消</button>
                </div>

                <div class="pause-confirm-summary">
                  <div class="pause-summary-row is-loss">
                    <span class="pause-summary-badge">暂存旧局</span>
                    <span class="pause-summary-text"><strong>${rHero}</strong> · ${rMode} · ${rStage}（已击败 <strong style="color:#fde047;">${cp.totalKills}</strong> 只妖灵），开启新局后无法再续打此局。</span>
                  </div>
                  <div class="pause-summary-row is-keep">
                    <span class="pause-summary-badge">自动结算</span>
                    <span class="pause-summary-text">${
                      savedWillSettle
                        ? `开新局前会自动结算旧局 <strong style="color:#fde047;">+${savedPendingDust} 星尘</strong>${
                            savedDeltaKills > 0 ? ` 与 <strong style="color:#e2e8f0;">${savedDeltaKills}</strong> 累计击败` : ''
                          }，武器熟练度、每日悬赏与成就全部保留。`
                        : '旧局尚无新增未结算击败，覆盖不会影响已有的局外星尘与养成进度。'
                    }</span>
                  </div>
                </div>

                <div class="pause-confirm-tip">
                  新对局目标：<strong style="color:#f8fafc;">${targetHeroName}</strong> · ${targetModeLabel}${
                    pendingNewRunOverwrite.isTrial ? '（将消耗今日免费试玩 1 次）' : ''
                  }
                </div>

                <div class="pause-confirm-actions">
                  <button id="btn-confirm-overwrite-run" class="btn btn-danger" type="button">${
                    savedPendingDust > 0
                      ? `结算旧局并开新局 (+${savedPendingDust}星尘)`
                      : '覆盖旧局并开新局'
                  }</button>
                  <button id="btn-overwrite-resume-saved" class="btn btn-cyan" type="button">${ICONS.play(12)} 继续上次突围</button>
                </div>
              </div>
            </div>
          `;
        })()
      : '';

  const settingsModalHtml = settingsOpen
    ? `
      <div class="modal-backdrop">
        <div class="modal-card settings-modal-card">
          <div class="modal-header">
            <div class="brand-title" style="font-size:20px;">游戏设置</div>
            <button id="btn-close-settings" class="btn btn-ghost" style="padding:6px 12px;" type="button">关闭</button>
          </div>
          <div class="settings-tabs" role="tablist" aria-label="设置分类">
            ${(
              [
                { id: 'graphics', label: '🖥️ 画面' },
                { id: 'audio', label: '🔊 音频' },
                { id: 'controls', label: '🎮 操控' },
                { id: 'account', label: '💾 存档' },
              ] as const
            )
              .map(
                (t) =>
                  `<button class="settings-tab-btn ${settingsTab === t.id ? 'active' : ''}" type="button" role="tab" aria-selected="${settingsTab === t.id}" data-settings-tab="${t.id}">${t.label}</button>`,
              )
              .join('')}
          </div>
          <div class="settings-pane">
            ${settingsPaneHtml}
          </div>
        </div>
      </div>
    `
    : '';

  const loadoutModalHtml =
    loadoutPickerSlot !== null
      ? (() => {
          const currentWid = heroLoadout[loadoutPickerSlot];
          const cards = WEAPON_LIST.map((w) => {
            const unlocked = progressStore.isWeaponUnlockedForLoadout(w.id, inspectedHeroId);
            const m = progressStore.getWeaponMastery(w.id);
            const isEquipped = w.id === currentWid;
            const isMax = m.level >= WEAPON_MASTERY_MAX_LEVEL;
            const cost = progressStore.getWeaponMasteryUpgradeCost(w.id);
            const canUp = unlocked && progressStore.canUpgradeWeaponMastery(w.id);
            const nextKillTarget = isMax ? m.kills : WEAPON_MASTERY_KILL_MILESTONES[m.level];
            const bonusDmg = (m.level - 1) * 6;
            const bonusCrit = (m.level - 1) * 2;
            const tier: WeaponTier = isMax ? 2 : 1;
            const elemBadge = w.element
              ? `<span style="font-size:10px;padding:1px 5px;border-radius:3px;margin-left:5px;color:${ELEMENT_META[w.element].color};background:${ELEMENT_META[w.element].bg};border:1px solid ${ELEMENT_META[w.element].color}44;">${ELEMENT_META[w.element].short}·${ELEMENT_META[w.element].label}</span>`
              : '';
            const evoHint = w.evolutionT3 ? ` · 3阶质变：${w.evolutionT3}` : '';
            return `
              <div class="loadout-card ${isEquipped ? 'equipped' : ''} ${unlocked ? '' : 'locked'}">
                <div class="loadout-card-top">
                  <div class="loadout-thumb-box">
                    <canvas class="loadout-thumb" data-weapon-thumb="${w.id}" data-weapon-tier="${tier}" data-w="74" data-h="46"></canvas>
                  </div>
                  <div class="loadout-card-meta">
                    <div class="loadout-card-name" style="color:${unlocked ? w.color : '#64748b'}">${w.name}${elemBadge}</div>
                    <div class="loadout-card-lv ${isMax ? 'max' : ''}">${isMax ? '★ Lv.5 传家宝（开局2阶）' : `熟练 Lv.${m.level}/${WEAPON_MASTERY_MAX_LEVEL} · ${m.kills}/${nextKillTarget}`}</div>
                  </div>
                </div>
                <div class="loadout-card-desc">${unlocked ? (bonusDmg > 0 ? `加成：伤害+${bonusDmg}% · 暴击+${bonusCrit}%${evoHint}` : `${w.description}${evoHint}`) : '局内军械库获得过即可带出装备'}</div>
                <div class="loadout-card-actions">
                  ${
                    unlocked
                      ? `<button class="btn ${isEquipped ? 'btn-ghost' : 'btn-primary'} loadout-btn" type="button" data-pick-loadout="${w.id}" ${isEquipped ? 'disabled' : ''}>${isEquipped ? '已装配' : '装配'}</button>
                         ${
                           !isMax
                             ? `<button class="btn btn-cyan loadout-btn" type="button" data-upgrade-mastery="${w.id}" ${canUp ? '' : 'disabled'}>${ICONS.stardust(11)} ${cost} 升阶</button>`
                             : `<span class="loadout-max-tag">已满阶</span>`
                         }`
                      : `<span class="loadout-lock-tag">${ICONS.lock(11)} 未收录</span>`
                  }
                </div>
              </div>
            `;
          }).join('');
          return `
            <div class="modal-backdrop" style="z-index:48;">
              <div class="modal-card loadout-modal">
                <div class="modal-header loadout-modal-header">
                  <div class="loadout-header-title">
                    <div class="brand-title loadout-title-txt">军械配装 · ${loadoutPickerSlot === 0 ? '左槽' : '右槽'}</div>
                    <div class="brand-code">局内收录武器可自由带入开局 · 满级 Lv.5 传家宝开局即为二阶</div>
                  </div>
                  <div class="loadout-header-actions">
                    <span class="pill stardust-pill">${ICONS.stardust(13)} <strong>${snap.stardust}</strong></span>
                    <button id="btn-reset-loadout" class="btn btn-ghost loadout-hdr-btn" type="button">默认</button>
                    <button id="btn-close-loadout" class="btn btn-ghost loadout-hdr-btn" type="button">关闭</button>
                  </div>
                </div>
                <div class="loadout-grid">${cards}</div>
              </div>
            </div>
          `;
        })()
      : '';

  const mobDrawerHtml =
    mobileDrawer === 'heroes'
      ? `
        <div class="mob-drawer-backdrop" id="mob-drawer-backdrop">
          <div class="modal-card mob-drawer-sheet">
            <div class="modal-header">
              <div>
                <div class="brand-title" style="font-size:18px;">选择出战英雄</div>
                <div class="brand-code">共 ${HERO_LIST.length} 位英雄 · 点击即切换展示与出战</div>
              </div>
              <button id="btn-close-mob-drawer" class="btn btn-ghost" style="padding:5px 12px;font-size:12px;" type="button">关闭</button>
            </div>
            <div class="mob-drawer-hero-grid">
              ${HERO_LIST.map((hero) => {
                const unlocked = progressStore.isHeroUnlocked(hero.id);
                const info = progressStore.getHeroUnlockInfo(hero.id);
                const isSel = hero.id === inspectedHeroId;
                return `
                  <button class="mob-drawer-hero-card ${isSel ? 'selected' : ''} ${unlocked ? '' : 'locked'}" type="button" data-drawer-hero="${hero.id}">
                    <canvas data-portrait-hero="${hero.id}" data-portrait-skin="${hero.defaultSkinId}" data-portrait-scale="0.92" data-w="64" data-h="60"></canvas>
                    <div class="mob-drawer-hero-name">${hero.name}</div>
                    <div class="mob-drawer-hero-skill">${hero.skill.name}</div>
                    <div class="mob-drawer-hero-state" style="color:${unlocked ? '#34d399' : '#fbbf24'}">${unlocked ? (isSel ? '✓ 当前出战' : hero.statBadges[0] ?? '已拥有') : info.statusText}</div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `
      : mobileDrawer === 'skins'
        ? `
          <div class="mob-drawer-backdrop" id="mob-drawer-backdrop">
            <div class="modal-card mob-drawer-sheet">
              <div class="modal-header">
                <div>
                  <div class="brand-title" style="font-size:18px;">${activeHero.name} · 涂装皮肤</div>
                  <div class="brand-code">切换皮肤仅改变角色外观，不影响武器配装</div>
                </div>
                <button id="btn-close-mob-drawer" class="btn btn-ghost" style="padding:5px 12px;font-size:12px;" type="button">关闭</button>
              </div>
              <div class="mob-drawer-skin-grid">
                ${skins
                  .map((skin) => {
                    const sUnlocked = progressStore.isSkinUnlocked(skin.id);
                    const sInfo = progressStore.getSkinUnlockInfo(skin.id);
                    const isSel = skin.id === inspectedSkinId;
                    return `
                      <button class="mob-drawer-skin-card ${isSel ? 'selected' : ''} ${sUnlocked ? '' : 'locked'}" type="button" data-drawer-skin="${skin.id}">
                        <canvas data-portrait-hero="${skin.heroId}" data-portrait-skin="${skin.id}" data-portrait-scale="1.05" data-w="80" data-h="74"></canvas>
                        <div class="mob-drawer-hero-name">${skin.name}</div>
                        <div class="mob-drawer-hero-state" style="color:${sUnlocked ? '#34d399' : '#fbbf24'}">${sUnlocked ? (isSel ? '✓ 已穿戴' : '点击穿戴') : sInfo.statusText}</div>
                      </button>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          </div>
        `
        : mobileDrawer === 'chapters'
          ? `
            <div class="mob-drawer-backdrop" id="mob-drawer-backdrop">
              <div class="modal-card mob-drawer-sheet">
                <div class="modal-header">
                  <div>
                    <div class="brand-title" style="font-size:18px;">选择出战关卡</div>
                    <div class="brand-code">点击切换章节主题地图 · 通关解锁更高难度与无尽模式</div>
                  </div>
                  <button id="btn-close-mob-drawer" class="btn btn-ghost" style="padding:5px 12px;font-size:12px;" type="button">关闭</button>
                </div>
                <div class="mob-drawer-chapter-list">
                  ${CHAPTER_LIST.map((ch) => {
                    const unlocked = progressStore.isChapterUnlocked(ch.id);
                    const isActive = !selectedEndless && !selectedDailyChallenge && selectedChapterId === ch.id;
                    return `
                      <button class="mob-drawer-chapter-card ${isActive ? 'selected' : ''} ${unlocked ? '' : 'locked'}" style="--ch-color:${ch.accentColor}" type="button" data-drawer-chapter="${ch.id}">
                        <span class="mob-drawer-ch-emblem">${getChapterEmblemSvg(ch.id, 44)}</span>
                        <span class="mob-drawer-ch-info">
                          <span class="mob-drawer-ch-head">
                            <span class="mob-ch-badge" style="color:${unlocked ? ch.accentColor : '#64748b'};border-color:${unlocked ? `${ch.accentColor}66` : 'rgba(148,163,184,0.3)'}">${ch.code} · ${ch.difficultyLabel} ${ch.difficultyStars}</span>
                            <span class="mob-drawer-ch-name">${ch.name}</span>
                          </span>
                          <span class="mob-drawer-ch-sub">${unlocked ? ch.subtitle : ch.unlockLabel}</span>
                        </span>
                        <span class="mob-drawer-ch-state ${isActive ? 'active' : ''}">
                          ${!unlocked ? `${ICONS.lock(12)} 未解锁` : isActive ? '✓ 出战中' : '切换 ›'}
                        </span>
                      </button>
                    `;
                  }).join('')}
                  <button id="btn-drawer-endless" class="mob-drawer-chapter-card ${selectedEndless && !selectedDailyChallenge ? 'selected' : ''} ${endlessUnlocked ? '' : 'locked'}" style="--ch-color:#fbbf24" type="button">
                    <span class="mob-drawer-ch-emblem">${getChapterEmblemSvg('endless', 44)}</span>
                    <span class="mob-drawer-ch-info">
                      <span class="mob-drawer-ch-head">
                        <span class="mob-ch-badge" style="color:${endlessUnlocked ? '#fbbf24' : '#64748b'};border-color:${endlessUnlocked ? 'rgba(251,191,36,0.55)' : 'rgba(148,163,184,0.3)'}">ENDLESS · ∞</span>
                        <span class="mob-drawer-ch-name">无尽突围</span>
                      </span>
                      <span class="mob-drawer-ch-sub">${endlessUnlocked ? `历史最高第 ${snap.bestEndlessWave} 波 · 极限冲榜挑战` : '任意通关第 1 章后解锁'}</span>
                    </span>
                    <span class="mob-drawer-ch-state ${selectedEndless && !selectedDailyChallenge ? 'active' : ''}">
                      ${!endlessUnlocked ? `${ICONS.lock(12)} 未解锁` : selectedEndless && !selectedDailyChallenge ? '✓ 出战中' : '切换 ›'}
                    </span>
                  </button>
                  <button id="btn-drawer-daily" class="mob-drawer-chapter-card ${selectedDailyChallenge ? 'selected' : ''}" style="--ch-color:#38bdf8" type="button">
                    <span class="mob-drawer-ch-emblem">${getChapterEmblemSvg('daily', 44)}</span>
                    <span class="mob-drawer-ch-info">
                      <span class="mob-drawer-ch-head">
                        <span class="mob-ch-badge" style="color:#67e8f9;border-color:rgba(56,189,248,0.6)">DAILY · ${dailyState.clearedToday ? '今日已破' : '免费试玩'}</span>
                        <span class="mob-drawer-ch-name">⚡ 每日特训</span>
                      </span>
                      <span class="mob-drawer-ch-sub">${dailyChapter.name} · ${dailyHero.name} · ${dailySpec.boon.name} × ${dailySpec.risk.name}</span>
                    </span>
                    <span class="mob-drawer-ch-state ${selectedDailyChallenge ? 'active' : ''}">
                      ${selectedDailyChallenge ? '✓ 出战中' : '切换 ›'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          `
          : '';

  const legalModalHtml = legalModal
    ? `
      <div class="modal-backdrop" style="z-index:50;">
        <div class="modal-card" style="width:min(520px,94%);">
          <div class="modal-header">
            <div class="brand-title" style="font-size:19px;">${legalModal === 'age' ? AGE_RATING_TITLE : PRIVACY_POLICY_TITLE}</div>
            <button id="btn-close-legal" class="btn btn-ghost" style="padding:6px 12px;">关闭</button>
          </div>
          <div class="legal-body">
            ${(legalModal === 'age' ? AGE_RATING_CONTENT : PRIVACY_POLICY_CONTENT)
              .map((line) => `<div>${line}</div>`)
              .join('')}
          </div>
        </div>
      </div>
    `
    : '';

  const enemyDetailModalHtml =
    inspectedEnemyKind !== null
      ? (() => {
          const kind = inspectedEnemyKind;
          const def = ENEMIES[kind];
          const meta = ENEMY_CODEX_META[kind];
          const seen = snap.codex.enemies.includes(kind);
          const idx = Math.max(0, codexEnemyKeys.indexOf(kind));
          const threatDiamonds = Array.from({ length: 5 }, (_, i) =>
            i < meta.threat
              ? `<span class="threat-pip filled" style="color:${def.isBoss ? '#fbbf24' : '#38bdf8'}">◆</span>`
              : `<span class="threat-pip">◇</span>`,
          ).join('');
          const habitatPills = meta.habitats
            .map((h) => `<span class="enemy-habitat-pill">${h}</span>`)
            .join('');
          return `
            <div class="modal-backdrop" id="enemy-detail-backdrop" style="z-index:50;">
              <div class="modal-card enemy-detail-modal ${def.isBoss ? 'is-boss' : ''}">
                <div class="modal-header enemy-detail-header">
                  <div class="enemy-detail-title-group">
                    <div class="enemy-detail-title-row">
                      <span class="enemy-detail-name" style="color:${seen ? def.color : '#cbd5e1'}">${seen ? def.name : '未知妖灵'}</span>
                      <span class="codex-enemy-badge ${def.isBoss ? 'boss' : ''}">${def.isBoss ? 'BOSS' : '普通'}</span>
                    </div>
                    <div class="enemy-detail-sub-row">
                      <span class="enemy-detail-role">${seen ? meta.role : '尚未遭遇'}</span>
                      <span class="enemy-detail-threat">威胁 ${threatDiamonds}</span>
                    </div>
                  </div>
                  <button id="btn-close-enemy-detail" class="btn btn-ghost" style="padding:5px 12px;font-size:12px;" type="button">关闭</button>
                </div>

                <div class="enemy-detail-stage" style="--enemy-accent:${seen ? def.color : '#64748b'}">
                  <canvas class="enemy-detail-stage-canvas" data-portrait-enemy="${kind}" data-enemy-seen="${seen ? '1' : '0'}" data-detail-stage="1" data-w="220" data-h="146"></canvas>
                  <span class="enemy-stage-tag">${seen ? 'LIVE // 实机姿态' : 'LOCKED // 神秘剪影'}</span>
                </div>

                <div class="enemy-detail-stats-grid">
                  <div class="enemy-stat-cell">
                    <span class="enemy-stat-k">基础生命</span>
                    <strong class="enemy-stat-v" style="color:#34d399">${def.baseHp}</strong>
                  </div>
                  <div class="enemy-stat-cell">
                    <span class="enemy-stat-k">基础攻击</span>
                    <strong class="enemy-stat-v" style="color:#fb7185">${def.damage}</strong>
                  </div>
                  <div class="enemy-stat-cell">
                    <span class="enemy-stat-k">移动速度</span>
                    <strong class="enemy-stat-v" style="color:#38bdf8">${def.speed}</strong>
                  </div>
                  <div class="enemy-stat-cell">
                    <span class="enemy-stat-k">击败赏金</span>
                    <strong class="enemy-stat-v" style="color:#fde047">${def.goldDrop}</strong>
                  </div>
                </div>

                <div class="enemy-detail-section">
                  <div class="enemy-detail-label">出没区域</div>
                  <div class="enemy-habitat-row">${habitatPills}</div>
                </div>

                ${
                  seen
                    ? `
                      <div class="enemy-detail-callout">
                        <div class="enemy-detail-label" style="color:#67e8f9;">实战对策</div>
                        <div class="enemy-detail-text">${meta.tactic}</div>
                      </div>
                      <div class="enemy-detail-section">
                        <div class="enemy-detail-label">妖灵档案</div>
                        <div class="enemy-detail-lore">${meta.lore}</div>
                      </div>
                    `
                    : `
                      <div class="enemy-detail-callout locked">
                        <div class="enemy-detail-label" style="color:#fbbf24;">收录线索</div>
                        <div class="enemy-detail-text">在上方出没区域的战斗中遭遇该妖灵后，即可解锁完整外形、妖灵档案与实战对策！</div>
                      </div>
                    `
                }

                <div class="enemy-detail-nav">
                  <button id="btn-enemy-prev" class="btn btn-ghost enemy-nav-btn" type="button">‹ 上一只</button>
                  <span class="enemy-nav-index">${idx + 1} / ${codexEnemyKeys.length}</span>
                  <button id="btn-enemy-next" class="btn btn-ghost enemy-nav-btn" type="button">下一只 ›</button>
                </div>
              </div>
            </div>
          `;
        })()
      : '';

  const weaponDetailModalHtml =
    inspectedWeaponId !== null && WEAPONS[inspectedWeaponId]
      ? (() => {
          const w = WEAPONS[inspectedWeaponId];
          const seen = snap.codex.weapons.includes(w.id);
          const elem = w.element ? ELEMENT_META[w.element] : null;
          const m = progressStore.getWeaponMastery(w.id);
          const isMax = m.level >= WEAPON_MASTERY_MAX_LEVEL;
          const nextTarget = isMax ? m.kills : WEAPON_MASTERY_KILL_MILESTONES[m.level];
          const masteryPct = isMax ? 100 : Math.min(100, Math.round((m.kills / Math.max(1, nextTarget)) * 100));
          const idx = Math.max(0, WEAPON_LIST.findIndex((item) => item.id === w.id));
          const synTagsHtml = w.tags
            .map((tag) => {
              const s = SYNERGIES[tag];
              return `<span class="enemy-habitat-pill" style="color:${s.color};border-color:${s.color}55">${getSynergyIconSvg(tag, 12)} ${s.name}</span>`;
            })
            .join('');
          const styleLabel = w.style === 'slash' ? '挥砍近战' : w.style === 'thrust' ? '突刺长柄' : '远程弹道';
          return `
            <div class="modal-backdrop" id="weapon-detail-backdrop" style="z-index:50;">
              <div class="modal-card enemy-detail-modal weapon-detail-modal">
                <div class="modal-header enemy-detail-header">
                  <div class="enemy-detail-title-group">
                    <div class="enemy-detail-title-row">
                      <span class="enemy-detail-name" style="color:${seen ? w.color : '#cbd5e1'}">${seen ? w.name : '未收录武器'}</span>
                      ${elem ? `<span class="elem-chip" style="color:${elem.color};background:${elem.bg};border-color:${elem.color}55">${elem.short}·${elem.label}</span>` : ''}
                    </div>
                    <div class="enemy-detail-sub-row">
                      <span class="enemy-detail-role">${styleLabel}</span>
                      <span>售价 ${w.price} 金币</span>
                    </div>
                  </div>
                  <button id="btn-close-weapon-detail" class="btn btn-ghost" style="padding:5px 12px;font-size:12px;" type="button">关闭</button>
                </div>

                <div class="enemy-detail-stage weapon-detail-stage" style="--enemy-accent:${w.color}">
                  <canvas class="weapon-detail-stage-canvas" data-weapon-thumb="${w.id}" data-weapon-tier="4" data-w="188" data-h="106"></canvas>
                  <span class="enemy-stage-tag">${seen ? 'TIER IV // 神阶涂装预览' : 'LOCKED // 军械库购入解锁'}</span>
                </div>

                <div class="enemy-detail-stats-grid">
                  <div class="enemy-stat-cell">
                    <span class="enemy-stat-k">基础伤害</span>
                    <strong class="enemy-stat-v" style="color:#fb923c">${w.baseDamage}</strong>
                  </div>
                  <div class="enemy-stat-cell">
                    <span class="enemy-stat-k">攻击间隔</span>
                    <strong class="enemy-stat-v" style="color:#38bdf8">${w.cooldownSec.toFixed(2)}s</strong>
                  </div>
                  <div class="enemy-stat-cell">
                    <span class="enemy-stat-k">基础暴击</span>
                    <strong class="enemy-stat-v" style="color:#fde047">${Math.round(w.critChance * 100)}%</strong>
                  </div>
                  <div class="enemy-stat-cell">
                    <span class="enemy-stat-k">有效射程</span>
                    <strong class="enemy-stat-v" style="color:#34d399">${w.range}</strong>
                  </div>
                </div>

                <div class="enemy-detail-section">
                  <div class="enemy-detail-label">所属羁绊与属性</div>
                  <div class="enemy-habitat-row">
                    ${synTagsHtml}
                    <button id="btn-weapon-to-resonance" class="btn btn-ghost" type="button" style="padding:2px 8px;font-size:11px;">⚡ 查看共鸣配方</button>
                  </div>
                </div>

                <div class="weapon-evo-grid">
                  <div class="weapon-evo-card t3">
                    <div class="weapon-evo-tag">★ 三阶紫色质变</div>
                    <div class="weapon-evo-text">${w.evolutionT3 ?? '大幅强化攻击范围与暴击伤害'}</div>
                  </div>
                  <div class="weapon-evo-card t4">
                    <div class="weapon-evo-tag">✦ 四阶神阶终极质变</div>
                    <div class="weapon-evo-text">${w.evolutionT4 ?? '解锁神阶终极弹道与无尽超限锻造'}</div>
                  </div>
                </div>

                <div class="enemy-detail-section">
                  <div class="prog-row" style="font-size:11.5px;">
                    <span class="enemy-detail-label" style="color:${isMax ? '#fde047' : '#cbd5e1'}">${isMax ? '★ Lv.5 传家宝已满阶（开局直接二阶）' : `熟练度 Lv.${m.level}/${WEAPON_MASTERY_MAX_LEVEL}（累计击败 ${m.kills}/${nextTarget}）`}</span>
                    <span style="font-family:var(--font-mono);color:#67e8f9;">${masteryPct}%</span>
                  </div>
                  <div class="prog-track"><div class="prog-fill" style="width:${masteryPct}%"></div></div>
                </div>

                <div class="enemy-detail-lore">${seen ? w.description : '在局内星穹军械库购买或合成该武器后即可永久收录图鉴，并可在英雄出战页自由装配带出。'}</div>

                <div class="enemy-detail-nav">
                  <button id="btn-weapon-prev" class="btn btn-ghost enemy-nav-btn" type="button">‹ 上一把</button>
                  <span class="enemy-nav-index">${idx + 1} / ${WEAPON_LIST.length}</span>
                  <button id="btn-weapon-next" class="btn btn-ghost enemy-nav-btn" type="button">下一把 ›</button>
                </div>
              </div>
            </div>
          `;
        })()
      : '';

  overlayRoot.innerHTML = `
    <div class="screen-shell lobby-shell" style="position:relative;">
      <div class="topbar lobby-topbar">
        <div class="brand-block">
          <div class="brand-title">猫刃突围</div>
          <span class="brand-code">V1.50</span>
          <button id="btn-lobby-title-badge" class="pill lobby-title-pill" type="button" title="点击切换星穹功勋称号" style="color:${rankInfo.equippedTitle.color};border-color:${rankInfo.equippedTitle.color}55;background:${rankInfo.equippedTitle.bg};">
            <span>${rankInfo.equippedTitle.icon}</span>
            <span>${rankInfo.equippedTitle.titleName}</span>
          </button>
        </div>

        <div class="nav-tabs lobby-nav-desktop">
          <button class="nav-tab ${lobbyTab === 'heroes' ? 'active' : ''}" type="button" data-lobby-tab="heroes">${ICONS.tagBlade(14)} 英雄出战</button>
          <button class="nav-tab ${lobbyTab === 'talents' ? 'active' : ''}" type="button" data-lobby-tab="talents">
            ${ICONS.stardust(14)} 星魂天赋${upgradeableTalentCount > 0 ? `<span class="tab-dot">${upgradeableTalentCount}</span>` : ''}
          </button>
          <button class="nav-tab ${lobbyTab === 'quests' ? 'active' : ''}" type="button" data-lobby-tab="quests">
            ${ICONS.scroll(14)} 悬赏榜单${unclaimedCount > 0 ? `<span class="tab-dot">${unclaimedCount}</span>` : ''}
          </button>
          <button class="nav-tab ${lobbyTab === 'codex' ? 'active' : ''}" type="button" data-lobby-tab="codex">${ICONS.book(14)} 图鉴</button>
        </div>

        <div class="topbar-right">
          <button id="btn-open-checkin" class="pill checkin-pill ${checkInState.canClaimBaseToday ? 'has-reward' : checkInState.canCatchUpDoubleToday ? 'can-double' : ''}" type="button" title="每日 7 日循环签到">
            ${ICONS.gift(13)}<span>签到</span>${
              checkInState.canClaimBaseToday
                ? '<span class="checkin-dot"></span>'
                : checkInState.canCatchUpDoubleToday
                  ? '<span class="checkin-x2">×2</span>'
                  : ''
            }
          </button>
          <span class="pill stardust-pill">${ICONS.stardust(14)} <strong>${snap.stardust}</strong></span>
          <span class="pill gold-pill topbar-best-wave">${ICONS.crown(14)} 最高 ${snap.bestWave} 波</span>
          <button id="btn-cadpa-badge" class="cadpa-badge" type="button" title="CADPA 适龄提示 12+">12+</button>
          <button id="btn-open-settings" class="hud-btn" type="button" title="游戏设置">${ICONS.settings(14)}</button>
        </div>
      </div>

      <div class="lobby-body ${lobbyTab === 'heroes' ? 'is-heroes' : 'is-subpage'}">
        ${mainContentHtml}
      </div>

      <nav class="mobile-bottom-nav" aria-label="主导航">
        <button class="mob-nav-btn ${lobbyTab === 'heroes' ? 'active' : ''}" type="button" data-lobby-tab="heroes">${ICONS.tagBlade(16)}<span>出战</span></button>
        <button class="mob-nav-btn ${lobbyTab === 'talents' ? 'active' : ''}" type="button" data-lobby-tab="talents">
          ${ICONS.stardust(16)}<span>天赋</span>${upgradeableTalentCount > 0 ? `<span class="tab-dot">${upgradeableTalentCount}</span>` : ''}
        </button>
        <button class="mob-nav-btn ${lobbyTab === 'quests' ? 'active' : ''}" type="button" data-lobby-tab="quests">
          ${ICONS.scroll(16)}<span>悬赏</span>${unclaimedCount > 0 ? `<span class="tab-dot">${unclaimedCount}</span>` : ''}
        </button>
        <button class="mob-nav-btn ${lobbyTab === 'codex' ? 'active' : ''}" type="button" data-lobby-tab="codex">${ICONS.book(16)}<span>图鉴</span></button>
      </nav>

      ${mobDrawerHtml}
      ${checkInModalHtml}
      ${skinUnlockModalHtml}
      ${overwriteRunModalHtml}
      ${settingsModalHtml}
      ${loadoutModalHtml}
      ${enemyDetailModalHtml}
      ${weaponDetailModalHtml}
      ${buildResonanceGuideModalHtml()}
      ${legalModalHtml}
    </div>
  `;

  restoreScroll();

  if (lobbyTab === 'heroes') {
    bindPortraitCanvases();
    paintWeaponThumbs(overlayRoot);
  } else if (inspectedEnemyKind !== null) {
    bindPortraitCanvases();
  } else {
    portraitTargets = [];
    enemyPortraitTargets = [];
  }
  if ((lobbyTab === 'codex' && codexSubTab === 'weapons') || inspectedWeaponId !== null) paintWeaponThumbs(overlayRoot);
  if (lobbyTab === 'codex' && codexSubTab === 'enemies') paintEnemyThumbs(overlayRoot);

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-open-loadout]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      loadoutPickerSlot = Number(btn.dataset.openLoadout) === 1 ? 1 : 0;
      mobileDrawer = null;
      renderLobbyOverlay();
    });
  });

  const stepMobileChapter = (delta: -1 | 1): void => {
    const nextIdx = (curModeIdx + delta + modeOptions.length) % modeOptions.length;
    const target = modeOptions[nextIdx];
    if (!target.unlocked) {
      sound.playUiClick();
      showToast(target.lockMsg, true);
      return;
    }
    sound.playUiClick();
    if (target.key === 'daily') {
      selectedDailyChallenge = true;
      selectedEndless = false;
    } else if (target.key === 'endless') {
      selectedDailyChallenge = false;
      selectedEndless = true;
    } else {
      progressStore.selectChapter(target.key);
      selectedChapterId = target.key;
      selectedEndless = false;
      selectedDailyChallenge = false;
    }
    renderLobbyOverlay();
  };

  document.getElementById('btn-mob-mode-story')?.addEventListener('click', () => {
    sound.playUiClick();
    selectedEndless = false;
    selectedDailyChallenge = false;
    renderLobbyOverlay();
  });

  document.getElementById('btn-mob-mode-endless')?.addEventListener('click', () => {
    if (!progressStore.isEndlessUnlocked()) {
      sound.playUiClick();
      showToast('∞ 无尽突围：任意通关第 1 章后解锁', true);
      return;
    }
    sound.playUiClick();
    selectedEndless = true;
    selectedDailyChallenge = false;
    renderLobbyOverlay();
  });

  document.getElementById('btn-mob-mode-daily')?.addEventListener('click', () => {
    sound.playUiClick();
    selectedDailyChallenge = true;
    selectedEndless = false;
    renderLobbyOverlay();
  });

  document.getElementById('btn-mob-ch-prev')?.addEventListener('click', () => stepMobileChapter(-1));
  document.getElementById('btn-mob-ch-next')?.addEventListener('click', () => stepMobileChapter(1));

  document.getElementById('btn-open-chapter-drawer')?.addEventListener('click', () => {
    sound.playUiClick();
    mobileDrawer = 'chapters';
    renderLobbyOverlay();
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-drawer-chapter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.drawerChapter as ChapterId;
      if (!progressStore.isChapterUnlocked(cid)) {
        sound.playUiClick();
        showToast(`${CHAPTERS[cid].code} ${CHAPTERS[cid].name}：${CHAPTERS[cid].unlockLabel}`, true);
        return;
      }
      sound.playUiClick();
      progressStore.selectChapter(cid);
      selectedChapterId = cid;
      selectedEndless = false;
      selectedDailyChallenge = false;
      mobileDrawer = null;
      renderLobbyOverlay();
    });
  });

  document.getElementById('btn-drawer-endless')?.addEventListener('click', () => {
    if (!progressStore.isEndlessUnlocked()) {
      sound.playUiClick();
      showToast('∞ 无尽突围：任意通关第 1 章后解锁', true);
      return;
    }
    sound.playUiClick();
    selectedEndless = true;
    selectedDailyChallenge = false;
    mobileDrawer = null;
    renderLobbyOverlay();
  });

  document.getElementById('btn-drawer-daily')?.addEventListener('click', () => {
    sound.playUiClick();
    selectedDailyChallenge = true;
    selectedEndless = false;
    mobileDrawer = null;
    renderLobbyOverlay();
  });

  document.getElementById('btn-open-hero-drawer')?.addEventListener('click', () => {
    sound.playUiClick();
    mobileDrawer = 'heroes';
    renderLobbyOverlay();
  });

  document.getElementById('btn-open-hero-drawer-head')?.addEventListener('click', () => {
    sound.playUiClick();
    mobileDrawer = 'heroes';
    renderLobbyOverlay();
  });

  document.getElementById('btn-open-skin-drawer')?.addEventListener('click', () => {
    sound.playUiClick();
    mobileDrawer = 'skins';
    renderLobbyOverlay();
  });

  document.getElementById('btn-close-mob-drawer')?.addEventListener('click', () => {
    sound.playUiClick();
    mobileDrawer = null;
    renderLobbyOverlay();
  });

  document.getElementById('mob-drawer-backdrop')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) {
      sound.playUiClick();
      mobileDrawer = null;
      renderLobbyOverlay();
    }
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-drawer-hero]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      const hid = btn.dataset.drawerHero as HeroId;
      inspectedHeroId = hid;
      inspectedSkinId = progressStore.getSelectedSkinId(hid);
      if (progressStore.isHeroUnlocked(hid)) progressStore.selectHero(hid);
      mobileDrawer = null;
      renderLobbyOverlay();
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-drawer-skin]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      const sid = btn.dataset.drawerSkin!;
      inspectedSkinId = sid;
      if (progressStore.isSkinUnlocked(sid)) progressStore.selectSkin(inspectedHeroId, sid);
      mobileDrawer = null;
      renderLobbyOverlay();
    });
  });

  document.getElementById('btn-close-loadout')?.addEventListener('click', () => {
    sound.playUiClick();
    loadoutPickerSlot = null;
    renderLobbyOverlay();
  });

  document.getElementById('btn-reset-loadout')?.addEventListener('click', () => {
    sound.playUiClick();
    progressStore.resetHeroLoadout(inspectedHeroId);
    showToast('已恢复英雄默认双初始武器');
    renderLobbyOverlay();
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-pick-loadout]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (loadoutPickerSlot === null) return;
      const wid = btn.dataset.pickLoadout!;
      if (progressStore.setHeroLoadoutSlot(inspectedHeroId, loadoutPickerSlot, wid)) {
        sound.play('buy');
        showToast(`已装备「${WEAPONS[wid].name}」到${loadoutPickerSlot === 0 ? '左' : '右'}武装槽！`);
        loadoutPickerSlot = null;
        renderLobbyOverlay();
      }
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-upgrade-mastery]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const wid = btn.dataset.upgradeMastery!;
      if (progressStore.upgradeWeaponMastery(wid)) {
        const m = progressStore.getWeaponMastery(wid);
        sound.play('merge');
        showToast(
          m.level >= WEAPON_MASTERY_MAX_LEVEL
            ? `★「${WEAPONS[wid].name}」晋升 Lv.5 传家宝！开局直接二阶！`
            : `「${WEAPONS[wid].name}」熟练度提升至 Lv.${m.level}！`,
        );
        renderLobbyOverlay();
      }
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-codex-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      codexSubTab = btn.dataset.codexTab as CodexSubTab;
      inspectedEnemyKind = null;
      inspectedWeaponId = null;
      if (codexSubTab !== 'music' && jukeboxPreview !== null) {
        jukeboxPreview = null;
        syncMusicMode();
      }
      renderLobbyOverlay();
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-codex-weapon-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      codexWeaponFilter = (btn.dataset.codexWeaponFilter as CodexWeaponFilter) ?? 'all';
      renderLobbyOverlay();
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-codex-enemy-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      codexEnemyFilter = (btn.dataset.codexEnemyFilter as CodexEnemyFilter) ?? 'all';
      renderLobbyOverlay();
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-codex-blessing-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      codexBlessingFilter = (btn.dataset.codexBlessingFilter as CodexBlessingFilter) ?? 'all';
      renderLobbyOverlay();
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-codex-music-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      codexMusicFilter = (btn.dataset.codexMusicFilter as CodexMusicFilter) ?? 'all';
      renderLobbyOverlay();
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-settings-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      settingsTab = (btn.dataset.settingsTab as SettingsTab) ?? 'graphics';
      confirmResetPending = false;
      renderLobbyOverlay();
    });
  });

  document.getElementById('btn-open-resonance-guide')?.addEventListener('click', () => {
    sound.playUiClick();
    resonanceGuideOpen = true;
    renderLobbyOverlay();
  });
  bindResonanceGuideClose(() => renderLobbyOverlay());

  overlayRoot.querySelectorAll<HTMLElement>('[data-inspect-weapon]').forEach((card) => {
    const openDetail = () => {
      sound.playUiClick();
      inspectedWeaponId = card.dataset.inspectWeapon ?? null;
      renderLobbyOverlay();
    };
    card.addEventListener('click', openDetail);
    card.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        openDetail();
      }
    });
  });

  document.getElementById('btn-close-weapon-detail')?.addEventListener('click', () => {
    sound.playUiClick();
    inspectedWeaponId = null;
    renderLobbyOverlay();
  });

  document.getElementById('weapon-detail-backdrop')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) {
      sound.playUiClick();
      inspectedWeaponId = null;
      renderLobbyOverlay();
    }
  });

  document.getElementById('btn-weapon-to-resonance')?.addEventListener('click', () => {
    sound.playUiClick();
    resonanceGuideOpen = true;
    renderLobbyOverlay();
  });

  const stepInspectedWeapon = (delta: -1 | 1): void => {
    if (inspectedWeaponId === null) return;
    sound.playUiClick();
    const curIdx = Math.max(0, WEAPON_LIST.findIndex((item) => item.id === inspectedWeaponId));
    const nextIdx = (curIdx + delta + WEAPON_LIST.length) % WEAPON_LIST.length;
    inspectedWeaponId = WEAPON_LIST[nextIdx].id;
    renderLobbyOverlay();
  };

  document.getElementById('btn-weapon-prev')?.addEventListener('click', () => stepInspectedWeapon(-1));
  document.getElementById('btn-weapon-next')?.addEventListener('click', () => stepInspectedWeapon(1));

  overlayRoot.querySelectorAll<HTMLElement>('[data-inspect-enemy]').forEach((card) => {
    const openDetail = () => {
      sound.playUiClick();
      inspectedEnemyKind = card.dataset.inspectEnemy as EnemyKind;
      renderLobbyOverlay();
    };
    card.addEventListener('click', openDetail);
    card.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        openDetail();
      }
    });
  });

  document.getElementById('btn-close-enemy-detail')?.addEventListener('click', () => {
    sound.playUiClick();
    inspectedEnemyKind = null;
    renderLobbyOverlay();
  });

  document.getElementById('enemy-detail-backdrop')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) {
      sound.playUiClick();
      inspectedEnemyKind = null;
      renderLobbyOverlay();
    }
  });

  const stepInspectedEnemy = (delta: -1 | 1): void => {
    if (inspectedEnemyKind === null) return;
    sound.playUiClick();
    const curIdx = Math.max(0, codexEnemyKeys.indexOf(inspectedEnemyKind));
    const nextIdx = (curIdx + delta + codexEnemyKeys.length) % codexEnemyKeys.length;
    inspectedEnemyKind = codexEnemyKeys[nextIdx] as EnemyKind;
    renderLobbyOverlay();
  };

  document.getElementById('btn-enemy-prev')?.addEventListener('click', () => stepInspectedEnemy(-1));
  document.getElementById('btn-enemy-next')?.addEventListener('click', () => stepInspectedEnemy(1));

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-preview-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const theme = btn.dataset.previewTheme as BgmTheme;
      const mode = btn.dataset.previewMode as Exclude<BgmMode, 'silent'>;
      const phase = (Number(btn.dataset.previewPhase ?? '1') || 1) as 1 | 2 | 3;
      jukeboxPreview = { theme, mode, bossPhase: phase };
      sound.previewTrack(theme, mode, phase);
      syncTopHudButtons();
      renderLobbyOverlay();
    });
  });

  document.getElementById('btn-jukebox-reset')?.addEventListener('click', () => {
    sound.playUiClick();
    jukeboxPreview = null;
    syncMusicMode();
    showToast('已恢复默认大厅音乐');
    renderLobbyOverlay();
  });

  document.getElementById('btn-cadpa-badge')?.addEventListener('click', () => {
    sound.playUiClick();
    legalModal = 'age';
    renderLobbyOverlay();
  });

  document.getElementById('btn-open-age-from-settings')?.addEventListener('click', () => {
    sound.playUiClick();
    legalModal = 'age';
    renderLobbyOverlay();
  });

  document.getElementById('btn-open-privacy')?.addEventListener('click', () => {
    sound.playUiClick();
    legalModal = 'privacy';
    renderLobbyOverlay();
  });

  document.getElementById('btn-close-legal')?.addEventListener('click', () => {
    sound.playUiClick();
    legalModal = null;
    renderLobbyOverlay();
  });

  document.getElementById('btn-open-checkin')?.addEventListener('click', () => {
    sound.playUiClick();
    checkInModalOpen = true;
    renderLobbyOverlay();
  });

  document.getElementById('btn-open-checkin-from-quest')?.addEventListener('click', () => {
    sound.playUiClick();
    checkInModalOpen = true;
    renderLobbyOverlay();
  });

  document.getElementById('btn-close-checkin')?.addEventListener('click', () => {
    sound.playUiClick();
    checkInModalOpen = false;
    renderLobbyOverlay();
  });

  document.getElementById('checkin-modal-backdrop')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) {
      sound.playUiClick();
      checkInModalOpen = false;
      renderLobbyOverlay();
    }
  });

  document.getElementById('btn-checkin-base')?.addEventListener('click', () => {
    const res = progressStore.claimDailyCheckIn(false);
    if (!res.ok) return;
    sound.play('merge');
    showToast(`签到成功！获得 +${res.stardustAwarded} 星尘（今日仍可看广告补领双倍）`);
    if (engine.phase === 'menu') renderLobbyOverlay();
  });

  document.getElementById('btn-checkin-double')?.addEventListener('click', async () => {
    if (adManager.isBusy()) return;
    const ok = await adManager.showRewardedVideo('daily_checkin_double');
    if (!ok) {
      showAdFailureToast();
      return;
    }
    const res = progressStore.claimDailyCheckIn(true);
    if (!res.ok) return;
    sound.play('merge');
    showToast(`双倍签到成功！共获得 +${res.stardustAwarded} 星尘！`);
    if (engine.phase === 'menu') renderLobbyOverlay();
  });

  document.getElementById('btn-checkin-catchup')?.addEventListener('click', async () => {
    if (adManager.isBusy()) return;
    const ok = await adManager.showRewardedVideo('daily_checkin_double');
    if (!ok) {
      showAdFailureToast();
      return;
    }
    const res = progressStore.claimDailyCheckInDoubleCatchUp();
    if (!res.ok) return;
    sound.play('merge');
    showToast(`补领双倍成功！额外获得 +${res.stardustAwarded} 星尘！`);
    if (engine.phase === 'menu') renderLobbyOverlay();
  });

  document.getElementById('btn-open-settings')?.addEventListener('click', () => {
    sound.playUiClick();
    settingsOpen = true;
    confirmResetPending = false;
    renderLobbyOverlay();
  });

  document.getElementById('btn-close-settings')?.addEventListener('click', () => {
    sound.playUiClick();
    settingsOpen = false;
    saveCodePanelMode = 'none';
    confirmResetPending = false;
    renderLobbyOverlay();
  });

  document.getElementById('slider-bgm')?.addEventListener('input', (ev) => {
    const val = Number((ev.target as HTMLInputElement).value);
    const label = document.getElementById('val-bgm-pct');
    if (label) label.textContent = `${val}%`;
    const bgmVol = val / 100;
    sound.setBgmVolume(bgmVol, true);
    progressStore.setAudioVolumes(sound.getBgmVolume(), sound.getSfxVolume());
    const toggleBtn = document.getElementById('btn-setting-bgm');
    if (toggleBtn) {
      const on = sound.isBgmEnabled();
      toggleBtn.textContent = on ? '开启' : '关闭';
      toggleBtn.className = `btn ${on ? 'btn-cyan' : 'btn-ghost'}`;
    }
    syncTopHudButtons();
  });

  document.getElementById('slider-sfx')?.addEventListener('input', (ev) => {
    const val = Number((ev.target as HTMLInputElement).value);
    const label = document.getElementById('val-sfx-pct');
    if (label) label.textContent = `${val}%`;
    const sfxVol = val / 100;
    sound.setSfxVolume(sfxVol, true);
    progressStore.setAudioVolumes(sound.getBgmVolume(), sound.getSfxVolume());
    const toggleBtn = document.getElementById('btn-setting-sfx');
    if (toggleBtn) {
      const on = sound.isSfxEnabled();
      toggleBtn.textContent = on ? '开启' : '关闭';
      toggleBtn.className = `btn ${on ? 'btn-cyan' : 'btn-ghost'}`;
    }
    syncTopHudButtons();
    if (sfxVol > 0) sound.playSfxVolumePreview(false);
  });

  document.getElementById('slider-sfx')?.addEventListener('change', () => {
    if (sound.getSfxVolume() > 0) sound.playSfxVolumePreview(true);
  });

  document.getElementById('btn-toggle-quality')?.addEventListener('click', () => {
    sound.playUiClick();
    const next: QualityMode = progressStore.getQualityMode() === 'eco' ? 'high' : 'eco';
    applyQualityMode(next);
    showToast(next === 'eco' ? '已切换为流畅省电画质' : '已切换为高清画质');
    renderLobbyOverlay();
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-set-fps]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.dataset.setFps);
      const next: TargetFps = val === 60 ? 60 : val === 90 ? 90 : 120;
      sound.playUiClick();
      progressStore.setTargetFps(next);
      targetFps = next;
      nextFrameAt = performance.now();
      showToast(`帧率上限已切换为 ${next} 帧`);
      renderLobbyOverlay();
    });
  });

  document.getElementById('btn-toggle-dmg-num')?.addEventListener('click', () => {
    sound.playUiClick();
    const next = !progressStore.getShowDamageNumbers();
    progressStore.setShowDamageNumbers(next);
    engine.showDamageNumbers = next;
    showToast(next ? '已开启战斗伤害飘字' : '已关闭数字飘字（保留元素与技能提示）');
    renderLobbyOverlay();
  });

  document.getElementById('btn-toggle-shake')?.addEventListener('click', () => {
    sound.playUiClick();
    const next = !progressStore.getScreenShakeEnabled();
    progressStore.setScreenShakeEnabled(next);
    engine.screenShakeEnabled = next;
    if (!next) {
      engine.shakeTrauma = 0;
      engine.shakeTime = 0;
      engine.shakeMagnitude = 0;
      engine.camKickX = 0;
      engine.camKickY = 0;
    }
    showToast(next ? '已开启镜头震动反馈' : '已关闭镜头震动（画面零抖动）');
    renderLobbyOverlay();
  });

  document.getElementById('btn-toggle-haptics')?.addEventListener('click', () => {
    sound.playUiClick();
    const next = !progressStore.getHapticsEnabled();
    progressStore.setHapticsEnabled(next);
    if (next) triggerHaptic('medium');
    showToast(next ? '已开启移动端轻触觉震动反馈' : '已关闭移动端触觉震动');
    renderLobbyOverlay();
  });

  document.getElementById('btn-toggle-skill-hand')?.addEventListener('click', () => {
    sound.playUiClick();
    const next = progressStore.getSkillHand() === 'left' ? 'right' : 'left';
    progressStore.setSkillHand(next);
    applySkillHand();
    showToast(next === 'left' ? '大招按键已切换至左手舒适热区' : '大招按键已切换至右手舒适热区');
    renderLobbyOverlay();
  });

  document.getElementById('btn-toggle-perf')?.addEventListener('click', () => {
    sound.playUiClick();
    const next = !progressStore.getShowPerfOverlay();
    progressStore.setShowPerfOverlay(next);
    showPerfOverlay = next;
    perfPillEl.classList.toggle('hidden', !next || engine.phase !== 'combat');
    showToast(next ? '已开启实时帧率显示' : '已关闭实时帧率显示');
    renderLobbyOverlay();
  });

  document.getElementById('btn-setting-bgm')?.addEventListener('click', () => {
    sound.playUiClick();
    const on = sound.toggleBgm();
    if (on) progressStore.setAudioVolumes(sound.getBgmVolume(), sound.getSfxVolume());
    syncTopHudButtons();
    renderLobbyOverlay();
  });

  document.getElementById('btn-setting-sfx')?.addEventListener('click', () => {
    const on = sound.toggleSfx();
    if (on) {
      progressStore.setAudioVolumes(sound.getBgmVolume(), sound.getSfxVolume());
      sound.playUiClick();
    }
    syncTopHudButtons();
    renderLobbyOverlay();
  });

  document.getElementById('btn-cloud-upload')?.addEventListener('click', async () => {
    sound.playUiClick();
    const res = await cloudSave.uploadNow(true);
    if (res.ok) {
      sound.play('merge');
      showToast('☁️ 本地进度已成功同步至 TapTap 云端！');
    } else {
      showToast(res.error ?? '云存档上传失败，请稍后重试', !res.rateLimited);
    }
    if (engine.phase === 'menu' && settingsOpen) renderLobbyOverlay();
  });

  document.getElementById('btn-cloud-pull')?.addEventListener('click', async () => {
    sound.playUiClick();
    const res = await cloudSave.pullAndMergeNow();
    if (res.ok) {
      if (!res.foundCloudArchive) {
        showToast('☁️ 云端暂未找到存档（列表 0 条），请先在主力设备点「立即上传云端」', true);
      } else if (res.localChanged) {
        sound.play('merge');
        showToast('☁️ 已从 TapTap 云端拉取并合并最新进度！');
      } else {
        showToast(`☁️ 本地与云端存档已一致（云端 ${res.cloudArchiveCount} 条）`);
      }
    } else {
      showToast(res.error ?? '云存档拉取失败，请检查网络', true);
    }
    if (engine.phase === 'menu' && settingsOpen) renderLobbyOverlay();
  });

  document.getElementById('btn-export-save-code')?.addEventListener('click', () => {
    sound.playUiClick();
    saveCodePanelMode = saveCodePanelMode === 'export' ? 'none' : 'export';
    confirmResetPending = false;
    renderLobbyOverlay();
  });

  document.getElementById('btn-import-save-code-open')?.addEventListener('click', () => {
    sound.playUiClick();
    saveCodePanelMode = saveCodePanelMode === 'import' ? 'none' : 'import';
    confirmResetPending = false;
    renderLobbyOverlay();
  });

  document.getElementById('btn-close-save-code')?.addEventListener('click', () => {
    sound.playUiClick();
    saveCodePanelMode = 'none';
    renderLobbyOverlay();
  });

  document.getElementById('btn-copy-save-code')?.addEventListener('click', async () => {
    sound.playUiClick();
    const box = document.getElementById('save-code-export-box') as HTMLTextAreaElement | null;
    const code = box?.value ?? progressStore.exportSaveCode();
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied && box) {
      box.focus();
      box.select();
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
    }
    showToast(copied ? '✅ 存档码已复制到剪贴板！请妥善保存' : '已全选存档码，请手动长按复制');
  });

  document.getElementById('btn-apply-save-code')?.addEventListener('click', () => {
    sound.playUiClick();
    const box = document.getElementById('save-code-import-box') as HTMLTextAreaElement | null;
    const res = progressStore.importSaveCode(box?.value ?? '');
    if (!res.ok) {
      showToast(res.error ?? '存档码无效', true);
      return;
    }
    applyQualityMode(progressStore.getQualityMode());
    applySkillHand();
    targetFps = progressStore.getTargetFps();
    showPerfOverlay = progressStore.getShowPerfOverlay();
    engine.showDamageNumbers = progressStore.getShowDamageNumbers();
    engine.screenShakeEnabled = progressStore.getScreenShakeEnabled();
    sound.setVolumes(progressStore.getBgmVolume(), progressStore.getSfxVolume());
    inspectedHeroId = progressStore.getSelectedHeroId();
    inspectedSkinId = progressStore.getSelectedSkinId(inspectedHeroId);
    selectedChapterId = progressStore.getSelectedChapterId();
    selectedEndless = false;
    saveCodePanelMode = 'none';
    confirmResetPending = false;
    confirmAbandonRunPending = false;
    settingsOpen = false;
    showToast('✅ 存档码导入成功，进度已恢复！');
    renderLobbyOverlay();
  });

  document.getElementById('btn-reset-save')?.addEventListener('click', () => {
    sound.playUiClick();
    if (!confirmResetPending) {
      confirmResetPending = true;
      renderLobbyOverlay();
      return;
    }
    progressStore.resetAllProgress();
    applySkillHand();
    sound.setVolumes(progressStore.getBgmVolume(), progressStore.getSfxVolume());
    inspectedHeroId = 'star_cat';
    inspectedSkinId = HEROES.star_cat.defaultSkinId;
    selectedChapterId = 'bamboo';
    selectedEndless = false;
    settingsOpen = false;
    saveCodePanelMode = 'none';
    legalModal = null;
    confirmResetPending = false;
    confirmAbandonRunPending = false;
    showToast('已重置本地存档，回到初始星刃猫侠！');
    renderLobbyOverlay();
  });

  document.getElementById('btn-resume-saved-run')?.addEventListener('click', () => {
    sound.playUiClick();
    if (!resumeSavedRun()) {
      showToast('断点存档已失效，已自动清理', true);
      renderLobbyOverlay();
    }
  });

  document.getElementById('btn-abandon-saved-run')?.addEventListener('click', () => {
    sound.playUiClick();
    if (!confirmAbandonRunPending) {
      confirmAbandonRunPending = true;
      renderLobbyOverlay();
      return;
    }
    abandonSavedRunAndSettle();
    renderLobbyOverlay();
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-lobby-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      lobbyTab = btn.dataset.lobbyTab as LobbyTab;
      inspectedEnemyKind = null;
      inspectedWeaponId = null;
      resonanceGuideOpen = false;
      confirmRespecTalentsPending = false;
      if (lobbyTab !== 'codex' && jukeboxPreview !== null) {
        jukeboxPreview = null;
        syncMusicMode();
      }
      mobileDrawer = null;
      renderLobbyOverlay();
    });
  });

  document.getElementById('btn-back-heroes')?.addEventListener('click', () => {
    sound.playUiClick();
    lobbyTab = 'heroes';
    if (jukeboxPreview !== null) {
      jukeboxPreview = null;
      syncMusicMode();
    }
    renderLobbyOverlay();
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-upgrade-talent]').forEach((btn) => {
    btn.addEventListener('click', () => {
      confirmRespecTalentsPending = false;
      if (progressStore.upgradeTalent(btn.dataset.upgradeTalent as TalentId)) {
        sound.play('merge');
        renderLobbyOverlay();
      }
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-refund-talent]').forEach((btn) => {
    btn.addEventListener('click', () => {
      confirmRespecTalentsPending = false;
      const tid = btn.dataset.refundTalent as TalentId;
      const refunded = progressStore.refundTalent(tid);
      if (refunded > 0) {
        sound.play('gold');
        showToast(`↺ 已退回「${TALENTS[tid].name}」1 级 · 全额返还 +${refunded} 星尘`);
        renderLobbyOverlay();
      }
    });
  });

  document.getElementById('btn-respec-all-talents')?.addEventListener('click', () => {
    sound.playUiClick();
    if (progressStore.getTalentLevelSummary().investedLevels <= 0) return;
    confirmRespecTalentsPending = true;
    renderLobbyOverlay();
  });

  document.getElementById('btn-cancel-respec-talents')?.addEventListener('click', () => {
    sound.playUiClick();
    confirmRespecTalentsPending = false;
    renderLobbyOverlay();
  });

  document.getElementById('btn-confirm-respec-talents')?.addEventListener('click', () => {
    confirmRespecTalentsPending = false;
    const res = progressStore.resetAllTalents();
    if (res.levelsCleared > 0) {
      sound.play('wave_clear');
      showToast(`↺ 已重置全部 ${res.levelsCleared} 级星魂天赋 · 100% 返还 +${res.refundedStardust} 星尘`);
      renderLobbyOverlay();
    }
  });

  document.getElementById('btn-claim-all-quests')?.addEventListener('click', () => {
    const res = progressStore.claimAllCompletedRewards();
    if (res.count > 0) {
      sound.play('merge');
      showToast(`★ 一键领取 ${res.count} 项奖励，共获得 +${res.totalReward} 星尘！`);
      renderLobbyOverlay();
    }
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-claim-quest]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const earned = progressStore.claimDailyQuest(btn.dataset.claimQuest!);
      if (earned > 0) {
        sound.play('gold');
        showToast(`领取每日悬赏 +${earned} 星尘！`);
        renderLobbyOverlay();
      }
    });
  });

  document.getElementById('btn-claim-daily-chest')?.addEventListener('click', () => {
    const earned = progressStore.claimDailyBonusChest();
    if (earned > 0) {
      sound.play('merge');
      showToast(`★ 开启每日全勤宝箱，获得 +${earned} 星尘！`);
      renderLobbyOverlay();
    }
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-claim-milestone]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const earned = progressStore.claimMilestone(btn.dataset.claimMilestone!);
      if (earned > 0) {
        sound.play('merge');
        showToast(`★ 达成成就里程碑，获得 +${earned} 星尘！`);
        renderLobbyOverlay();
      }
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-quest-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      questSubTab = btn.dataset.questTab as QuestSubTab;
      renderLobbyOverlay();
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-ms-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      milestoneCategoryFilter = (btn.dataset.msCat as 'all' | MilestoneCategory) || 'all';
      renderLobbyOverlay();
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-ms-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      milestoneStatusFilter = (btn.dataset.msStatus as MilestoneStatusFilter) || 'all';
      renderLobbyOverlay();
    });
  });

  document.getElementById('btn-toggle-chain-collapse')?.addEventListener('click', () => {
    sound.playUiClick();
    milestoneChainCollapsed = !milestoneChainCollapsed;
    renderLobbyOverlay();
  });

  document.getElementById('btn-toggle-title-picker')?.addEventListener('click', () => {
    sound.playUiClick();
    titlePickerOpen = !titlePickerOpen;
    renderLobbyOverlay();
  });

  document.getElementById('btn-close-title-picker')?.addEventListener('click', () => {
    sound.playUiClick();
    titlePickerOpen = false;
    renderLobbyOverlay();
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-equip-title]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.dataset.equipTitle!;
      if (progressStore.equipTitle(tid)) {
        sound.play('merge');
        const info = progressStore.getAchievementRankInfo();
        showToast(`✦ 已佩戴称号「${info.equippedTitle.titleName}」`);
        titlePickerOpen = false;
        renderLobbyOverlay();
      }
    });
  });

  document.getElementById('btn-lobby-title-badge')?.addEventListener('click', () => {
    sound.playUiClick();
    lobbyTab = 'quests';
    questSubTab = 'milestones';
    titlePickerOpen = true;
    renderLobbyOverlay();
  });

  overlayRoot.querySelectorAll<HTMLElement>('[data-select-hero]').forEach((card) => {
    card.addEventListener('click', () => {
      sound.playUiClick();
      const hid = card.dataset.selectHero as HeroId;
      if (selectedDailyChallenge && hid !== getDailyChallengeSpec(progressStore.getSnapshot().daily.dateKey).heroId) {
        selectedDailyChallenge = false;
      }
      inspectedHeroId = hid;
      inspectedSkinId = progressStore.getSelectedSkinId(hid);
      if (progressStore.isHeroUnlocked(hid)) progressStore.selectHero(hid);
      renderLobbyOverlay();
    });
  });

  overlayRoot.querySelectorAll<HTMLElement>('[data-select-skin]').forEach((card) => {
    card.addEventListener('click', () => {
      sound.playUiClick();
      const sid = card.dataset.selectSkin!;
      inspectedSkinId = sid;
      if (progressStore.isSkinUnlocked(sid)) progressStore.selectSkin(inspectedHeroId, sid);
      renderLobbyOverlay();
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-select-chapter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      const cid = btn.dataset.selectChapter as ChapterId;
      if (progressStore.selectChapter(cid)) {
        const wasDaily = selectedDailyChallenge;
        selectedChapterId = cid;
        selectedEndless = false;
        selectedDailyChallenge = false;
        if (wasDaily && !progressStore.isHeroUnlocked(inspectedHeroId)) {
          inspectedHeroId = progressStore.getSelectedHeroId();
          inspectedSkinId = progressStore.getSelectedSkinId(inspectedHeroId);
        }
        renderLobbyOverlay();
      }
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-select-crisis]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lv = Number(btn.dataset.selectCrisis) as CrisisLevel;
      if (progressStore.setSelectedCrisisLevel(lv)) {
        sound.playUiClick();
        selectedCrisisLevel = lv;
        renderLobbyOverlay();
      }
    });
  });

  document.getElementById('btn-select-endless')?.addEventListener('click', () => {
    if (progressStore.isEndlessUnlocked()) {
      sound.playUiClick();
      const wasDaily = selectedDailyChallenge;
      selectedEndless = true;
      selectedDailyChallenge = false;
      if (wasDaily && !progressStore.isHeroUnlocked(inspectedHeroId)) {
        inspectedHeroId = progressStore.getSelectedHeroId();
        inspectedSkinId = progressStore.getSelectedSkinId(inspectedHeroId);
      }
      renderLobbyOverlay();
    }
  });

  document.getElementById('btn-chapter-daily')?.addEventListener('click', () => {
    sound.playUiClick();
    selectedDailyChallenge = true;
    selectedEndless = false;
    const spec = getDailyChallengeSpec(progressStore.getSnapshot().daily.dateKey);
    inspectedHeroId = spec.heroId;
    inspectedSkinId = progressStore.getSelectedSkinId(spec.heroId);
    renderLobbyOverlay();
  });

  document.getElementById('btn-start-daily-lobby')?.addEventListener('click', () => {
    sound.playUiClick();
    launchDailyChallengeRun();
  });

  document.getElementById('btn-launch-daily-challenge')?.addEventListener('click', () => {
    sound.playUiClick();
    launchDailyChallengeRun();
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-claim-seven-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const day = Number(btn.dataset.claimSevenDay);
      const earned = progressStore.claimSevenDayGoal(day);
      if (earned > 0) {
        sound.play('merge');
        showToast(`✦ 领取 7 日星途 Day ${day} 奖励 +${earned} 星尘！`);
        renderLobbyOverlay();
      }
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-career-poster-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.careerPosterIdx);
      const rec = progressStore.getCareerStats().recentRuns[idx];
      if (!rec) return;
      sound.playUiClick();
      const ri = progressStore.getAchievementRankInfo();
      const ok = downloadSharePosterPng({
        titleText: ri.equippedTitle.titleName,
        titleColor: ri.equippedTitle.color,
        heroName: rec.heroName,
        skinName: SKIN_BY_ID[progressStore.getSelectedSkinId(rec.heroId)]?.name ?? '经典涂装',
        mode: rec.mode,
        chapterId: rec.chapterId,
        crisisLevel: rec.crisisLevel,
        wave: rec.wave,
        cleared: rec.cleared,
        kills: rec.kills,
        maxCombo: 0,
        totalDamage: rec.totalDamage,
        mvpLabel: rec.weapons[0] ? (WEAPONS[rec.weapons[0].defId]?.name ?? '') : '',
        mvpSharePct: 0,
        weapons: rec.weapons,
        dateKey: rec.dateKey,
      });
      if (ok) showToast('📸 已生成并保存赛博战报海报 PNG！');
    });
  });

  document.getElementById('btn-start-run')?.addEventListener('click', () => {
    sound.playUiClick();
    requestLaunchRunWith(inspectedHeroId, inspectedSkinId);
  });

  document.getElementById('btn-hero-trial')?.addEventListener('click', () => {
    sound.playUiClick();
    requestLaunchRunWith(inspectedHeroId, HEROES[inspectedHeroId].defaultSkinId, true);
  });

  document.getElementById('btn-cancel-overwrite-run')?.addEventListener('click', () => {
    sound.playUiClick();
    pendingNewRunOverwrite = null;
    renderLobbyOverlay();
  });

  document.getElementById('overwrite-run-backdrop')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) {
      sound.playUiClick();
      pendingNewRunOverwrite = null;
      renderLobbyOverlay();
    }
  });

  document.getElementById('btn-overwrite-resume-saved')?.addEventListener('click', () => {
    sound.playUiClick();
    pendingNewRunOverwrite = null;
    resumeSavedRun();
  });

  document.getElementById('btn-confirm-overwrite-run')?.addEventListener('click', () => {
    const req = pendingNewRunOverwrite;
    if (!req) return;
    sound.playUiClick();
    if (req.isTrial && !progressStore.consumeHeroTrial()) {
      pendingNewRunOverwrite = null;
      renderLobbyOverlay();
      return;
    }
    const settledDust = abandonSavedRunAndSettle(true);
    launchRunWith(req.heroId, req.skinId, req.isTrial);
    if (req.isTrial) {
      showToast(
        settledDust > 0
          ? `已结算旧局 +${settledDust} 星尘 · 开启「${HEROES[req.heroId].name}」今日免费试玩！`
          : `已开启今日免费试玩：体验强力英雄「${HEROES[req.heroId].name}」！`,
      );
    } else if (settledDust > 0) {
      showToast(`已结算旧局 +${settledDust} 星尘，开启新突围！`);
    }
  });

  document.getElementById('btn-cta-ad-hero')?.addEventListener('click', async () => {
    if (adManager.isBusy()) return;
    const targetHeroId = inspectedHeroId;
    const ok = await adManager.showRewardedVideo('unlock_hero');
    if (!ok) {
      showAdFailureToast();
      return;
    }
    progressStore.recordHeroAdWatch(targetHeroId);
    if (inspectedHeroId === targetHeroId) {
      inspectedSkinId = progressStore.getSelectedSkinId(targetHeroId);
    }
    sound.play('merge');
    if (engine.phase === 'menu') renderLobbyOverlay();
  });

  document.getElementById('btn-open-skin-unlock')?.addEventListener('click', () => {
    if (adManager.isBusy()) return;
    sound.playUiClick();
    skinUnlockModalId = inspectedSkinId;
    renderLobbyOverlay();
  });

  document.getElementById('btn-close-skin-unlock')?.addEventListener('click', () => {
    sound.playUiClick();
    skinUnlockModalId = null;
    renderLobbyOverlay();
  });

  document.getElementById('skin-unlock-backdrop')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) {
      sound.playUiClick();
      skinUnlockModalId = null;
      renderLobbyOverlay();
    }
  });

  document.getElementById('btn-skin-modal-go-checkin')?.addEventListener('click', () => {
    sound.playUiClick();
    skinUnlockModalId = null;
    checkInModalOpen = true;
    renderLobbyOverlay();
  });

  document.getElementById('btn-modal-buy-skin')?.addEventListener('click', () => {
    if (adManager.isBusy()) return;
    const targetSkinId = skinUnlockModalId ?? inspectedSkinId;
    const targetSkin = SKIN_BY_ID[targetSkinId];
    const res = progressStore.purchaseSkinWithStardust(targetSkinId);
    if (!res.ok) {
      sound.playUiClick();
      if (res.missing > 0) {
        showToast(`星尘不足，还差 ${res.missing} 星尘（可每日签到或看广告直接解锁）`);
      }
      return;
    }
    skinUnlockModalId = null;
    sound.play('merge');
    showToast(`已兑换并穿戴「${targetSkin?.name ?? '新皮肤'}」（-${res.cost} 星尘）`);
    if (engine.phase === 'menu') renderLobbyOverlay();
  });

  document.getElementById('btn-modal-ad-skin')?.addEventListener('click', async () => {
    if (adManager.isBusy()) return;
    const targetSkinId = skinUnlockModalId ?? inspectedSkinId;
    const ok = await adManager.showRewardedVideo('unlock_skin');
    if (!ok) {
      showAdFailureToast();
      return;
    }
    const res = progressStore.recordSkinAdWatch(targetSkinId);
    sound.play('merge');
    if (res.unlocked) {
      skinUnlockModalId = null;
      showToast(`已解锁并穿戴皮肤「${SKIN_BY_ID[targetSkinId]?.name ?? '新皮肤'}」！`);
    } else {
      showToast(`皮肤解锁进度 ${res.done}/${res.needed}，再看 ${res.needed - res.done} 次即可永久解锁`);
    }
    if (engine.phase === 'menu') renderLobbyOverlay();
  });

  document.getElementById('btn-start-fallback')?.addEventListener('click', () => {
    if (adManager.isBusy()) return;
    sound.playUiClick();
    const readyHero = progressStore.isHeroUnlocked(inspectedHeroId)
      ? inspectedHeroId
      : progressStore.getSelectedHeroId();
    requestLaunchRunWith(readyHero, progressStore.getSelectedSkinId(readyHero));
  });
}

// ===== 2. 全舞台《土豆兄弟》× 赛博军械库商店 =====
function renderShopOverlay(): void {
  const restoreScroll = beginOverlayRender(
    `shop:w${engine.waveIndex}`,
    resonanceGuideOpen
      ? 'resonance-guide'
      : shopStatsOpen
        ? 'shop-stats'
        : selectedSellUid !== null
          ? `sell:${selectedSellUid}`
          : '',
  );
  const nextWaveNum = engine.waveIndex + 2;

  // 4 张切角稀有度商品卡（带武器实绘 Canvas + 前置绿红数值 + 右上角单图标锁定）
  const cardsHtml = engine.shopOffers
    .map((offer) => {
      if (offer.sold) {
        return `<div class="shop-card sold">已购入</div>`;
      }
      const canBuy = engine.canBuyOffer(offer);
      const lockBtn = `
        <button class="shop-card-lock ${offer.locked ? 'active' : ''}" type="button" title="${offer.locked ? '已锁定（跨波次保留）' : '锁定商品'}" data-lock="${offer.offerId}">
          ${offer.locked ? ICONS.lock(14) : ICONS.unlock(14)}
        </button>
      `;

      if (offer.kind === 'weapon') {
        const def = WEAPONS[offer.defId];
        const tier = offer.tier ?? 1;
        const tm = TIER_META[tier];
        const mastery = engine.getWeaponMasteryBonuses(def.id);
        const willMerge =
          tier < 4 && engine.weapons.some((w) => w.defId === offer.defId && w.tier === tier);
        const matchingT4 = engine.weapons
          .filter((w) => w.defId === offer.defId && w.tier === 4)
          .sort((a, b) => a.overclockLevel - b.overclockLevel)[0];
        const willOverclock = Boolean(engine.endlessMode && offer.isOverclock && matchingT4);
        const nextOcLv = matchingT4 ? matchingT4.overclockLevel + 1 : 1;
        const ocBonus = willOverclock ? engine.getWeaponOverclockBonuses({ overclockLevel: nextOcLv }) : null;
        const effDmg = Math.round(
          engine.getWeaponEffectiveBaseDamage(def) *
            tm.dmgMult *
            (ocBonus?.dmgMult ?? 1) *
            mastery.dmgMult *
            engine.getEffectiveTotalDamageMult(),
        );
        const effCd =
          (def.cooldownSec * tm.cdMult * (ocBonus?.cdMult ?? 1)) /
          engine.getEffectiveAttackSpeedMult(def.style === 'ranged');
        const effCrit = Math.min(
          100,
          Math.round((def.critChance + mastery.critBonus + (ocBonus?.critBonus ?? 0) + engine.getEffectiveCritBonus()) * 100),
        );

        const elemPill = def.element
          ? `<span class="tag-pill" style="color:${ELEMENT_META[def.element].color};border-color:${ELEMENT_META[def.element].color}55;background:${ELEMENT_META[def.element].bg}">${ELEMENT_META[def.element].short}·${ELEMENT_META[def.element].label}</span>`
          : '';
        const tagsHtml =
          def.tags
            .map(
              (t) =>
                `<span class="tag-pill" style="color:${SYNERGIES[t].color};border-color:${SYNERGIES[t].color}44">${getSynergyIconSvg(t, 11)} ${SYNERGIES[t].name}</span>`,
            )
            .join('') + elemPill;

        const targetTier = willMerge ? ((tier + 1) as WeaponTier) : tier;
        const ocEvoText =
          nextOcLv <= 10
            ? '✦ 超限突破：武器基伤 +15% · 攻速 +2.5% · 暴击 +1.5%'
            : nextOcLv <= 13
              ? '✦ 深度超限：武器基伤 +15% · 暴击 +1.5%（攻速已极速）'
              : '✦ 极境超限：武器基伤 +15%（攻速/暴击已满阶）';
        const evoLine = willOverclock
          ? `<div style="font-size:10.5px;color:#fde047;font-weight:800;">${ocEvoText}</div>`
          : targetTier >= 4 && def.evolutionT4
            ? `<div style="font-size:10.5px;color:#fde047;font-weight:800;">★ 神阶质变：${def.evolutionT4}</div>`
            : targetTier >= 3 && def.evolutionT3
              ? `<div style="font-size:10.5px;color:#d8b4fe;font-weight:800;">✦ 三阶质变：${def.evolutionT3}</div>`
              : '';

        const slotsFull = engine.weapons.length >= MAX_WEAPONS && !willMerge && !willOverclock;
        const buyLabel = slotsFull
          ? `${ICONS.coin(13)} ${offer.price} · 售1把可换装`
          : engine.gold < offer.price
            ? `${ICONS.coin(14)} ${offer.price} 金币不足`
            : `${ICONS.coin(14)} ${offer.price} ${willOverclock ? `✦ 超限 +1` : willMerge ? '合成' : '购买'}`;

        return `
          <div class="shop-card ${willOverclock ? 'can-merge is-overclock' : willMerge ? 'can-merge' : ''} ${offer.locked ? 'locked' : ''}" style="--card-accent:${willOverclock ? '#fbbf24' : tm.color}">
            <div class="shop-card-ribbon"></div>
            ${lockBtn}
            <div class="shop-card-art">
              <canvas class="shop-weapon-canvas" data-weapon-thumb="${def.id}" data-weapon-tier="${tier}" data-w="148" data-h="98"></canvas>
              ${
                willOverclock
                  ? `<span class="merge-flag overclock-flag">✦ 超限锻造 → 神阶+${nextOcLv}</span>`
                  : willMerge
                    ? `<span class="merge-flag">自动合成 → ${TIER_META[(tier + 1) as 2 | 3 | 4].label}</span>`
                    : ''
              }
            </div>
            <div class="shop-card-body">
              <div class="shop-card-title" style="color:${willOverclock ? '#fef08a' : tm.color}">
                <span>${def.name}</span>
                <span class="shop-card-tier ${willOverclock ? 'is-overclock' : ''}">${willOverclock ? `✦ 神阶+${nextOcLv}` : tm.label}</span>
              </div>
              <div class="shop-card-tags">${tagsHtml}</div>
              ${evoLine}
              <div class="shop-card-compact-stat">
                <span>伤害 <strong>${effDmg}</strong></span>
                <span>间隔 <strong>${effCd.toFixed(2)}s</strong></span>
              </div>
              <div class="weapon-stat-grid weapon-delta-full">
                <div class="wstat-cell"><span>伤害</span><strong>${effDmg}</strong></div>
                <div class="wstat-cell"><span>间隔</span><strong>${effCd.toFixed(2)}s</strong></div>
                <div class="wstat-cell"><span>暴击</span><strong class="delta-pos">${effCrit}%</strong></div>
                <div class="wstat-cell"><span>射程</span><strong>${def.range}</strong></div>
              </div>
              <div class="shop-card-desc">${def.description}</div>
            </div>
            <button class="shop-buy-btn ${willOverclock ? 'overclock-cta' : willMerge ? 'merge-cta' : ''}" type="button" data-buy="${offer.offerId}" ${canBuy ? '' : 'disabled'}>
              ${buyLabel}
            </button>
          </div>
        `;
      }

      const item = ITEMS.find((it) => it.id === offer.defId)!;
      const itemAccentMap: Record<string, string> = {
        catnip: '#34d399',
        boots: '#34d399',
        overclock_battery: '#34d399',
        heart: '#fb7185',
        fang: '#f43f5e',
        vamp_ring: '#fb7185',
        berserk_core: '#fb923c',
        lucky_bell: '#fbbf24',
        gold_magnet: '#fde047',
        greed_coin: '#fde047',
        titan_shell: '#fbbf24',
        storm_capacitor: '#fde047',
        dodge_cloak: '#c084fc',
        ninja_scroll: '#c084fc',
        whetstone: '#38bdf8',
        plate: '#94a3b8',
        magnet_core: '#38bdf8',
        chrono_chip: '#22d3ee',
        prism_lens: '#67e8f9',
        frost_amulet: '#38bdf8',
      };
      const itemAccent =
        item.rarity === 'epic'
          ? '#c084fc'
          : item.rarity === 'rare'
            ? '#fbbf24'
            : (itemAccentMap[item.id] ?? '#38bdf8');
      const useHdItemArt = getVisualProfile().weaponPack !== 'classic_v1' && HD_ITEM_ART_IDS.has(item.id);
      const ownedCount = engine.getItemStackCount(item.id);
      const tierBadgeText =
        item.rarity === 'epic'
          ? item.maxStacks
            ? `机制 ${ownedCount}/${item.maxStacks}`
            : '机制'
          : item.rarity === 'rare'
            ? '博弈'
            : '模组';
      return `
        <div class="shop-card ${offer.locked ? 'locked' : ''} ${item.rarity ? `item-rarity-${item.rarity}` : ''}" style="--card-accent:${itemAccent}">
          <div class="shop-card-ribbon"></div>
          ${lockBtn}
          <div class="shop-card-art">
            ${
              useHdItemArt
                ? `<img class="shop-item-img" src="./items/${item.id}.png" alt="${item.name}" loading="eager" decoding="async" />`
                : `<div class="shop-item-emblem is-custom" style="border-color:${itemAccent}88;box-shadow:0 0 16px ${itemAccent}44;"><span>${item.icon}</span></div>`
            }
          </div>
          <div class="shop-card-body">
            <div class="shop-card-title" style="color:${itemAccent}">
              <span>${item.name}</span>
              <span class="shop-card-tier" style="color:${itemAccent}">${tierBadgeText}</span>
            </div>
            <div class="delta-list">${formatItemDeltas(item)}</div>
            <div class="shop-card-desc">${item.description}</div>
          </div>
            <button class="shop-buy-btn" type="button" data-buy="${offer.offerId}" ${canBuy ? '' : 'disabled'}>
              ${engine.gold < offer.price ? `${ICONS.coin(14)} ${offer.price} 金币不足` : `${ICONS.coin(14)} ${offer.price} 购买`}
            </button>
        </div>
      `;
    })
    .join('');

  // 底部 6 格可视化武器架（桌面：6 格带名称与出售；手机竖屏：单行 6 格紧凑图标，点选后再确认出售防误触）
  const canSell = engine.weapons.length > 1;
  if (selectedSellUid !== null && !engine.weapons.some((w) => w.uid === selectedSellUid)) {
    selectedSellUid = null;
  }
  const selectedSellWeapon = selectedSellUid !== null ? engine.weapons.find((w) => w.uid === selectedSellUid) ?? null : null;

  const rackSlots: string[] = [];
  for (let i = 0; i < MAX_WEAPONS; i++) {
    const w = engine.weapons[i];
    if (!w) {
      rackSlots.push(`<div class="rack-slot empty"><span class="rack-empty-txt">空槽位</span><span class="rack-empty-plus">+</span></div>`);
      continue;
    }
    const def = WEAPONS[w.defId];
    const tm = TIER_META[w.tier];
    const isOc = w.overclockLevel > 0;
    const tierText = isOc ? `✦${tm.label}+${w.overclockLevel}` : tm.label;
    const sellPrice = engine.getWeaponSellValue(w);
    const isPicked = selectedSellUid === w.uid;
    rackSlots.push(`
      <div class="rack-slot ${isOc ? 'is-overclock' : ''} ${isPicked ? 'picked' : ''}" ${isOc ? '' : `style="border-color:${isPicked ? '#fbbf24' : tm.color}"`} data-rack-pick="${w.uid}" title="点击查看「${def.name}·${tierText}」详细数值或出售">
        <span class="rack-tier-badge ${isOc ? 'is-overclock' : ''}" ${isOc ? '' : `style="color:${tm.color};border-color:${tm.color}66;background:${tm.color}22"`}>${tierText}</span>
        <canvas class="rack-weapon-canvas" data-weapon-thumb="${w.defId}" data-weapon-tier="${w.tier}" data-w="78" data-h="46"></canvas>
        <div class="rack-weapon-name ${isOc ? 'is-overclock' : ''}" style="color:${isOc ? '#fef08a' : tm.color}">${def.name}</div>
        ${
          canSell
            ? `<button class="rack-sell-btn" type="button" data-sell="${w.uid}">${ICONS.sell(10)} +${sellPrice}</button>`
            : `<div class="rack-main-tag" style="font-size:10px;color:#64748b;">主武器</div>`
        }
      </div>
    `);
  }

  const mobSellBarHtml = selectedSellWeapon
    ? (() => {
        const sel = selectedSellWeapon;
        const def = WEAPONS[sel.defId];
        const tm = TIER_META[sel.tier];
        const oc = engine.getWeaponOverclockBonuses(sel);
        const isOc = sel.overclockLevel > 0;
        const tierText = isOc ? `✦ ${tm.label}+${sel.overclockLevel}` : tm.label;
        const mastery = engine.getWeaponMasteryBonuses(sel.defId);
        const masteryLv = progressStore.getWeaponMastery(sel.defId).level;
        const sellPrice = engine.getWeaponSellValue(sel);
        const effDmg = Math.round(
          engine.getWeaponEffectiveBaseDamage(def) *
            tm.dmgMult *
            oc.dmgMult *
            mastery.dmgMult *
            engine.getEffectiveTotalDamageMult(),
        );
        const effCd =
          (def.cooldownSec * tm.cdMult * oc.cdMult) / engine.getEffectiveAttackSpeedMult(def.style === 'ranged');
        const effCrit = Math.min(
          100,
          Math.round((def.critChance + mastery.critBonus + oc.critBonus + engine.getEffectiveCritBonus()) * 100),
        );
        const elemPill = def.element
          ? `<span class="tag-pill" style="color:${ELEMENT_META[def.element].color};border-color:${ELEMENT_META[def.element].color}55;background:${ELEMENT_META[def.element].bg}">${ELEMENT_META[def.element].short}·${ELEMENT_META[def.element].label}</span>`
          : '';
        const tagsHtml =
          def.tags
            .map(
              (t) =>
                `<span class="tag-pill" style="color:${SYNERGIES[t].color};border-color:${SYNERGIES[t].color}44">${getSynergyIconSvg(t, 10)} ${SYNERGIES[t].name}</span>`,
            )
            .join('') + elemPill;
        const evoNote =
          sel.tier >= 4 && def.evolutionT4
            ? `<div class="inspector-evo" style="color:#fde047;">★ 神阶质变已激活：${def.evolutionT4}${isOc ? ` · <span style="color:#f9a8d4;font-weight:900;">✦ 超限 +${sel.overclockLevel}（武器基伤 ×${oc.dmgMult.toFixed(2)}）</span>` : ''}</div>`
            : sel.tier >= 3 && def.evolutionT3
              ? `<div class="inspector-evo" style="color:#d8b4fe;">✦ 三阶质变已激活：${def.evolutionT3}${def.evolutionT4 ? `（升神阶：${def.evolutionT4}）` : ''}</div>`
              : `<div class="inspector-desc">${def.description}${def.evolutionT3 ? ` · <span style="color:#c4b5fd;">三阶质变：${def.evolutionT3}</span>` : ''}</div>`;

        return `
          <div class="inspector-modal-wrap" id="inspector-modal-backdrop">
            <div class="weapon-inspector-card ${isOc ? 'is-overclock' : ''}" style="--insp-accent:${tm.color}">
              <div class="inspector-head">
                <div class="inspector-title-group">
                  <strong class="inspector-name" style="color:${isOc ? '#fef08a' : tm.color}">${def.name}</strong>
                  <span class="inspector-tier-pill ${isOc ? 'is-overclock' : ''}" ${isOc ? '' : `style="color:${tm.color};border-color:${tm.color}66;background:${tm.color}22"`}>${tierText}</span>
                  ${masteryLv > 1 ? `<span class="inspector-mastery-pill">熟练 Lv.${masteryLv}</span>` : ''}
                  <div class="inspector-tags">${tagsHtml}</div>
                </div>
                <button id="btn-cancel-sell" class="inspector-close-btn" type="button" aria-label="收起详情" title="收起详情">✕</button>
              </div>
              <div class="inspector-stats">
                <div class="inspector-stat"><span>伤害</span><strong>${effDmg}</strong></div>
                <div class="inspector-stat"><span>间隔</span><strong>${effCd.toFixed(2)}s</strong></div>
                <div class="inspector-stat"><span>暴击</span><strong class="delta-pos">${effCrit}%</strong></div>
                <div class="inspector-stat"><span>射程</span><strong>${def.range}</strong></div>
                <div class="inspector-stat"><span>本局输出</span><strong style="color:#7dd3fc;">${Math.round(sel.damageDealt)}</strong></div>
              </div>
              <div class="inspector-footer">
                <div class="inspector-note">${evoNote}</div>
                ${
                  canSell
                    ? `<button class="btn btn-primary inspector-sell-btn" type="button" data-sell="${sel.uid}">${ICONS.sell(12)} 出售 +${sellPrice} 金币</button>`
                    : `<button class="btn btn-ghost inspector-sell-btn" type="button" disabled>主武器不可售</button>`
                }
              </div>
            </div>
          </div>
        `;
      })()
    : '';

  const activeSynCount = engine.getSynergyStates().filter((s) => s.activeLevel > 0).length;

  // 右侧紧凑羁绊列表（已拥有的高亮显示效果，0/6 的折叠为低噪单行）
  const sortedSyns = [...engine.getSynergyStates()].sort((a, b) => b.count - a.count);
  const sideSynHtml = sortedSyns
    .map((s) => {
      const curTier = [...s.def.tiers].reverse().find((t) => s.count >= t.threshold);
      const nextTier = s.def.tiers.find((t) => s.count < t.threshold);
      if (s.count === 0) {
        return `
          <div class="side-syn-row dim" title="2件: ${s.def.tiers[0].summary}">
            <span class="side-syn-name">${getSynergyIconSvg(s.def.tag, 12)} ${s.def.name}</span>
            <span class="side-syn-pips">0/2</span>
          </div>
        `;
      }
      return `
        <div title="${curTier ? `已激活：${curTier.summary}` : `差 ${nextTier!.threshold - s.count} 件激活：${nextTier!.summary}`}">
          <div class="side-syn-row ${s.activeLevel > 0 ? 'active' : ''}" style="border-left-color:${s.def.color}">
            <span class="side-syn-name" style="color:${s.activeLevel > 0 ? s.def.color : '#e2e8f0'}">
              ${getSynergyIconSvg(s.def.tag, 13)} ${s.def.name}
            </span>
            <span class="side-syn-pips" style="color:${s.activeLevel > 0 ? '#fef08a' : '#94a3b8'}">${s.count} / ${nextTier ? nextTier.threshold : 6}</span>
          </div>
          ${curTier ? `<div class="side-syn-tip">✓ ${curTier.summary}</div>` : ''}
        </div>
      `;
    })
    .join('');

  const showShopFtue = !progressStore.getSnapshot().tutorialSeenShop;
  const shopFtueHtml = showShopFtue
    ? `
      <div class="ftue-shop-strip">
        <span>军械库贴士：购买同名同阶武器可自动合成高阶，金币不够可点卡片右上角 🔒 锁定留到下波！</span>
        <button id="btn-dismiss-shop-ftue" class="ftue-close" type="button">知道了</button>
      </div>
    `
    : '';

  const statsSheetHtml = shopStatsOpen
    ? `
      <div class="mob-stats-backdrop" id="mob-stats-backdrop">
        <div class="modal-card mob-stats-sheet">
          <div class="topbar" style="padding-bottom:8px;flex-direction:row;align-items:center;">
            <div class="brand-title" style="font-size:18px;">当前羁绊与战力属性</div>
            <button id="btn-close-shop-stats" class="btn btn-ghost" style="padding:5px 12px;font-size:12px;" type="button">关闭</button>
          </div>
          <div class="side-section-title" style="margin-bottom:2px;">SYNERGY // 武器羁绊</div>
          <div class="side-syn-list">${sideSynHtml}</div>
          <div class="side-section-title" style="margin-top:6px;margin-bottom:2px;">战力属性</div>
          <div class="stats-grid">
            <div class="stat-cell"><span>生命</span><strong>${engine.stats.maxHp}</strong></div>
            <div class="stat-cell"><span>总伤</span><strong>×${engine.getEffectiveTotalDamageMult().toFixed(2)}</strong></div>
            <div class="stat-cell"><span>攻速</span><strong>×${engine.stats.attackSpeedMult.toFixed(2)}</strong></div>
            <div class="stat-cell"><span>暴击</span><strong>+${Math.round(engine.getEffectiveCritBonus() * 100)}%</strong></div>
            <div class="stat-cell"><span>护甲</span><strong>${engine.stats.armor} (${Math.round(engine.getEffectiveArmorReductionPct() * 100)}%)</strong></div>
            <div class="stat-cell"><span>闪避</span><strong>${Math.round(engine.getEffectiveDodgeChance() * 100)}%</strong></div>
          </div>
          ${renderOwnedBuildSummaryHtml()}
        </div>
      </div>
    `
    : '';

  const isModalInspector =
    document.documentElement.classList.contains('is-portrait') || window.innerWidth <= 720;
  const endlessPhase = engine.endlessMode ? engine.getEndlessPhaseInfo() : null;
  const allT4Full = engine.weapons.length >= MAX_WEAPONS && engine.weapons.every((w) => w.tier >= 4);
  const nextWaveSpec = engine.getNextWaveSpec();
  const nextWavePreview = getWavePreviewInfo(nextWaveSpec);
  const nextWaveIcon =
    nextWavePreview.waveType === 'boss'
      ? '💀'
      : nextWavePreview.waveType === 'horde'
        ? '⚡'
        : nextWavePreview.eliteCount >= 3
          ? '👑👑👑'
          : nextWavePreview.isDualElite
            ? '👑👑'
            : nextWavePreview.waveType === 'elite'
              ? '👑'
              : '⚔';
  const maxAdRun = engine.getMaxAdRerollsForRun();
  const remAdRun = engine.getRemainingAdRerollsForRun();
  const canAdReroll = engine.canAdRerollShop();
  const desktopAdRerollLabel =
    remAdRun <= 0
      ? `本局免费已领完 (${engine.shopFreeRerollsTotalUsed}/${maxAdRun})`
      : engine.shopFreeRerollsUsed >= engine.maxAdRerollsPerWave
        ? `本波已用 (本局余${remAdRun})`
        : `${ICONS.play(12)} 看广告免费刷新 (余${remAdRun}次)`;
  const mobAdRerollLabel =
    remAdRun <= 0
      ? `免费已领完 (${engine.shopFreeRerollsTotalUsed}/${maxAdRun})`
      : engine.shopFreeRerollsUsed >= engine.maxAdRerollsPerWave
        ? `本波已用 (余${remAdRun})`
        : `${ICONS.play(12)} 广告刷新 (余${remAdRun})`;
  const nextWaveCode = engine.endlessMode
    ? `∞ 第 ${nextWaveNum} 层`
    : `W${String(nextWaveNum).padStart(2, '0')}/${engine.getTotalWavesInChapter()}`;

  overlayRoot.innerHTML = `
    <div class="screen-shell shop-shell" style="position:relative;">
      <div class="topbar shop-topbar">
        <div class="brand-block">
          <div class="brand-title" style="font-size:22px;">星穹军械库</div>
          <span class="brand-code">${
            engine.dailyChallenge
              ? `⚡ 每日特训 W${String(engine.waveIndex + 1).padStart(2, '0')}/${engine.getTotalWavesInChapter()} // ${engine.dailyChallenge.boon.name} × ${engine.dailyChallenge.risk.name}`
              : engine.endlessMode
                ? `ENDLESS W${String(engine.waveIndex + 1).padStart(2, '0')} // ${endlessPhase?.phaseLabel ?? ''} · 烈度 Lv.${engine.endlessBossKills + 1}`
                : `WAVE ${String(engine.waveIndex + 1).padStart(2, '0')}/${engine.getTotalWavesInChapter()}${engine.crisisLevel > 0 ? ` [${CRISIS_LEVELS[engine.crisisLevel].code}]` : ''} CLEAR // ${engine.getActiveHero().name}`
          }</span>
          <span class="shop-wave-chip">${
            engine.endlessMode
              ? `∞ 第 ${engine.waveIndex + 1} 层 · ${endlessPhase?.phaseLabel ?? ''}`
              : `第 ${engine.waveIndex + 1} 波告捷`
          }</span>
        </div>

        <div class="topbar-right">
          <span class="pill gold-pill" style="font-size:16px;padding:6px 14px;">${ICONS.coin(16)} <strong>${engine.gold}</strong></span>
          <button id="btn-shop-resonance-guide" class="btn btn-cyan shop-guide-btn" type="button" title="查看三属性共鸣配方与五大羁绊">⚡ 共鸣</button>
          <button id="btn-shop-suspend" class="btn btn-ghost shop-suspend-btn" type="button" title="自动保存当前商店与货架进度并返回大厅，随时可续战">${ICONS.home(13)} <span class="suspend-label-full">暂存回大厅</span><span class="suspend-label-short">暂存</span></button>
          <button id="btn-open-shop-stats" class="btn btn-ghost mob-only-btn" type="button">
            属性·羁绊${activeSynCount > 0 ? ` (${activeSynCount})` : ''}
          </button>
          <button id="btn-reroll-gold" class="btn btn-ghost desktop-shop-action" data-reroll-gold="1" style="padding:8px 14px;" ${!engine.canGoldRerollShop() ? 'disabled' : ''}>
            ${
              engine.hasDailyMutator('fate_shelf')
                ? `🎲 命运货架禁刷（7折）`
                : engine.shopGoldRerollsUsed >= engine.maxGoldRerollsPerWave
                  ? `${ICONS.refresh(13)} 本波已刷完 (0/${engine.maxGoldRerollsPerWave})`
                  : `${ICONS.refresh(13)} 刷新 ${ICONS.coin(13)}${engine.shopRerollCost} (${engine.maxGoldRerollsPerWave - engine.shopGoldRerollsUsed}/${engine.maxGoldRerollsPerWave})`
            }
          </button>
          <button id="btn-reroll-ad" class="btn btn-ad desktop-shop-action" data-reroll-ad="1" style="padding:8px 14px;" ${!canAdReroll ? 'disabled' : ''}>
            ${desktopAdRerollLabel}
          </button>
        </div>
      </div>

      ${shopFtueHtml}

      <div class="armory-layout">
        <div class="armory-main">
          <div class="armory-cards">${cardsHtml}</div>
          <div class="rack-box">
            <div class="rack-header">
              <span>装备武器 (${engine.weapons.length}/${MAX_WEAPONS})</span>
              <span class="rack-header-tip" style="font-size:11px;color:${allT4Full ? '#67e8f9' : engine.weapons.length >= MAX_WEAPONS ? '#fbbf24' : '#94a3b8'};">
                ${
                  allT4Full
                    ? engine.endlessMode
                      ? '⚡ 六神装已满：商店必出「超限核心 + 高阶换装/模组」· 可售旧换新凑羁绊！'
                      : '✦ 六神装已满级：保留「高阶换装武器 + 去重模组」可售旧换新 · 续战 ∞ 无尽解锁超限！'
                    : engine.weapons.length >= MAX_WEAPONS
                      ? engine.endlessMode
                        ? '槽位已满：同款可合成，或售出旧武器腾槽换装（满 6 神装解锁超限核心）'
                        : '槽位已满：同款未满阶可自动合成，或点武器出售换槽'
                      : '点武器查看详细属性 · 同名同阶自动合成'
                }
              </span>
            </div>
            <div class="rack-slots">${rackSlots.join('')}</div>
            ${isModalInspector ? '' : mobSellBarHtml}
          </div>
        </div>

        <div class="armory-side">
          <div class="armory-side-scroll">
            <div>
              <div class="side-section-title">武器羁绊</div>
              <div class="side-syn-list">${sideSynHtml}</div>
            </div>

            <div>
              <div class="side-section-title">战力属性</div>
              <div class="stats-grid">
                <div class="stat-cell"><span>生命</span><strong>${engine.stats.maxHp}</strong></div>
                <div class="stat-cell"><span>总伤</span><strong>×${engine.getEffectiveTotalDamageMult().toFixed(2)}</strong></div>
                <div class="stat-cell"><span>攻速</span><strong>×${engine.stats.attackSpeedMult.toFixed(2)}</strong></div>
                <div class="stat-cell"><span>暴击</span><strong>+${Math.round(engine.getEffectiveCritBonus() * 100)}%</strong></div>
                <div class="stat-cell"><span>护甲</span><strong>${engine.stats.armor} (${Math.round(engine.getEffectiveArmorReductionPct() * 100)}%)</strong></div>
                <div class="stat-cell"><span>闪避</span><strong>${Math.round(engine.getEffectiveDodgeChance() * 100)}%</strong></div>
              </div>
            </div>

            <div class="next-wave-preview type-${nextWavePreview.waveType}" style="--nw-accent:${nextWavePreview.accentColor}">
              <div class="nw-head">
                <span class="nw-badge">${nextWaveIcon} ${nextWavePreview.badgeText}</span>
                <span class="nw-code">${nextWaveCode}</span>
              </div>
              <div class="nw-title">${nextWaveSpec.title}</div>
              <div class="nw-desc">${nextWavePreview.detailText}</div>
            </div>
          </div>

          <button id="btn-next-wave" class="btn btn-primary" data-next-wave="1" style="width:100%;padding:13px 16px;font-size:15px;">
            ${engine.endlessMode ? `进入无尽第 ${nextWaveNum} 层` : `进入第 ${nextWaveNum} 波`} ${ICONS.arrowRight(15)}
          </button>
        </div>
      </div>

      <div class="mob-shop-dock">
        <div class="mob-next-wave-preview type-${nextWavePreview.waveType}" style="--nw-accent:${nextWavePreview.accentColor}">
          <span class="nw-badge">${nextWaveIcon} 下一波 ${nextWaveCode} · ${nextWavePreview.badgeText}</span>
          <span class="nw-mob-title">${nextWaveSpec.title}</span>
        </div>
        <div class="mob-shop-actions">
          <button class="btn btn-ghost" data-reroll-gold="1" type="button" ${!engine.canGoldRerollShop() ? 'disabled' : ''}>
            ${
              engine.shopGoldRerollsUsed >= engine.maxGoldRerollsPerWave
                ? `${ICONS.refresh(13)} 已刷完 (0/${engine.maxGoldRerollsPerWave})`
                : `${ICONS.refresh(13)} 刷新 ${ICONS.coin(13)}${engine.shopRerollCost} (${engine.maxGoldRerollsPerWave - engine.shopGoldRerollsUsed}/${engine.maxGoldRerollsPerWave})`
            }
          </button>
          <button class="btn btn-ad" data-reroll-ad="1" type="button" ${!canAdReroll ? 'disabled' : ''}>
            ${mobAdRerollLabel}
          </button>
        </div>
        <button class="btn btn-primary mob-next-wave-btn" data-next-wave="1" type="button">
          ${engine.endlessMode ? `进入无尽第 ${nextWaveNum} 层` : `进入第 ${nextWaveNum} 波`} ${ICONS.arrowRight(15)}
        </button>
      </div>

      ${statsSheetHtml}
      ${buildResonanceGuideModalHtml()}
      ${isModalInspector ? mobSellBarHtml : ''}
    </div>
  `;

  restoreScroll();
  paintWeaponThumbs(overlayRoot);

  document.getElementById('btn-shop-resonance-guide')?.addEventListener('click', () => {
    sound.playUiClick();
    resonanceGuideOpen = true;
    renderShopOverlay();
  });

  document.getElementById('btn-shop-suspend')?.addEventListener('click', () => {
    sound.playUiClick();
    suspendCurrentRunToLobby();
  });
  bindResonanceGuideClose(() => renderShopOverlay());

  document.getElementById('btn-dismiss-shop-ftue')?.addEventListener('click', () => {
    sound.playUiClick();
    progressStore.markTutorialSeen('shop');
    renderShopOverlay();
  });

  document.getElementById('btn-open-shop-stats')?.addEventListener('click', () => {
    sound.playUiClick();
    shopStatsOpen = true;
    renderShopOverlay();
  });

  document.getElementById('btn-close-shop-stats')?.addEventListener('click', () => {
    sound.playUiClick();
    shopStatsOpen = false;
    renderShopOverlay();
  });

  document.getElementById('mob-stats-backdrop')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) {
      sound.playUiClick();
      shopStatsOpen = false;
      renderShopOverlay();
    }
  });

  document.getElementById('btn-cancel-sell')?.addEventListener('click', () => {
    sound.playUiClick();
    selectedSellUid = null;
    renderShopOverlay();
  });

  document.getElementById('inspector-modal-backdrop')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) {
      sound.playUiClick();
      selectedSellUid = null;
      renderShopOverlay();
    }
  });

  overlayRoot.querySelectorAll<HTMLElement>('[data-rack-pick]').forEach((slot) => {
    slot.addEventListener('click', (ev) => {
      if ((ev.target as HTMLElement | null)?.closest('[data-sell]')) return;
      sound.playUiClick();
      const uid = Number(slot.dataset.rackPick);
      selectedSellUid = selectedSellUid === uid ? null : uid;
      renderShopOverlay();
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (adManager.isBusy()) return;
      const offerId = Number(btn.dataset.buy);
      const offer = engine.shopOffers.find((o) => o.offerId === offerId);
      const res = engine.buyShopOffer(offerId);
      if (res === 'overclocked' && offer) {
        const def = WEAPONS[offer.defId];
        showToast(`⚡ 超限锻造成功！「${def?.name ?? '武器'}」基础伤害 +15%！`);
      }
      persistCurrentRunCheckpoint();
      renderShopOverlay();
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-lock]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (adManager.isBusy()) return;
      sound.playUiClick();
      engine.toggleLockOffer(Number(btn.dataset.lock));
      persistCurrentRunCheckpoint();
      renderShopOverlay();
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (adManager.isBusy()) return;
      const uid = Number(btn.dataset.sell);
      const targetW = engine.weapons.find((w) => w.uid === uid);
      const refund = engine.sellWeapon(uid);
      selectedSellUid = null;
      if (refund > 0 && targetW) {
        showToast(`已出售 ${WEAPONS[targetW.defId].name}·${TIER_META[targetW.tier].label}，返还 +${refund} 金币`);
      }
      persistCurrentRunCheckpoint();
      renderShopOverlay();
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-reroll-gold]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (adManager.isBusy()) return;
      if (engine.rerollShop(false)) {
        sound.playUiClick();
        persistCurrentRunCheckpoint();
        renderShopOverlay();
      }
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-reroll-ad]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (adManager.isBusy() || !engine.canAdRerollShop()) return;
      const expectedWave = engine.waveIndex;
      const ok = await adManager.showRewardedVideo('shop_refresh');
      if (!ok) {
        showAdFailureToast();
        return;
      }
      if (engine.phase !== 'shop' || engine.waveIndex !== expectedWave) return;
      if (engine.rerollShop(true)) {
        sound.playUiClick();
        persistCurrentRunCheckpoint();
        renderShopOverlay();
      }
    });
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-next-wave]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (adManager.isBusy() || engine.phase !== 'shop') return;
      sound.playUiClick();
      shopStatsOpen = false;
      selectedSellUid = null;
      engine.enterNextWaveFromShop();
      persistCurrentRunCheckpoint();
      lastPhase = engine.phase;
      syncMusicMode();
      renderOverlay();
      syncHud();
      triggerBossWarningIfPresent();
    });
  });
}

function formatPctClean(ratio: number): string {
  const pct = ratio * 100;
  const rounded1 = Math.round(pct * 10) / 10;
  return Number.isInteger(rounded1) ? `${rounded1}%` : `${rounded1.toFixed(1)}%`;
}

function formatBlessingDynamicDescription(
  b: { description: string },
  preview: BlessingNextPreview | null,
): string {
  if (!preview || !preview.isDiminished) return b.description;
  const eff = preview.effectiveEffects;
  const parts: string[] = [];
  if (eff.maxHp) parts.push(`生命上限 +${eff.maxHp} 并立即回复`);
  if (eff.armor) parts.push(`护甲 +${eff.armor}`);
  if (eff.dodgePct) parts.push(`闪避 +${formatPctClean(eff.dodgePct)}`);
  if (eff.damagePct) parts.push(`全武器与技能伤害 +${formatPctClean(eff.damagePct)}`);
  if (eff.attackSpeedPct) parts.push(`全武器攻速 +${formatPctClean(eff.attackSpeedPct)}`);
  if (eff.critPct) parts.push(`暴击率 +${formatPctClean(eff.critPct)}`);
  if (eff.lifesteal) parts.push(`暴击回血 +${eff.lifesteal}`);
  if (eff.healOnSkill) parts.push(`每次释放主动技回复 ${eff.healOnSkill} 生命`);
  if (eff.skillCdPct) parts.push(`主动技冷却 -${formatPctClean(eff.skillCdPct)}`);
  if (eff.bonusPierce) parts.push(`全远程穿透 +${eff.bonusPierce}`);
  if (eff.pickupRangePct) parts.push(`拾取吸附范围 +${formatPctClean(eff.pickupRangePct)}`);
  if (eff.moveSpeedPct) parts.push(`移动速度 +${formatPctClean(eff.moveSpeedPct)}`);
  if (eff.goldBonusPct) parts.push(`击败金币收益 +${formatPctClean(eff.goldBonusPct)}`);
  return parts.length > 0 ? parts.join('，') : b.description;
}

// ===== 3. 精英宝箱三选一金色祝福弹窗 =====
function renderBlessingOverlay(): void {
  const restoreScroll = beginOverlayRender(`blessing:w${engine.waveIndex}`, 'blessing');
  const canExtraAd =
    engine.blessingExtraAdsUsed < 2 && engine.pendingBlessings.length > engine.blessingPicksRemaining;
  const cardsHtml = engine.pendingBlessings
    .map((b) => {
      const preview = engine.getNextBlessingPreview(b.id);
      const ownedStacks = preview?.ownedStacks ?? engine.getBlessingStackCount(b.id);
      const isBreakthrough = Boolean(preview && preview.isDiminished);
      const breakthroughLv = Math.max(1, (preview?.nextStack ?? ownedStacks + 1) - 2);
      const stackText = b.maxStacks
        ? ` · 已叠 ${ownedStacks}/${b.maxStacks}`
        : isBreakthrough
          ? ` · 已满阶 (×${ownedStacks})`
          : ownedStacks > 0
            ? ` · Lv.${ownedStacks}`
            : '';
      const breakthroughBadge = isBreakthrough
        ? `<span class="blessing-breakthrough-pill">✦ 超限突破 +${breakthroughLv}</span>`
        : '';
      const descText = formatBlessingDynamicDescription(b, preview);
      return `
      <button class="blessing-card ${isBreakthrough ? 'is-breakthrough' : ''}" type="button" data-pick-blessing="${b.id}" style="border-color:${b.color}">
        <div style="display:flex;align-items:center;gap:10px;width:100%;">
          ${getBlessingIconSvg(b.id, b.color, 38)}
          <div style="display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0;flex:1;">
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
              <span class="blessing-tag" style="color:${b.color};background:${b.color}22">${b.tag}${stackText}</span>
              ${breakthroughBadge}
            </div>
            <div class="blessing-name" style="color:${isBreakthrough ? '#fef08a' : b.color}">${b.name}</div>
          </div>
        </div>
        <div class="blessing-desc">${descText}</div>
        <div class="blessing-cta ${isBreakthrough ? 'is-breakthrough' : ''}">${isBreakthrough ? '✦ 点击超限突破 →' : '点击激活此祝福 →'}</div>
      </button>
    `;
    })
    .join('');

  const isBossBlessing = engine.blessingSource === 'boss';
  const endlessPhase = engine.endlessMode ? engine.getEndlessPhaseInfo() : null;
  overlayRoot.innerHTML = `
    <div class="modal-card blessing-modal">
      <div class="modal-header">
        <div>
          <div class="brand-title" style="font-size:22px;">${
            isBossBlessing ? '无尽首领 · 超限圣遗物' : '星辰宝箱 · 金色祝福'
          }</div>
          <div class="brand-code">${
            isBossBlessing
              ? `BOSS DEFEATED // 已击败「${engine.lastClearedBossName || '无尽首领'}」· ${endlessPhase?.phaseLabel ?? '无尽冲榜'} · 经典无尽圣遗物（可选 ${engine.blessingPicksRemaining} 项）`
              : `ELITE REWARD // 还可选择 ${engine.blessingPicksRemaining} 项`
          }</div>
        </div>
        <div class="blessing-header-actions">
          ${
            canExtraAd
              ? `<button id="btn-blessing-ad" class="btn btn-ad">${ICONS.play(12)} 看广告：多选 1 张（三选二）</button>`
              : ''
          }
          <button id="btn-blessing-suspend" class="btn btn-ghost" type="button" style="padding:7px 12px;font-size:12px;" title="保存当前祝福选项并返回大厅，随时续战">
            ${ICONS.home(13)} 暂存回大厅
          </button>
        </div>
      </div>
      <div class="blessing-grid">${cardsHtml}</div>
    </div>
  `;

  restoreScroll();

  document.getElementById('btn-blessing-suspend')?.addEventListener('click', () => {
    if (adManager.isBusy()) return;
    sound.playUiClick();
    suspendCurrentRunToLobby();
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-pick-blessing]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (adManager.isBusy() || engine.phase !== 'blessing') return;
      if (engine.chooseBlessing(btn.dataset.pickBlessing!)) {
        triggerHaptic('medium');
        persistCurrentRunCheckpoint();
        lastPhase = engine.phase;
        syncMusicMode();
        renderOverlay();
        syncHud();
      }
    });
  });

  document.getElementById('btn-blessing-ad')?.addEventListener('click', async () => {
    if (adManager.isBusy() || engine.phase !== 'blessing') return;
    const expectedWave = engine.waveIndex;
    const ok = await adManager.showRewardedVideo('blessing_extra');
    if (!ok) {
      showAdFailureToast();
      return;
    }
    if (engine.phase !== 'blessing' || engine.waveIndex !== expectedWave) return;
    if (engine.grantExtraBlessingPickWithAd()) {
      persistCurrentRunCheckpoint();
      renderBlessingOverlay();
    }
  });
}

// ===== 4. 暂停面板（实时 DPS + 局内快捷设置 + 放弃返回大厅二次确认） =====
function renderPauseOverlay(): void {
  const restoreScroll = beginOverlayRender(
    `pause:${pauseView}:${pauseSettingsTab}`,
    `pause:${pauseView}:${pauseSettingsTab}`,
  );
  const snap = progressStore.getSnapshot();
  const bgmPct = Math.round(sound.getBgmVolume() * 100);
  const sfxPct = Math.round(sound.getSfxVolume() * 100);
  const waveNum = engine.waveIndex + 1;
  const waveLabel = engine.endlessMode
    ? `∞ 无尽第 ${waveNum} 层`
    : `第 ${waveNum}/${engine.getTotalWavesInChapter()} 波`;

  const dpsList = engine.getDamageBreakdown();
  const activeSyns = engine.getSynergyStates().filter((s) => s.count > 0);
  const synHtml =
    activeSyns.length > 0
      ? activeSyns
          .map(
            (s) => `
          <span class="syn-badge ${s.activeLevel > 0 ? 'active' : ''}" style="border-color:${s.def.color};color:${s.activeLevel > 0 ? s.def.color : '#cbd5e1'}">
            ${getSynergyIconSvg(s.def.tag, 12)} ${s.def.name} ${s.count}/6
          </span>
        `,
          )
          .join('')
      : `<span style="font-size:12px;color:#64748b;">暂未激活羁绊</span>`;

  const dpsRowsHtml =
    dpsList.length > 0
      ? dpsList
          .map(
            (d) => `
          <div class="dps-row">
            <div class="dps-meta">
              <span style="color:${d.color}">${d.label}</span>
              <span style="font-family:var(--font-mono)">${d.damage} (${Math.round(d.share * 100)}%)</span>
            </div>
            <div class="dps-track">
              <div class="dps-fill" style="width:${Math.max(4, Math.round(d.share * 100))}%;background:${d.color}"></div>
            </div>
          </div>
        `,
          )
          .join('')
      : `<div style="font-size:12px;color:#64748b;text-align:center;padding:12px 0;">尚无伤害记录，继续作战即可查看实时输出占比</div>`;

  const pauseSettingsPaneHtml =
    pauseSettingsTab === 'graphics'
      ? `
        <div class="setting-row">
          <div class="setting-meta">
            <div class="setting-name">画面品质</div>
            <div class="setting-sub">低功耗设备可随时切换流畅模式</div>
          </div>
          <button id="btn-pause-quality" class="btn btn-cyan" style="padding:5px 11px;font-size:12px;" type="button">
            ${snap.qualityMode === 'eco' ? '流畅省电' : '高清画质'}
          </button>
        </div>
        <div class="setting-row setting-row-stack">
          <div class="setting-meta">
            <div class="setting-name">帧率上限</div>
            <div class="setting-sub">按屏幕刷新率选择画面流畅度</div>
          </div>
          <div class="fps-seg-group" role="group" aria-label="帧率上限">
            ${([60, 90, 120] as const)
              .map(
                (fps) =>
                  `<button class="btn ${snap.targetFps === fps ? 'btn-cyan' : 'btn-ghost'} fps-seg-btn" type="button" data-pause-fps="${fps}">${fps}帧</button>`,
              )
              .join('')}
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-meta">
            <div class="setting-name">伤害数字显示</div>
            <div class="setting-sub">关闭后战斗视野更清爽</div>
          </div>
          <button id="btn-pause-dmg-num" class="btn ${progressStore.getShowDamageNumbers() ? 'btn-cyan' : 'btn-ghost'}" style="padding:5px 11px;font-size:12px;" type="button">
            ${progressStore.getShowDamageNumbers() ? '开启' : '已关闭'}
          </button>
        </div>
        <div class="setting-row">
          <div class="setting-meta">
            <div class="setting-name">打击镜头震动</div>
            <div class="setting-sub">重击与大招时的镜头反馈</div>
          </div>
          <button id="btn-pause-shake" class="btn ${progressStore.getScreenShakeEnabled() ? 'btn-cyan' : 'btn-ghost'}" style="padding:5px 11px;font-size:12px;" type="button">
            ${progressStore.getScreenShakeEnabled() ? '开启' : '已关闭'}
          </button>
        </div>
        <div class="setting-row">
          <div class="setting-meta">
            <div class="setting-name">显示实时帧率</div>
            <div class="setting-sub">右上角显示当前画面帧率</div>
          </div>
          <button id="btn-pause-perf" class="btn ${progressStore.getShowPerfOverlay() ? 'btn-cyan' : 'btn-ghost'}" style="padding:5px 11px;font-size:12px;" type="button">
            ${progressStore.getShowPerfOverlay() ? '开启' : '已关闭'}
          </button>
        </div>
      `
      : pauseSettingsTab === 'audio'
        ? `
          <div class="setting-row setting-row-stack">
            <div class="setting-meta">
              <div class="setting-name">背景音乐（<strong id="val-pause-bgm">${bgmPct}%</strong>）</div>
              <div class="setting-sub">战斗与首领战背景配乐</div>
            </div>
            <div class="vol-control">
              <input id="slider-pause-bgm" class="vol-slider" type="range" min="0" max="100" step="5" value="${bgmPct}" />
              <button id="btn-pause-bgm" class="btn ${sound.isBgmEnabled() ? 'btn-cyan' : 'btn-ghost'}" style="padding:4px 9px;font-size:11.5px;" type="button">
                ${sound.isBgmEnabled() ? '开启' : '关闭'}
              </button>
            </div>
          </div>
          <div class="setting-row setting-row-stack">
            <div class="setting-meta">
              <div class="setting-name">战斗音效（<strong id="val-pause-sfx">${sfxPct}%</strong>）</div>
              <div class="setting-sub">打击、技能与拾取音效</div>
            </div>
            <div class="vol-control">
              <input id="slider-pause-sfx" class="vol-slider" type="range" min="0" max="100" step="5" value="${sfxPct}" />
              <button id="btn-pause-sfx" class="btn ${sound.isSfxEnabled() ? 'btn-cyan' : 'btn-ghost'}" style="padding:4px 9px;font-size:11.5px;" type="button">
                ${sound.isSfxEnabled() ? '开启' : '关闭'}
              </button>
            </div>
          </div>
        `
        : `
          <div class="setting-row">
            <div class="setting-meta">
              <div class="setting-name">大招按键位置</div>
              <div class="setting-sub">切换左手或右手大招热区</div>
            </div>
            <button id="btn-pause-skill-hand" class="btn btn-cyan" style="padding:5px 11px;font-size:12px;" type="button">
              ${progressStore.getSkillHand() === 'left' ? '左手区域（左）' : '右手区域（右）'}
            </button>
          </div>
          <div class="setting-row">
            <div class="setting-meta">
              <div class="setting-name">触觉震动反馈</div>
              <div class="setting-sub">移动端大招、升阶与破盾轻震</div>
            </div>
            <button id="btn-pause-haptics" class="btn ${progressStore.getHapticsEnabled() ? 'btn-cyan' : 'btn-ghost'}" style="padding:5px 11px;font-size:12px;" type="button">
              ${progressStore.getHapticsEnabled() ? '开启' : '已关闭'}
            </button>
          </div>
        `;

  const pauseSettingsHtml = `
    <div class="settings-tabs pause-settings-tabs" role="tablist" aria-label="局内设置分类">
      ${(
        [
          { id: 'graphics', label: '🖥️ 画面' },
          { id: 'audio', label: '🔊 音频' },
          { id: 'controls', label: '🎮 操控' },
        ] as const
      )
        .map(
          (t) =>
            `<button class="settings-tab-btn ${pauseSettingsTab === t.id ? 'active' : ''}" type="button" role="tab" aria-selected="${pauseSettingsTab === t.id}" data-pause-settings-tab="${t.id}">${t.label}</button>`,
        )
        .join('')}
    </div>
    <div class="pause-settings-list">
      ${pauseSettingsPaneHtml}
    </div>
  `;

  const canSuspend = canSuspendCurrentRun();
  const settlePreview = getPendingAbandonSettlementPreview();
  const modeSummaryLabel = engine.endlessMode
    ? `∞ 无尽突围 · 第 ${engine.waveIndex + 1} 层`
    : `${CHAPTERS[engine.chapterId].name} · ${waveLabel}`;

  const confirmQuitHtml = `
    <div class="pause-confirm-box">
      <div class="pause-confirm-title">确定放弃本局并结算？</div>
      <div class="pause-confirm-summary">
        <div class="pause-summary-row is-loss">
          <span class="pause-summary-badge">本局结束</span>
          <span class="pause-summary-text"><strong>${modeSummaryLabel}</strong> 的局内武器、祝福与金币将终止，无法再继续此局。</span>
        </div>
        <div class="pause-summary-row is-keep">
          <span class="pause-summary-badge">自动保留</span>
          <span class="pause-summary-text">${
            settlePreview.willSettle
              ? `立即结算 <strong style="color:#fde047;">+${settlePreview.pendingStardust} 星尘</strong>${
                  settlePreview.deltaKills > 0
                    ? ` 与 <strong style="color:#e2e8f0;">${settlePreview.deltaKills}</strong> 累计击败`
                    : ''
                }，武器熟练度、每日悬赏与成就全部保留。`
              : '本局尚无新增击败，退出不会影响已有的局外星尘与养成进度。'
          }</span>
        </div>
      </div>
      ${
        canSuspend
          ? `<div class="pause-confirm-tip">💡 只是临时离开？点击下方「暂存回大厅」即可保留本波开战前进度，稍后随时在大厅无缝续战。</div>`
          : `<div class="pause-confirm-tip is-muted">提示：第 1 波通关进入军械库后，即可随时一键「暂存回大厅」断点续战。</div>`
      }
      <div class="pause-confirm-actions">
        <button id="btn-confirm-quit" class="btn btn-danger" type="button">${
          settlePreview.pendingStardust > 0
            ? `确认放弃 (+${settlePreview.pendingStardust}星尘)`
            : '确认放弃本局'
        }</button>
        <div class="pause-safe-actions">
          ${
            canSuspend
              ? `<button id="btn-confirm-suspend" class="btn btn-ghost" type="button">${ICONS.home(13)} 暂存回大厅</button>`
              : ''
          }
          <button id="btn-cancel-quit" class="btn btn-cyan" type="button">${ICONS.play(12)} 继续战斗</button>
        </div>
      </div>
    </div>
  `;

  const bodyHtml =
    pauseView === 'confirm_quit'
      ? confirmQuitHtml
      : pauseView === 'settings'
        ? pauseSettingsHtml
        : pauseView === 'build'
          ? `<div class="pause-build-scroll">${renderOwnedBuildSummaryHtml()}</div>`
          : `
          <div style="display:flex;gap:6px;flex-wrap:wrap;">${synHtml}</div>
          <div class="dps-list">
            <div class="side-section-title" style="margin-bottom:2px;">实时伤害贡献</div>
            ${dpsRowsHtml}
          </div>
        `;

  overlayRoot.innerHTML = `
    <div class="modal-card pause-modal">
      <div class="modal-header">
        <div>
          <div class="brand-title" style="font-size:21px;">战斗暂停</div>
          <div class="brand-code">${engine.getActiveHero().name} · ${waveLabel} · 最高连击 ${engine.maxCombo}</div>
        </div>
        ${
          pauseView === 'confirm_quit'
            ? ''
            : `
          <div class="pause-tabs">
            <button id="btn-pause-tab-dps" class="btn ${pauseView === 'dps' ? 'btn-cyan' : 'btn-ghost'} pause-tab-btn" type="button">伤害统计</button>
            <button id="btn-pause-tab-build" class="btn ${pauseView === 'build' ? 'btn-cyan' : 'btn-ghost'} pause-tab-btn" type="button">构筑明细</button>
            <button id="btn-pause-tab-settings" class="btn ${pauseView === 'settings' ? 'btn-cyan' : 'btn-ghost'} pause-tab-btn" type="button">${ICONS.settings(12)} 设置</button>
          </div>
        `
        }
      </div>

      ${bodyHtml}

      ${
        pauseView === 'confirm_quit'
          ? ''
          : `
        <div class="pause-footer-row">
          <div class="pause-danger-group">
            <button id="btn-pause-lobby" class="btn btn-ghost-danger" type="button">放弃本局</button>
            ${!canSuspend ? `<span class="pause-wave1-note">第 1 波后可暂存</span>` : ''}
          </div>
          <div class="pause-safe-actions">
            ${
              canSuspend
                ? `<button id="btn-pause-suspend" class="btn btn-cyan" type="button" title="保留本波开战前进度并返回大厅，随时续战">${ICONS.home(13)} 暂存回大厅</button>`
                : ''
            }
            <button id="btn-resume" class="btn btn-primary" type="button">${ICONS.play(13)} 继续突围 [Esc]</button>
          </div>
        </div>
      `
      }
    </div>
  `;

  restoreScroll();

  document.getElementById('btn-pause-tab-dps')?.addEventListener('click', () => {
    sound.playUiClick();
    pauseView = 'dps';
    syncMusicMode();
    renderPauseOverlay();
  });

  document.getElementById('btn-pause-tab-build')?.addEventListener('click', () => {
    sound.playUiClick();
    pauseView = 'build';
    syncMusicMode();
    renderPauseOverlay();
  });

  document.getElementById('btn-pause-tab-settings')?.addEventListener('click', () => {
    sound.playUiClick();
    pauseView = 'settings';
    syncMusicMode();
    renderPauseOverlay();
  });

  document.getElementById('btn-resume')?.addEventListener('click', () => {
    sound.playUiClick();
    pauseView = 'dps';
    engine.togglePause(false);
    syncMusicMode();
    renderOverlay();
  });

  document.getElementById('btn-pause-suspend')?.addEventListener('click', () => {
    sound.playUiClick();
    suspendCurrentRunToLobby();
  });

  document.getElementById('btn-confirm-suspend')?.addEventListener('click', () => {
    sound.playUiClick();
    suspendCurrentRunToLobby();
  });

  document.getElementById('btn-pause-lobby')?.addEventListener('click', () => {
    sound.playUiClick();
    pauseView = 'confirm_quit';
    renderPauseOverlay();
  });

  document.getElementById('btn-cancel-quit')?.addEventListener('click', () => {
    sound.playUiClick();
    pauseView = 'dps';
    renderPauseOverlay();
  });

  document.getElementById('btn-confirm-quit')?.addEventListener('click', () => {
    sound.playUiClick();
    // 结算本局尚未入账的增量击败与星尘，避免玩家中途放弃白打
    let settledDust = 0;
    const achMetrics = engine.getRunAchievementMetrics();
    const deltaKills = Math.max(0, engine.totalKills - recordedKills);
    const deltaElites = Math.max(0, achMetrics.elitesKilled - recordedElites);
    const deltaBosses = Math.max(0, achMetrics.bossesKilled - recordedBosses);
    if (deltaKills > 0 || engine.waveIndex > 0) {
      const deltaWeaponKills: Record<string, number> = {};
      for (const [wid, count] of Object.entries(engine.weaponKillsThisRun)) {
        const delta = Math.max(0, count - (recordedWeaponKills[wid] ?? 0));
        if (delta > 0) deltaWeaponKills[wid] = delta;
      }
      const res = progressStore.recordRunResult(
        deltaKills,
        engine.waveIndex + 1,
        false,
        engine.maxCombo,
        {
          chapterId: engine.chapterId,
          endless: engine.endlessMode,
          heroId: engine.activeHeroId,
          heroName: engine.getActiveHero().name,
          weaponKills: deltaWeaponKills,
          weaponMaxTier: engine.weaponMaxTierThisRun,
          incremental: recordedRunCounted,
          stardustAlreadyAwarded: recordedStardust,
          totalRunKillsForStardust: engine.totalKills,
          revivedThisRun: engine.revivedThisRun,
          maxSynergyLevel: Math.max(0, ...SYNERGY_LIST.map((s) => engine.getSynergyLevel(s.tag))),
          t4WeaponCount: engine.weapons.filter((w) => w.tier >= 4).length,
          maxOverclockLevel: engine.weapons.reduce((m, w) => Math.max(m, w.overclockLevel), 0),
          deltaElitesKilled: deltaElites,
          deltaBossesKilled: deltaBosses,
          achMetrics,
        },
      );
      settledDust = res.stardustEarned;
      recordedRunCounted = true;
      recordedKills = engine.totalKills;
      recordedElites = achMetrics.elitesKilled;
      recordedBosses = achMetrics.bossesKilled;
      recordedStardust += settledDust;
      recordedWeaponKills = { ...engine.weaponKillsThisRun };
      notifyNewMilestonesFromList(progressStore.getMilestoneStates());
    }

    pauseView = 'dps';
    progressStore.clearRunCheckpoint();
    engine.paused = false;
    engine.phase = 'menu';
    lastPhase = 'menu';
    selectedDailyChallenge = false;
    joystick.reset();
    inspectedHeroId = progressStore.getSelectedHeroId();
    inspectedSkinId = progressStore.getSelectedSkinId(inspectedHeroId);
    syncMusicMode();
    renderOverlay();
    syncHud();
    showToast(settledDust > 0 ? `已放弃本局并返回大厅 · 结算 +${settledDust} 星尘` : '已放弃本局并返回大厅');
  });

  // 局内暂停设置即时生效
  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-pause-settings-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      pauseSettingsTab = (btn.dataset.pauseSettingsTab as PauseSettingsTab) ?? 'graphics';
      syncMusicMode();
      renderPauseOverlay();
    });
  });

  document.getElementById('btn-pause-quality')?.addEventListener('click', () => {
    sound.playUiClick();
    const next: QualityMode = progressStore.getQualityMode() === 'eco' ? 'high' : 'eco';
    applyQualityMode(next);
    showToast(next === 'eco' ? '已切换为流畅省电画质' : '已切换为高清画质');
    renderPauseOverlay();
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-pause-fps]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.dataset.pauseFps);
      const next: TargetFps = val === 60 ? 60 : val === 90 ? 90 : 120;
      sound.playUiClick();
      progressStore.setTargetFps(next);
      targetFps = next;
      nextFrameAt = performance.now();
      showToast(`帧率上限已切换为 ${next} 帧`);
      renderPauseOverlay();
    });
  });

  document.getElementById('btn-pause-dmg-num')?.addEventListener('click', () => {
    sound.playUiClick();
    const next = !progressStore.getShowDamageNumbers();
    progressStore.setShowDamageNumbers(next);
    engine.showDamageNumbers = next;
    renderPauseOverlay();
  });

  document.getElementById('btn-pause-shake')?.addEventListener('click', () => {
    sound.playUiClick();
    const next = !progressStore.getScreenShakeEnabled();
    progressStore.setScreenShakeEnabled(next);
    engine.screenShakeEnabled = next;
    if (!next) {
      engine.shakeTrauma = 0;
      engine.shakeTime = 0;
      engine.shakeMagnitude = 0;
      engine.camKickX = 0;
      engine.camKickY = 0;
    }
    renderPauseOverlay();
  });

  document.getElementById('btn-pause-haptics')?.addEventListener('click', () => {
    sound.playUiClick();
    const next = !progressStore.getHapticsEnabled();
    progressStore.setHapticsEnabled(next);
    if (next) triggerHaptic('medium');
    renderPauseOverlay();
  });

  document.getElementById('btn-pause-skill-hand')?.addEventListener('click', () => {
    sound.playUiClick();
    const next = progressStore.getSkillHand() === 'left' ? 'right' : 'left';
    progressStore.setSkillHand(next);
    applySkillHand();
    renderPauseOverlay();
  });

  document.getElementById('btn-pause-perf')?.addEventListener('click', () => {
    sound.playUiClick();
    const next = !progressStore.getShowPerfOverlay();
    progressStore.setShowPerfOverlay(next);
    showPerfOverlay = next;
    perfPillEl.classList.toggle('hidden', !next || engine.phase !== 'combat');
    renderPauseOverlay();
  });

  document.getElementById('slider-pause-bgm')?.addEventListener('input', (ev) => {
    const val = Number((ev.target as HTMLInputElement).value);
    const label = document.getElementById('val-pause-bgm');
    if (label) label.textContent = `${val}%`;
    const bgmVol = val / 100;
    sound.setPausedMuffle(false);
    sound.setBgmVolume(bgmVol, true);
    progressStore.setAudioVolumes(sound.getBgmVolume(), sound.getSfxVolume());
    const toggleBtn = document.getElementById('btn-pause-bgm');
    if (toggleBtn) {
      const on = sound.isBgmEnabled();
      toggleBtn.textContent = on ? '开启' : '关闭';
      toggleBtn.className = `btn ${on ? 'btn-cyan' : 'btn-ghost'}`;
    }
    syncTopHudButtons();
  });

  document.getElementById('slider-pause-sfx')?.addEventListener('input', (ev) => {
    const val = Number((ev.target as HTMLInputElement).value);
    const label = document.getElementById('val-pause-sfx');
    if (label) label.textContent = `${val}%`;
    const sfxVol = val / 100;
    sound.setSfxVolume(sfxVol, true);
    progressStore.setAudioVolumes(sound.getBgmVolume(), sound.getSfxVolume());
    const toggleBtn = document.getElementById('btn-pause-sfx');
    if (toggleBtn) {
      const on = sound.isSfxEnabled();
      toggleBtn.textContent = on ? '开启' : '关闭';
      toggleBtn.className = `btn ${on ? 'btn-cyan' : 'btn-ghost'}`;
    }
    syncTopHudButtons();
    if (sfxVol > 0) sound.playSfxVolumePreview(false);
  });

  document.getElementById('slider-pause-sfx')?.addEventListener('change', () => {
    if (sound.getSfxVolume() > 0) sound.playSfxVolumePreview(true);
  });

  document.getElementById('btn-pause-bgm')?.addEventListener('click', () => {
    sound.playUiClick();
    const on = sound.toggleBgm();
    if (on) {
      progressStore.setAudioVolumes(sound.getBgmVolume(), sound.getSfxVolume());
      syncMusicMode();
    }
    syncTopHudButtons();
    renderPauseOverlay();
  });

  document.getElementById('btn-pause-sfx')?.addEventListener('click', () => {
    const on = sound.toggleSfx();
    if (on) {
      progressStore.setAudioVolumes(sound.getBgmVolume(), sound.getSfxVolume());
      sound.playUiClick();
    }
    syncTopHudButtons();
    renderPauseOverlay();
  });
}

// ===== 4. 覆盖层总调度 =====
function renderOverlay(): void {
  portraitTargets = [];
  enemyPortraitTargets = [];
  if (engine.phase === 'combat') {
    if (engine.paused) {
      overlayRoot.classList.add('active');
      renderPauseOverlay();
      return;
    }
    overlayRoot.classList.remove('active');
    overlayRoot.innerHTML = '';
    resetOverlayScrollKeys();
    renderWeaponsDock();
    return;
  }

  overlayRoot.classList.add('active');

  if (engine.phase === 'menu') {
    renderLobbyOverlay();
    return;
  }

  if (engine.phase === 'shop') {
    if (engine.eliteEscapedLastWave) {
      engine.eliteEscapedLastWave = false;
      showToast('金冠精英已超时撤离 · 错失星辰宝箱', true);
    }
    pollLiveAchievements(performance.now(), true);
    persistCurrentRunCheckpoint();
    renderShopOverlay();
    return;
  }

  if (engine.phase === 'blessing') {
    pollLiveAchievements(performance.now(), true);
    persistCurrentRunCheckpoint();
    renderBlessingOverlay();
    return;
  }

  // victory or defeat（增量结算防复活/续战无尽双倍刷击杀与星尘，并立即清除断点防强退逃死）
  progressStore.clearRunCheckpoint();
  const isWin = engine.phase === 'victory';
  if (!runRecorded) {
    runRecorded = true;
    const achMetrics = engine.getRunAchievementMetrics();
    const deltaKills = Math.max(0, engine.totalKills - recordedKills);
    const deltaElites = Math.max(0, achMetrics.elitesKilled - recordedElites);
    const deltaBosses = Math.max(0, achMetrics.bossesKilled - recordedBosses);
    const deltaWeaponKills: Record<string, number> = {};
    for (const [wid, count] of Object.entries(engine.weaponKillsThisRun)) {
      const delta = Math.max(0, count - (recordedWeaponKills[wid] ?? 0));
      if (delta > 0) deltaWeaponKills[wid] = delta;
    }
    const runDamageSum = engine.getDamageBreakdown().reduce((sum, item) => sum + item.damage, 0);
    const dailyScore = engine.dailyChallenge
      ? calculateDailyChallengeScore(
          engine.waveIndex + 1,
          engine.totalKills,
          engine.playerHp / Math.max(1, engine.stats.maxHp),
          engine.elapsedSec,
          isWin,
          engine.hasDailyMutator('no_revive_bounty'),
          engine.hasDailyMutator('duo_boss'),
          engine.hasDailyMutator('swarm_rush'),
        )
      : 0;
    lastRunUnlocks = progressStore.recordRunResult(
      deltaKills,
      engine.waveIndex + 1,
      isWin,
      engine.maxCombo,
      {
        chapterId: engine.chapterId,
        endless: engine.endlessMode,
        crisisLevel: engine.crisisLevel,
        isDailyChallenge: Boolean(engine.dailyChallenge),
        dailyScore,
        heroId: engine.activeHeroId,
        heroName: engine.getActiveHero().name,
        weaponKills: deltaWeaponKills,
        weaponMaxTier: engine.weaponMaxTierThisRun,
        incremental: recordedRunCounted,
        stardustAlreadyAwarded: recordedStardust,
        totalRunKillsForStardust: engine.totalKills,
        revivedThisRun: engine.revivedThisRun,
        maxSynergyLevel: Math.max(0, ...SYNERGY_LIST.map((s) => engine.getSynergyLevel(s.tag))),
        t4WeaponCount: engine.weapons.filter((w) => w.tier >= 4).length,
        maxOverclockLevel: engine.weapons.reduce((m, w) => Math.max(m, w.overclockLevel), 0),
        deltaElitesKilled: deltaElites,
        deltaBossesKilled: deltaBosses,
        achMetrics,
        totalRunDamage: runDamageSum,
        runDurationSec: Math.round(engine.elapsedSec),
        finalWeapons: engine.weapons.map((w) => ({
          defId: w.defId,
          tier: w.tier,
          overclockLevel: w.overclockLevel,
        })),
      },
    );
    recordedRunCounted = true;
    recordedKills = engine.totalKills;
    recordedElites = achMetrics.elitesKilled;
    recordedBosses = achMetrics.bossesKilled;
    recordedStardust += lastRunUnlocks.stardustEarned;
    recordedWeaponKills = { ...engine.weaponKillsThisRun };
    notifyNewMilestonesFromList(progressStore.getMilestoneStates());
    if (engine.endlessMode) {
      tapPlatform.submitEndlessScore(engine.waveIndex + 1, engine.totalKills);
    }
  }
  const snap = progressStore.getSnapshot();
  const unlockedLabels = [
    ...lastRunUnlocks.newHeroes.map((hid) => `英雄「${HEROES[hid].name}」`),
    ...lastRunUnlocks.newSkins.map((sid) => `皮肤「${SKIN_BY_ID[sid].name}」`),
  ];
  const masteryUpLabels = lastRunUnlocks.masteryUps.map(
    (mu) => `${WEAPONS[mu.weaponId]?.name ?? mu.weaponId} ${mu.newLevel >= WEAPON_MASTERY_MAX_LEVEL ? '★Lv.5 传家宝' : `Lv.${mu.newLevel}`}`,
  );
  const breakdown = engine.getDamageBreakdown();
  const mvp = breakdown[0];
  const totalRunDamage = breakdown.reduce((sum, item) => sum + item.damage, 0);
  const formatDamageNum = (n: number): string => {
    if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(2)}亿`;
    if (n >= 100_000) return `${(n / 10_000).toFixed(1)}万`;
    return `${Math.round(n)}`;
  };
  const armorRedPct = Math.round(engine.getEffectiveArmorReductionPct() * 100);
  const dodgePct = Math.round(engine.getEffectiveDodgeChance() * 100);
  const critBonusPct = Math.round(engine.getEffectiveCritBonus() * 100);
  const effMoveSpd = Math.round(engine.getEffectiveMoveSpeed());
  const activeSynergies = engine.getSynergyStates().filter((s) => s.activeLevel > 0);
  const finalWeaponsHtml = engine.weapons
    .map((w) => {
      const def = WEAPONS[w.defId];
      const tm = TIER_META[w.tier];
      const isOc = w.overclockLevel > 0;
      const tierStr = isOc ? `✦神阶+${w.overclockLevel}` : tm.label;
      return `
        <div class="result-weapon-chip ${isOc ? 'is-overclock' : ''}" style="--rw-color:${isOc ? '#fbbf24' : tm.color}">
          <span class="rw-name">${def?.name ?? w.defId}</span>
          <span class="rw-tier">${tierStr}</span>
        </div>
      `;
    })
    .join('');
  const finalSynergiesHtml =
    activeSynergies.length > 0
      ? activeSynergies
          .map(
            (s) =>
              `<span class="result-syn-chip" style="color:${s.def.color};border-color:${s.def.color}55;background:${s.def.color}18">${s.def.name} ${s.count}/6</span>`,
          )
          .join('')
      : `<span class="result-syn-chip" style="color:#94a3b8;border-color:rgba(148,163,184,0.28);">未激活羁绊</span>`;
  const topDamageHtml = breakdown
    .filter((b) => b.damage > 0)
    .slice(0, 6)
    .map(
      (b) => `
        <div class="result-dmg-row">
          <div class="result-dmg-meta">
            <span style="color:${b.color};font-weight:800;">${b.label}</span>
            <span>${formatDamageNum(b.damage)}（${Math.round(b.share * 100)}%）</span>
          </div>
          <div class="result-dmg-track"><div class="result-dmg-fill" style="width:${Math.max(4, Math.round(b.share * 100))}%;background:${b.color};"></div></div>
        </div>
      `,
    )
    .join('');
  const earnedDust = lastRunUnlocks.stardustEarned;
  const chapterName = CHAPTERS[engine.chapterId].name;
  const nextChapter =
    isWin && !engine.endlessMode && !engine.dailyChallenge
      ? engine.chapterId === 'bamboo'
        ? CHAPTERS.shrine
        : engine.chapterId === 'shrine'
          ? CHAPTERS.void
          : null
      : null;

  // 底部固定操作栏：1 枚通栏主按钮 + 严格 2 列等宽次级网格（按钮位置永远固定，零滚动即可操作）
  let primaryBtnHtml = '';
  const secondaryBtns: string[] = [];
  if (isWin && nextChapter) {
    primaryBtnHtml = `<button id="btn-next-chapter" class="btn btn-primary result-primary-btn">${ICONS.play(13)} 进入下一章：${nextChapter.name} ${ICONS.arrowRight(14)}</button>`;
    if (!doubledStardustThisRun && earnedDust > 0) {
      secondaryBtns.push(`<button id="btn-double-stardust" class="btn btn-ad">${ICONS.play(12)} 双倍星尘 (+${earnedDust})</button>`);
    }
    secondaryBtns.push(`<button id="btn-continue-endless" class="btn btn-cyan">${ICONS.play(12)} 携装续战 ∞ 无尽</button>`);
  } else if (isWin && !engine.endlessMode && !engine.dailyChallenge && progressStore.isEndlessUnlocked()) {
    primaryBtnHtml = `<button id="btn-continue-endless" class="btn btn-primary result-primary-btn">${ICONS.play(13)} 携当前装备续战 ∞ 无尽 ${ICONS.arrowRight(14)}</button>`;
    if (!doubledStardustThisRun && earnedDust > 0) {
      secondaryBtns.push(`<button id="btn-double-stardust" class="btn btn-ad">${ICONS.play(12)} 双倍星尘 (+${earnedDust})</button>`);
    }
    secondaryBtns.push(`<button id="btn-restart" class="btn btn-cyan">${ICONS.play(12)} 重玩本章</button>`);
  } else {
    primaryBtnHtml = `<button id="btn-restart" class="btn btn-primary result-primary-btn">${ICONS.play(13)} ${engine.dailyChallenge ? '再战今日特训' : '再来一局'}</button>`;
    if (!isWin && !engine.revivedThisRun && !engine.hasDailyMutator('no_revive_bounty')) {
      secondaryBtns.push(`<button id="btn-revive-ad" class="btn btn-ad">${ICONS.play(12)} 看广告满血复活 (1/1)</button>`);
    }
    if (!doubledStardustThisRun && earnedDust > 0) {
      secondaryBtns.push(`<button id="btn-double-stardust" class="btn btn-ad">${ICONS.play(12)} 双倍星尘 (+${earnedDust})</button>`);
    }
  }
  secondaryBtns.push(`<button id="btn-save-poster" class="btn btn-ghost">📸 保存战报图</button>`);
  secondaryBtns.push(`<button id="btn-open-result-details" class="btn btn-ghost">📊 完整战报</button>`);
  secondaryBtns.push(`<button id="btn-back-lobby" class="btn btn-ghost">${ICONS.home(13)} 回大厅</button>`);
  const secondaryGridHtml = secondaryBtns
    .map((html, idx) => {
      const spanTwo = secondaryBtns.length % 2 === 1 && idx === secondaryBtns.length - 1;
      return `<div class="result-sec-cell ${spanTwo ? 'span-2' : ''}">${html}</div>`;
    })
    .join('');

  const resultDetailsModalHtml = resultDetailsOpen
    ? `
      <div class="result-detail-backdrop" id="result-detail-backdrop">
        <div class="modal-card result-detail-modal">
          <div class="result-detail-head">
            <div>
              <div class="brand-title" style="font-size:20px;">本局完整战报</div>
              <div class="brand-code">战局战报 · ${engine.getActiveHero().name} · 第 ${engine.waveIndex + 1} 波</div>
            </div>
            <button id="btn-close-result-details-top" class="btn btn-ghost" type="button" style="padding:5px 11px;font-size:12px;">✕ 关闭</button>
          </div>
          <div class="result-detail-scroll">
            <div class="result-telemetry-box">
              <div class="result-section-head">
                <span>终局面板属性</span>
                <span>持有金币 ${engine.gold}${engine.stats.phaseShieldMax > 0 ? ` · 相位盾 ${engine.stats.phaseShieldMax}层` : ''}</span>
              </div>
              <div class="result-stats-grid">
                <div class="result-stat-item"><span>最大生命</span><strong>${engine.stats.maxHp}</strong></div>
                <div class="result-stat-item"><span>总伤倍率</span><strong style="color:#fb7185">×${engine.getEffectiveTotalDamageMult().toFixed(2)}</strong></div>
                <div class="result-stat-item"><span>攻速倍率</span><strong style="color:#38bdf8">×${engine.stats.attackSpeedMult.toFixed(2)}</strong></div>
                <div class="result-stat-item"><span>暴击加成</span><strong style="color:#fde047">+${critBonusPct}%</strong></div>
                <div class="result-stat-item"><span>护甲减伤</span><strong style="color:#a78bfa">${engine.stats.armor} (${armorRedPct}%)</strong></div>
                <div class="result-stat-item"><span>闪避几率</span><strong style="color:#34d399">${dodgePct}%</strong></div>
                <div class="result-stat-item"><span>暴击回血</span><strong style="color:#f472b6">+${engine.stats.lifesteal}</strong></div>
                <div class="result-stat-item"><span>移动速度</span><strong>${effMoveSpd}</strong></div>
                <div class="result-stat-item"><span>远程穿透</span><strong>+${engine.stats.bonusPierce}</strong></div>
              </div>

              <div class="result-section-head" style="margin-top:8px;">
                <span>终局配装 (${engine.weapons.length}/${MAX_WEAPONS})</span>
                <span class="result-syn-row">${finalSynergiesHtml}</span>
              </div>
              <div class="result-weapons-row">${finalWeaponsHtml}</div>

              ${
                topDamageHtml
                  ? `
                <div class="result-section-head" style="margin-top:8px;">
                  <span>伤害构成明细</span>
                  <span>累计 ${formatDamageNum(totalRunDamage)}</span>
                </div>
                <div class="result-dmg-list">${topDamageHtml}</div>
              `
                  : ''
              }
            </div>
          </div>
          <div class="result-detail-foot">
            <button id="btn-close-result-details" class="btn btn-primary result-primary-btn" type="button">返回结算</button>
          </div>
        </div>
      </div>
    `
    : '';

  const restoreResultScroll = beginOverlayRender(
    `result:${engine.phase}:w${engine.waveIndex}`,
    resultDetailsOpen ? 'result-detail' : '',
  );
  const dailyResultBannerHtml = engine.dailyChallenge
    ? (() => {
        const dcScore = calculateDailyChallengeScore(
          engine.waveIndex + 1,
          engine.totalKills,
          engine.playerHp / Math.max(1, engine.stats.maxHp),
          engine.elapsedSec,
          isWin,
          engine.hasDailyMutator('no_revive_bounty'),
          engine.hasDailyMutator('duo_boss'),
          engine.hasDailyMutator('swarm_rush'),
        );
        const dcGrade = getDailyChallengeGrade(dcScore, isWin);
        const dcState = progressStore.getDailyChallengeState();
        return `
          <div class="result-daily-banner" style="border-color:${dcGrade.color}66;">
            <div class="result-daily-grade" style="color:${dcGrade.color};border-color:${dcGrade.color}99;background:${dcGrade.color}1a;">${dcGrade.grade}</div>
            <div class="result-daily-meta">
              <div class="result-daily-top">
                <strong style="color:${dcGrade.color};">⚡ 每日特训 · ${dcGrade.label}</strong>
                <span>本局 <b>${dcScore}</b> 分 · 今日最高 <b>${dcState.bestScoreToday}</b> 分</span>
              </div>
              <div class="daily-stage-chips">
                <span class="daily-stage-chip ${dcState.participationClaimedToday ? 'done' : ''}">${dcState.participationClaimedToday ? '✓' : '①'} 参与 +80</span>
                <span class="daily-stage-chip ${dcState.midRewardClaimedToday ? 'done' : ''}">${dcState.midRewardClaimedToday ? '✓' : '②'} 破W6 +100</span>
                <span class="daily-stage-chip ${dcState.clearRewardClaimedToday ? 'done' : ''}">${dcState.clearRewardClaimedToday ? '✓' : '③'} 通关 +240</span>
              </div>
            </div>
          </div>
        `;
      })()
    : '';

  overlayRoot.innerHTML = `
    <div class="modal-card result-card result-card-compact" style="text-align:center;">
      <div class="result-head">
        <div class="brand-title result-title">${engine.dailyChallenge ? (isWin ? '每日特训 · 突围成功' : '每日特训结算') : isWin ? `${chapterName} · 突围成功` : engine.endlessMode ? '无尽突围结算' : '力竭倒下'}</div>
        <div class="result-sub">
          ${engine.getActiveHero().name}（${engine.getActiveSkin().name}） · 第 ${engine.waveIndex + 1}${engine.endlessMode ? '' : `/${engine.getTotalWavesInChapter()}`} 波
        </div>
      </div>

      <div class="result-body">
        ${dailyResultBannerHtml}
        <div class="stardust-reward-box">
          ${ICONS.stardust(15)} 本局获得星尘 <strong>+${doubledStardustThisRun ? earnedDust * 2 : earnedDust}</strong>（总计 ${snap.stardust}）
        </div>

        <div class="result-kpi-grid">
          <div class="result-kpi-card">
            <span>击败敌数</span>
            <strong>${engine.totalKills}</strong>
          </div>
          <div class="result-kpi-card">
            <span>最高连击</span>
            <strong style="color:#fde047">${engine.maxCombo}</strong>
          </div>
          <div class="result-kpi-card">
            <span>本局总伤</span>
            <strong style="color:#fb7185">${formatDamageNum(totalRunDamage)}</strong>
          </div>
          <div class="result-kpi-card">
            <span>本局 MVP</span>
            <strong style="color:${mvp?.color ?? '#38bdf8'}">${mvp && mvp.damage > 0 ? `${mvp.label.replace(/\(.*\)/, '')} ${Math.round(mvp.share * 100)}%` : '—'}</strong>
          </div>
        </div>

        <div class="result-quick-strip">
          <span>生命 <b>${engine.stats.maxHp}</b> · 总伤 <b>×${engine.getEffectiveTotalDamageMult().toFixed(2)}</b> · 暴击 <b>+${critBonusPct}%</b> · 护甲 <b>${armorRedPct}%</b> · 闪避 <b>${dodgePct}%</b></span>
        </div>

        ${(() => {
          if (isWin) return '';
          const unclaimedCnt = progressStore.getUnclaimedQuestCount();
          const unclaimedDust = progressStore.getUnclaimedRewardTotal();
          const upgradeableTalents = TALENT_LIST.filter((t) => {
            const lv = snap.talents[t.id] ?? 0;
            return lv < t.maxLevel && snap.stardust >= getTalentUpgradeCost(t.id, lv);
          });
          if (unclaimedCnt > 0) {
            return `
              <button id="btn-defeat-powerup" class="result-powerup-nudge" data-nudge-target="quests" type="button">
                <span>🎁 有 <strong>${unclaimedCnt} 项</strong> 悬赏/功勋可领取（+${unclaimedDust} 星尘）</span>
                <em>立即领取 →</em>
              </button>
            `;
          }
          if (upgradeableTalents.length > 0) {
            return `
              <button id="btn-defeat-powerup" class="result-powerup-nudge" data-nudge-target="talents" type="button">
                <span>✦ 当前星尘可强化 <strong>${upgradeableTalents[0].name}</strong> 等 ${upgradeableTalents.length} 项星魂天赋</span>
                <em>一键变强 →</em>
              </button>
            `;
          }
          return '';
        })()}

        ${(() => {
          const nextGoal = progressStore.getNextRecommendedMilestones(1, engine.activeHeroId)[0];
          if (!nextGoal) return '';
          const tm = MILESTONE_TIER_META[nextGoal.def.tier];
          const gPct = Math.min(100, Math.round((nextGoal.current / Math.max(1, nextGoal.def.target)) * 100));
          return `
            <button id="btn-result-next-goal" class="result-next-goal" type="button" title="点击前往查看全部 108 项星穹功勋">
              <div class="rng-top">
                <span class="rng-kicker">🎯 距离下一个功勋仅一步之遥</span>
                <span class="rng-reward">+${nextGoal.def.rewardStardust} 星尘</span>
              </div>
              <div class="rng-main">
                <span class="milestone-tag" style="color:${tm.color};border-color:${tm.color}66;background:${tm.color}18;">${tm.label}</span>
                <strong class="rng-title">${nextGoal.def.title}</strong>
                <span class="rng-desc">${nextGoal.def.desc}</span>
                <span class="rng-prog">${formatCompactCount(nextGoal.current)}/${formatCompactCount(nextGoal.def.target)}</span>
              </div>
              <div class="prog-track rng-track"><div class="prog-fill" style="width:${gPct}%"></div></div>
            </button>
          `;
        })()}

        ${
          isWin && nextChapter
            ? `<div class="unlock-banner result-compact-banner" style="border-color:rgba(251,191,36,0.55);background:rgba(251,191,36,0.12);color:#fef08a;">✦ 下一关已就绪：${nextChapter.code} ${nextChapter.name}（${nextChapter.difficultyLabel} ${nextChapter.difficultyStars}）</div>`
            : isWin && !engine.endlessMode
              ? `<div class="unlock-banner result-compact-banner" style="border-color:rgba(192,132,252,0.55);background:rgba(192,132,252,0.14);color:#e9d5ff;">✦ 全部章节通关！已开启 ∞ 无尽突围冲榜模式</div>`
              : ''
        }
        ${
          masteryUpLabels.length > 0
            ? `<div class="unlock-banner result-compact-banner" style="border-color:rgba(56,189,248,0.55);background:rgba(56,189,248,0.14);color:#bae6fd;">熟练度提升：${masteryUpLabels.join('、')}</div>`
            : ''
        }
        ${
          unlockedLabels.length > 0
            ? `<div class="unlock-banner result-compact-banner">新解锁：${unlockedLabels.join('、')}</div>`
            : ''
        }
      </div>

      <div class="result-footer">
        ${primaryBtnHtml}
        <div class="result-secondary-grid">
          ${secondaryGridHtml}
        </div>
      </div>
    </div>
    ${resultDetailsModalHtml}
  `;

  restoreResultScroll();

  document.getElementById('btn-defeat-powerup')?.addEventListener('click', (ev) => {
    const target = (ev.currentTarget as HTMLButtonElement).dataset.nudgeTarget;
    sound.playUiClick();
    resultDetailsOpen = false;
    lobbyTab = target === 'talents' ? 'talents' : 'quests';
    if (lobbyTab === 'quests') questSubTab = 'daily';
    engine.phase = 'menu';
    lastPhase = 'menu';
    joystick.reset();
    inspectedHeroId = progressStore.getSelectedHeroId();
    inspectedSkinId = progressStore.getSelectedSkinId(inspectedHeroId);
    syncMusicMode();
    renderOverlay();
    syncHud();
  });

  document.getElementById('btn-save-poster')?.addEventListener('click', () => {
    sound.playUiClick();
    const ri = progressStore.getAchievementRankInfo();
    const ok = downloadSharePosterPng({
      titleText: ri.equippedTitle.titleName,
      titleColor: ri.equippedTitle.color,
      heroName: engine.getActiveHero().name,
      skinName: engine.getActiveSkin().name,
      mode: engine.dailyChallenge ? 'daily' : engine.endlessMode ? 'endless' : 'chapter',
      chapterId: engine.chapterId,
      crisisLevel: engine.crisisLevel,
      wave: engine.waveIndex + 1,
      cleared: isWin,
      kills: engine.totalKills,
      maxCombo: engine.maxCombo,
      totalDamage: totalRunDamage,
      mvpLabel: mvp && mvp.damage > 0 ? mvp.label.replace(/\(.*\)/, '') : '',
      mvpSharePct: mvp && mvp.damage > 0 ? Math.round(mvp.share * 100) : 0,
      weapons: engine.weapons.map((w) => ({
        defId: w.defId,
        tier: w.tier,
        overclockLevel: w.overclockLevel,
      })),
      dateKey: snap.daily.dateKey,
    });
    if (ok) showToast('📸 已生成并保存炫耀战报 PNG 海报！');
  });

  document.getElementById('btn-result-next-goal')?.addEventListener('click', () => {
    sound.playUiClick();
    resultDetailsOpen = false;
    lobbyTab = 'quests';
    questSubTab = 'milestones';
    engine.phase = 'menu';
    lastPhase = 'menu';
    joystick.reset();
    inspectedHeroId = progressStore.getSelectedHeroId();
    inspectedSkinId = progressStore.getSelectedSkinId(inspectedHeroId);
    syncMusicMode();
    renderOverlay();
    syncHud();
  });

  document.getElementById('btn-open-result-details')?.addEventListener('click', () => {
    sound.playUiClick();
    resultDetailsOpen = true;
    renderOverlay();
  });

  const closeResultDetails = () => {
    sound.playUiClick();
    resultDetailsOpen = false;
    renderOverlay();
  };
  document.getElementById('btn-close-result-details')?.addEventListener('click', closeResultDetails);
  document.getElementById('btn-close-result-details-top')?.addEventListener('click', closeResultDetails);
  document.getElementById('result-detail-backdrop')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) closeResultDetails();
  });

  document.getElementById('btn-next-chapter')?.addEventListener('click', () => {
    if (!nextChapter) return;
    sound.playUiClick();
    resultDetailsOpen = false;
    progressStore.selectChapter(nextChapter.id);
    selectedChapterId = nextChapter.id;
    selectedEndless = false;
    launchRunWith(engine.activeHeroId, engine.activeSkinId);
  });

  document.getElementById('btn-continue-endless')?.addEventListener('click', () => {
    if (adManager.isBusy()) return;
    sound.play('merge');
    resultDetailsOpen = false;
    selectedEndless = true;
    runRecorded = false;
    doubledStardustThisRun = false;
    if (engine.continueIntoEndless()) {
      persistCurrentRunCheckpoint();
      lastPhase = engine.phase;
      showToast('★ 已保留全部装备与强化，无缝进入 ∞ 无尽突围！');
      syncMusicMode();
      renderOverlay();
      syncHud();
    }
  });

  document.getElementById('btn-double-stardust')?.addEventListener('click', async () => {
    if (adManager.isBusy() || doubledStardustThisRun) return;
    const ok = await adManager.showRewardedVideo('double_stardust');
    if (!ok) {
      showAdFailureToast();
      return;
    }
    if ((engine.phase === 'defeat' || engine.phase === 'victory') && !doubledStardustThisRun) {
      doubledStardustThisRun = true;
      progressStore.grantBonusStardust(earnedDust);
      sound.play('merge');
      renderOverlay();
    }
  });

  document.getElementById('btn-revive-ad')?.addEventListener('click', async () => {
    if (adManager.isBusy() || engine.phase !== 'defeat') return;
    const ok = await adManager.showRewardedVideo('revive');
    if (!ok) {
      showAdFailureToast();
      return;
    }
    if (engine.phase === 'defeat' && engine.reviveWithAd()) {
      resultDetailsOpen = false;
      runRecorded = false;
      doubledStardustThisRun = false;
      persistCurrentRunCheckpoint();
      lastPhase = engine.phase;
      syncMusicMode();
      renderOverlay();
      syncHud();
    }
  });

  document.getElementById('btn-back-lobby')?.addEventListener('click', () => {
    if (adManager.isBusy()) return;
    resultDetailsOpen = false;
    engine.phase = 'menu';
    lastPhase = 'menu';
    joystick.reset();
    inspectedHeroId = progressStore.getSelectedHeroId();
    inspectedSkinId = progressStore.getSelectedSkinId(inspectedHeroId);
    syncMusicMode();
    renderOverlay();
    syncHud();
  });

  document.getElementById('btn-restart')?.addEventListener('click', () => {
    if (adManager.isBusy()) return;
    resultDetailsOpen = false;
    if (engine.dailyChallenge) {
      launchDailyChallengeRun();
    } else {
      launchRunWith(engine.activeHeroId, engine.activeSkinId);
    }
  });
}

// ===== 自适应主循环（默认最高 120 FPS，支持 60 / 90 / 120 真实锁帧） =====
let targetFps: TargetFps = progressStore.getTargetFps();
let showPerfOverlay = progressStore.getShowPerfOverlay();
let perfFrames = 0;
let perfLastFlush = performance.now();
let perfStepAccum = 0;
let perfRenderAccum = 0;
let lastTs = performance.now();
let nextFrameAt = lastTs;
let isDevLabActive = false;

function loop(now: number): void {
  // 精准相位帧率控制器（最高 120 FPS）：支持 165Hz/240Hz 显示器平滑锁定 60/90/120 帧，避免非整除刷新率掉到半频
  const minIntervalMs = 1000 / targetFps;
  if (now < nextFrameAt - 1.4) {
    requestAnimationFrame(loop);
    return;
  }
  if (now - nextFrameAt > minIntervalMs * 2) {
    nextFrameAt = now + minIntervalMs;
  } else {
    nextFrameAt += minIntervalMs;
  }

  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;

  const trackPerf = showPerfOverlay && engine.phase === 'combat';
  pollMoveInput();
  const tStep0 = trackPerf ? performance.now() : 0;
  engine.step(dt, input);
  const tStep1 = trackPerf ? performance.now() : 0;

  if (engine.phase === 'combat' && !engine.paused) {
    pollLiveAchievements(now);
    if (!isDevLabActive) {
      const laserSt = engine.getActiveLaserBeamState();
      sound.syncContinuousLaser(laserSt.active, laserSt.intensity);
    }
  } else if (!isDevLabActive) {
    sound.syncContinuousLaser(false);
  }

  if (engine.phase !== lastPhase) {
    lastPhase = engine.phase;
    joystick.reset();
    syncMusicMode();
    renderOverlay();
    perfPillEl.classList.toggle('hidden', !showPerfOverlay || engine.phase !== 'combat');
  }

  syncHud();
  const tRender0 = trackPerf ? performance.now() : 0;
  renderer.render(engine, dt);
  const tRender1 = trackPerf ? performance.now() : 0;
  renderPortraits(now / 1000);

  if (trackPerf) {
    perfFrames += 1;
    perfStepAccum += tStep1 - tStep0;
    perfRenderAccum += tRender1 - tRender0;
    const elapsed = now - perfLastFlush;
    if (elapsed >= 250) {
      const fps = Math.round((perfFrames * 1000) / Math.max(1, elapsed));
      const avgStep = (perfStepAccum / perfFrames).toFixed(1);
      const avgRender = (perfRenderAccum / perfFrames).toFixed(1);
      let goldCount = 0;
      for (let i = 0; i < engine.pickups.length; i++) {
        if (engine.pickups[i].kind === 'gold') goldCount += 1;
      }
      const vfxCount =
        engine.shockwaves.length + engine.beams.length + engine.lightningBolts.length + engine.slashBursts.length;
      perfPillEl.classList.remove('hidden');
      const isPortraitHud = document.documentElement.classList.contains('is-portrait');
      perfPillEl.textContent = isPortraitHud
        ? `FPS ${fps} · ${avgStep}/${avgRender}ms · 怪${engine.enemies.length} 弹${engine.projectiles.length}`
        : `FPS ${fps} | 逻辑 ${avgStep}ms · 渲染 ${avgRender}ms | 怪 ${engine.enemies.length} · 弹 ${engine.projectiles.length} · 金 ${goldCount} · 效 ${vfxCount}`;
      perfFrames = 0;
      perfStepAccum = 0;
      perfRenderAccum = 0;
      perfLastFlush = now;
    }
  }

  requestAnimationFrame(loop);
}

engine.setPreviewHero(inspectedHeroId, inspectedSkinId);
syncMusicMode();
isUiBootstrapped = true;
renderOverlay();
cloudSave.startAutoSync();
requestAnimationFrame(loop);

// ===== 赛博猫侠开机品牌加载页（顺滑预热音频 + 首触毫秒级解锁高保真 BGM） =====
(() => {
  const splashEl = document.getElementById('cyber-splash');
  if (!splashEl) return;
  const params = new URLSearchParams(window.location.search);
  if (params.has('bakeBgm') || params.get('skipSplash') === '1') {
    splashEl.remove();
    return;
  }
  const fillEl = document.getElementById('splash-prog-fill');
  const statusEl = document.getElementById('splash-status');
  const ctaEl = document.getElementById('btn-splash-enter');
  const splashAgeBtn = document.getElementById('btn-splash-age');
  const splashAgeLinkBtn = document.getElementById('btn-splash-age-link');
  const splashPrivacyBtn = document.getElementById('btn-splash-privacy');
  const splashLegalModalEl = document.getElementById('splash-legal-modal');

  // 立即静默预拉取当前地图的大厅与战斗高保真 MP3 字节流
  const activeTheme = selectedEndless ? 'endless' : selectedChapterId;
  sound.warmUpStaticTrack(activeTheme, 'menu');
  sound.warmUpStaticTrack(activeTheme, 'combat');

  requestAnimationFrame(() => {
    if (fillEl) fillEl.style.width = '100%';
  });
  window.setTimeout(() => {
    if (statusEl) statusEl.textContent = '准备就绪 · 点击任意位置进入';
    ctaEl?.classList.add('ready');
  }, 420);

  let splashModalOpen = false;
  const closeSplashLegalModal = (): void => {
    splashModalOpen = false;
    if (splashLegalModalEl) {
      splashLegalModalEl.classList.add('hidden');
      splashLegalModalEl.innerHTML = '';
    }
  };
  const openSplashLegalModal = (kind: 'age' | 'privacy'): void => {
    if (!splashLegalModalEl) return;
    sound.unlockAudio();
    sound.playUiClick();
    splashModalOpen = true;
    const title = kind === 'age' ? AGE_RATING_TITLE : PRIVACY_POLICY_TITLE;
    const lines = kind === 'age' ? AGE_RATING_CONTENT : PRIVACY_POLICY_CONTENT;
    splashLegalModalEl.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <div class="brand-title" style="font-size:19px;">${title}</div>
          <button id="btn-close-splash-legal" class="btn btn-ghost" type="button" style="padding:6px 12px;">关闭</button>
        </div>
        <div class="legal-body">
          ${lines.map((line) => `<div>${line}</div>`).join('')}
        </div>
      </div>
    `;
    splashLegalModalEl.classList.remove('hidden');
    splashLegalModalEl.querySelector('#btn-close-splash-legal')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      sound.playUiClick();
      closeSplashLegalModal();
    });
  };

  splashLegalModalEl?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (ev.target === splashLegalModalEl) {
      sound.playUiClick();
      closeSplashLegalModal();
    }
  });
  splashAgeBtn?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    openSplashLegalModal('age');
  });
  splashAgeLinkBtn?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    openSplashLegalModal('age');
  });
  splashPrivacyBtn?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    openSplashLegalModal('privacy');
  });

  let dismissed = false;
  const dismissSplash = (): void => {
    if (dismissed || splashModalOpen) return;
    dismissed = true;
    sound.unlockAudio();
    sound.playUiClick();
    triggerHaptic('light');
    syncMusicMode();
    // 静默预加载激励视频素材，显著降低玩家首次点击广告时的等待空窗
    adManager.preload('shop_refresh');
    splashEl.classList.add('leaving');
    window.setTimeout(() => {
      splashEl.remove();
    }, 240);
  };

  splashEl.addEventListener('click', dismissSplash);
  splashEl.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && splashModalOpen) {
      ev.preventDefault();
      closeSplashLegalModal();
      return;
    }
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      dismissSplash();
    }
  });
})();

if (import.meta.env.DEV) {
  const devPreview = new URLSearchParams(window.location.search).get('devPreview');
  if (devPreview === 'diminishBlessing') {
    engine.startNewRun('star_cat', HEROES.star_cat.defaultSkinId, {}, { chapterId: 'bamboo', endless: true });
    engine.grantBlessingForSim('blessing_aegis');
    engine.grantBlessingForSim('blessing_aegis');
    engine.grantBlessingForSim('blessing_titan');
    engine.grantBlessingForSim('blessing_titan');
    engine.grantBlessingForSim('blessing_titan');
    engine.pendingBlessings = ['blessing_aegis', 'blessing_titan', 'blessing_overdrive']
      .map((id) => BLESSINGS.find((b) => b.id === id)!)
      .filter(Boolean);
    engine.blessingPicksRemaining = 1;
    engine.blessingSource = 'elite';
    engine.blessingReturnPhase = 'shop';
    engine.phase = 'blessing';
    lastPhase = 'blessing';
    overlayRoot.classList.add('active');
    renderBlessingOverlay();
  } else if (devPreview === 'achOverview') {
    lobbyTab = 'quests';
    questSubTab = 'milestones';
    renderLobbyOverlay();
    const sampleDef = progressStore.getMilestoneStates().find((m) => m.def.id === 'ms_kills_300')?.def;
    if (sampleDef) {
      window.setTimeout(() => enqueueAchievementToast(sampleDef), 260);
    }
  } else if (devPreview === 'resultNextGoal') {
    engine.startNewRun('star_cat', HEROES.star_cat.defaultSkinId, {}, { chapterId: 'bamboo', endless: false });
    engine.waveIndex = 4;
    engine.totalKills = 186;
    engine.maxCombo = 74;
    runRecorded = true;
    engine.phase = 'defeat';
    lastPhase = 'defeat';
    renderOverlay();
  } else if (devPreview === 'dailyAndSevenDay') {
    lobbyTab = 'quests';
    questSubTab = 'daily';
    renderLobbyOverlay();
  } else if (devPreview === 'careerArchive') {
    lobbyTab = 'quests';
    questSubTab = 'career';
    renderLobbyOverlay();
  } else if (devPreview === 'pauseBuild') {
    engine.startNewRun('star_cat', HEROES.star_cat.defaultSkinId, {}, { chapterId: 'bamboo', endless: false });
    engine.grantItemForSim('bunker_gyro');
    engine.grantItemForSim('bunker_gyro');
    engine.grantItemForSim('auto_drone_pod');
    engine.grantItemForSim('heavy_anvil');
    engine.grantBlessingForSim('blessing_aegis');
    engine.grantBlessingForSim('blessing_burn');
    engine.paused = true;
    pauseView = 'build';
    lastPhase = 'combat';
    renderOverlay();
  } else if (devPreview === 'shopNewItems') {
    engine.startNewRun('star_cat', HEROES.star_cat.defaultSkinId, {}, { chapterId: 'bamboo', endless: false });
    engine.gold = 180;
    engine.phase = 'shop';
    engine.shopOffers = [
      { offerId: 901, kind: 'item', defId: 'heavy_anvil', price: 22, sold: false, locked: false },
      { offerId: 902, kind: 'item', defId: 'glass_prism', price: 24, sold: false, locked: false },
      { offerId: 903, kind: 'item', defId: 'bunker_gyro', price: 26, sold: false, locked: false },
      { offerId: 904, kind: 'item', defId: 'auto_drone_pod', price: 30, sold: false, locked: false },
    ];
    lastPhase = 'shop';
    renderOverlay();
  }

  // 仅开发环境动态加载实机特效图书馆（F9 / 左下角入口），生产构建由 Vite/Rollup 编译期死代码消除彻底剔除（0 字节进正式包）
  void import('./dev/DevVfxLab').then(({ mountDevVfxLab }) => {
    let wasPausedBeforeLab = false;
    mountDevVfxLab({
      sound,
      onOpen: () => {
        isDevLabActive = true;
        if (engine.phase === 'combat') {
          wasPausedBeforeLab = engine.paused;
          engine.paused = true;
        }
        sound.unlockAudio();
        sound.setPausedMuffle(false);
      },
      onClose: () => {
        isDevLabActive = false;
        sound.syncContinuousLaser(false);
        if (engine.phase === 'combat') {
          engine.paused = wasPausedBeforeLab;
        }
        syncMusicMode();
      },
      onArenaSizeChange: (w: number, h: number) => {
        engine.setArenaSize(w, h);
      },
    });
  });

  const bakeTarget = new URLSearchParams(window.location.search).get('bakeBgm');
  if (bakeTarget) {
    void (async () => {
      const tracks = listAllBgmTrackSpecs();
      for (const t of tracks) {
        const { wav, loopDur, paddedDur } = await sound.renderPaddedLoopWav(t.theme, t.mode, t.bossPhase, 44100);
        await fetch(
          `${bakeTarget}/upload?file=${encodeURIComponent(t.fileName)}&loopDur=${loopDur.toFixed(6)}&paddedDur=${paddedDur.toFixed(6)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: wav,
          },
        );
      }
      await fetch(`${bakeTarget}/done`, { method: 'POST' });
    })();
  }
}
