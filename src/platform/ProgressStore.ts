import { WEAPONS } from '@core/catalog';
import { CHAPTERS, clampCrisisLevel, CRISIS_LEVELS } from '@core/chapters';
import type { RunAchievementMetrics } from '@core/GameEngine';
import { HERO_LIST, HERO_SKINS, HEROES, SKIN_BY_ID } from '@core/heroes';
import {
  ACHIEVEMENT_RANKS,
  AchievementRankDef,
  calculateRunStardust,
  DAILY_BONUS_CHEST_REWARD,
  DAILY_BONUS_CHEST_TARGET,
  DAILY_CHECKIN_REWARDS,
  DailyCheckInRewardDef,
  DailyQuestDef,
  getAllTalentsLevelSummary,
  getAllTalentsTotalSpent,
  getDailyQuestsForDate,
  getTalentRefundValue,
  getTalentUpgradeCost,
  getTodayDateKey,
  MILESTONE_TIER_META,
  MilestoneDef,
  MILESTONES,
  MilestoneTier,
  resolveAchievementRank,
  TalentId,
  TalentLevels,
  TALENTS,
} from '@core/meta';
import { ChapterId, CrisisLevel, HeroId, RunCheckpoint, UnlockRule } from '@core/types';

export interface EndlessRecord {
  heroName: string;
  chapterName: string;
  wave: number;
  kills: number;
  dateKey: string;
}

export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface DailyProgressState {
  dateKey: string;
  killsToday: number;
  bestComboToday: number;
  bestWaveToday: number;
  runsToday: number;
  claimedQuestIds: string[];
  bonusChestClaimed: boolean;
  trialsUsedToday: number;
}

export type QualityMode = 'high' | 'eco';
export type TargetFps = 60 | 90 | 120;
export type SkillHandMode = 'right' | 'left';

export interface CodexDiscoveryState {
  weapons: string[];
  enemies: string[];
  blessings: string[];
}

export interface WeaponMasteryEntry {
  kills: number;
  maxTier: number;
  level: number;
}

export interface DailyChallengeSaveState {
  dateKey: string;
  attemptsToday: number;
  bestScoreToday: number;
  bestWaveToday: number;
  clearedToday: boolean;
  participationClaimedToday: boolean;
  midRewardClaimedToday: boolean;
  clearRewardClaimedToday: boolean;
  totalClears: number;
  bestScoreEver: number;
}

export interface RunHistoryEntry {
  dateKey: string;
  mode: 'chapter' | 'endless' | 'daily';
  chapterId: ChapterId;
  crisisLevel: CrisisLevel;
  heroId: HeroId;
  heroName: string;
  wave: number;
  kills: number;
  totalDamage: number;
  cleared: boolean;
  weapons: Array<{ defId: string; tier: number; overclockLevel: number }>;
  durationSec: number;
}

export interface CareerStatsState {
  totalPlaySec: number;
  totalRuns: number;
  totalVictories: number;
  bestRunDamage: number;
  heroRuns: Partial<Record<HeroId, number>>;
  recentRuns: RunHistoryEntry[];
}

export interface SevenDayProgressState {
  firstDateKey: string;
  loginDates: string[];
  claimedDays: number[];
}

export interface DailyCheckInState {
  /** 已累计完成签到的总天数（>= 0；不断签清零，每 7 天自动循环新一轮） */
  totalSignedDays: number;
  /** 最近一次签到的自然日 YYYY-MM-DD（空串表示从未签到） */
  lastClaimDateKey: string;
  /** 最近一次领取签到广告双倍的自然日 YYYY-MM-DD */
  doubledTodayDateKey: string;
}

export type DailyCheckInSlotStatus =
  | 'past'
  | 'today'
  | 'claimed_can_double'
  | 'claimed_doubled'
  | 'upcoming';

export interface DailyCheckInSlotView {
  def: DailyCheckInRewardDef;
  status: DailyCheckInSlotStatus;
}

export interface DailyCheckInViewState {
  dateKey: string;
  cycle: number;
  totalSignedDays: number;
  activeDay: number;
  todayReward: DailyCheckInRewardDef;
  todaySigned: boolean;
  todayDoubled: boolean;
  canClaimBaseToday: boolean;
  canCatchUpDoubleToday: boolean;
  slots: DailyCheckInSlotView[];
}

export interface SevenDayGoalDef {
  day: number;
  title: string;
  desc: string;
  rewardStardust: number;
  check: (snap: ProgressSnapshot) => boolean;
}

export const SEVEN_DAY_GOALS: SevenDayGoalDef[] = [
  {
    day: 1,
    title: '首战告捷',
    desc: '完成 1 场突围对局（任意模式）',
    rewardStardust: 120,
    check: (s) => s.career.totalRuns >= 1 || s.totalKills >= 30,
  },
  {
    day: 2,
    title: '星魂觉醒',
    desc: '强化任意星魂天赋累计达到 3 级',
    rewardStardust: 150,
    check: (s) => Object.values(s.talents).reduce((a, b) => a + (b ?? 0), 0) >= 3,
  },
  {
    day: 3,
    title: '夜竹凯旋',
    desc: '通关第 1 章「夜竹幽林」',
    rewardStardust: 180,
    check: (s) => s.clearedChapters.includes('bamboo'),
  },
  {
    day: 4,
    title: '军械精进',
    desc: '任意 1 把武器熟练度达到 Lv.3 以上',
    rewardStardust: 200,
    check: (s) => Object.values(s.weaponMastery).some((m) => m.level >= 3),
  },
  {
    day: 5,
    title: '异变试炼',
    desc: '参与 1 场「每日异变特训」或危机 Lv.1 以上对局',
    rewardStardust: 220,
    check: (s) =>
      s.dailyChallenge.attemptsToday >= 1 ||
      s.dailyChallenge.totalClears >= 1 ||
      Object.values(s.heroMaxCrisisCleared).some((lv) => (lv ?? -1) >= 1),
  },
  {
    day: 6,
    title: '深渊探路',
    desc: '无尽突围抵达第 10 层或通关第 2 章',
    rewardStardust: 260,
    check: (s) => s.bestEndlessWave >= 10 || s.clearedChapters.includes('shrine'),
  },
  {
    day: 7,
    title: '星穹大师礼',
    desc: '累计达成 12 项星穹功勋',
    rewardStardust: 420,
    check: (s) => s.totalKills >= 1500 || s.clearedChapters.length >= 2 || s.claimedMilestoneIds.length >= 12,
  },
];

export interface ProgressSnapshot {
  version: number;
  selectedHeroId: HeroId;
  selectedSkinByHero: Record<HeroId, string>;
  unlockedHeroIds: HeroId[];
  unlockedSkinIds: string[];
  heroAdProgress: Partial<Record<HeroId, number>>;
  skinAdProgress: Record<string, number>;
  totalKills: number;
  bestWave: number;
  totalClears: number;
  bestComboEver: number;
  bestOverclockEver: number;
  achievedSixSynergy: boolean;
  achievedSixT4: boolean;
  noReviveHighClear: boolean;
  /** V1.33「108 项星穹功勋」新增持久统计字段（V4 存档无感兼容默认值） */
  equippedTitleId: string;
  totalElitesKilled: number;
  totalBossesKilled: number;
  heroClearedMain: HeroId[];
  heroClearedVoid: HeroId[];
  heroBestEndlessWave: Partial<Record<HeroId, number>>;
  achievedSixSynergyTags: string[];
  noReviveBambooClear: boolean;
  noReviveVoidClear: boolean;
  onlyMeleeClear: boolean;
  onlyRangedClear: boolean;
  sixSameWeaponClear: boolean;
  bestSingleWeaponDamage: number;
  noDamageBossKinds: string[];
  speedMainBoss: boolean;
  speedEndlessBoss: boolean;
  lowHpClutch: boolean;
  bestResonancePlasma: number;
  bestResonanceShatter: number;
  bestResonanceLock: number;
  achievedAllThreeResonances: boolean;
  achievedMaxArmor75: boolean;
  achievedCritOverflow120: boolean;
  achievedHighSpeed480: boolean;
  achievedHighHp1000: boolean;
  achievedMaxDodge60: boolean;
  bestRunGoldEarned: number;
  secretThreePactsBoss: boolean;
  secretNoStarCore50: boolean;
  secretZeroRerollClear: boolean;
  secretAllFiveRelics: boolean;
  bestRunUltCasts: number;
  secretPylonBreaker: boolean;
  stardust: number;
  talents: TalentLevels;
  daily: DailyProgressState;
  selectedChapterId: ChapterId;
  clearedChapters: ChapterId[];
  bestEndlessWave: number;
  endlessRecords: EndlessRecord[];
  qualityMode: QualityMode;
  targetFps: TargetFps;
  codex: CodexDiscoveryState;
  customLoadoutByHero: Partial<Record<HeroId, [string, string]>>;
  weaponMastery: Record<string, WeaponMasteryEntry>;
  claimedMilestoneIds: string[];
  bgmVolume: number;
  sfxVolume: number;
  showDamageNumbers: boolean;
  showPerfOverlay: boolean;
  screenShakeEnabled: boolean;
  hapticsEnabled: boolean;
  skillHand: SkillHandMode;
  tutorialSeenCombat: boolean;
  tutorialSeenShop: boolean;
  /** V1.34–V1.36 终极完整度新增字段（V4/V5 存档 100% 无损迁移） */
  selectedCrisisLevel: CrisisLevel;
  maxCrisisUnlocked: CrisisLevel;
  heroMaxCrisisCleared: Partial<Record<HeroId, number>>;
  dailyChallenge: DailyChallengeSaveState;
  career: CareerStatsState;
  sevenDay: SevenDayProgressState;
  /** V1.51 每日 7 日循环签到（老存档自动默认未签到） */
  dailyCheckIn: DailyCheckInState;
  /** V1.52 云存档最后有效进度变更时间戳（Unix ms；0 表示初始未改动空档，防止新设备覆盖老云档） */
  savedAtMs: number;
}

export interface UnlockProgressInfo {
  unlocked: boolean;
  ratio: number;
  statusText: string;
  adDone: number;
  adNeeded: number;
  stardustCost: number;
}

export interface RunUnlockResult {
  newHeroes: HeroId[];
  newSkins: string[];
  stardustEarned: number;
  masteryUps: Array<{ weaponId: string; newLevel: number }>;
}

export const WEAPON_MASTERY_MAX_LEVEL = 5;
export const WEAPON_MASTERY_KILL_MILESTONES = [0, 25, 75, 160, 300] as const;
export const WEAPON_MASTERY_STARDUST_COSTS = [45, 90, 150, 240] as const;

export interface DailyQuestProgressItem {
  def: DailyQuestDef;
  current: number;
  completed: boolean;
  claimed: boolean;
}

export interface MilestoneProgressItem {
  def: MilestoneDef;
  current: number;
  completed: boolean;
  claimed: boolean;
}

export interface AchievementRankInfo {
  points: number;
  maxPoints: number;
  completedCount: number;
  totalCount: number;
  currentRank: AchievementRankDef;
  nextRank: AchievementRankDef | null;
  unlockedTitles: AchievementRankDef[];
  equippedTitle: AchievementRankDef;
  tierCounts: Record<MilestoneTier, { done: number; total: number }>;
}

export interface LiveAchievementDeltaOverlay {
  liveDeltaKills?: number;
  liveDeltaElites?: number;
  liveDeltaBosses?: number;
}

export const DAILY_HERO_TRIAL_LIMIT = 1;
const STORAGE_KEY = 'cat_blade_brawl_progress_v1';
const STORAGE_BACKUP_KEY = 'cat_blade_brawl_progress_v1_bak';
const RUN_CHECKPOINT_KEY = 'cat_blade_brawl_run_v1';
const SAVE_CODE_PREFIX = 'CBB1:';

export interface RunSettlementLedger {
  runCounted: boolean;
  recordedKills: number;
  recordedElites?: number;
  recordedBosses?: number;
  recordedStardust: number;
  recordedWeaponKills: Record<string, number>;
  doubledStardust: boolean;
  isTrial: boolean;
}

export interface SavedRunEnvelope {
  version: 1;
  checkpoint: RunCheckpoint;
  settlement: RunSettlementLedger;
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < bytes.length;
    const has2 = i + 2 < bytes.length;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;
    out += B64_CHARS[b0 >> 2];
    out += B64_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    out += has1 ? B64_CHARS[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += has2 ? B64_CHARS[b2 & 63] : '=';
  }
  return out;
}

function decodeUtf8Base64(b64: string): string {
  const clean = b64.replace(/=+$/, '');
  const out: number[] = [];
  let buf = 0;
  let bits = 0;
  for (let i = 0; i < clean.length; i++) {
    const idx = B64_CHARS.indexOf(clean[i]);
    if (idx < 0) throw new Error('Invalid base64 char');
    buf = (buf << 6) | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buf >> bits) & 0xff);
    }
  }
  return new TextDecoder().decode(new Uint8Array(out));
}

interface MiniGameStorageRuntime {
  getStorageSync?(key: string): unknown;
  setStorageSync?(key: string, data: string): void;
}

function createDefaultBackend(): StorageBackend {
  const g = globalThis as unknown as {
    tap?: MiniGameStorageRuntime;
    wx?: MiniGameStorageRuntime;
    localStorage?: StorageBackend;
  };
  const miniRt = g.tap ?? g.wx;
  if (miniRt?.getStorageSync && miniRt?.setStorageSync) {
    return {
      getItem: (key: string) => {
        try {
          const val = miniRt.getStorageSync?.(key);
          return typeof val === 'string' && val.length > 0 ? val : null;
        } catch {
          return null;
        }
      },
      setItem: (key: string, value: string) => {
        try {
          miniRt.setStorageSync?.(key, value);
        } catch {
          // ignore storage quota errors
        }
      },
    };
  }
  if (g.localStorage) {
    return {
      getItem: (key: string) => {
        try {
          return g.localStorage?.getItem(key) ?? null;
        } catch {
          return null;
        }
      },
      setItem: (key: string, value: string) => {
        try {
          g.localStorage?.setItem(key, value);
        } catch {
          // ignore storage quota errors
        }
      },
    };
  }
  const mem = new Map<string, string>();
  return {
    getItem: (key: string) => mem.get(key) ?? null,
    setItem: (key: string, value: string) => {
      mem.set(key, value);
    },
  };
}

function createFreshDaily(dateKey: string): DailyProgressState {
  return {
    dateKey,
    killsToday: 0,
    bestComboToday: 0,
    bestWaveToday: 0,
    runsToday: 0,
    claimedQuestIds: [],
    bonusChestClaimed: false,
    trialsUsedToday: 0,
  };
}

