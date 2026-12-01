import { CHAPTERS } from '@core/chapters';
import { HERO_LIST, HERO_SKINS, HEROES, SKIN_BY_ID } from '@core/heroes';
import {
  calculateRunStardust,
  DailyQuestDef,
  getDailyQuestsForDate,
  getTalentUpgradeCost,
  getTodayDateKey,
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
  trialsUsedToday: number;
}

export type QualityMode = 'high' | 'eco';

export interface CodexDiscoveryState {
  weapons: string[];
  enemies: string[];
  blessings: string[];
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
  codex: CodexDiscoveryState;
  bgmVolume: number;
  sfxVolume: number;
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
}

export interface DailyQuestProgressItem {
  def: DailyQuestDef;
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
    codex: {
      weapons: ['katana', 'crossbow'],
      enemies: [],
      blessings: [],
    },
    bgmVolume: 0.75,
    sfxVolume: 0.85,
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
      const unlockedSkins = new Set<string>(base.unlockedSkinIds);
      if (Array.isArray(parsed.unlockedSkinIds)) {
        for (const sid of parsed.unlockedSkinIds) {
          if (sid in SKIN_BY_ID) unlockedSkins.add(sid);
        }
      }
      const selectedHeroId: HeroId =
        parsed.selectedHeroId && parsed.selectedHeroId in HEROES && unlockedHeroes.has(parsed.selectedHeroId)
          ? parsed.selectedHeroId
          : 'star_cat';

      const selectedSkinByHero = { ...base.selectedSkinByHero };
      if (parsed.selectedSkinByHero) {
        for (const hero of HERO_LIST) {
          const sid = parsed.selectedSkinByHero[hero.id];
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
      const codex: CodexDiscoveryState = {
        weapons: Array.isArray(parsed.codex?.weapons)
          ? Array.from(new Set(['katana', 'crossbow', ...parsed.codex.weapons]))
          : ['katana', 'crossbow'],
        enemies: Array.isArray(parsed.codex?.enemies) ? Array.from(new Set(parsed.codex.enemies)) : [],
        blessings: Array.isArray(parsed.codex?.blessings) ? Array.from(new Set(parsed.codex.blessings)) : [],
      };

      return {
        version: 4,
        selectedHeroId,
        selectedSkinByHero,
        unlockedHeroIds: Array.from(unlockedHeroes),
        unlockedSkinIds: Array.from(unlockedSkins),
        heroAdProgress: { ...(parsed.heroAdProgress ?? {}) },
        skinAdProgress: { ...(parsed.skinAdProgress ?? {}) },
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
        codex,
        bgmVolume:
          typeof parsed.bgmVolume === 'number' ? Math.max(0, Math.min(1, parsed.bgmVolume)) : 0.75,
        sfxVolume:
          typeof parsed.sfxVolume === 'number' ? Math.max(0, Math.min(1, parsed.sfxVolume)) : 0.85,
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

  public getUnclaimedQuestCount(): number {
    return this.getDailyQuestStates().filter((q) => q.completed && !q.claimed).length;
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
    runMeta?: { chapterId?: ChapterId; endless?: boolean; heroName?: string },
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
      this.data.bestEndlessWave = Math.max(this.data.bestEndlessWave, wave);
      this.data.endlessRecords.push({
        heroName: runMeta.heroName ?? '星刃猫侠',
        chapterName: CHAPTERS[runMeta.chapterId ?? 'bamboo'].name,
        wave,
        kills,
        dateKey: this.data.daily.dateKey,
      });
      this.data.endlessRecords.sort((a, b) => b.wave - a.wave || b.kills - a.kills);
      this.data.endlessRecords = this.data.endlessRecords.slice(0, 6);
    }

    this.data.daily.killsToday += kills;
    this.data.daily.bestWaveToday = Math.max(this.data.daily.bestWaveToday, wave);
    this.data.daily.bestComboToday = Math.max(this.data.daily.bestComboToday, combo);
    this.data.daily.runsToday += 1;

    const stardustEarned = calculateRunStardust(kills, wave, cleared);
    this.data.stardust += stardustEarned;

    const unlocks = this.syncProgressUnlocks();
    this.save();
    return { ...unlocks, stardustEarned };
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
