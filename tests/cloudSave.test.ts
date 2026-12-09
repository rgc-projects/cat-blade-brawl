import { describe, expect, it, vi } from 'vitest';
import {
  CLOUD_ARCHIVE_NAME,
  CloudSaveService,
  TapCloudRuntimeLike,
} from '@platform/CloudSaveService';
import { isFreshEmptyProgress, mergeProgressSnapshots, ProgressStore } from '@platform/ProgressStore';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

interface MockCloudArchive {
  uuid: string;
  fileId: string;
  name: string;
  summary: string;
  modifiedTime: number;
  content: string;
}

class MockTapCloudHost {
  public readonly fsFiles = new Map<string, string>();
  public readonly cloudArchives = new Map<string, MockCloudArchive>();
  public createCalls = 0;
  public updateCalls = 0;
  public listCalls = 0;
  public downloadCalls = 0;
  public nextUploadError: unknown = null;
  private seq = 1;

  public createRuntime(): TapCloudRuntimeLike {
    return {
      env: { USER_DATA_PATH: 'tapfile://usr' },
      getFileSystemManager: () => ({
        writeFile: (opts: Record<string, unknown>) => {
          const path = String(opts.filePath ?? '');
          const data = String(opts.data ?? '');
          this.fsFiles.set(path, data);
          (opts.success as ((r: unknown) => void) | undefined)?.({ errMsg: 'writeFile:ok' });
        },
        readFile: (opts: Record<string, unknown>) => {
          const path = String(opts.filePath ?? '');
          const data = this.fsFiles.get(path);
          if (data === undefined) {
            (opts.fail as ((e: unknown) => void) | undefined)?.(new Error('ENOENT'));
            return;
          }
          (opts.success as ((r: unknown) => void) | undefined)?.({ data });
        },
      }),
      getCloudSaveManager: () => ({
        getArchiveList: (opts: Record<string, unknown>) => {
          this.listCalls += 1;
          const archives = Array.from(this.cloudArchives.values()).map((a) => ({
            uuid: a.uuid,
            fileId: a.fileId,
            name: a.name,
            summary: a.summary,
            modifiedTime: a.modifiedTime,
          }));
          (opts.success as ((r: unknown) => void) | undefined)?.({ archives });
        },
        createArchive: (opts: Record<string, unknown>) => {
          this.createCalls += 1;
          if (this.nextUploadError) {
            const err = this.nextUploadError;
            this.nextUploadError = null;
            (opts.fail as ((e: unknown) => void) | undefined)?.(err);
            return;
          }
          const meta = (opts.archiveMetaData ?? {}) as Record<string, unknown>;
          const filePath = String(opts.archiveFilePath ?? opts.filePath ?? '');
          const content = this.fsFiles.get(filePath) ?? '';
          const uuid = `uuid_${this.seq++}`;
          const fileId = `file_${this.seq++}`;
          this.cloudArchives.set(uuid, {
            uuid,
            fileId,
            name: String(meta.name ?? ''),
            summary: String(meta.summary ?? ''),
            modifiedTime: Date.now(),
            content,
          });
          (opts.success as ((r: unknown) => void) | undefined)?.({ uuid, fileId });
        },
        updateArchive: (opts: Record<string, unknown>) => {
          this.updateCalls += 1;
          if (this.nextUploadError) {
            const err = this.nextUploadError;
            this.nextUploadError = null;
            (opts.fail as ((e: unknown) => void) | undefined)?.(err);
            return;
          }
          const uuid = String(opts.archiveUUID ?? opts.archiveUuid ?? opts.uuid ?? opts.archiveId ?? '');
          const existing = this.cloudArchives.get(uuid);
          if (!existing) {
            (opts.fail as ((e: unknown) => void) | undefined)?.(new Error('archive not found'));
            return;
          }
          const meta = (opts.archiveMetaData ?? {}) as Record<string, unknown>;
          const filePath = String(opts.archiveFilePath ?? opts.fileDataPath ?? opts.filePath ?? '');
          const content = this.fsFiles.get(filePath) ?? '';
          const nextFileId = `file_${this.seq++}`;
          existing.fileId = nextFileId;
          existing.summary = String(meta.summary ?? existing.summary);
          existing.modifiedTime = Date.now();
          existing.content = content;
          (opts.success as ((r: unknown) => void) | undefined)?.({ uuid, fileId: nextFileId });
        },
        getArchiveData: (opts: Record<string, unknown>) => {
          this.downloadCalls += 1;
          const uuid = String(opts.archiveUUID ?? opts.archiveUuid ?? opts.uuid ?? opts.archiveId ?? '');
          const existing = this.cloudArchives.get(uuid);
          if (!existing) {
            (opts.fail as ((e: unknown) => void) | undefined)?.(new Error('not found'));
            return;
          }
          const targetPath = String(opts.targetFilePath ?? opts.filePath ?? 'tapfile://usr/dl.json');
          this.fsFiles.set(targetPath, existing.content);
          (opts.success as ((r: unknown) => void) | undefined)?.({ filePath: targetPath });
        },
      }),
    };
  }
}

