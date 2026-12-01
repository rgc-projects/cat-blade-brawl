import { HERO_LIST, HERO_SKINS, HEROES, SKIN_BY_ID } from '@core/heroes';
import { HeroId, UnlockRule } from '@core/types';

export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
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
}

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

function createInitialSnapshot(): ProgressSnapshot {
  return {
    version: 1,
    selectedHeroId: 'star_cat',
    selectedSkinByHero: {
      star_cat: HEROES.star_cat.defaultSkinId,
      flame_fox: HEROES.flame_fox.defaultSkinId,
      mecha_cat: HEROES.mecha_cat.defaultSkinId,
      shadow_king: HEROES.shadow_king.defaultSkinId,
    },
    unlockedHeroIds: ['star_cat'],
    unlockedSkinIds: HERO_SKINS.filter((s) => s.unlock.free).map((s) => s.id),
    heroAdProgress: {},
    skinAdProgress: {},
    totalKills: 0,
    bestWave: 0,
    totalClears: 0,
  };
}

/**
 * 角色/皮肤永久成长与双轨解锁存档层（自动适配 TapTap/微信小游戏 Storage 与 Web localStorage）
 */
export class ProgressStore {
  private data: ProgressSnapshot;
  private readonly backend: StorageBackend;

  constructor(backend?: StorageBackend) {
    this.backend = backend ?? createDefaultBackend();
    this.data = this.load();
    this.syncProgressUnlocks();
  }

  private load(): ProgressSnapshot {
    const base = createInitialSnapshot();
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

      return {
        version: 1,
        selectedHeroId,
        selectedSkinByHero,
        unlockedHeroIds: Array.from(unlockedHeroes),
        unlockedSkinIds: Array.from(unlockedSkins),
        heroAdProgress: { ...(parsed.heroAdProgress ?? {}) },
        skinAdProgress: { ...(parsed.skinAdProgress ?? {}) },
        totalKills: Math.max(0, Number(parsed.totalKills) || 0),
        bestWave: Math.max(0, Number(parsed.bestWave) || 0),
        totalClears: Math.max(0, Number(parsed.totalClears) || 0),
      };
    } catch {
      return base;
    }
  }

  private save(): void {
    this.backend.setItem(STORAGE_KEY, JSON.stringify(this.data));
  }

  public getSnapshot(): Readonly<ProgressSnapshot> {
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
        statusText: `斩敌 ${cur}/${rule.killsRequired}`,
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

  /**
   * 观看激励视频推进英雄解锁（次数达标后立即永久解锁并自动选中）
   */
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

  /**
   * 观看激励视频推进皮肤解锁（次数达标后立即永久解锁并自动穿戴）
   */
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
   * 对局结束（胜利/战败）结算累计进度，并自动解锁达标的英雄与皮肤
   */
  public recordRunResult(killsThisRun: number, waveReached: number, cleared: boolean): RunUnlockResult {
    this.data.totalKills += Math.max(0, Math.floor(killsThisRun));
    this.data.bestWave = Math.max(this.data.bestWave, Math.max(0, Math.floor(waveReached)));
    if (cleared) this.data.totalClears += 1;
    const res = this.syncProgressUnlocks();
    this.save();
    return res;
  }

  private syncProgressUnlocks(): RunUnlockResult {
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