function createInitialSnapshot(dateKey: string): ProgressSnapshot {
  return {
    version: 6,
    selectedHeroId: 'star_cat',
    selectedSkinByHero: {
      star_cat: HEROES.star_cat.defaultSkinId,
      flame_fox: HEROES.flame_fox.defaultSkinId,
      mecha_cat: HEROES.mecha_cat.defaultSkinId,
      shadow_king: HEROES.shadow_king.defaultSkinId,
      frost_blade: HEROES.frost_blade.defaultSkinId,
      cyber_rabbit: HEROES.cyber_rabbit.defaultSkinId,
    },
    unlockedHeroIds: ['star_cat'],
    unlockedSkinIds: HERO_SKINS.filter((s) => s.unlock.free).map((s) => s.id),
    heroAdProgress: {},
    skinAdProgress: {},
    totalKills: 0,
    bestWave: 0,
    totalClears: 0,
    bestComboEver: 0,
    bestOverclockEver: 0,
    achievedSixSynergy: false,
    achievedSixT4: false,
    noReviveHighClear: false,
    equippedTitleId: ACHIEVEMENT_RANKS[0].titleId,
    totalElitesKilled: 0,
    totalBossesKilled: 0,
    heroClearedMain: [],
    heroClearedVoid: [],
    heroBestEndlessWave: {},
    achievedSixSynergyTags: [],
    noReviveBambooClear: false,
    noReviveVoidClear: false,
    onlyMeleeClear: false,
    onlyRangedClear: false,
    sixSameWeaponClear: false,
    bestSingleWeaponDamage: 0,
    noDamageBossKinds: [],
    speedMainBoss: false,
    speedEndlessBoss: false,
    lowHpClutch: false,
    bestResonancePlasma: 0,
    bestResonanceShatter: 0,
    bestResonanceLock: 0,
    achievedAllThreeResonances: false,
    achievedMaxArmor75: false,
    achievedCritOverflow120: false,
    achievedHighSpeed480: false,
    achievedHighHp1000: false,
    achievedMaxDodge60: false,
    bestRunGoldEarned: 0,
    secretThreePactsBoss: false,
    secretNoStarCore50: false,
    secretZeroRerollClear: false,
    secretAllFiveRelics: false,
    bestRunUltCasts: 0,
    secretPylonBreaker: false,
    stardust: 0,
    talents: {},
    daily: createFreshDaily(dateKey),
    selectedChapterId: 'bamboo',
    clearedChapters: [],
    bestEndlessWave: 0,
    endlessRecords: [],
    qualityMode: 'high',
    targetFps: 120,
    codex: {
      weapons: ['katana', 'crossbow'],
      enemies: [],
      blessings: [],
    },
    customLoadoutByHero: {},
    weaponMastery: {},
    claimedMilestoneIds: [],
    bgmVolume: 0.75,
    sfxVolume: 0.85,
    showDamageNumbers: true,
    showPerfOverlay: false,
    screenShakeEnabled: true,
    hapticsEnabled: true,
    skillHand: 'right',
    tutorialSeenCombat: false,
    tutorialSeenShop: false,
    selectedCrisisLevel: 0,
    maxCrisisUnlocked: 0,
    heroMaxCrisisCleared: {},
    dailyChallenge: {
      dateKey,
      attemptsToday: 0,
      bestScoreToday: 0,
      bestWaveToday: 0,
      clearedToday: false,
      participationClaimedToday: false,
      midRewardClaimedToday: false,
      clearRewardClaimedToday: false,
      totalClears: 0,
      bestScoreEver: 0,
    },
    career: {
      totalPlaySec: 0,
      totalRuns: 0,
      totalVictories: 0,
      bestRunDamage: 0,
      heroRuns: {},
      recentRuns: [],
    },
    sevenDay: {
      firstDateKey: dateKey,
      loginDates: [dateKey],
      claimedDays: [],
    },
    dailyCheckIn: {
      totalSignedDays: 0,
      lastClaimDateKey: '',
      doubledTodayDateKey: '',
    },
    savedAtMs: 0,
  };
}

function unionStrings(a: string[], b: string[]): string[] {
  return Array.from(new Set([...a, ...b]));
}

function maxDateKey(a: string, b: string): string {
  if (!a) return b;
  if (!b) return a;
  return a >= b ? a : b;
}

function mergeNumericRecord<K extends string>(
  a: Partial<Record<K, number>>,
  b: Partial<Record<K, number>>,
): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {};
  const keys = new Set<K>([...(Object.keys(a) as K[]), ...(Object.keys(b) as K[])]);
  for (const k of keys) {
    const va = a[k] ?? 0;
    const vb = b[k] ?? 0;
    const m = Math.max(va, vb);
    if (m > 0 || (k in a && k in b)) {
      out[k] = m;
    }
  }
  return out;
}

/**
 * 判断存档是否为全新空档（零对局、零星尘、零击杀、零签到、零天赋投入）
 * 用于防止新设备首次启动时误覆盖老账号云端进度。
 */
export function isFreshEmptyProgress(snap: ProgressSnapshot): boolean {
  const talentInvested = Object.values(snap.talents ?? {}).reduce((acc, v) => acc + (v ?? 0), 0);
  const freeHeroCount = HERO_LIST.filter((h) => h.unlock.free).length;
  const freeSkinCount = HERO_SKINS.filter((s) => s.unlock.free).length;
  return (
    snap.totalKills === 0 &&
    snap.bestWave === 0 &&
    snap.totalClears === 0 &&
    snap.stardust === 0 &&
    talentInvested === 0 &&
    snap.career.totalRuns === 0 &&
    snap.clearedChapters.length === 0 &&
    snap.claimedMilestoneIds.length === 0 &&
    snap.unlockedHeroIds.length <= freeHeroCount &&
    snap.unlockedSkinIds.length <= freeSkinCount &&
    (snap.dailyCheckIn?.totalSignedDays ?? 0) === 0
  );
}

function canonicalProgressSignature(snap: ProgressSnapshot): string {
  const normalized = {
    ...snap,
    savedAtMs: 0,
    unlockedHeroIds: [...snap.unlockedHeroIds].sort(),
    unlockedSkinIds: [...snap.unlockedSkinIds].sort(),
    clearedChapters: [...snap.clearedChapters].sort(),
    claimedMilestoneIds: [...snap.claimedMilestoneIds].sort(),
    heroClearedMain: [...snap.heroClearedMain].sort(),
    heroClearedVoid: [...snap.heroClearedVoid].sort(),
    achievedSixSynergyTags: [...snap.achievedSixSynergyTags].sort(),
    noDamageBossKinds: [...snap.noDamageBossKinds].sort(),
    codex: {
      weapons: [...snap.codex.weapons].sort(),
      enemies: [...snap.codex.enemies].sort(),
      blessings: [...snap.codex.blessings].sort(),
    },
    daily: {
      ...snap.daily,
      claimedQuestIds: [...snap.daily.claimedQuestIds].sort(),
    },
    sevenDay: {
      ...snap.sevenDay,
      loginDates: [...snap.sevenDay.loginDates].sort(),
      claimedDays: [...snap.sevenDay.claimedDays].sort((x, y) => x - y),
    },
  };
  return JSON.stringify(normalized);
}

/**
 * 100% 防丢档跨设备智能合并引擎（单调并集 + 高水位取大 + 可变经济/偏好权威裁决）
 * - 解锁英雄/皮肤、通关章节、图鉴、成就、武器熟练度、广告进度、历史最高记录永不回退；
 * - 每日任务/签到按自然日合并防同日重复领奖；
 * - 星尘与星魂天赋按较新 savedAtMs（若同戳按总投入星尘价值）裁决，避免空设备覆盖老号。
 */
export function mergeProgressSnapshots(
  local: ProgressSnapshot,
  cloud: ProgressSnapshot,
): { merged: ProgressSnapshot; localChanged: boolean; cloudNeedsUpdate: boolean } {
  const localEmpty = isFreshEmptyProgress(local);
  const cloudEmpty = isFreshEmptyProgress(cloud);
  if (localEmpty && !cloudEmpty) {
    const cloned = JSON.parse(JSON.stringify(cloud)) as ProgressSnapshot;
    return { merged: cloned, localChanged: true, cloudNeedsUpdate: false };
  }
  if (!localEmpty && cloudEmpty) {
    const cloned = JSON.parse(JSON.stringify(local)) as ProgressSnapshot;
    return { merged: cloned, localChanged: false, cloudNeedsUpdate: true };
  }

  const localWealth = local.stardust + getAllTalentsTotalSpent(local.talents);
  const cloudWealth = cloud.stardust + getAllTalentsTotalSpent(cloud.talents);
  const bothTimestamped = local.savedAtMs > 0 && cloud.savedAtMs > 0;
  const cloudIsAuthoritative =
    bothTimestamped && cloud.savedAtMs !== local.savedAtMs
      ? cloud.savedAtMs > local.savedAtMs
      : cloudWealth > localWealth;
  const auth = cloudIsAuthoritative ? cloud : local;

  const unlockedHeroIds = unionStrings(local.unlockedHeroIds, cloud.unlockedHeroIds) as HeroId[];
  const unlockedSkinIds = unionStrings(local.unlockedSkinIds, cloud.unlockedSkinIds);
  const unlockedHeroSet = new Set<HeroId>(unlockedHeroIds);
  const unlockedSkinSet = new Set<string>(unlockedSkinIds);

  const selectedHeroId: HeroId = unlockedHeroSet.has(auth.selectedHeroId)
    ? auth.selectedHeroId
    : 'star_cat';

  const selectedSkinByHero: Record<HeroId, string> = { ...auth.selectedSkinByHero };
  for (const hero of HERO_LIST) {
    const candidate = selectedSkinByHero[hero.id];
    if (!candidate || SKIN_BY_ID[candidate]?.heroId !== hero.id || !unlockedSkinSet.has(candidate)) {
      selectedSkinByHero[hero.id] = hero.defaultSkinId;
    }
  }

  // 合并 12 把武器熟练度（逐项取最大值）
  const weaponMastery: Record<string, WeaponMasteryEntry> = {};
  const masteryKeys = new Set<string>([
    ...Object.keys(local.weaponMastery),
    ...Object.keys(cloud.weaponMastery),
  ]);
  for (const wid of masteryKeys) {
    const a = local.weaponMastery[wid] ?? { kills: 0, maxTier: 1, level: 1 };
    const b = cloud.weaponMastery[wid] ?? { kills: 0, maxTier: 1, level: 1 };
    weaponMastery[wid] = {
      kills: Math.max(a.kills, b.kills),
      maxTier: Math.max(a.maxTier, b.maxTier),
      level: Math.min(WEAPON_MASTERY_MAX_LEVEL, Math.max(a.level, b.level)),
    };
  }

  // 合并每日悬赏
  let daily: DailyProgressState;
  if (local.daily.dateKey === cloud.daily.dateKey) {
    daily = {
      dateKey: local.daily.dateKey,
      killsToday: Math.max(local.daily.killsToday, cloud.daily.killsToday),
      bestComboToday: Math.max(local.daily.bestComboToday, cloud.daily.bestComboToday),
      bestWaveToday: Math.max(local.daily.bestWaveToday, cloud.daily.bestWaveToday),
      runsToday: Math.max(local.daily.runsToday, cloud.daily.runsToday),
      claimedQuestIds: unionStrings(local.daily.claimedQuestIds, cloud.daily.claimedQuestIds),
      trialsUsedToday: Math.max(local.daily.trialsUsedToday, cloud.daily.trialsUsedToday),
      bonusChestClaimed: local.daily.bonusChestClaimed || cloud.daily.bonusChestClaimed,
    };
  } else {
    const newerDaily = local.daily.dateKey > cloud.daily.dateKey ? local.daily : cloud.daily;
    daily = { ...newerDaily, claimedQuestIds: [...newerDaily.claimedQuestIds] };
  }

  // 合并每日异变特训
  let dailyChallenge: DailyChallengeSaveState;
  if (local.dailyChallenge.dateKey === cloud.dailyChallenge.dateKey) {
    dailyChallenge = {
      dateKey: local.dailyChallenge.dateKey,
      attemptsToday: Math.max(local.dailyChallenge.attemptsToday, cloud.dailyChallenge.attemptsToday),
      bestScoreToday: Math.max(local.dailyChallenge.bestScoreToday, cloud.dailyChallenge.bestScoreToday),
      bestWaveToday: Math.max(local.dailyChallenge.bestWaveToday, cloud.dailyChallenge.bestWaveToday),
      clearedToday: local.dailyChallenge.clearedToday || cloud.dailyChallenge.clearedToday,
      participationClaimedToday:
        local.dailyChallenge.participationClaimedToday || cloud.dailyChallenge.participationClaimedToday,
      midRewardClaimedToday:
        local.dailyChallenge.midRewardClaimedToday || cloud.dailyChallenge.midRewardClaimedToday,
      clearRewardClaimedToday:
        local.dailyChallenge.clearRewardClaimedToday || cloud.dailyChallenge.clearRewardClaimedToday,
      totalClears: Math.max(local.dailyChallenge.totalClears, cloud.dailyChallenge.totalClears),
      bestScoreEver: Math.max(local.dailyChallenge.bestScoreEver, cloud.dailyChallenge.bestScoreEver),
    };
  } else {
    const newerDc =
      local.dailyChallenge.dateKey > cloud.dailyChallenge.dateKey
        ? local.dailyChallenge
        : cloud.dailyChallenge;
    dailyChallenge = {
      ...newerDc,
      totalClears: Math.max(local.dailyChallenge.totalClears, cloud.dailyChallenge.totalClears),
      bestScoreEver: Math.max(local.dailyChallenge.bestScoreEver, cloud.dailyChallenge.bestScoreEver),
    };
  }

  // 合并无尽排行榜（去重取 Top 10）
  const endlessMap = new Map<string, EndlessRecord>();
  for (const r of [...local.endlessRecords, ...cloud.endlessRecords]) {
    const key = `${r.heroName}|${r.chapterName}|${r.wave}|${r.kills}|${r.dateKey}`;
    if (!endlessMap.has(key)) endlessMap.set(key, { ...r });
  }
  const endlessRecords = Array.from(endlessMap.values())
    .sort((a, b) => b.wave - a.wave || b.kills - a.kills)
    .slice(0, 10);

  // 合并近期战绩（去重取最近 10 场）
  const runMap = new Map<string, RunHistoryEntry>();
  for (const r of [...local.career.recentRuns, ...cloud.career.recentRuns]) {
    const key = `${r.dateKey}|${r.mode}|${r.chapterId}|${r.heroId}|${r.wave}|${r.kills}|${r.durationSec}`;
    if (!runMap.has(key)) runMap.set(key, { ...r });
  }
  const recentRuns = Array.from(runMap.values())
    .sort((a, b) => (b.dateKey > a.dateKey ? 1 : b.dateKey < a.dateKey ? -1 : b.wave - a.wave))
    .slice(0, 10);

  const heroMaxCrisisCleared: Partial<Record<HeroId, number>> = {};
  for (const hero of HERO_LIST) {
    const a = local.heroMaxCrisisCleared[hero.id];
    const b = cloud.heroMaxCrisisCleared[hero.id];
    if (a !== undefined || b !== undefined) {
      heroMaxCrisisCleared[hero.id] = Math.max(a ?? -1, b ?? -1);
    }
  }

  const mergedLoginDates = unionStrings(local.sevenDay.loginDates, cloud.sevenDay.loginDates)
    .sort()
    .slice(-30);
  const mergedSevenClaimed = Array.from(
    new Set([...local.sevenDay.claimedDays, ...cloud.sevenDay.claimedDays]),
  ).sort((a, b) => a - b);

  const merged: ProgressSnapshot = {
    version: Math.max(local.version, cloud.version),
    selectedHeroId,
    selectedSkinByHero,
    unlockedHeroIds,
    unlockedSkinIds,
    heroAdProgress: mergeNumericRecord(local.heroAdProgress, cloud.heroAdProgress),
    skinAdProgress: mergeNumericRecord(local.skinAdProgress, cloud.skinAdProgress) as Record<string, number>,
    totalKills: Math.max(local.totalKills, cloud.totalKills),
    bestWave: Math.max(local.bestWave, cloud.bestWave),
    totalClears: Math.max(local.totalClears, cloud.totalClears),
    bestComboEver: Math.max(local.bestComboEver, cloud.bestComboEver),
    bestOverclockEver: Math.max(local.bestOverclockEver, cloud.bestOverclockEver),
    achievedSixSynergy: local.achievedSixSynergy || cloud.achievedSixSynergy,
    achievedSixT4: local.achievedSixT4 || cloud.achievedSixT4,
    noReviveHighClear: local.noReviveHighClear || cloud.noReviveHighClear,
    equippedTitleId: auth.equippedTitleId,
    totalElitesKilled: Math.max(local.totalElitesKilled, cloud.totalElitesKilled),
    totalBossesKilled: Math.max(local.totalBossesKilled, cloud.totalBossesKilled),
    heroClearedMain: unionStrings(local.heroClearedMain, cloud.heroClearedMain) as HeroId[],
    heroClearedVoid: unionStrings(local.heroClearedVoid, cloud.heroClearedVoid) as HeroId[],
    heroBestEndlessWave: mergeNumericRecord(local.heroBestEndlessWave, cloud.heroBestEndlessWave),
    achievedSixSynergyTags: unionStrings(local.achievedSixSynergyTags, cloud.achievedSixSynergyTags),
    noReviveBambooClear: local.noReviveBambooClear || cloud.noReviveBambooClear,
    noReviveVoidClear: local.noReviveVoidClear || cloud.noReviveVoidClear,
    onlyMeleeClear: local.onlyMeleeClear || cloud.onlyMeleeClear,
    onlyRangedClear: local.onlyRangedClear || cloud.onlyRangedClear,
    sixSameWeaponClear: local.sixSameWeaponClear || cloud.sixSameWeaponClear,
    bestSingleWeaponDamage: Math.max(local.bestSingleWeaponDamage, cloud.bestSingleWeaponDamage),
    noDamageBossKinds: unionStrings(local.noDamageBossKinds, cloud.noDamageBossKinds),
    speedMainBoss: local.speedMainBoss || cloud.speedMainBoss,
    speedEndlessBoss: local.speedEndlessBoss || cloud.speedEndlessBoss,
    lowHpClutch: local.lowHpClutch || cloud.lowHpClutch,
    bestResonancePlasma: Math.max(local.bestResonancePlasma, cloud.bestResonancePlasma),
    bestResonanceShatter: Math.max(local.bestResonanceShatter, cloud.bestResonanceShatter),
    bestResonanceLock: Math.max(local.bestResonanceLock, cloud.bestResonanceLock),
    achievedAllThreeResonances: local.achievedAllThreeResonances || cloud.achievedAllThreeResonances,
    achievedMaxArmor75: local.achievedMaxArmor75 || cloud.achievedMaxArmor75,
    achievedCritOverflow120: local.achievedCritOverflow120 || cloud.achievedCritOverflow120,
    achievedHighSpeed480: local.achievedHighSpeed480 || cloud.achievedHighSpeed480,
    achievedHighHp1000: local.achievedHighHp1000 || cloud.achievedHighHp1000,
    achievedMaxDodge60: local.achievedMaxDodge60 || cloud.achievedMaxDodge60,
    bestRunGoldEarned: Math.max(local.bestRunGoldEarned, cloud.bestRunGoldEarned),
    secretThreePactsBoss: local.secretThreePactsBoss || cloud.secretThreePactsBoss,
    secretNoStarCore50: local.secretNoStarCore50 || cloud.secretNoStarCore50,
    secretZeroRerollClear: local.secretZeroRerollClear || cloud.secretZeroRerollClear,
    secretAllFiveRelics: local.secretAllFiveRelics || cloud.secretAllFiveRelics,
    bestRunUltCasts: Math.max(local.bestRunUltCasts, cloud.bestRunUltCasts),
    secretPylonBreaker: local.secretPylonBreaker || cloud.secretPylonBreaker,
    stardust: auth.stardust,
    talents: { ...auth.talents },
    daily,
    selectedChapterId: auth.selectedChapterId,
    clearedChapters: unionStrings(local.clearedChapters, cloud.clearedChapters) as ChapterId[],
    bestEndlessWave: Math.max(local.bestEndlessWave, cloud.bestEndlessWave),
    endlessRecords,
    qualityMode: local.qualityMode,
    targetFps: local.targetFps,
    codex: {
      weapons: unionStrings(local.codex.weapons, cloud.codex.weapons),
      enemies: unionStrings(local.codex.enemies, cloud.codex.enemies),
      blessings: unionStrings(local.codex.blessings, cloud.codex.blessings),
    },
    customLoadoutByHero: { ...local.customLoadoutByHero, ...auth.customLoadoutByHero },
    weaponMastery,
    claimedMilestoneIds: unionStrings(local.claimedMilestoneIds, cloud.claimedMilestoneIds),
    bgmVolume: local.bgmVolume,
    sfxVolume: local.sfxVolume,
    showDamageNumbers: local.showDamageNumbers,
    showPerfOverlay: local.showPerfOverlay,
    screenShakeEnabled: local.screenShakeEnabled,
    hapticsEnabled: local.hapticsEnabled,
    skillHand: local.skillHand,
    tutorialSeenCombat: local.tutorialSeenCombat || cloud.tutorialSeenCombat,
    tutorialSeenShop: local.tutorialSeenShop || cloud.tutorialSeenShop,
    selectedCrisisLevel: auth.selectedCrisisLevel,
    maxCrisisUnlocked: Math.max(local.maxCrisisUnlocked, cloud.maxCrisisUnlocked) as CrisisLevel,
    heroMaxCrisisCleared,
    dailyChallenge,
    career: {
      totalPlaySec: Math.max(local.career.totalPlaySec, cloud.career.totalPlaySec),
      totalRuns: Math.max(local.career.totalRuns, cloud.career.totalRuns),
      totalVictories: Math.max(local.career.totalVictories, cloud.career.totalVictories),
      bestRunDamage: Math.max(local.career.bestRunDamage, cloud.career.bestRunDamage),
      heroRuns: mergeNumericRecord(local.career.heroRuns, cloud.career.heroRuns),
      recentRuns,
    },
    sevenDay: {
      firstDateKey:
        local.sevenDay.firstDateKey && cloud.sevenDay.firstDateKey
          ? local.sevenDay.firstDateKey <= cloud.sevenDay.firstDateKey
            ? local.sevenDay.firstDateKey
            : cloud.sevenDay.firstDateKey
          : local.sevenDay.firstDateKey || cloud.sevenDay.firstDateKey,
      loginDates: mergedLoginDates,
      claimedDays: mergedSevenClaimed,
    },
    dailyCheckIn: {
      totalSignedDays: Math.max(local.dailyCheckIn.totalSignedDays, cloud.dailyCheckIn.totalSignedDays),
      lastClaimDateKey: maxDateKey(local.dailyCheckIn.lastClaimDateKey, cloud.dailyCheckIn.lastClaimDateKey),
      doubledTodayDateKey: maxDateKey(
        local.dailyCheckIn.doubledTodayDateKey,
        cloud.dailyCheckIn.doubledTodayDateKey,
      ),
    },
    savedAtMs: Math.max(local.savedAtMs, cloud.savedAtMs),
  };

  const sigMerged = canonicalProgressSignature(merged);
  const sigLocal = canonicalProgressSignature(local);
  const sigCloud = canonicalProgressSignature(cloud);
  return {
    merged,
    localChanged: sigMerged !== sigLocal,
    cloudNeedsUpdate: sigMerged !== sigCloud,
  };
}