describe('V1.52 TapTap Official Cloud Save & Monotonic Cross-Device Merge', () => {
  it('syncs phone veteran save to a brand-new iPad without ever overwriting cloud with empty state', async () => {
    const cloudHost = new MockTapCloudHost();
    let now = 1_700_000_000_000;

    // Device A (Phone): play, check-in, unlock skin, upload to TapTap Cloud
    const phoneStore = new ProgressStore(new MemoryStorage(), () => '2026-12-09');
    phoneStore.recordRunResult(450, 12, true, 80, { chapterId: 'bamboo', heroId: 'star_cat' });
    phoneStore.claimDailyCheckIn(true); // +240 stardust
    phoneStore.recordSkinAdWatch('star_cat_gold'); // 1 ad unlocks star_cat_gold
    expect(isFreshEmptyProgress(phoneStore.getSnapshot())).toBe(false);

    const phoneCloud = new CloudSaveService(phoneStore, {
      runtimeProvider: () => cloudHost.createRuntime(),
      nowProvider: () => now,
    });
    const phoneBoot = await phoneCloud.bootstrap();
    expect(phoneBoot.ok).toBe(true);
    expect(phoneBoot.uploaded).toBe(true);
    expect(cloudHost.createCalls).toBe(1);

    const createdArchive = Array.from(cloudHost.cloudArchives.values())[0];
    expect(createdArchive.name).toBe(CLOUD_ARCHIVE_NAME);
    expect(/^[a-z0-9_-]+$/i.test(createdArchive.name)).toBe(true);
    expect(createdArchive.summary.length).toBeGreaterThan(0);

    // Device B (Brand-new iPad): completely empty local storage
    const ipadStore = new ProgressStore(new MemoryStorage(), () => '2026-12-09');
    expect(isFreshEmptyProgress(ipadStore.getSnapshot())).toBe(true);
    const onRemoteApplied = vi.fn();

    const ipadCloud = new CloudSaveService(ipadStore, {
      runtimeProvider: () => cloudHost.createRuntime(),
      nowProvider: () => now + 5000,
      onRemoteApplied,
    });
    const ipadBoot = await ipadCloud.bootstrap();
    expect(ipadBoot).toEqual({
      ok: true,
      localChanged: true,
      uploaded: false,
      foundCloudArchive: true,
      cloudArchiveCount: 1,
    });
    expect(onRemoteApplied).toHaveBeenCalledTimes(1);
    expect(cloudHost.createCalls).toBe(1);
    expect(cloudHost.updateCalls).toBe(0);

    // iPad now has 100% of Phone's heroes, skins, chapters, check-in, and stardust
    expect(ipadStore.isHeroUnlocked('flame_fox')).toBe(true);
    expect(ipadStore.isHeroUnlocked('mecha_cat')).toBe(true);
    expect(ipadStore.isSkinUnlocked('star_cat_gold')).toBe(true);
    expect(ipadStore.getSnapshot().stardust).toBe(phoneStore.getSnapshot().stardust);
    expect(ipadStore.getDailyCheckInState().todayDoubled).toBe(true);
  });

  it('performs zero-loss monotonic merge when two devices diverge offline', async () => {
    const cloudHost = new MockTapCloudHost();
    let now = 1_700_000_000_000;

    // Device A (Phone) plays offline: unlocks flame_fox_snow, clears CH.01
    const phoneStore = new ProgressStore(new MemoryStorage(), () => '2026-12-09');
    phoneStore.recordRunResult(600, 12, true, 90, { chapterId: 'bamboo', heroId: 'star_cat' });
    phoneStore.recordSkinAdWatch('flame_fox_snow');

    // Device B (iPad) plays offline later: unlocks star_cat_gold, reaches Endless W50 (mecha_cat_obsidian), earns more stardust
    const ipadStore = new ProgressStore(new MemoryStorage(), () => '2026-12-09');
    ipadStore.recordRunResult(1400, 50, false, 150, { endless: true, heroId: 'mecha_cat' });
    ipadStore.recordSkinAdWatch('star_cat_gold');

    const { merged, localChanged, cloudNeedsUpdate } = mergeProgressSnapshots(
      phoneStore.getSnapshot(),
      ipadStore.getSnapshot(),
    );
    expect(localChanged).toBe(true);
    expect(cloudNeedsUpdate).toBe(true);
    expect(merged.unlockedSkinIds).toContain('flame_fox_snow');
    expect(merged.unlockedSkinIds).toContain('star_cat_gold');
    expect(merged.unlockedSkinIds).toContain('mecha_cat_obsidian');
    expect(merged.clearedChapters).toContain('bamboo');
    expect(merged.bestEndlessWave).toBe(50);
    expect(merged.totalKills).toBe(1400);

    // End-to-end cloud roundtrip: iPad uploads first, then Phone bootstraps -> merges BOTH and pushes merged back!
    const ipadCloud = new CloudSaveService(ipadStore, {
      runtimeProvider: () => cloudHost.createRuntime(),
      nowProvider: () => now,
    });
    await ipadCloud.bootstrap();
    expect(cloudHost.createCalls).toBe(1);

    now += 70_000;
    const phoneCloud = new CloudSaveService(phoneStore, {
      runtimeProvider: () => cloudHost.createRuntime(),
      nowProvider: () => now,
    });
    const res = await phoneCloud.bootstrap();
    expect(res).toEqual({
      ok: true,
      localChanged: true,
      uploaded: true,
      foundCloudArchive: true,
      cloudArchiveCount: 1,
    });
    expect(cloudHost.updateCalls).toBe(1);
    expect(phoneStore.isSkinUnlocked('flame_fox_snow')).toBe(true);
    expect(phoneStore.isSkinUnlocked('star_cat_gold')).toBe(true);
    expect(phoneStore.isSkinUnlocked('mecha_cat_obsidian')).toBe(true);
    expect(phoneStore.getSnapshot().clearedChapters).toContain('bamboo');
    expect(phoneStore.getSnapshot().bestEndlessWave).toBe(50);
  });

  it('respects 65s auto-upload cooldown, handles 400001 rate limit, rejects tampered checksum, and degrades cleanly on web', async () => {
    const cloudHost = new MockTapCloudHost();
    let now = 1_700_000_000_000;

    // 1. Web browser fallback (no tap runtime)
    const webStore = new ProgressStore(new MemoryStorage(), () => '2026-12-09');
    const webCloud = new CloudSaveService(webStore, { runtimeProvider: () => null });
    expect(webCloud.isSupported()).toBe(false);
    expect(webCloud.getStatusSnapshot().status).toBe('unsupported');
    expect((await webCloud.bootstrap()).ok).toBe(false);

    // 2. Checksum tamper rejection
    webStore.claimDailyCheckIn(false);
    const tampered = webStore.exportCloudPayload().replace('"stardust":120', '"stardust":999999');
    const tamperRes = webStore.importAndMergeCloudPayload(tampered);
    expect(tamperRes.ok).toBe(false);
    expect(webStore.getSnapshot().stardust).toBe(120);

    // 3. Cooldown & 400001 rate-limit resilience
    const store = new ProgressStore(new MemoryStorage(), () => '2026-12-09');
    store.claimDailyCheckIn(false);
    const service = new CloudSaveService(store, {
      runtimeProvider: () => cloudHost.createRuntime(),
      nowProvider: () => now,
      autoUploadCooldownMs: 65_000,
      manualUploadCooldownMs: 10_000,
    });
    await service.bootstrap();
    expect(cloudHost.createCalls).toBe(1);
    expect(service.getStatusSnapshot().status).toBe('synced');

    // Immediate mutation within 65s cooldown -> queued as pending, does not spam updateArchive
    now += 5_000;
    store.claimDailyCheckInDoubleCatchUp();
    service.markDirtyAndScheduleUpload();
    expect(cloudHost.updateCalls).toBe(0);
    expect(service.getStatusSnapshot().status).toBe('pending');
    expect(service.getStatusSnapshot().hasDirtyChanges).toBe(true);

    // Simulate TapTap 400001 rate-limit error on manual upload after 15s
    now += 15_000;
    cloudHost.nextUploadError = { code: 400001, errMsg: 'rate limit exceeded' };
    const rl = await service.uploadNow(true);
    expect(rl.ok).toBe(false);
    expect(rl.rateLimited).toBe(true);
    expect(service.getStatusSnapshot().status).toBe('pending');

    // After cooldown expires, manual upload succeeds cleanly
    now += 70_000;
    const retry = await service.uploadNow(true);
    expect(retry.ok).toBe(true);
    expect(service.getStatusSnapshot().status).toBe('synced');
    expect(service.getStatusSnapshot().hasDirtyChanges).toBe(false);
    service.destroy();
  });

  it('parses TapTap res.saves / snake_case fields / inline data and honestly reports empty cloud', async () => {
    const phoneStore = new ProgressStore(new MemoryStorage(), () => '2026-12-09');
    phoneStore.recordRunResult(500, 12, true, 60, { chapterId: 'bamboo', heroId: 'star_cat' });
    phoneStore.recordSkinAdWatch('star_cat_gold');
    const payload = phoneStore.exportCloudPayload();

    // 1. Empty cloud honestly reports foundCloudArchive=false (never falsely claims synced)
    const emptyRuntime: TapCloudRuntimeLike = {
      env: { USER_DATA_PATH: 'tapfile://usr' },
      getFileSystemManager: () => ({ writeFile: () => {}, readFile: () => {} }),
      getCloudSaveManager: () => ({
        getArchiveList: (opts) => (opts.success as (r: unknown) => void)({ saves: [] }),
        createArchive: () => {},
        updateArchive: () => {},
        getArchiveData: () => {},
      }),
    };
    const freshStore = new ProgressStore(new MemoryStorage(), () => '2026-12-09');
    const emptyCloud = new CloudSaveService(freshStore, { runtimeProvider: () => emptyRuntime });
    const pullEmpty = await emptyCloud.pullAndMergeNow();
    expect(pullEmpty.ok).toBe(true);
    expect(pullEmpty.foundCloudArchive).toBe(false);
    expect(pullEmpty.cloudArchiveCount).toBe(0);
    expect(emptyCloud.getStatusSnapshot().status).toBe('idle');

    // 2. Host returning { saves: [{ archive_uuid, file_id, archive_name, summary }] } + inline ArrayBuffer data
    const savesRuntime: TapCloudRuntimeLike = {
      env: { USER_DATA_PATH: 'tapfile://usr' },
      getFileSystemManager: () => ({ writeFile: () => {}, readFile: () => {} }),
      getCloudSaveManager: () => ({
        getArchiveList: (opts) =>
          (opts.success as (r: unknown) => void)({
            saves: [
              {
                archive_uuid: 'tap_uuid_99',
                file_id: 'tap_file_77',
                archive_name: CLOUD_ARCHIVE_NAME,
                summary: '英雄 3/6 · 皮肤 7/18',
                modified_time: 1700000100,
              },
            ],
          }),
        createArchive: () => {},
        updateArchive: () => {},
        getArchiveData: (opts) =>
          (opts.success as (r: unknown) => void)({
            data: new TextEncoder().encode(payload).buffer,
          }),
      }),
    };
    const ipadStore = new ProgressStore(new MemoryStorage(), () => '2026-12-09');
    const savesCloud = new CloudSaveService(ipadStore, { runtimeProvider: () => savesRuntime });
    const pullRes = await savesCloud.pullAndMergeNow();
    expect(pullRes.ok).toBe(true);
    expect(pullRes.foundCloudArchive).toBe(true);
    expect(pullRes.localChanged).toBe(true);
    expect(ipadStore.isSkinUnlocked('star_cat_gold')).toBe(true);
    expect(ipadStore.isHeroUnlocked('mecha_cat')).toBe(true);
    expect(savesCloud.getStatusSnapshot().cloudSummary).toBe('英雄 3/6 · 皮肤 7/18');
  });

  it('waits for native success callback even when bridge returns Promise<undefined>, protects legacy savedAtMs=0 veteran saves, and avoids false manual upload cooldown', async () => {
    // 1. Legacy pre-V1.52 veteran phone save (savedAtMs = 0) vs fresh iPad that just clicked Check-In (savedAtMs > 0)
    const legacyStorage = new MemoryStorage();
    legacyStorage.setItem(
      'cat_blade_brawl_progress_v1',
      JSON.stringify({
        version: 6,
        stardust: 900,
        talents: { vitality: 4, might: 4 },
        unlockedHeroIds: ['star_cat', 'flame_fox', 'mecha_cat'],
        unlockedSkinIds: ['star_cat_cyber', 'star_cat_gold'],
        clearedChapters: ['bamboo', 'shrine'],
        totalKills: 3000,
        bestWave: 15,
        totalClears: 4,
      }),
    );
    const veteranStore = new ProgressStore(legacyStorage, () => '2026-12-09');
    expect(veteranStore.getSnapshot().savedAtMs).toBe(0);

    const freshIpadStore = new ProgressStore(new MemoryStorage(), () => '2026-12-09');
    freshIpadStore.claimDailyCheckIn(false); // +120 stardust, sets savedAtMs = Date.now()
    expect(freshIpadStore.getSnapshot().savedAtMs).toBeGreaterThan(0);

    const { merged } = mergeProgressSnapshots(freshIpadStore.getSnapshot(), veteranStore.getSnapshot());
    expect(merged.stardust).toBe(900);
    expect(merged.talents.vitality).toBe(4);
    expect(merged.talents.might).toBe(4);
    expect(merged.dailyCheckIn.totalSignedDays).toBe(1);
    expect(merged.unlockedSkinIds).toContain('star_cat_gold');

    // 2. Promise<undefined> + delayed success(res) callback must NOT truncate native response
    const payload = veteranStore.exportCloudPayload();
    const promiseVoidRuntime: TapCloudRuntimeLike = {
      env: { USER_DATA_PATH: 'tapfile://usr' },
      getFileSystemManager: () => ({
        writeFile: (opts) => {
          setTimeout(() => (opts.success as (r: unknown) => void)({ errMsg: 'writeFile:ok' }), 5);
          return Promise.resolve(undefined);
        },
        readFile: (opts) => {
          setTimeout(() => (opts.success as (r: unknown) => void)({ data: payload }), 5);
          return Promise.resolve(undefined);
        },
      }),
      getCloudSaveManager: () => ({
        getArchiveList: (opts) => {
          setTimeout(
            () =>
              (opts.success as (r: unknown) => void)({
                archives: [{ uuid: 'u_async_1', fileId: 'f_1', name: CLOUD_ARCHIVE_NAME, summary: '老兵档' }],
              }),
            10,
          );
          return Promise.resolve(undefined);
        },
        createArchive: (opts) => {
          setTimeout(() => (opts.success as (r: unknown) => void)({ uuid: 'u_new_1' }), 5);
          return Promise.resolve(undefined);
        },
        updateArchive: (opts) => {
          setTimeout(() => (opts.success as (r: unknown) => void)({ uuid: 'u_async_1' }), 5);
          return Promise.resolve(undefined);
        },
        getArchiveData: (opts) => {
          setTimeout(() => (opts.success as (r: unknown) => void)({ filePath: 'tapfile://usr/dl.json' }), 5);
          return Promise.resolve(undefined);
        },
      }),
    };

    const receiverStore = new ProgressStore(new MemoryStorage(), () => '2026-12-09');
    const receiverCloud = new CloudSaveService(receiverStore, {
      runtimeProvider: () => promiseVoidRuntime,
    });
    const pullRes = await receiverCloud.pullAndMergeNow();
    expect(pullRes.ok).toBe(true);
    expect(pullRes.foundCloudArchive).toBe(true);
    expect(pullRes.localChanged).toBe(true);
    expect(receiverStore.getSnapshot().stardust).toBe(900);
    expect(receiverStore.getSnapshot().talents.vitality).toBe(4);

    // 3. Direct manual uploadNow(true) before bootstrap must NOT fail with false cooldown after bootstrap uploads
    const freshHost = new MockTapCloudHost();
    const uploaderCloud = new CloudSaveService(veteranStore, {
      runtimeProvider: () => freshHost.createRuntime(),
    });
    const manualRes = await uploaderCloud.uploadNow(true);
    expect(manualRes.ok).toBe(true);
    expect(freshHost.createCalls).toBe(1);
  });

  it('backs up and restores ALL complex progression fields (talents, achievements, quests, stardust, codex, weapon mastery, crisis, check-in, and mid-run checkpoint)', async () => {
    const cloudHost = new MockTapCloudHost();
    const phoneStore = new ProgressStore(new MemoryStorage(), () => '2026-12-09');

    // Populate complex state across every subsystem
    phoneStore.claimDailyCheckIn(true); // +240 stardust
    phoneStore.recordRunResult(600, 12, true, 120, {
      chapterId: 'bamboo',
      heroId: 'star_cat',
      crisisLevel: 1,
      weaponKills: { katana: 320, crossbow: 180 },
      weaponMaxTier: { katana: 4, crossbow: 3 },
    });
    phoneStore.recordDiscovery('weapon', 'laser_prism');
    phoneStore.recordDiscovery('enemy', 'boss_samurai');
    phoneStore.recordDiscovery('blessing', 'thunder_emperor');
    expect(phoneStore.upgradeTalent('vitality')).toBe(true);
    expect(phoneStore.upgradeTalent('might')).toBe(true);
    expect(phoneStore.upgradeTalent('vitality')).toBe(true);
    phoneStore.upgradeWeaponMastery('katana');
    phoneStore.claimAllCompletedRewards();
    phoneStore.saveRunCheckpoint(
      {
        version: 1,
        savedAt: 1_700_000_000_000,
        chapterId: 'shrine',
        endlessMode: false,
        crisisLevel: 1,
        waveIndex: 7,
        resumePhase: 'shop',
        activeHeroId: 'mecha_cat',
        activeSkinId: 'mecha_cat_default',
        gold: 188,
        playerHp: 140,
        playerShieldCharges: 1,
        totalKills: 310,
        maxCombo: 64,
        skillDamageDealt: 12000,
        revivedThisRun: false,
        endlessBossKills: 0,
        lastClearedBossName: '',
        elapsedSec: 210,
        goldBastionHpApplied: 0,
        stats: {
          maxHp: 140,
          moveSpeed: 280,
          damagePct: 0.2,
          attackSpeedPct: 0.1,
          critPct: 0.15,
          critDamage: 1.8,
          armor: 4,
          dodgePct: 0.05,
          pickupRange: 130,
          goldBonusPct: 0.1,
          lifesteal: 0,
          hpRegenPerSec: 0,
          waveBonusGold: 0,
          pierceBonus: 0,
          skillCooldownPct: 0,
        },
        ownedItems: ['whetstone'],
        ownedBlessings: ['thunder_emperor'],
        weapons: [],
        weaponKillsThisRun: { katana: 120 },
        weaponMaxTierThisRun: { katana: 3 },
        weaponMasteryLevels: { katana: 2 },
        shopOffers: [],
        shopRerollCost: 12,
        shopFreeRerollsUsed: 0,
        shopFreeRerollsTotalUsed: 0,
        shopGoldRerollsUsed: 0,
        pendingBlessingIds: [],
        blessingPicksRemaining: 0,
        blessingExtraAdsUsed: 0,
        blessingReturnPhase: 'shop',
      } as unknown as Parameters<typeof phoneStore.saveRunCheckpoint>[0],
      {
        runCounted: true,
        recordedKills: 310,
        recordedStardust: 0,
        recordedWeaponKills: {},
        doubledStardust: false,
        isTrial: false,
      },
    );

    const summary = phoneStore.buildCloudSummary().summary;
    expect(summary).toContain('天赋Lv.3');
    expect(summary).toContain('成就');
    expect(summary).toContain('图鉴');
    expect(summary).toContain('含断点');

    const phoneCloud = new CloudSaveService(phoneStore, {
      runtimeProvider: () => cloudHost.createRuntime(),
    });
    expect((await phoneCloud.bootstrap()).ok).toBe(true);

    // Brand-new iPad pulls and verifies EVERY subsystem field survived 100% intact
    const ipadStore = new ProgressStore(new MemoryStorage(), () => '2026-12-09');
    const ipadCloud = new CloudSaveService(ipadStore, {
      runtimeProvider: () => cloudHost.createRuntime(),
    });
    const pull = await ipadCloud.bootstrap();
    expect(pull.ok).toBe(true);
    expect(pull.localChanged).toBe(true);

    const sPhone = phoneStore.getSnapshot();
    const sIpad = ipadStore.getSnapshot();
    expect(sIpad.stardust).toBe(sPhone.stardust);
    expect(sIpad.talents).toEqual({ vitality: 2, might: 1 });
    expect(sIpad.claimedMilestoneIds).toEqual(sPhone.claimedMilestoneIds);
    expect(sIpad.daily.claimedQuestIds).toEqual(sPhone.daily.claimedQuestIds);
    expect(sIpad.daily.bonusChestClaimed).toBe(sPhone.daily.bonusChestClaimed);
    expect(sIpad.codex.weapons).toContain('laser_prism');
    expect(sIpad.codex.enemies).toContain('boss_samurai');
    expect(sIpad.codex.blessings).toContain('thunder_emperor');
    expect(sIpad.weaponMastery.katana.level).toBe(sPhone.weaponMastery.katana.level);
    expect(sIpad.maxCrisisUnlocked).toBe(sPhone.maxCrisisUnlocked);
    expect(ipadStore.getDailyCheckInState().todayDoubled).toBe(true);
    const restoredCp = ipadStore.loadRunCheckpoint();
    expect(restoredCp?.checkpoint.chapterId).toBe('shrine');
    expect(restoredCp?.checkpoint.waveIndex).toBe(7);
    expect(restoredCp?.checkpoint.gold).toBe(188);
  });
});
