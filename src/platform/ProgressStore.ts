import { WEAPONS } from '@core/catalog';
import { CHAPTERS } from '@core/chapters';
import { HERO_LIST, HERO_SKINS, HEROES, SKIN_BY_ID } from '@core/heroes';
import {
  calculateRunStardust,
  DAILY_BONUS_CHEST_REWARD,
  DAILY_BONUS_CHEST_TARGET,
  DailyQuestDef,
  getDailyQuestsForDate,
  getTalentUpgradeCost,
  getTodayDateKey,
  MilestoneDef,
  MILESTONES,
  TalentId,
  TalentLevels,
  TALENTS,
} from '@core/meta';
import { ChapterId, HeroId, UnlockRule } from '@core/types';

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
  tutorialSeenCombat: boolean;
  tutorialSeenShop: boolean;
}

export interface UnlockProgressInfo {
  unlocked: boolean;
  ratio: number;
  statusText: string;
  adDone: number;
  adNeeded: number;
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

export const DAILY_HERO_TRIAL_LIMIT = 2;
const STORAGE_KEY = 'cat_blade_brawl_progress_v1';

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
    version: 4,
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
    tutorialSeenCombat: false,
    tutorialSeenShop: false,
  };
}

/**
 * 角色/皮肤/星魂天赋/每日悬赏永久存档层（自动适配 TapTap/微信小游戏 Storage 与 Web localStorage）
 */
export class ProgressStore {
  private data: ProgressSnapshot;
  private readonly backend: StorageBackend;
  private readonly dateProvider: () => string;

  constructor(backend?: StorageBackend, dateProvider: () => string = getTodayDateKey) {
    this.backend = backend ?? createDefaultBackend();
    this.dateProvider = dateProvider;
    this.data = this.load();
    this.ensureToday();
    this.syncProgressUnlocks();
  }

  private ensureToday(): void {
    const today = this.dateProvider();
    if (!this.data.daily || this.data.daily.dateKey !== today) {
      this.data.daily = createFreshDaily(today);
      this.save();
    }
  }

  private load(): ProgressSnapshot {
    const today = this.dateProvider();
    const base = createInitialSnapshot(today);
    const raw = this.backend.getItem(STORAGE_KEY);
    if (!raw) return base;
    try {
      const parsed = JSON.parse(raw) as Partial<ProgressSnapshot>;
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

      return {
        version: 5,
        selectedHeroId,
        selectedSkinByHero,
        unlockedHeroIds: Array.from(unlockedHeroes),
        unlockedSkinIds: Array.from(unlockedSkins),
        heroAdProgress: { ...(parsed.heroAdProgress ?? {}) },
        skinAdProgress,
        totalKills: Math.max(0, Number(parsed.totalKills) || 0),
        bestWave: Math.max(0, Number(parsed.bestWave) || 0),
        totalClears: Math.max(0, Number(parsed.totalClears) || 0),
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
        tutorialSeenCombat: Boolean(parsed.tutorialSeenCombat),
        tutorialSeenShop: Boolean(parsed.tutorialSeenShop),
      };
    } catch {
      return base;
    }
  }

  private save(): void {
    this.backend.setItem(STORAGE_KEY, JSON.stringify(this.data));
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
    this.save();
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

  public getMilestoneStates(): MilestoneProgressItem[] {
    const heirloomCount = Object.values(this.data.weaponMastery).filter(
      (m) => m.level >= WEAPON_MASTERY_MAX_LEVEL,
    ).length;
    return MILESTONES.map((def) => {
      let current = 0;
      switch (def.metric) {
        case 'total_kills':
          current = this.data.totalKills;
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
        case 'endless_wave':
          current = this.data.bestEndlessWave;
          break;
        case 'codex_weapons':
          current = this.data.codex.weapons.length;
          break;
        case 'unlocked_heroes':
          current = this.data.unlockedHeroIds.length;
          break;
        case 'heirloom_weapons':
          current = heirloomCount;
          break;
      }
      const completed = current >= def.target;
      const claimed = this.data.claimedMilestoneIds.includes(def.id);
      return { def, current: Math.min(current, def.target), completed, claimed };
    });
  }

  public claimMilestone(milestoneId: string): number {
    const item = this.getMilestoneStates().find((m) => m.def.id === milestoneId);
    if (!item || !item.completed || item.claimed) return 0;
    this.data.claimedMilestoneIds.push(milestoneId);
    this.data.stardust += item.def.rewardStardust;
    this.save();
    return item.def.rewardStardust;
  }

  public getUnclaimedQuestCount(): number {
    const dailyCount = this.getDailyQuestStates().filter((q) => q.completed && !q.claimed).length;
    const chestCount = this.getDailyBonusChestState().ready ? 1 : 0;
    const msCount = this.getMilestoneStates().filter((m) => m.completed && !m.claimed).length;
    return dailyCount + chestCount + msCount;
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
    return false;
  }

  public getUnlockProgress(rule: UnlockRule, unlocked: boolean, adDone: number): UnlockProgressInfo {
    const adNeeded = rule.adWatchesRequired ?? 0;
    if (unlocked || rule.free) {
      return { unlocked: true, ratio: 1, statusText: '已解锁', adDone, adNeeded };
    }
    if (rule.killsRequired !== undefined) {
      const cur = Math.min(this.data.totalKills, rule.killsRequired);
      return {
        unlocked: false,
        ratio: cur / rule.killsRequired,
        statusText: `击败 ${cur}/${rule.killsRequired}`,
        adDone,
        adNeeded,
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
      };
    }
    return { unlocked: false, ratio: 0, statusText: rule.progressLabel, adDone, adNeeded };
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
      heroName?: string;
      weaponKills?: Record<string, number>;
      weaponMaxTier?: Record<string, number>;
      /** 复活/续战无尽后的增量二次结算：不再重复增加 runsToday，并扣除此前已发放的星尘 */
      incremental?: boolean;
      stardustAlreadyAwarded?: number;
      totalRunKillsForStardust?: number;
    },
  ): RunUnlockResult {
    this.ensureToday();
    const kills = Math.max(0, Math.floor(killsThisRun));
    const wave = Math.max(0, Math.floor(waveReached));
    const combo = Math.max(0, Math.floor(maxCombo));

    this.data.totalKills += kills;
    this.data.bestWave = Math.max(this.data.bestWave, wave);
    if (cleared) {
      this.data.totalClears += 1;
      const cid = runMeta?.chapterId ?? 'bamboo';
      if (!this.data.clearedChapters.includes(cid)) {
        this.data.clearedChapters.push(cid);
      }
    }

    if (runMeta?.endless) {
      const displayKills = runMeta.totalRunKillsForStardust ?? kills;
      this.data.bestEndlessWave = Math.max(this.data.bestEndlessWave, wave);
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

    const totalDustTarget = calculateRunStardust(
      runMeta?.totalRunKillsForStardust ?? kills,
      wave,
      cleared,
    );
    const alreadyAwarded = Math.max(0, Math.floor(runMeta?.stardustAlreadyAwarded ?? 0));
    const stardustEarned = Math.max(0, totalDustTarget - alreadyAwarded);
    this.data.stardust += stardustEarned;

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