/**
 * 角色/皮肤/星魂天赋/每日悬赏永久存档层（自动适配 TapTap/微信小游戏 Storage 与 Web localStorage）
 */
export class ProgressStore {
  private data: ProgressSnapshot;
  private readonly backend: StorageBackend;
  private readonly dateProvider: () => string;
  private readonly saveListeners = new Set<(snap: Readonly<ProgressSnapshot>) => void>();

  constructor(backend?: StorageBackend, dateProvider: () => string = getTodayDateKey) {
    this.backend = backend ?? createDefaultBackend();
    this.dateProvider = dateProvider;
    this.data = this.load();
    this.ensureToday();
    this.syncProgressUnlocks();
  }

  private ensureToday(): void {
    const today = this.dateProvider();
    let changed = false;
    if (!this.data.daily || this.data.daily.dateKey !== today) {
      this.data.daily = createFreshDaily(today);
      changed = true;
    }
    if (!this.data.dailyChallenge || this.data.dailyChallenge.dateKey !== today) {
      const prev = this.data.dailyChallenge;
      this.data.dailyChallenge = {
        dateKey: today,
        attemptsToday: 0,
        bestScoreToday: 0,
        bestWaveToday: 0,
        clearedToday: false,
        participationClaimedToday: false,
        midRewardClaimedToday: false,
        clearRewardClaimedToday: false,
        totalClears: Math.max(0, prev?.totalClears ?? 0),
        bestScoreEver: Math.max(0, prev?.bestScoreEver ?? 0),
      };
      changed = true;
    }
    if (!this.data.sevenDay) {
      this.data.sevenDay = { firstDateKey: today, loginDates: [today], claimedDays: [] };
      changed = true;
    } else if (!this.data.sevenDay.loginDates.includes(today)) {
      this.data.sevenDay.loginDates.push(today);
      if (this.data.sevenDay.loginDates.length > 30) {
        this.data.sevenDay.loginDates = this.data.sevenDay.loginDates.slice(-30);
      }
      changed = true;
    }
    if (!this.data.dailyCheckIn) {
      this.data.dailyCheckIn = {
        totalSignedDays: 0,
        lastClaimDateKey: '',
        doubledTodayDateKey: '',
      };
      changed = true;
    }
    if (changed) this.save(true);
  }

  private load(): ProgressSnapshot {
    const today = this.dateProvider();
    const base = createInitialSnapshot(today);
    const primaryRaw = this.backend.getItem(STORAGE_KEY);
    if (primaryRaw) {
      const parsed = this.parseSnapshotRaw(primaryRaw, base, today);
      if (parsed) return parsed;
    }
    // 主存档缺失或写盘中断损坏时，自动从 A/B 备份槽无感恢复并自愈主存档
    const backupRaw = this.backend.getItem(STORAGE_BACKUP_KEY);
    if (backupRaw) {
      const recovered = this.parseSnapshotRaw(backupRaw, base, today);
      if (recovered) {
        this.backend.setItem(STORAGE_KEY, JSON.stringify(recovered));
        return recovered;
      }
    }
    return base;
  }

  private parseSnapshotRaw(
    raw: string,
    base: ProgressSnapshot,
    today: string,
  ): ProgressSnapshot | null {
    try {
      const parsed = JSON.parse(raw) as Partial<ProgressSnapshot>;
      if (!parsed || typeof parsed !== 'object') return null;
      const unlockedHeroes = new Set<HeroId>(['star_cat']);
      if (Array.isArray(parsed.unlockedHeroIds)) {
        for (const id of parsed.unlockedHeroIds) {
          if (id in HEROES) unlockedHeroes.add(id as HeroId);
        }
      }
      const migrateSkinId = (sid: string): string => (sid === 'mecha_cat_eva' ? 'mecha_cat_neon' : sid);
      const unlockedSkins = new Set<string>(base.unlockedSkinIds);
      if (Array.isArray(parsed.unlockedSkinIds)) {
        for (const rawSid of parsed.unlockedSkinIds) {
          const sid = migrateSkinId(rawSid);
          if (sid in SKIN_BY_ID) unlockedSkins.add(sid);
        }
      }
      const selectedHeroId: HeroId =
        parsed.selectedHeroId && parsed.selectedHeroId in HEROES && unlockedHeroes.has(parsed.selectedHeroId)
          ? parsed.selectedHeroId
          : 'star_cat';

      const selectedSkinByHero: Record<HeroId, string> = { ...base.selectedSkinByHero };
      if (parsed.selectedSkinByHero) {
        for (const hero of HERO_LIST) {
          const rawSid: string | undefined = parsed.selectedSkinByHero[hero.id];
          const sid = rawSid ? migrateSkinId(rawSid) : undefined;
          if (sid && SKIN_BY_ID[sid]?.heroId === hero.id && unlockedSkins.has(sid)) {
            selectedSkinByHero[hero.id] = sid;
          }
        }
      }

      const talents: TalentLevels = {};
      if (parsed.talents && typeof parsed.talents === 'object') {
        for (const tid of Object.keys(TALENTS) as TalentId[]) {
          const lv = Number(parsed.talents[tid]) || 0;
          if (lv > 0) talents[tid] = Math.min(TALENTS[tid].maxLevel, Math.floor(lv));
        }
      }

      const daily =
        parsed.daily && parsed.daily.dateKey === today
          ? {
              dateKey: today,
              killsToday: Math.max(0, Number(parsed.daily.killsToday) || 0),
              bestComboToday: Math.max(0, Number(parsed.daily.bestComboToday) || 0),
              bestWaveToday: Math.max(0, Number(parsed.daily.bestWaveToday) || 0),
              runsToday: Math.max(0, Number(parsed.daily.runsToday) || 0),
              claimedQuestIds: Array.isArray(parsed.daily.claimedQuestIds)
                ? parsed.daily.claimedQuestIds.filter((q): q is string => typeof q === 'string')
                : [],
              bonusChestClaimed: Boolean(parsed.daily.bonusChestClaimed),
              trialsUsedToday: Math.max(0, Number(parsed.daily.trialsUsedToday) || 0),
            }
          : createFreshDaily(today);

      const clearedChapters: ChapterId[] = Array.isArray(parsed.clearedChapters)
        ? parsed.clearedChapters.filter((c): c is ChapterId => c in CHAPTERS)
        : [];
      const selectedChapterId: ChapterId =
        parsed.selectedChapterId && parsed.selectedChapterId in CHAPTERS
          ? parsed.selectedChapterId
          : 'bamboo';
      const endlessRecords: EndlessRecord[] = Array.isArray(parsed.endlessRecords)
        ? parsed.endlessRecords.slice(0, 8)
        : [];

      const qualityMode: QualityMode = parsed.qualityMode === 'eco' ? 'eco' : 'high';
      const targetFps: TargetFps =
        parsed.targetFps === 60 || parsed.targetFps === 90 || parsed.targetFps === 120
          ? parsed.targetFps
          : 120;
      const codex: CodexDiscoveryState = {
        weapons: Array.isArray(parsed.codex?.weapons)
          ? Array.from(new Set(['katana', 'crossbow', ...parsed.codex.weapons]))
          : ['katana', 'crossbow'],
        enemies: Array.isArray(parsed.codex?.enemies) ? Array.from(new Set(parsed.codex.enemies)) : [],
        blessings: Array.isArray(parsed.codex?.blessings) ? Array.from(new Set(parsed.codex.blessings)) : [],
      };

      const customLoadoutByHero: Partial<Record<HeroId, [string, string]>> = {};
      if (parsed.customLoadoutByHero && typeof parsed.customLoadoutByHero === 'object') {
        for (const hero of HERO_LIST) {
          const pair = parsed.customLoadoutByHero[hero.id];
          if (Array.isArray(pair) && pair.length === 2 && pair[0] in WEAPONS && pair[1] in WEAPONS) {
            customLoadoutByHero[hero.id] = [pair[0], pair[1]];
          }
        }
      }

      const weaponMastery: Record<string, WeaponMasteryEntry> = {};
      if (parsed.weaponMastery && typeof parsed.weaponMastery === 'object') {
        for (const [wid, entry] of Object.entries(parsed.weaponMastery)) {
          if (!(wid in WEAPONS) || !entry || typeof entry !== 'object') continue;
          weaponMastery[wid] = {
            kills: Math.max(0, Math.floor(Number(entry.kills) || 0)),
            maxTier: Math.max(1, Math.min(4, Math.floor(Number(entry.maxTier) || 1))),
            level: Math.max(1, Math.min(WEAPON_MASTERY_MAX_LEVEL, Math.floor(Number(entry.level) || 1))),
          };
        }
      }

      const skinAdProgress: Record<string, number> = {};
      if (parsed.skinAdProgress && typeof parsed.skinAdProgress === 'object') {
        for (const [rawSid, count] of Object.entries(parsed.skinAdProgress)) {
          const sid = migrateSkinId(rawSid);
          const n = Math.max(0, Math.floor(Number(count) || 0));
          if (n > 0) skinAdProgress[sid] = Math.max(skinAdProgress[sid] ?? 0, n);
        }
      }

      const heroClearedMain: HeroId[] = Array.isArray(parsed.heroClearedMain)
        ? Array.from(new Set(parsed.heroClearedMain.filter((h): h is HeroId => h in HEROES)))
        : [];
      const heroClearedVoid: HeroId[] = Array.isArray(parsed.heroClearedVoid)
        ? Array.from(new Set(parsed.heroClearedVoid.filter((h): h is HeroId => h in HEROES)))
        : [];
      const heroBestEndlessWave: Partial<Record<HeroId, number>> = {};
      if (parsed.heroBestEndlessWave && typeof parsed.heroBestEndlessWave === 'object') {
        for (const [hid, waveVal] of Object.entries(parsed.heroBestEndlessWave)) {
          if (!(hid in HEROES)) continue;
          const n = Math.max(0, Math.floor(Number(waveVal) || 0));
          if (n > 0) heroBestEndlessWave[hid as HeroId] = n;
        }
      }
      const validTitleIds = new Set(ACHIEVEMENT_RANKS.map((r) => r.titleId));
      const equippedTitleId =
        typeof parsed.equippedTitleId === 'string' && validTitleIds.has(parsed.equippedTitleId)
          ? parsed.equippedTitleId
          : ACHIEVEMENT_RANKS[0].titleId;
      const achievedSixSynergyTags = Array.isArray(parsed.achievedSixSynergyTags)
        ? Array.from(new Set(parsed.achievedSixSynergyTags.filter((t): t is string => typeof t === 'string')))
        : [];
      const noDamageBossKinds = Array.isArray(parsed.noDamageBossKinds)
        ? Array.from(new Set(parsed.noDamageBossKinds.filter((b): b is string => typeof b === 'string')))
        : [];

      const heroMaxCrisisCleared: Partial<Record<HeroId, number>> = {};
      if (parsed.heroMaxCrisisCleared && typeof parsed.heroMaxCrisisCleared === 'object') {
        for (const [hid, lv] of Object.entries(parsed.heroMaxCrisisCleared)) {
          if (!(hid in HEROES)) continue;
          const n = Math.floor(Number(lv));
          if (Number.isFinite(n) && n >= 0) {
            heroMaxCrisisCleared[hid as HeroId] = clampCrisisLevel(n);
          }
        }
      }
      for (const hid of heroClearedMain) {
        if (heroMaxCrisisCleared[hid] === undefined) heroMaxCrisisCleared[hid] = 0;
      }
      const parsedMaxCrisis = clampCrisisLevel(parsed.maxCrisisUnlocked ?? 0);
      const maxCrisisUnlocked: CrisisLevel =
        clearedChapters.length > 0 && parsedMaxCrisis < 1 ? 1 : parsedMaxCrisis;
      const selectedCrisisLevel: CrisisLevel = clampCrisisLevel(
        Math.min(maxCrisisUnlocked, clampCrisisLevel(parsed.selectedCrisisLevel ?? 0)),
      );
      const rawDc = parsed.dailyChallenge;
      const dailyChallenge: DailyChallengeSaveState =
        rawDc && rawDc.dateKey === today
          ? {
              dateKey: today,
              attemptsToday: Math.max(0, Math.floor(Number(rawDc.attemptsToday) || 0)),
              bestScoreToday: Math.max(0, Math.floor(Number(rawDc.bestScoreToday) || 0)),
              bestWaveToday: Math.max(0, Math.floor(Number(rawDc.bestWaveToday) || 0)),
              clearedToday: Boolean(rawDc.clearedToday),
              participationClaimedToday: Boolean(rawDc.participationClaimedToday),
              midRewardClaimedToday: Boolean(rawDc.midRewardClaimedToday),
              clearRewardClaimedToday: Boolean(rawDc.clearRewardClaimedToday),
              totalClears: Math.max(0, Math.floor(Number(rawDc.totalClears) || 0)),
              bestScoreEver: Math.max(0, Math.floor(Number(rawDc.bestScoreEver) || 0)),
            }
          : {
              dateKey: today,
              attemptsToday: 0,
              bestScoreToday: 0,
              bestWaveToday: 0,
              clearedToday: false,
              participationClaimedToday: false,
              midRewardClaimedToday: false,
              clearRewardClaimedToday: false,
              totalClears: Math.max(0, Math.floor(Number(rawDc?.totalClears) || 0)),
              bestScoreEver: Math.max(0, Math.floor(Number(rawDc?.bestScoreEver) || 0)),
            };
      const rawCareer = parsed.career;
      const heroRuns: Partial<Record<HeroId, number>> = {};
      if (rawCareer?.heroRuns && typeof rawCareer.heroRuns === 'object') {
        for (const [hid, cnt] of Object.entries(rawCareer.heroRuns)) {
          if (!(hid in HEROES)) continue;
          const n = Math.max(0, Math.floor(Number(cnt) || 0));
          if (n > 0) heroRuns[hid as HeroId] = n;
        }
      }
      const recentRuns: RunHistoryEntry[] = Array.isArray(rawCareer?.recentRuns)
        ? rawCareer.recentRuns.slice(0, 10)
        : [];
      const career: CareerStatsState = {
        totalPlaySec: Math.max(0, Math.floor(Number(rawCareer?.totalPlaySec) || 0)),
        totalRuns: Math.max(0, Math.floor(Number(rawCareer?.totalRuns) || 0)),
        totalVictories: Math.max(
          Math.max(0, Number(parsed.totalClears) || 0),
          Math.max(0, Math.floor(Number(rawCareer?.totalVictories) || 0)),
        ),
        bestRunDamage: Math.max(0, Math.floor(Number(rawCareer?.bestRunDamage) || 0)),
        heroRuns,
        recentRuns,
      };
      const rawSeven = parsed.sevenDay;
      const loginDates = Array.isArray(rawSeven?.loginDates)
        ? Array.from(new Set(rawSeven.loginDates.filter((d): d is string => typeof d === 'string')))
        : [today];
      if (!loginDates.includes(today)) loginDates.push(today);
      const sevenDay: SevenDayProgressState = {
        firstDateKey: typeof rawSeven?.firstDateKey === 'string' && rawSeven.firstDateKey ? rawSeven.firstDateKey : today,
        loginDates: loginDates.slice(-30),
        claimedDays: Array.isArray(rawSeven?.claimedDays)
          ? Array.from(new Set(rawSeven.claimedDays.map((n) => Math.floor(Number(n))).filter((n) => n >= 1 && n <= 7)))
          : [],
      };
      const rawCheckIn = parsed.dailyCheckIn;
      const dailyCheckIn: DailyCheckInState = {
        totalSignedDays: Math.max(0, Math.floor(Number(rawCheckIn?.totalSignedDays) || 0)),
        lastClaimDateKey: typeof rawCheckIn?.lastClaimDateKey === 'string' ? rawCheckIn.lastClaimDateKey : '',
        doubledTodayDateKey:
          typeof rawCheckIn?.doubledTodayDateKey === 'string' ? rawCheckIn.doubledTodayDateKey : '',
      };

      return {
        version: 6,
        selectedHeroId,
        selectedSkinByHero,
        unlockedHeroIds: Array.from(unlockedHeroes),
        unlockedSkinIds: Array.from(unlockedSkins),
        heroAdProgress: { ...(parsed.heroAdProgress ?? {}) },
        skinAdProgress,
        totalKills: Math.max(0, Number(parsed.totalKills) || 0),
        bestWave: Math.max(0, Number(parsed.bestWave) || 0),
        totalClears: Math.max(0, Number(parsed.totalClears) || 0),
        bestComboEver: Math.max(0, Math.floor(Number(parsed.bestComboEver) || 0), daily.bestComboToday),
        bestOverclockEver: Math.max(0, Math.floor(Number(parsed.bestOverclockEver) || 0)),
        achievedSixSynergy: Boolean(parsed.achievedSixSynergy) || achievedSixSynergyTags.length > 0,
        achievedSixT4: Boolean(parsed.achievedSixT4),
        noReviveHighClear: Boolean(parsed.noReviveHighClear) || Boolean(parsed.noReviveVoidClear),
        equippedTitleId,
        totalElitesKilled: Math.max(0, Math.floor(Number(parsed.totalElitesKilled) || 0)),
        totalBossesKilled: Math.max(0, Math.floor(Number(parsed.totalBossesKilled) || 0)),
        heroClearedMain,
        heroClearedVoid,
        heroBestEndlessWave,
        achievedSixSynergyTags,
        noReviveBambooClear: Boolean(parsed.noReviveBambooClear),
        noReviveVoidClear: Boolean(parsed.noReviveVoidClear),
        onlyMeleeClear: Boolean(parsed.onlyMeleeClear),
        onlyRangedClear: Boolean(parsed.onlyRangedClear),
        sixSameWeaponClear: Boolean(parsed.sixSameWeaponClear),
        bestSingleWeaponDamage: Math.max(0, Math.floor(Number(parsed.bestSingleWeaponDamage) || 0)),
        noDamageBossKinds,
        speedMainBoss: Boolean(parsed.speedMainBoss),
        speedEndlessBoss: Boolean(parsed.speedEndlessBoss),
        lowHpClutch: Boolean(parsed.lowHpClutch),
        bestResonancePlasma: Math.max(0, Math.floor(Number(parsed.bestResonancePlasma) || 0)),
        bestResonanceShatter: Math.max(0, Math.floor(Number(parsed.bestResonanceShatter) || 0)),
        bestResonanceLock: Math.max(0, Math.floor(Number(parsed.bestResonanceLock) || 0)),
        achievedAllThreeResonances: Boolean(parsed.achievedAllThreeResonances),
        achievedMaxArmor75: Boolean(parsed.achievedMaxArmor75),
        achievedCritOverflow120: Boolean(parsed.achievedCritOverflow120),
        achievedHighSpeed480: Boolean(parsed.achievedHighSpeed480),
        achievedHighHp1000: Boolean(parsed.achievedHighHp1000),
        achievedMaxDodge60: Boolean(parsed.achievedMaxDodge60),
        bestRunGoldEarned: Math.max(0, Math.floor(Number(parsed.bestRunGoldEarned) || 0)),
        secretThreePactsBoss: Boolean(parsed.secretThreePactsBoss),
        secretNoStarCore50: Boolean(parsed.secretNoStarCore50),
        secretZeroRerollClear: Boolean(parsed.secretZeroRerollClear),
        secretAllFiveRelics: Boolean(parsed.secretAllFiveRelics),
        bestRunUltCasts: Math.max(0, Math.floor(Number(parsed.bestRunUltCasts) || 0)),
        secretPylonBreaker: Boolean(parsed.secretPylonBreaker),
        stardust: Math.max(0, Math.floor(Number(parsed.stardust) || 0)),
        talents,
        daily,
        selectedChapterId,
        clearedChapters,
        bestEndlessWave: Math.max(0, Number(parsed.bestEndlessWave) || 0),
        endlessRecords,
        qualityMode,
        targetFps,
        codex,
        customLoadoutByHero,
        weaponMastery,
        claimedMilestoneIds: Array.isArray(parsed.claimedMilestoneIds)
          ? Array.from(new Set(parsed.claimedMilestoneIds.filter((m): m is string => typeof m === 'string')))
          : [],
        bgmVolume:
          typeof parsed.bgmVolume === 'number' ? Math.max(0, Math.min(1, parsed.bgmVolume)) : 0.75,
        sfxVolume:
          typeof parsed.sfxVolume === 'number' ? Math.max(0, Math.min(1, parsed.sfxVolume)) : 0.85,
        showDamageNumbers: parsed.showDamageNumbers !== false,
        showPerfOverlay: Boolean(parsed.showPerfOverlay),
        screenShakeEnabled: parsed.screenShakeEnabled !== false,
        hapticsEnabled: parsed.hapticsEnabled !== false,
        skillHand: parsed.skillHand === 'left' ? 'left' : 'right',
        tutorialSeenCombat: Boolean(parsed.tutorialSeenCombat),
        tutorialSeenShop: Boolean(parsed.tutorialSeenShop),
        selectedCrisisLevel,
        maxCrisisUnlocked,
        heroMaxCrisisCleared,
        dailyChallenge,
        career,
        sevenDay,
        dailyCheckIn,
        savedAtMs: Math.max(0, Math.floor(Number(parsed.savedAtMs) || 0)),
      };
    } catch {
      return null;
    }
  }

  public subscribeSave(listener: (snap: Readonly<ProgressSnapshot>) => void): () => void {
    this.saveListeners.add(listener);
    return () => {
      this.saveListeners.delete(listener);
    };
  }

  private save(silentForCloud = false): void {
    if (!silentForCloud) {
      this.data.savedAtMs = Math.max(this.data.savedAtMs + 1, Date.now());
    }
    const serialized = JSON.stringify(this.data);
    // A/B 双槽防损档：先将当前健康的旧主档保留到备份槽，再写入新主档；首次写入同步落双份
    const prevRaw = this.backend.getItem(STORAGE_KEY);
    if (prevRaw && prevRaw.startsWith('{') && prevRaw.endsWith('}')) {
      this.backend.setItem(STORAGE_BACKUP_KEY, prevRaw);
    } else {
      this.backend.setItem(STORAGE_BACKUP_KEY, serialized);
    }
    this.backend.setItem(STORAGE_KEY, serialized);
    if (!silentForCloud) {
      for (const fn of this.saveListeners) {
        try {
          fn(this.data);
        } catch {
          // 隔离订阅者异常，绝不影响本地存盘
        }
      }
    }
  }

  /** V1.52 导出带 FNV-1a 校验的 TapTap 云存档全量 JSON（含全部 78 项局外字段 + 局内断点续战） */
  public exportCloudPayload(): string {
    this.ensureToday();
    const json = JSON.stringify(this.data);
    const runCheckpoint = this.loadRunCheckpoint();
    return JSON.stringify({
      format: 'cat_blade_cloud_v1',
      savedAtMs: this.data.savedAtMs,
      checksum: fnv1aHex(json),
      snapshot: this.data,
      runCheckpoint,
    });
  }

  /** 生成云存档可读摘要与游玩时长（严格非空，完整展示英雄/皮肤/天赋/成就/图鉴/星尘/断点） */
  public buildCloudSummary(): { summary: string; playtimeSec: number; extra: string } {
    const s = this.getSnapshot();
    const heroCount = s.unlockedHeroIds.length;
    const skinCount = s.unlockedSkinIds.length;
    const talentLv = getAllTalentsLevelSummary(s.talents).investedLevels;
    const achCount = this.getMilestoneStates().filter((m) => m.completed).length;
    const codexCount = s.codex.weapons.length + s.codex.enemies.length + s.codex.blessings.length;
    const hasRunCp = this.hasRunCheckpoint();
    const summary = `英雄${heroCount}/${HERO_LIST.length} · 皮肤${skinCount}/${HERO_SKINS.length} · 天赋Lv.${talentLv} · 成就${achCount}/${MILESTONES.length} · 图鉴${codexCount} · 星尘${s.stardust}${hasRunCp ? ' · 含断点' : ''}`;
    const playtimeSec = Math.max(0, Math.floor(s.career.totalPlaySec));
    const extra = JSON.stringify({
      savedAtMs: s.savedAtMs,
      bestWave: s.bestWave,
      stardust: s.stardust,
      talentLv,
      achCount,
      codexCount,
      hasRunCp,
    });
    return { summary, playtimeSec, extra };
  }

  private parseRunCheckpointEnvelope(rawObj: unknown): SavedRunEnvelope | null {
    if (!rawObj || typeof rawObj !== 'object') return null;
    const parsed = rawObj as Partial<SavedRunEnvelope>;
    if (
      parsed.version !== 1 ||
      !parsed.checkpoint ||
      parsed.checkpoint.version !== 1 ||
      !(parsed.checkpoint.chapterId in CHAPTERS) ||
      !(parsed.checkpoint.activeHeroId in HEROES)
    ) {
      return null;
    }
    const s = parsed.settlement;
    return {
      version: 1,
      checkpoint: parsed.checkpoint,
      settlement: {
        runCounted: Boolean(s?.runCounted),
        recordedKills: Math.max(0, Math.floor(Number(s?.recordedKills) || 0)),
        recordedElites: Math.max(0, Math.floor(Number(s?.recordedElites) || 0)),
        recordedBosses: Math.max(0, Math.floor(Number(s?.recordedBosses) || 0)),
        recordedStardust: Math.max(0, Math.floor(Number(s?.recordedStardust) || 0)),
        recordedWeaponKills:
          s?.recordedWeaponKills && typeof s.recordedWeaponKills === 'object'
            ? { ...s.recordedWeaponKills }
            : {},
        doubledStardust: Boolean(s?.doubledStardust),
        isTrial: Boolean(s?.isTrial),
      },
    };
  }

  /** V1.52 解析 TapTap 云存档文件并与本地进度执行零丢档智能合并（含局内断点续战同步） */
  public importAndMergeCloudPayload(raw: string): {
    ok: boolean;
    localChanged: boolean;
    cloudNeedsUpdate: boolean;
    error?: string;
  } {
    const text = raw.trim();
    if (!text) {
      return { ok: false, localChanged: false, cloudNeedsUpdate: false, error: '云存档内容为空' };
    }
    try {
      const parsedEnvelope = JSON.parse(text) as {
        format?: string;
        checksum?: string;
        snapshot?: unknown;
        runCheckpoint?: unknown;
      };
      let snapshotRaw: string;
      let cloudRunCheckpoint: SavedRunEnvelope | null = null;
      if (parsedEnvelope?.format === 'cat_blade_cloud_v1' && parsedEnvelope.snapshot) {
        snapshotRaw = JSON.stringify(parsedEnvelope.snapshot);
        if (parsedEnvelope.checksum && fnv1aHex(snapshotRaw) !== parsedEnvelope.checksum) {
          return {
            ok: false,
            localChanged: false,
            cloudNeedsUpdate: false,
            error: '云存档校验和异常，已忽略损坏文件',
          };
        }
        cloudRunCheckpoint = this.parseRunCheckpointEnvelope(parsedEnvelope.runCheckpoint);
      } else {
        snapshotRaw = text;
      }

      const today = this.dateProvider();
      const base = createInitialSnapshot(today);
      const cloudSnap = this.parseSnapshotRaw(snapshotRaw, base, today);
      if (!cloudSnap) {
        return {
          ok: false,
          localChanged: false,
          cloudNeedsUpdate: false,
          error: '云存档结构解析失败',
        };
      }

      this.ensureToday();
      const localWasOlder =
        isFreshEmptyProgress(this.data) ||
        (cloudSnap.savedAtMs > 0 && cloudSnap.savedAtMs > this.data.savedAtMs);
      const { merged, localChanged, cloudNeedsUpdate } = mergeProgressSnapshots(this.data, cloudSnap);
      let effectiveLocalChanged = localChanged;
      if (localChanged) {
        this.data = merged;
        this.ensureToday();
        this.syncProgressUnlocks();
        this.save(true);
      }
      if (cloudRunCheckpoint && (!this.hasRunCheckpoint() || localWasOlder)) {
        const curRaw = this.backend.getItem(RUN_CHECKPOINT_KEY) ?? '';
        const nextRaw = JSON.stringify(cloudRunCheckpoint);
        if (curRaw !== nextRaw) {
          this.backend.setItem(RUN_CHECKPOINT_KEY, nextRaw);
          effectiveLocalChanged = true;
        }
      }
      return { ok: true, localChanged: effectiveLocalChanged, cloudNeedsUpdate };
    } catch {
      return {
        ok: false,
        localChanged: false,
        cloudNeedsUpdate: false,
        error: '云存档 JSON 解析异常',
      };
    }
  }

  // ===== 局内离散节点断点续战存档 =====

  public saveRunCheckpoint(checkpoint: RunCheckpoint, settlement: RunSettlementLedger): void {
    const envelope: SavedRunEnvelope = {
      version: 1,
      checkpoint,
      settlement: {
        runCounted: Boolean(settlement.runCounted),
        recordedKills: Math.max(0, Math.floor(Number(settlement.recordedKills) || 0)),
        recordedElites: Math.max(0, Math.floor(Number(settlement.recordedElites) || 0)),
        recordedBosses: Math.max(0, Math.floor(Number(settlement.recordedBosses) || 0)),
        recordedStardust: Math.max(0, Math.floor(Number(settlement.recordedStardust) || 0)),
        recordedWeaponKills: { ...(settlement.recordedWeaponKills ?? {}) },
        doubledStardust: Boolean(settlement.doubledStardust),
        isTrial: Boolean(settlement.isTrial),
      },
    };
    this.backend.setItem(RUN_CHECKPOINT_KEY, JSON.stringify(envelope));
    // 同步推进保存时间戳并通知云存档服务排队备份局内断点
    this.save(false);
  }

  public loadRunCheckpoint(): SavedRunEnvelope | null {
    const raw = this.backend.getItem(RUN_CHECKPOINT_KEY);
    if (!raw) return null;
    try {
      return this.parseRunCheckpointEnvelope(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  public hasRunCheckpoint(): boolean {
    return this.loadRunCheckpoint() !== null;
  }

  public clearRunCheckpoint(): void {
    this.backend.setItem(RUN_CHECKPOINT_KEY, '');
  }

  // ===== 单机存档码导出 / 导入（带 FNV-1a 校验和，零后端跨设备迁移） =====

  public exportSaveCode(): string {
    this.ensureToday();
    const json = JSON.stringify(this.data);
    const b64 = encodeUtf8Base64(json);
    const checksum = fnv1aHex(b64);
    return `${SAVE_CODE_PREFIX}${checksum}:${b64}`;
  }

  public importSaveCode(rawCode: string): { ok: boolean; error?: string } {
    const trimmed = (rawCode ?? '').trim().replace(/\s+/g, '');
    if (!trimmed) {
      return { ok: false, error: '请先粘贴存档码' };
    }
    if (!trimmed.startsWith(SAVE_CODE_PREFIX)) {
      return { ok: false, error: '存档码格式不正确（应以 CBB1: 开头）' };
    }
    const rest = trimmed.slice(SAVE_CODE_PREFIX.length);
    const colonIdx = rest.indexOf(':');
    if (colonIdx !== 8) {
      return { ok: false, error: '存档码校验段损坏，请重新完整复制' };
    }
    const checksum = rest.slice(0, 8).toLowerCase();
    const b64 = rest.slice(9);
    if (!b64 || fnv1aHex(b64) !== checksum) {
      return { ok: false, error: '存档码校验未通过（可能复制不完整或被修改）' };
    }
    try {
      const json = decodeUtf8Base64(b64);
      const today = this.dateProvider();
      const base = createInitialSnapshot(today);
      const parsed = this.parseSnapshotRaw(json, base, today);
      if (!parsed) {
        return { ok: false, error: '存档数据结构无效' };
      }
      this.data = parsed;
      this.ensureToday();
      this.syncProgressUnlocks();
      this.clearRunCheckpoint();
      this.save(false);
      return { ok: true };
    } catch {
      return { ok: false, error: '存档码解析失败，请确认复制完整' };
    }
  }

  public getSnapshot(): Readonly<ProgressSnapshot> {
    this.ensureToday();
    return this.data;
  }

  public isHeroUnlocked(heroId: HeroId): boolean {
    return Boolean(HEROES[heroId]?.unlock.free) || this.data.unlockedHeroIds.includes(heroId);
  }

  public isSkinUnlocked(skinId: string): boolean {
    const skin = SKIN_BY_ID[skinId];
    if (!skin) return false;
    return Boolean(skin.unlock.free) || this.data.unlockedSkinIds.includes(skinId);
  }

  public getSelectedHeroId(): HeroId {
    return this.isHeroUnlocked(this.data.selectedHeroId) ? this.data.selectedHeroId : 'star_cat';
  }

  public getSelectedSkinId(heroId: HeroId): string {
    const chosen = this.data.selectedSkinByHero[heroId];
    if (chosen && SKIN_BY_ID[chosen]?.heroId === heroId && this.isSkinUnlocked(chosen)) {
      return chosen;
    }
    return HEROES[heroId].defaultSkinId;
  }

  public selectHero(heroId: HeroId): boolean {
    if (!this.isHeroUnlocked(heroId)) return false;
    this.data.selectedHeroId = heroId;
    this.save();
    return true;
  }

  public selectSkin(heroId: HeroId, skinId: string): boolean {
    const skin = SKIN_BY_ID[skinId];
    if (!skin || skin.heroId !== heroId || !this.isSkinUnlocked(skinId)) return false;
    this.data.selectedSkinByHero[heroId] = skinId;
    this.save();
    return true;
  }

  // ===== 大厅双初始武器自由配装 & 武器熟练度/传家宝带出 =====

  public getDefaultHeroLoadout(heroId: HeroId): [string, string] {
    const sw = HEROES[heroId].starterWeapons;
    const first = sw[0]?.defId ?? 'katana';
    const second = sw[1]?.defId ?? first;
    return [first, second];
  }

  public getHeroLoadout(heroId: HeroId): [string, string] {
    const custom = this.data.customLoadoutByHero[heroId];
    if (custom && custom[0] in WEAPONS && custom[1] in WEAPONS) {
      return [custom[0], custom[1]];
    }
    return this.getDefaultHeroLoadout(heroId);
  }

  public isWeaponUnlockedForLoadout(weaponId: string, heroId: HeroId): boolean {
    if (!(weaponId in WEAPONS)) return false;
    if (this.data.codex.weapons.includes(weaponId)) return true;
    return HEROES[heroId].starterWeapons.some((sw) => sw.defId === weaponId);
  }

  public setHeroLoadoutSlot(heroId: HeroId, slotIdx: 0 | 1, weaponId: string): boolean {
    if (!this.isWeaponUnlockedForLoadout(weaponId, heroId)) return false;
    const current = this.getHeroLoadout(heroId);
    current[slotIdx] = weaponId;
    this.data.customLoadoutByHero[heroId] = current;
    this.save();
    return true;
  }

  public resetHeroLoadout(heroId: HeroId): void {
    delete this.data.customLoadoutByHero[heroId];
    this.save();
  }

  public getWeaponMastery(weaponId: string): WeaponMasteryEntry {
    return this.data.weaponMastery[weaponId] ?? { kills: 0, maxTier: 1, level: 1 };
  }

  public getWeaponMasteryLevelMap(): Record<string, number> {
    const map: Record<string, number> = {};
    for (const [wid, entry] of Object.entries(this.data.weaponMastery)) {
      map[wid] = entry.level;
    }
    return map;
  }

  public getWeaponMasteryUpgradeCost(weaponId: string): number {
    const lv = this.getWeaponMastery(weaponId).level;
    if (lv >= WEAPON_MASTERY_MAX_LEVEL) return 0;
    return WEAPON_MASTERY_STARDUST_COSTS[lv - 1] ?? 240;
  }

  public canUpgradeWeaponMastery(weaponId: string): boolean {
    if (!(weaponId in WEAPONS)) return false;
    const lv = this.getWeaponMastery(weaponId).level;
    if (lv >= WEAPON_MASTERY_MAX_LEVEL) return false;
    return this.data.stardust >= this.getWeaponMasteryUpgradeCost(weaponId);
  }

  public upgradeWeaponMastery(weaponId: string): boolean {
    if (!this.canUpgradeWeaponMastery(weaponId)) return false;
    const cost = this.getWeaponMasteryUpgradeCost(weaponId);
    const prev = this.getWeaponMastery(weaponId);
    this.data.stardust -= cost;
    this.data.weaponMastery[weaponId] = {
      kills: prev.kills,
      maxTier: prev.maxTier,
      level: Math.min(WEAPON_MASTERY_MAX_LEVEL, prev.level + 1),
    };
    this.save();
    return true;
  }

  // ===== 3 大章节解锁 & 无尽模式排行榜 =====

  public isChapterUnlocked(chapterId: ChapterId): boolean {
    const req = CHAPTERS[chapterId].unlockRequirement;
    if (!req) return true;
    return this.data.clearedChapters.includes(req);
  }

  public isEndlessUnlocked(): boolean {
    return this.data.clearedChapters.length > 0 || this.data.totalClears > 0;
  }

  public getSelectedChapterId(): ChapterId {
    return this.isChapterUnlocked(this.data.selectedChapterId) ? this.data.selectedChapterId : 'bamboo';
  }

  public selectChapter(chapterId: ChapterId): boolean {
    if (!this.isChapterUnlocked(chapterId)) return false;
    this.data.selectedChapterId = chapterId;
    this.save();
    return true;
  }

  // ===== 图鉴收集 / 画质档位 / 重置存档 =====

  public recordDiscovery(kind: 'weapon' | 'enemy' | 'blessing', id: string): boolean {
    const list =
      kind === 'weapon'
        ? this.data.codex.weapons
        : kind === 'enemy'
          ? this.data.codex.enemies
          : this.data.codex.blessings;
    if (list.includes(id)) return false;
    list.push(id);
    this.save();
    return true;
  }

  public getQualityMode(): QualityMode {
    return this.data.qualityMode;
  }

  public setQualityMode(mode: QualityMode): void {
    this.data.qualityMode = mode;
    this.save();
  }

  public getTargetFps(): TargetFps {
    return this.data.targetFps === 60 || this.data.targetFps === 90 ? this.data.targetFps : 120;
  }

  public setTargetFps(fps: TargetFps): void {
    this.data.targetFps = fps;
    this.save();
  }

  public getShowDamageNumbers(): boolean {
    return this.data.showDamageNumbers !== false;
  }

  public setShowDamageNumbers(flag: boolean): void {
    this.data.showDamageNumbers = flag;
    this.save();
  }

  public getShowPerfOverlay(): boolean {
    return Boolean(this.data.showPerfOverlay);
  }

  public setShowPerfOverlay(flag: boolean): void {
    this.data.showPerfOverlay = flag;
    this.save();
  }

  public getScreenShakeEnabled(): boolean {
    return this.data.screenShakeEnabled !== false;
  }

  public setScreenShakeEnabled(flag: boolean): void {
    this.data.screenShakeEnabled = flag;
    this.save();
  }

  public getHapticsEnabled(): boolean {
    return this.data.hapticsEnabled !== false;
  }

  public setHapticsEnabled(flag: boolean): void {
    this.data.hapticsEnabled = flag;
    this.save();
  }

  public getSkillHand(): SkillHandMode {
    return this.data.skillHand === 'left' ? 'left' : 'right';
  }

  public setSkillHand(hand: SkillHandMode): void {
    this.data.skillHand = hand === 'left' ? 'left' : 'right';
    this.save();
  }

  public getBgmVolume(): number {
    return this.data.bgmVolume;
  }

  public getSfxVolume(): number {
    return this.data.sfxVolume;
  }

  public setAudioVolumes(bgmVol: number, sfxVol: number): void {
    this.data.bgmVolume = Math.max(0, Math.min(1, bgmVol));
    this.data.sfxVolume = Math.max(0, Math.min(1, sfxVol));
    this.save();
  }

  public markTutorialSeen(kind: 'combat' | 'shop'): void {
    if (kind === 'combat') this.data.tutorialSeenCombat = true;
    else this.data.tutorialSeenShop = true;
    this.save();
  }

  public resetAllProgress(): void {
    this.data = createInitialSnapshot(this.dateProvider());
    const serialized = JSON.stringify(this.data);
    this.backend.setItem(STORAGE_BACKUP_KEY, serialized);
    this.backend.setItem(STORAGE_KEY, serialized);
    this.clearRunCheckpoint();
  }

  // ===== 星魂天赋树 =====

  public getTalentLevel(id: TalentId): number {
    return this.data.talents[id] ?? 0;
  }

  public getTalentLevels(): TalentLevels {
    return { ...this.data.talents };
  }

  public canUpgradeTalent(id: TalentId): boolean {
    const def = TALENTS[id];
    const lv = this.getTalentLevel(id);
    if (lv >= def.maxLevel) return false;
    return this.data.stardust >= getTalentUpgradeCost(id, lv);
  }

  public upgradeTalent(id: TalentId): boolean {
    if (!this.canUpgradeTalent(id)) return false;
    const lv = this.getTalentLevel(id);
    const cost = getTalentUpgradeCost(id, lv);
    this.data.stardust -= cost;
    this.data.talents[id] = lv + 1;
    this.save();
    return true;
  }

  public canRefundTalent(id: TalentId): boolean {
    return this.getTalentLevel(id) > 0;
  }

  public getTalentRefundAmount(id: TalentId): number {
    return getTalentRefundValue(id, this.getTalentLevel(id));
  }

  public getTotalTalentInvestedStardust(): number {
    return getAllTalentsTotalSpent(this.data.talents);
  }

  public getTalentLevelSummary(): { investedLevels: number; maxLevels: number } {
    return getAllTalentsLevelSummary(this.data.talents);
  }

  /** 单项星魂天赋退回 1 级（100% 免费原价全额返还该级消耗星尘，无损微调） */
  public refundTalent(id: TalentId): number {
    const lv = this.getTalentLevel(id);
    if (lv <= 0) return 0;
    const refund = getTalentRefundValue(id, lv);
    if (lv === 1) {
      delete this.data.talents[id];
    } else {
      this.data.talents[id] = lv - 1;
    }
    this.data.stardust += refund;
    this.save();
    return refund;
  }

  /** 一键重置全部星魂天赋（借鉴吸血鬼幸存者 / 灵魂石幸存者：100% 免费无损全额返还累计投入星尘） */
  public resetAllTalents(): { refundedStardust: number; levelsCleared: number } {
    const summary = getAllTalentsLevelSummary(this.data.talents);
    if (summary.investedLevels <= 0) {
      return { refundedStardust: 0, levelsCleared: 0 };
    }
    const refundedStardust = getAllTalentsTotalSpent(this.data.talents);
    this.data.talents = {};
    this.data.stardust += refundedStardust;
    this.save();
    return { refundedStardust, levelsCleared: summary.investedLevels };
  }

  public grantBonusStardust(amount: number): number {
    const add = Math.max(0, Math.floor(amount));
    this.data.stardust += add;
    this.save();
    return this.data.stardust;
  }

  // ===== 每日悬赏 & 强力英雄试玩 =====

  public getDailyQuestStates(): DailyQuestProgressItem[] {
    this.ensureToday();
    const defs = getDailyQuestsForDate(this.data.daily.dateKey);
    return defs.map((def) => {
      let current = 0;
      if (def.metric === 'kills') current = this.data.daily.killsToday;
      else if (def.metric === 'best_combo') current = this.data.daily.bestComboToday;
      else if (def.metric === 'best_wave') current = this.data.daily.bestWaveToday;
      else if (def.metric === 'runs_played') current = this.data.daily.runsToday;
      const completed = current >= def.target;
      const claimed = this.data.daily.claimedQuestIds.includes(def.id);
      return { def, current: Math.min(current, def.target), completed, claimed };
    });
  }

  public getDailyBonusChestState(): { completedCount: number; target: number; ready: boolean; claimed: boolean; reward: number } {
    const completedCount = this.getDailyQuestStates().filter((q) => q.completed).length;
    const claimed = Boolean(this.data.daily.bonusChestClaimed);
    return {
      completedCount,
      target: DAILY_BONUS_CHEST_TARGET,
      ready: completedCount >= DAILY_BONUS_CHEST_TARGET && !claimed,
      claimed,
      reward: DAILY_BONUS_CHEST_REWARD,
    };
  }

  public claimDailyBonusChest(): number {
    const st = this.getDailyBonusChestState();
    if (!st.ready) return 0;
    this.data.daily.bonusChestClaimed = true;
    this.data.stardust += st.reward;
    this.save();
    return st.reward;
  }

  public getMilestoneStates(overlay?: LiveAchievementDeltaOverlay): MilestoneProgressItem[] {
    const heirloomCount = Object.values(this.data.weaponMastery).filter(
      (m) => m.level >= WEAPON_MASTERY_MAX_LEVEL,
    ).length;
    const maxedTalentsCount = (Object.keys(TALENTS) as TalentId[]).filter(
      (tid) => (this.data.talents[tid] ?? 0) >= TALENTS[tid].maxLevel,
    ).length;
    const liveKills = this.data.totalKills + Math.max(0, Math.floor(overlay?.liveDeltaKills ?? 0));
    const liveElites = this.data.totalElitesKilled + Math.max(0, Math.floor(overlay?.liveDeltaElites ?? 0));
    const liveBosses = this.data.totalBossesKilled + Math.max(0, Math.floor(overlay?.liveDeltaBosses ?? 0));

    return MILESTONES.map((def) => {
      let current = 0;
      switch (def.metric) {
        case 'total_kills':
          current = liveKills;
          break;
        case 'total_elites_killed':
          current = liveElites;
          break;
        case 'total_bosses_killed':
          current = liveBosses;
          break;
        case 'best_combo_ever':
          current = this.data.bestComboEver;
          break;
        case 'clear_bamboo':
          current = this.data.clearedChapters.includes('bamboo') ? 1 : 0;
          break;
        case 'clear_shrine':
          current = this.data.clearedChapters.includes('shrine') ? 1 : 0;
          break;
        case 'clear_void':
          current = this.data.clearedChapters.includes('void') ? 1 : 0;
          break;
        case 'total_clears':
          current = this.data.totalClears;
          break;
        case 'no_revive_bamboo_clear':
          current = this.data.noReviveBambooClear ? 1 : 0;
          break;
        case 'no_revive_high_clear':
          current = this.data.noReviveHighClear || this.data.noReviveVoidClear ? 1 : 0;
          break;
        case 'no_revive_void_clear':
          current = this.data.noReviveVoidClear ? 1 : 0;
          break;
        case 'hero_clear_main':
          current = def.param && this.data.heroClearedMain.includes(def.param as HeroId) ? 1 : 0;
          break;
        case 'hero_clear_void':
          current = def.param && this.data.heroClearedVoid.includes(def.param as HeroId) ? 1 : 0;
          break;
        case 'hero_endless_wave':
          current = def.param ? (this.data.heroBestEndlessWave[def.param as HeroId] ?? 0) : 0;
          break;
        case 'all_heroes_clear_main':
          current = this.data.heroClearedMain.length;
          break;
        case 'all_heroes_clear_void':
          current = this.data.heroClearedVoid.length;
          break;
        case 'weapon_heirloom_id':
          current = def.param ? this.getWeaponMastery(def.param).level : 0;
          break;
        case 'synergy_six_tag':
          current = def.param && this.data.achievedSixSynergyTags.includes(def.param) ? 1 : 0;
          break;
        case 'achieved_six_synergy':
          current = this.data.achievedSixSynergy || this.data.achievedSixSynergyTags.length > 0 ? 1 : 0;
          break;
        case 'achieved_six_t4':
          current = this.data.achievedSixT4 ? 1 : 0;
          break;
        case 'only_melee_clear':
          current = this.data.onlyMeleeClear ? 1 : 0;
          break;
        case 'only_ranged_clear':
          current = this.data.onlyRangedClear ? 1 : 0;
          break;
        case 'six_same_weapon_clear':
          current = this.data.sixSameWeaponClear ? 1 : 0;
          break;
        case 'best_single_weapon_dmg':
          current = this.data.bestSingleWeaponDamage;
          break;
        case 'boss_nodmg_kind':
          current = def.param && this.data.noDamageBossKinds.includes(def.param) ? 1 : 0;
          break;
        case 'speed_main_boss':
          current = this.data.speedMainBoss ? 1 : 0;
          break;
        case 'speed_endless_boss':
          current = this.data.speedEndlessBoss ? 1 : 0;
          break;
        case 'low_hp_clutch':
          current = this.data.lowHpClutch ? 1 : 0;
          break;
        case 'best_resonance_plasma':
          current = this.data.bestResonancePlasma;
          break;
        case 'best_resonance_shatter':
          current = this.data.bestResonanceShatter;
          break;
        case 'best_resonance_lock':
          current = this.data.bestResonanceLock;
          break;
        case 'achieved_all_three_resonances':
          current = this.data.achievedAllThreeResonances ? 1 : 0;
          break;
        case 'achieved_max_armor_75':
          current = this.data.achievedMaxArmor75 ? 1 : 0;
          break;
        case 'achieved_crit_overflow_120':
          current = this.data.achievedCritOverflow120 ? 1 : 0;
          break;
        case 'achieved_high_speed_480':
          current = this.data.achievedHighSpeed480 ? 1 : 0;
          break;
        case 'achieved_high_hp_1000':
          current = this.data.achievedHighHp1000 ? 1 : 0;
          break;
        case 'achieved_max_dodge_60':
          current = this.data.achievedMaxDodge60 ? 1 : 0;
          break;
        case 'best_run_gold_earned':
          current = this.data.bestRunGoldEarned;
          break;
        case 'secret_three_pacts_boss':
          current = this.data.secretThreePactsBoss ? 1 : 0;
          break;
        case 'secret_no_starcore_50':
          current = this.data.secretNoStarCore50 ? 1 : 0;
          break;
        case 'secret_zero_reroll_clear':
          current = this.data.secretZeroRerollClear ? 1 : 0;
          break;
        case 'secret_all_five_relics':
          current = this.data.secretAllFiveRelics ? 1 : 0;
          break;
        case 'best_run_ult_casts':
          current = this.data.bestRunUltCasts;
          break;
        case 'secret_pylon_breaker':
          current = this.data.secretPylonBreaker ? 1 : 0;
          break;
        case 'endless_wave':
          current = this.data.bestEndlessWave;
          break;
        case 'best_overclock_ever':
          current = this.data.bestOverclockEver;
          break;
        case 'codex_weapons':
          current = this.data.codex.weapons.length;
          break;
        case 'codex_enemies':
          current = this.data.codex.enemies.length;
          break;
        case 'codex_blessings':
          current = this.data.codex.blessings.length;
          break;
        case 'unlocked_heroes':
          current = this.data.unlockedHeroIds.length;
          break;
        case 'unlocked_skins':
          current = this.data.unlockedSkinIds.length;
          break;
        case 'heirloom_weapons':
          current = heirloomCount;
          break;
        case 'maxed_talents':
          current = maxedTalentsCount;
          break;
      }
      const completed = current >= def.target;
      const claimed = this.data.claimedMilestoneIds.includes(def.id);
      return { def, current: Math.min(current, def.target), completed, claimed };
    });
  }

  public getAchievementRankInfo(): AchievementRankInfo {
    const items = this.getMilestoneStates();
    let points = 0;
    let maxPoints = 0;
    let completedCount = 0;
    const tierCounts: Record<MilestoneTier, { done: number; total: number }> = {
      bronze: { done: 0, total: 0 },
      silver: { done: 0, total: 0 },
      gold: { done: 0, total: 0 },
      legend: { done: 0, total: 0 },
      mythic: { done: 0, total: 0 },
    };
    for (const item of items) {
      const pt = MILESTONE_TIER_META[item.def.tier].points;
      maxPoints += pt;
      tierCounts[item.def.tier].total += 1;
      if (item.completed) {
        points += pt;
        completedCount += 1;
        tierCounts[item.def.tier].done += 1;
      }
    }
    const { current, next, unlockedTitles } = resolveAchievementRank(points);
    const equippedTitle =
      unlockedTitles.find((t) => t.titleId === this.data.equippedTitleId) ?? current;
    return {
      points,
      maxPoints,
      completedCount,
      totalCount: items.length,
      currentRank: current,
      nextRank: next,
      unlockedTitles,
      equippedTitle,
      tierCounts,
    };
  }

  public equipTitle(titleId: string): boolean {
    const info = this.getAchievementRankInfo();
    if (!info.unlockedTitles.some((t) => t.titleId === titleId)) return false;
    if (this.data.equippedTitleId === titleId) return true;
    this.data.equippedTitleId = titleId;
    this.save();
    return true;
  }

  /**
   * 筛选「距离下一个功勋仅一步之遥」推荐目标（优先高进度非隐藏项，链式仅取当前激活阶）
   */
  public getNextRecommendedMilestones(limit = 2, activeHeroId?: HeroId): MilestoneProgressItem[] {
    const all = this.getMilestoneStates();
    const activeChainIds = new Set<string>();
    const candidates: MilestoneProgressItem[] = [];
    for (const item of all) {
      if (item.completed || item.def.secret) continue;
      if (item.def.chainId) {
        if (activeChainIds.has(item.def.chainId)) continue;
        activeChainIds.add(item.def.chainId);
      }
      candidates.push(item);
    }
    const tierEase: Record<MilestoneTier, number> = {
      bronze: 0.08,
      silver: 0.06,
      gold: 0.04,
      legend: 0.02,
      mythic: 0,
    };
    const score = (item: MilestoneProgressItem): number => {
      const ratio = item.def.target > 0 ? item.current / item.def.target : 0;
      const hasProgressBoost = ratio > 0 ? 0.35 : 0;
      const heroBoost = activeHeroId && item.def.param === activeHeroId ? 0.14 : 0;
      return ratio * 2.2 + hasProgressBoost + heroBoost + tierEase[item.def.tier];
    };
    candidates.sort((a, b) => score(b) - score(a));
    return candidates.slice(0, Math.max(1, limit));
  }

  /** 将局内幂等峰值/达标标记同步进永久存档（绝不重复累加总击杀/总通关等增量计数器） */
  private applyRunAchievementPeaks(metrics: RunAchievementMetrics, combo = 0): boolean {
    let changed = false;
    const setMax = (
      key:
        | 'bestComboEver'
        | 'bestOverclockEver'
        | 'bestSingleWeaponDamage'
        | 'bestResonancePlasma'
        | 'bestResonanceShatter'
        | 'bestResonanceLock'
        | 'bestRunGoldEarned'
        | 'bestRunUltCasts'
        | 'bestEndlessWave',
      val: number,
    ): void => {
      const n = Math.max(0, Math.floor(val));
      if (n > this.data[key]) {
        this.data[key] = n;
        changed = true;
      }
    };
    const setTrue = (
      key:
        | 'achievedSixSynergy'
        | 'achievedSixT4'
        | 'achievedAllThreeResonances'
        | 'achievedMaxArmor75'
        | 'achievedCritOverflow120'
        | 'achievedHighSpeed480'
        | 'achievedHighHp1000'
        | 'achievedMaxDodge60'
        | 'speedMainBoss'
        | 'speedEndlessBoss'
        | 'lowHpClutch'
        | 'secretThreePactsBoss'
        | 'secretNoStarCore50'
        | 'secretAllFiveRelics'
        | 'secretPylonBreaker'
        | 'sixSameWeaponClear',
      cond: boolean,
    ): void => {
      if (cond && !this.data[key]) {
        this.data[key] = true;
        changed = true;
      }
    };

    setMax('bestComboEver', combo);
    setMax('bestOverclockEver', metrics.maxOverclockLevel);
    setMax('bestSingleWeaponDamage', metrics.maxSingleWeaponDamage);
    setMax('bestResonancePlasma', metrics.resonancePlasma);
    setMax('bestResonanceShatter', metrics.resonanceShatter);
    setMax('bestResonanceLock', metrics.resonanceLock);
    setMax('bestRunGoldEarned', metrics.goldEarned);
    setMax('bestRunUltCasts', metrics.ultCasts);

    if (metrics.sixSynergyTags.length > 0) {
      setTrue('achievedSixSynergy', true);
      for (const tag of metrics.sixSynergyTags) {
        if (!this.data.achievedSixSynergyTags.includes(tag)) {
          this.data.achievedSixSynergyTags.push(tag);
          changed = true;
        }
      }
    }
    if (metrics.noDamageBossKinds.length > 0) {
      for (const kind of metrics.noDamageBossKinds) {
        if (!this.data.noDamageBossKinds.includes(kind)) {
          this.data.noDamageBossKinds.push(kind);
          changed = true;
        }
      }
    }

    setTrue('achievedSixT4', metrics.sixT4Weapons);
    setTrue('achievedAllThreeResonances', metrics.allThreeResonances);
    setTrue('achievedMaxArmor75', metrics.maxArmor75);
    setTrue('achievedCritOverflow120', metrics.critOverflow120);
    setTrue('achievedHighSpeed480', metrics.highSpeed480);
    setTrue('achievedHighHp1000', metrics.highHp1000);
    setTrue('achievedMaxDodge60', metrics.maxDodge60);
    setTrue('speedMainBoss', metrics.speedMainBoss);
    setTrue('speedEndlessBoss', metrics.speedEndlessBoss);
    setTrue('lowHpClutch', metrics.lowHpClutch);
    setTrue('secretThreePactsBoss', metrics.killedBossWithThreePacts);
    setTrue('secretNoStarCore50', metrics.noStarCoreEndless50);
    setTrue('secretAllFiveRelics', metrics.allFiveRelics);
    setTrue('secretPylonBreaker', metrics.pylonBreaker);

    if (metrics.endless && metrics.waveReached > 0) {
      setMax('bestEndlessWave', metrics.waveReached);
      const prevHeroWave = this.data.heroBestEndlessWave[metrics.heroId] ?? 0;
      if (metrics.waveReached > prevHeroWave) {
        this.data.heroBestEndlessWave[metrics.heroId] = Math.floor(metrics.waveReached);
        changed = true;
      }
      if (metrics.sixSameWeapon && metrics.waveReached >= 20) {
        setTrue('sixSameWeaponClear', true);
      }
    }
    return changed;
  }

  /**
   * 局内实时同步功勋峰值并返回当前已达成列表（结合未落账的增量击杀/精英/首领，用于触发即时成就弹窗）
   */
  public syncLiveRunAchievements(
    metrics: RunAchievementMetrics,
    liveCombo = 0,
    overlay?: LiveAchievementDeltaOverlay,
  ): MilestoneProgressItem[] {
    if (this.applyRunAchievementPeaks(metrics, liveCombo)) {
      this.save();
    }
    return this.getMilestoneStates(overlay);
  }

  public claimMilestone(milestoneId: string): number {
    const item = this.getMilestoneStates().find((m) => m.def.id === milestoneId);
    if (!item || !item.completed || item.claimed) return 0;
    this.data.claimedMilestoneIds.push(milestoneId);
    this.data.stardust += item.def.rewardStardust;
    this.save();
    return item.def.rewardStardust;
  }

  // ===== V1.34 星穹危机 Lv.0-5 & 英雄印记 API =====

  public getSelectedCrisisLevel(): CrisisLevel {
    return clampCrisisLevel(Math.min(this.data.maxCrisisUnlocked, this.data.selectedCrisisLevel));
  }

  public getMaxCrisisUnlocked(): CrisisLevel {
    return clampCrisisLevel(this.data.maxCrisisUnlocked);
  }

  public setSelectedCrisisLevel(level: CrisisLevel): boolean {
    const lv = clampCrisisLevel(level);
    if (lv > this.data.maxCrisisUnlocked) return false;
    this.data.selectedCrisisLevel = lv;
    this.save();
    return true;
  }

  public getHeroMaxCrisisCleared(heroId: HeroId): number | null {
    const v = this.data.heroMaxCrisisCleared[heroId];
    return typeof v === 'number' && v >= 0 ? v : null;
  }

  // ===== V1.35 每日异变特训 API =====

  public getDailyChallengeState(): DailyChallengeSaveState {
    this.ensureToday();
    return { ...this.data.dailyChallenge };
  }

  // ===== V1.51 每日 7 日循环签到（不断签清零 · 支持每日广告双倍 / 当日补领双倍） =====

  public getDailyCheckInState(): DailyCheckInViewState {
    this.ensureToday();
    const today = this.dateProvider();
    const state = this.data.dailyCheckIn;
    const total = Math.max(0, state.totalSignedDays);
    const todaySigned = state.lastClaimDateKey === today && total > 0;
    const todayDoubled = todaySigned && state.doubledTodayDateKey === today;

    const activeDay = todaySigned ? ((total - 1) % 7) + 1 : (total % 7) + 1;
    const cycle = todaySigned ? Math.floor((total - 1) / 7) + 1 : Math.floor(total / 7) + 1;
    const todayReward = DAILY_CHECKIN_REWARDS[activeDay - 1] ?? DAILY_CHECKIN_REWARDS[0];

    const slots: DailyCheckInSlotView[] = DAILY_CHECKIN_REWARDS.map((def) => {
      let status: DailyCheckInSlotStatus;
      if (def.day < activeDay) {
        status = 'past';
      } else if (def.day === activeDay) {
        if (!todaySigned) {
          status = 'today';
        } else {
          status = todayDoubled ? 'claimed_doubled' : 'claimed_can_double';
        }
      } else {
        status = 'upcoming';
      }
      return { def, status };
    });

    return {
      dateKey: today,
      cycle,
      totalSignedDays: total,
      activeDay,
      todayReward,
      todaySigned,
      todayDoubled,
      canClaimBaseToday: !todaySigned,
      canCatchUpDoubleToday: todaySigned && !todayDoubled,
      slots,
    };
  }

  public claimDailyCheckIn(doubled = false): {
    ok: boolean;
    stardustAwarded: number;
    day: number;
    doubled: boolean;
  } {
    const view = this.getDailyCheckInState();
    if (!view.canClaimBaseToday) {
      return { ok: false, stardustAwarded: 0, day: view.activeDay, doubled: view.todayDoubled };
    }
    const award = doubled ? view.todayReward.baseStardust * 2 : view.todayReward.baseStardust;
    this.data.dailyCheckIn.totalSignedDays = view.totalSignedDays + 1;
    this.data.dailyCheckIn.lastClaimDateKey = view.dateKey;
    if (doubled) {
      this.data.dailyCheckIn.doubledTodayDateKey = view.dateKey;
    }
    this.data.stardust += award;
    this.save();
    return { ok: true, stardustAwarded: award, day: view.activeDay, doubled };
  }

  public claimDailyCheckInDoubleCatchUp(): {
    ok: boolean;
    stardustAwarded: number;
    day: number;
  } {
    const view = this.getDailyCheckInState();
    if (!view.canCatchUpDoubleToday) {
      return { ok: false, stardustAwarded: 0, day: view.activeDay };
    }
    const bonus = view.todayReward.baseStardust;
    this.data.dailyCheckIn.doubledTodayDateKey = view.dateKey;
    this.data.stardust += bonus;
    this.save();
    return { ok: true, stardustAwarded: bonus, day: view.activeDay };
  }

  // ===== V1.36 生涯战绩档案 & 新手 7 日星途目标 API =====

  public getCareerStats(): CareerStatsState {
    return {
      ...this.data.career,
      heroRuns: { ...this.data.career.heroRuns },
      recentRuns: [...this.data.career.recentRuns],
    };
  }

  public getSevenDayStates(): Array<{
    def: SevenDayGoalDef;
    unlocked: boolean;
    completed: boolean;
    claimed: boolean;
  }> {
    this.ensureToday();
    const loginCount = Math.max(1, this.data.sevenDay.loginDates.length);
    return SEVEN_DAY_GOALS.map((def) => {
      const unlocked = loginCount >= def.day;
      const completed = unlocked && def.check(this.data);
      const claimed = this.data.sevenDay.claimedDays.includes(def.day);
      return { def, unlocked, completed, claimed };
    });
  }

  public claimSevenDayGoal(day: number): number {
    const st = this.getSevenDayStates().find((g) => g.def.day === day);
    if (!st || !st.completed || st.claimed) return 0;
    this.data.sevenDay.claimedDays.push(day);
    this.data.stardust += st.def.rewardStardust;
    this.save();
    return st.def.rewardStardust;
  }

  public getUnclaimedQuestCount(): number {
    const dailyCount = this.getDailyQuestStates().filter((q) => q.completed && !q.claimed).length;
    const chestCount = this.getDailyBonusChestState().ready ? 1 : 0;
    const msCount = this.getMilestoneStates().filter((m) => m.completed && !m.claimed).length;
    const sevenCount = this.getSevenDayStates().filter((g) => g.completed && !g.claimed).length;
    return dailyCount + chestCount + msCount + sevenCount;
  }

  public getUnclaimedRewardTotal(): number {
    let total = 0;
    for (const q of this.getDailyQuestStates()) {
      if (q.completed && !q.claimed) total += q.def.rewardStardust;
    }
    const chest = this.getDailyBonusChestState();
    if (chest.ready) total += chest.reward;
    for (const m of this.getMilestoneStates()) {
      if (m.completed && !m.claimed) total += m.def.rewardStardust;
    }
    for (const g of this.getSevenDayStates()) {
      if (g.completed && !g.claimed) total += g.def.rewardStardust;
    }
    return total;
  }

  public claimAllCompletedRewards(): { totalReward: number; count: number } {
    let totalReward = 0;
    let count = 0;

    for (const q of this.getDailyQuestStates()) {
      if (q.completed && !q.claimed) {
        this.data.daily.claimedQuestIds.push(q.def.id);
        totalReward += q.def.rewardStardust;
        count += 1;
      }
    }

    const chest = this.getDailyBonusChestState();
    if (chest.ready) {
      this.data.daily.bonusChestClaimed = true;
      totalReward += chest.reward;
      count += 1;
    }

    for (const m of this.getMilestoneStates()) {
      if (m.completed && !m.claimed) {
        this.data.claimedMilestoneIds.push(m.def.id);
        totalReward += m.def.rewardStardust;
        count += 1;
      }
    }

    for (const g of this.getSevenDayStates()) {
      if (g.completed && !g.claimed) {
        this.data.sevenDay.claimedDays.push(g.def.day);
        totalReward += g.def.rewardStardust;
        count += 1;
      }
    }

    if (count > 0) {
      this.data.stardust += totalReward;
      this.save();
    }
    return { totalReward, count };
  }

  public claimDailyQuest(questId: string): number {
    const item = this.getDailyQuestStates().find((q) => q.def.id === questId);
    if (!item || !item.completed || item.claimed) return 0;
    this.data.daily.claimedQuestIds.push(questId);
    this.data.stardust += item.def.rewardStardust;
    this.save();
    return item.def.rewardStardust;
  }

  public getRemainingHeroTrials(): number {
    this.ensureToday();
    return Math.max(0, DAILY_HERO_TRIAL_LIMIT - this.data.daily.trialsUsedToday);
  }

  public consumeHeroTrial(): boolean {
    if (this.getRemainingHeroTrials() <= 0) return false;
    this.data.daily.trialsUsedToday += 1;
    this.save();
    return true;
  }

  // ===== 角色/皮肤双轨解锁 =====

  private meetsProgressRule(rule: UnlockRule): boolean {
    if (rule.free) return true;
    if (rule.killsRequired !== undefined && this.data.totalKills >= rule.killsRequired) return true;
    if (rule.waveRequired !== undefined && this.data.bestWave >= rule.waveRequired) return true;
    if (rule.clearsRequired !== undefined && this.data.totalClears >= rule.clearsRequired) return true;
    if (rule.chapterClearRequired !== undefined && this.data.clearedChapters.includes(rule.chapterClearRequired)) {
      return true;
    }
    if (rule.endlessWaveRequired !== undefined && this.data.bestEndlessWave >= rule.endlessWaveRequired) {
      return true;
    }
    return false;
  }

  public getUnlockProgress(rule: UnlockRule, unlocked: boolean, adDone: number): UnlockProgressInfo {
    const adNeeded = rule.adWatchesRequired ?? 0;
    const stardustCost = Math.max(0, Math.floor(rule.stardustCost ?? 0));
    if (unlocked || rule.free) {
      return { unlocked: true, ratio: 1, statusText: '已解锁', adDone, adNeeded, stardustCost };
    }
    if (rule.chapterClearRequired !== undefined) {
      const done = this.data.clearedChapters.includes(rule.chapterClearRequired);
      const ch = CHAPTERS[rule.chapterClearRequired];
      return {
        unlocked: false,
        ratio: done ? 1 : 0,
        statusText: `通关 ${ch.code}「${ch.name}」`,
        adDone,
        adNeeded,
        stardustCost,
      };
    }
    if (rule.endlessWaveRequired !== undefined) {
      const cur = Math.min(this.data.bestEndlessWave, rule.endlessWaveRequired);
      return {
        unlocked: false,
        ratio: cur / rule.endlessWaveRequired,
        statusText: `无尽 ${cur}/${rule.endlessWaveRequired} 层`,
        adDone,
        adNeeded,
        stardustCost,
      };
    }
    if (rule.killsRequired !== undefined) {
      const cur = Math.min(this.data.totalKills, rule.killsRequired);
      return {
        unlocked: false,
        ratio: cur / rule.killsRequired,
        statusText: `击败 ${cur}/${rule.killsRequired}`,
        adDone,
        adNeeded,
        stardustCost,
      };
    }
    if (rule.waveRequired !== undefined) {
      const cur = Math.min(this.data.bestWave, rule.waveRequired);
      return {
        unlocked: false,
        ratio: cur / rule.waveRequired,
        statusText: `波次 ${cur}/${rule.waveRequired}`,
        adDone,
        adNeeded,
        stardustCost,
      };
    }
    if (rule.clearsRequired !== undefined) {
      const cur = Math.min(this.data.totalClears, rule.clearsRequired);
      return {
        unlocked: false,
        ratio: cur / rule.clearsRequired,
        statusText: `通关 ${cur}/${rule.clearsRequired}`,
        adDone,
        adNeeded,
        stardustCost,
      };
    }
    if (stardustCost > 0) {
      return {
        unlocked: false,
        ratio: Math.min(1, this.data.stardust / stardustCost),
        statusText: `✦ ${stardustCost.toLocaleString('en-US')} 星尘`,
        adDone,
        adNeeded,
        stardustCost,
      };
    }
    return { unlocked: false, ratio: 0, statusText: rule.progressLabel, adDone, adNeeded, stardustCost };
  }

  public getHeroUnlockInfo(heroId: HeroId): UnlockProgressInfo {
    const hero = HEROES[heroId];
    return this.getUnlockProgress(
      hero.unlock,
      this.isHeroUnlocked(heroId),
      this.data.heroAdProgress[heroId] ?? 0,
    );
  }

  public getSkinUnlockInfo(skinId: string): UnlockProgressInfo {
    const skin = SKIN_BY_ID[skinId];
    return this.getUnlockProgress(
      skin.unlock,
      this.isSkinUnlocked(skinId),
      this.data.skinAdProgress[skinId] ?? 0,
    );
  }

  public recordHeroAdWatch(heroId: HeroId): { unlocked: boolean; done: number; needed: number } {
    const hero = HEROES[heroId];
    const needed = hero.unlock.adWatchesRequired ?? 1;
    if (this.isHeroUnlocked(heroId)) {
      return { unlocked: true, done: needed, needed };
    }
    const done = (this.data.heroAdProgress[heroId] ?? 0) + 1;
    this.data.heroAdProgress[heroId] = done;
    let unlocked = false;
    if (done >= needed) {
      this.data.unlockedHeroIds.push(heroId);
      this.data.selectedHeroId = heroId;
      unlocked = true;
    }
    this.save();
    return { unlocked, done: Math.min(done, needed), needed };
  }

  public canPurchaseSkinWithStardust(skinId: string): boolean {
    const skin = SKIN_BY_ID[skinId];
    if (!skin || this.isSkinUnlocked(skinId)) return false;
    const cost = Math.max(0, Math.floor(skin.unlock.stardustCost ?? 0));
    if (cost <= 0) return false;
    return this.data.stardust >= cost;
  }

  public purchaseSkinWithStardust(skinId: string): { ok: boolean; cost: number; missing: number } {
    const skin = SKIN_BY_ID[skinId];
    if (!skin || this.isSkinUnlocked(skinId)) {
      return { ok: false, cost: 0, missing: 0 };
    }
    const cost = Math.max(0, Math.floor(skin.unlock.stardustCost ?? 0));
    if (cost <= 0) {
      return { ok: false, cost: 0, missing: 0 };
    }
    if (this.data.stardust < cost) {
      return { ok: false, cost, missing: cost - this.data.stardust };
    }
    this.data.stardust -= cost;
    this.data.unlockedSkinIds.push(skinId);
    this.data.selectedSkinByHero[skin.heroId] = skinId;
    this.save();
    return { ok: true, cost, missing: 0 };
  }

  public recordSkinAdWatch(skinId: string): { unlocked: boolean; done: number; needed: number } {
    const skin = SKIN_BY_ID[skinId];
    const needed = skin.unlock.adWatchesRequired ?? 1;
    if (this.isSkinUnlocked(skinId)) {
      return { unlocked: true, done: needed, needed };
    }
    const done = (this.data.skinAdProgress[skinId] ?? 0) + 1;
    this.data.skinAdProgress[skinId] = done;
    let unlocked = false;
    if (done >= needed) {
      this.data.unlockedSkinIds.push(skinId);
      this.data.selectedSkinByHero[skin.heroId] = skinId;
      unlocked = true;
    }
    this.save();
    return { unlocked, done: Math.min(done, needed), needed };
  }

  /**
   * 对局结束（胜利/战败）结算累计进度、每日悬赏、发放星尘，并自动解锁达标的英雄与皮肤
   */
  public recordRunResult(
    killsThisRun: number,
    waveReached: number,
    cleared: boolean,
    maxCombo = 0,
    runMeta?: {
      chapterId?: ChapterId;
      endless?: boolean;
      heroId?: HeroId;
      heroName?: string;
      weaponKills?: Record<string, number>;
      weaponMaxTier?: Record<string, number>;
      /** 复活/续战无尽后的增量二次结算：不再重复增加 runsToday，并扣除此前已发放的星尘 */
      incremental?: boolean;
      stardustAlreadyAwarded?: number;
      totalRunKillsForStardust?: number;
      /** V1.30 技巧与构筑成就统计字段 */
      revivedThisRun?: boolean;
      maxSynergyLevel?: number;
      t4WeaponCount?: number;
      maxOverclockLevel?: number;
      /** V1.33「108 项星穹功勋」增量精英/首领与完整单局快照 */
      deltaElitesKilled?: number;
      deltaBossesKilled?: number;
      achMetrics?: RunAchievementMetrics;
      /** V1.34–V1.36 危机难度、每日异变特训与生涯战绩明细 */
      crisisLevel?: CrisisLevel;
      isDailyChallenge?: boolean;
      dailyScore?: number;
      totalRunDamage?: number;
      runDurationSec?: number;
      finalWeapons?: Array<{ defId: string; tier: number; overclockLevel: number }>;
    },
  ): RunUnlockResult {
    this.ensureToday();
    const kills = Math.max(0, Math.floor(killsThisRun));
    const wave = Math.max(0, Math.floor(waveReached));
    const combo = Math.max(0, Math.floor(maxCombo));
    const deltaElites = Math.max(0, Math.floor(runMeta?.deltaElitesKilled ?? 0));
    const deltaBosses = Math.max(0, Math.floor(runMeta?.deltaBossesKilled ?? 0));
    const heroId: HeroId = runMeta?.heroId ?? runMeta?.achMetrics?.heroId ?? this.data.selectedHeroId;
    const crisisLevel: CrisisLevel = runMeta?.endless || runMeta?.isDailyChallenge ? 0 : clampCrisisLevel(runMeta?.crisisLevel ?? 0);

    this.data.totalKills += kills;
    this.data.totalElitesKilled += deltaElites;
    this.data.totalBossesKilled += deltaBosses;
    this.data.bestWave = Math.max(this.data.bestWave, wave);
    this.data.bestComboEver = Math.max(this.data.bestComboEver, combo);
    if (runMeta?.maxOverclockLevel && runMeta.maxOverclockLevel > this.data.bestOverclockEver) {
      this.data.bestOverclockEver = Math.floor(runMeta.maxOverclockLevel);
    }
    if ((runMeta?.maxSynergyLevel ?? 0) >= 6) {
      this.data.achievedSixSynergy = true;
    }
    if ((runMeta?.t4WeaponCount ?? 0) >= 6) {
      this.data.achievedSixT4 = true;
    }
    if (runMeta?.achMetrics) {
      this.applyRunAchievementPeaks(runMeta.achMetrics, combo);
    }
    if (cleared) {
      this.data.totalClears += 1;
      const cid = runMeta?.chapterId ?? 'bamboo';
      if (!this.data.clearedChapters.includes(cid)) {
        this.data.clearedChapters.push(cid);
      }
      if (heroId in HEROES && !this.data.heroClearedMain.includes(heroId)) {
        this.data.heroClearedMain.push(heroId);
      }
      if (!runMeta?.endless && !runMeta?.isDailyChallenge) {
        const nextUnlock = clampCrisisLevel(crisisLevel + 1);
        if (nextUnlock > this.data.maxCrisisUnlocked) {
          this.data.maxCrisisUnlocked = nextUnlock;
        }
        if (heroId in HEROES) {
          const prevHeroCrisis = this.data.heroMaxCrisisCleared[heroId] ?? -1;
          if (crisisLevel > prevHeroCrisis) {
            this.data.heroMaxCrisisCleared[heroId] = crisisLevel;
          }
        }
      }
      if (cid === 'void' && heroId in HEROES && !this.data.heroClearedVoid.includes(heroId)) {
        this.data.heroClearedVoid.push(heroId);
      }
      if (!runMeta?.revivedThisRun) {
        if (cid === 'bamboo') this.data.noReviveBambooClear = true;
        if (cid === 'shrine' || cid === 'void') this.data.noReviveHighClear = true;
        if (cid === 'void') this.data.noReviveVoidClear = true;
      }
      if (runMeta?.achMetrics) {
        if (runMeta.achMetrics.onlyMeleeWeapons) this.data.onlyMeleeClear = true;
        if (runMeta.achMetrics.onlyRangedWeapons) this.data.onlyRangedClear = true;
        if (runMeta.achMetrics.sixSameWeapon) this.data.sixSameWeaponClear = true;
        if (runMeta.achMetrics.shopRerollsUsed === 0) this.data.secretZeroRerollClear = true;
      }
    }

    if (runMeta?.endless) {
      const displayKills = runMeta.totalRunKillsForStardust ?? kills;
      this.data.bestEndlessWave = Math.max(this.data.bestEndlessWave, wave);
      if (heroId in HEROES && wave > (this.data.heroBestEndlessWave[heroId] ?? 0)) {
        this.data.heroBestEndlessWave[heroId] = wave;
      }
      if (runMeta.achMetrics?.sixSameWeapon && wave >= 20) {
        this.data.sixSameWeaponClear = true;
      }
      this.data.endlessRecords.push({
        heroName: runMeta.heroName ?? '星刃猫侠',
        chapterName: CHAPTERS[runMeta.chapterId ?? 'bamboo'].name,
        wave,
        kills: displayKills,
        dateKey: this.data.daily.dateKey,
      });
      this.data.endlessRecords.sort((a, b) => b.wave - a.wave || b.kills - a.kills);
      this.data.endlessRecords = this.data.endlessRecords.slice(0, 6);
    }

    this.data.daily.killsToday += kills;
    this.data.daily.bestWaveToday = Math.max(this.data.daily.bestWaveToday, wave);
    this.data.daily.bestComboToday = Math.max(this.data.daily.bestComboToday, combo);
    if (!runMeta?.incremental) {
      this.data.daily.runsToday += 1;
    }

    // 战利品带出结算：本局使用的武器永久累积熟练度，达成里程碑自动升阶！
    const masteryUps: Array<{ weaponId: string; newLevel: number }> = [];
    const touchedIds = new Set<string>([
      ...Object.keys(runMeta?.weaponKills ?? {}),
      ...Object.keys(runMeta?.weaponMaxTier ?? {}),
    ]);
    for (const wid of touchedIds) {
      if (!(wid in WEAPONS)) continue;
      if (!this.data.codex.weapons.includes(wid)) {
        this.data.codex.weapons.push(wid);
      }
      const prev = this.getWeaponMastery(wid);
      const runKills = Math.max(0, Math.floor(runMeta?.weaponKills?.[wid] ?? 0));
      const runTier = Math.max(1, Math.min(4, Math.floor(runMeta?.weaponMaxTier?.[wid] ?? 1)));
      const tierBonusKills = !runMeta?.incremental ? (runTier >= 4 ? 35 : runTier >= 3 ? 15 : 0) : 0;
      const nextKills = prev.kills + runKills + tierBonusKills;
      const nextMaxTier = Math.max(prev.maxTier, runTier);
      let nextLevel = prev.level;
      while (
        nextLevel < WEAPON_MASTERY_MAX_LEVEL &&
        nextKills >= WEAPON_MASTERY_KILL_MILESTONES[nextLevel]
      ) {
        nextLevel += 1;
      }
      this.data.weaponMastery[wid] = {
        kills: nextKills,
        maxTier: nextMaxTier,
        level: nextLevel,
      };
      if (nextLevel > prev.level) {
        masteryUps.push({ weaponId: wid, newLevel: nextLevel });
      }
    }

    const baseDustTarget = calculateRunStardust(
      runMeta?.totalRunKillsForStardust ?? kills,
      wave,
      cleared,
    );
    const crisisBonusMult =
      !runMeta?.endless && !runMeta?.isDailyChallenge
        ? 1 + CRISIS_LEVELS[crisisLevel].stardustBonusPct
        : 1;
    let totalDustTarget = Math.round(baseDustTarget * crisisBonusMult);
    // V1.48 每日异变特训三档阶段进度奖励（参与 +80、破第6波中段首领 +100、通关第12波首领 +240，合计 +420 每日一次防通胀）
    let dailyBonusDust = 0;
    if (runMeta?.isDailyChallenge) {
      const dc = this.data.dailyChallenge;
      if (!runMeta.incremental) dc.attemptsToday += 1;
      const sc = Math.max(0, Math.floor(runMeta.dailyScore ?? 0));
      dc.bestWaveToday = Math.max(dc.bestWaveToday, wave);
      dc.bestScoreToday = Math.max(dc.bestScoreToday, sc);
      dc.bestScoreEver = Math.max(dc.bestScoreEver, sc);
      if (!dc.participationClaimedToday) {
        dc.participationClaimedToday = true;
        dailyBonusDust += 80;
      }
      if (!dc.midRewardClaimedToday && (wave >= 7 || cleared)) {
        dc.midRewardClaimedToday = true;
        dailyBonusDust += 100;
      }
      if (cleared) {
        if (!dc.clearedToday) dc.totalClears += 1;
        dc.clearedToday = true;
        if (!dc.clearRewardClaimedToday) {
          dc.clearRewardClaimedToday = true;
          dailyBonusDust += 240;
        }
      }
    }
    totalDustTarget += dailyBonusDust;
    const alreadyAwarded = Math.max(0, Math.floor(runMeta?.stardustAlreadyAwarded ?? 0));
    const stardustEarned = Math.max(0, totalDustTarget - alreadyAwarded);
    this.data.stardust += stardustEarned;

    // V1.36 生涯战绩统计与最近 10 局战报档案
    if (!runMeta?.incremental) {
      this.data.career.totalRuns += 1;
      if (heroId in HEROES) {
        this.data.career.heroRuns[heroId] = (this.data.career.heroRuns[heroId] ?? 0) + 1;
      }
    }
    if (cleared) {
      this.data.career.totalVictories += 1;
    }
    const runDur = Math.max(0, Math.floor(runMeta?.runDurationSec ?? 0));
    if (runDur > 0 && !runMeta?.incremental) {
      this.data.career.totalPlaySec += runDur;
    }
    const totalDmg = Math.max(0, Math.floor(runMeta?.totalRunDamage ?? 0));
    if (totalDmg > this.data.career.bestRunDamage) {
      this.data.career.bestRunDamage = totalDmg;
    }
    if (runMeta?.finalWeapons) {
      const entry: RunHistoryEntry = {
        dateKey: this.data.daily.dateKey,
        mode: runMeta.isDailyChallenge ? 'daily' : runMeta.endless ? 'endless' : 'chapter',
        chapterId: runMeta.chapterId ?? 'bamboo',
        crisisLevel,
        heroId,
        heroName: runMeta.heroName ?? HEROES[heroId]?.name ?? '星刃猫侠',
        wave,
        kills: runMeta.totalRunKillsForStardust ?? kills,
        totalDamage: totalDmg,
        cleared,
        weapons: runMeta.finalWeapons.slice(0, 6),
        durationSec: runDur,
      };
      this.data.career.recentRuns.unshift(entry);
      this.data.career.recentRuns = this.data.career.recentRuns.slice(0, 10);
    }

    const unlocks = this.syncProgressUnlocks();
    this.save();
    return { ...unlocks, stardustEarned, masteryUps };
  }

  private syncProgressUnlocks(): { newHeroes: HeroId[]; newSkins: string[] } {
    const newHeroes: HeroId[] = [];
    const newSkins: string[] = [];

    for (const hero of HERO_LIST) {
      if (!this.isHeroUnlocked(hero.id) && this.meetsProgressRule(hero.unlock)) {
        this.data.unlockedHeroIds.push(hero.id);
        newHeroes.push(hero.id);
      }
    }
    for (const skin of HERO_SKINS) {
      if (!this.isSkinUnlocked(skin.id) && this.meetsProgressRule(skin.unlock)) {
        this.data.unlockedSkinIds.push(skin.id);
        newSkins.push(skin.id);
      }
    }
    return { newHeroes, newSkins };
  }
}

export const progressStore = new ProgressStore();
