import { describe, expect, it } from 'vitest';
import { ELITE_AFFIX_LIST, ENEMIES, ITEMS, LAB_BOSS_KINDS, LAB_ELITE_AFFIX_LIST, SYNERGY_LIST, WEAPON_LIST } from '@core/catalog';
import {
  BLESSINGS,
  CHAPTER_LIST,
  CHAPTERS,
  CRISIS_LEVELS,
  DUO_BOSS_PAIRS,
  ENDLESS_APEX_BLESSINGS,
  getEndlessScaling,
  getWaveEliteCount,
  getWavePreviewInfo,
  getWaveSpecForRun,
} from '@core/chapters';
import {
  calculateDailyChallengeScore,
  DAILY_BOSS_POOL,
  getDailyChallengeGrade,
  getDailyChallengeSpec,
} from '@core/dailyChallenge';
import { ARENA_H, ARENA_W, clipRayToArena, GameEngine, MAX_SHADOW_SINGULARITIES } from '@core/GameEngine';
import { HERO_LIST, HERO_SKINS } from '@core/heroes';
import { PhysicsChain, solveTwoBoneIK } from '@core/ik';
import { ACHIEVEMENT_RANKS, getTalentUpgradeCost, MILESTONE_CATEGORY_ORDER, MILESTONES } from '@core/meta';
import { AdManager, TAPTAP_AD_SPACE_PORTRAIT } from '@platform/AdManager';
import { ProgressStore, StorageBackend } from '@platform/ProgressStore';
import {
  AGE_RATING_CONTENT,
  AGE_RATING_TITLE,
  HEALTH_GAME_NOTICE,
  PRIVACY_POLICY_CONTENT,
  PRIVACY_POLICY_TITLE,
  TapPlatformAdapter,
} from '@platform/TapPlatform';
import {
  computeBudgetDpr,
  computeCameraBounds,
  computeLogicalViewport,
  HIGH_QUALITY_MAX_PIXELS,
  RigRenderer,
} from '@render/RigRenderer';
import { drawLiveMobRig } from '@render/mobRig';
import {
  BGM_MP3_PAD_SEC,
  BONUS_COMBAT_CATALOG,
  ENDLESS_COMBAT_RADIO_POOL,
  listAllBgmTrackSpecs,
  MUSIC_CATALOG,
  SoundEngine,
} from '@render/SoundEngine';

describe('Procedural IK & Physics Chain', () => {
  it('solves 2-bone IK preserving exact bone segment lengths', () => {
    const root = { x: 0, y: 0 };
    const target = { x: 10, y: 10 };
    const { joint, end } = solveTwoBoneIK(root, target, 9, 9, 1);

    const len1 = Math.hypot(joint.x - root.x, joint.y - root.y);
    const len2 = Math.hypot(end.x - joint.x, end.y - joint.y);
    expect(len1).toBeCloseTo(9, 2);
    expect(len2).toBeCloseTo(9, 2);
    expect(end.x).toBeCloseTo(target.x, 2);
    expect(end.y).toBeCloseTo(target.y, 2);
  });

  it('maintains constant segment length along the physics scarf chain', () => {
    const chain = new PhysicsChain(5, 8, 100, 100);
    for (let i = 0; i < 20; i++) {
      chain.update(100 + i * 4, 100, -40, 10, 0.016);
    }
    for (let i = 1; i < chain.nodes.length; i++) {
      const a = chain.nodes[i - 1];
      const b = chain.nodes[i];
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(8, 2);
    }
  });
});

describe('GameEngine Combat, Weapons & Shop Loop', () => {
  it('starts with dual weapons (katana + crossbow) and triggers melee 3-phase swing + ranged recoil', () => {
    const engine = new GameEngine(() => 0.4);
    engine.startNewRun();

    expect(engine.phase).toBe('combat');
    expect(engine.weapons).toHaveLength(2);
    expect(engine.enemies.length).toBeGreaterThanOrEqual(4);

    // 放一只近距离敌人验证近战太刀进入蓄力/挥砍并造成伤害
    const nearEnemy = engine.spawnEnemyAt('slime', engine.playerX + 65, engine.playerY);
    const hpBefore = nearEnemy.hp;

    let sawMeleeStrike = false;
    let sawRangedRecoil = false;
    for (let i = 0; i < 60; i++) {
      engine.step(0.02, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
      if (engine.weapons[0].animState === 'strike') sawMeleeStrike = true;
      if (engine.weapons[1].offsetAlongAim < -1) sawRangedRecoil = true;
    }

    expect(sawMeleeStrike).toBe(true);
    expect(sawRangedRecoil).toBe(true);
    expect(nearEnemy.hp).toBeLessThan(hpBefore);
  });

  it('auto-merges identical same-tier weapons into higher tiers', () => {
    const engine = new GameEngine(() => 0.5);
    engine.startNewRun();
    expect(engine.weapons[0].defId).toBe('katana');
    expect(engine.weapons[0].tier).toBe(1);

    const res = engine.addOrMergeWeapon('katana', 1);
    expect(res).toBe('merged');
    expect(engine.weapons[0].tier).toBe(2);
  });

  it('triggers Dash Slash active skill with afterimages, slash burst, and cooldown', () => {
    const engine = new GameEngine(() => 0.5);
    engine.startNewRun();
    const target = engine.spawnEnemyAt('slime', engine.playerX + 90, engine.playerY);
    const hpBefore = target.hp;

    const ok = engine.triggerDashSlash({
      moveX: 1,
      moveY: 0,
      aimWorldX: null,
      aimWorldY: null,
      manualAim: false,
    });
    expect(ok).toBe(true);
    expect(engine.dashCooldown).toBeGreaterThan(0);
    expect(engine.afterimages.length).toBeGreaterThanOrEqual(5);
    expect(engine.slashBursts.length).toBe(1);
    expect(target.hp).toBeLessThan(hpBefore);
    expect(engine.hitstopTimer).toBeGreaterThan(0);
  });

  it('supports TapTap AdManager mock and single revive per run', async () => {
    const ad = new AdManager();
    expect(ad.getPlatformName()).toBe('web-mock');
    expect(await ad.showRewardedVideo('revive')).toBe(true);

    const engine = new GameEngine(() => 0.5);
    engine.startNewRun();
    engine.phase = 'defeat';
    engine.playerHp = 0;

    expect(engine.reviveWithAd()).toBe(true);
    expect(engine.phase).toBe('combat');
    expect(engine.playerHp).toBe(engine.stats.maxHp);

    engine.phase = 'defeat';
    expect(engine.reviveWithAd()).toBe(false);
  });
});

describe('Multi-Hero Skills & Dual-Track Skin Unlock System', () => {
  it('provides 6 distinct heroes and 18 skins with unique starter loadouts and active skills', () => {
    expect(HERO_LIST).toHaveLength(6);
    expect(HERO_SKINS).toHaveLength(18);

    const idleInput = { moveX: 1, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };

    // 赤焰狐忍：默认初始一近一远（疾风双刃 + 星环飞刃）+ 移速/暴击加成 + 焚天炎轮（玩家仍可在局外自由改双近战）
    const fox = new GameEngine(() => 0.5);
    fox.startNewRun('flame_fox', 'flame_fox_snow');
    expect(fox.weapons).toHaveLength(2);
    expect(fox.weapons[0].defId).toBe('dagger');
    expect(fox.weapons[1].defId).toBe('chakram');

    // 霜月剑猫：默认初始一近一远（绯月镰刀 + 紫晶法杖）；自定义双近战配置仍完全生效
    const frostDefault = new GameEngine(() => 0.5);
    frostDefault.startNewRun('frost_blade');
    expect(frostDefault.weapons.map((w) => w.defId)).toEqual(['scythe', 'wand']);
    const foxCustomMelee = new GameEngine(() => 0.5);
    foxCustomMelee.startNewRun('flame_fox', undefined, {}, { customStarterWeaponIds: ['dagger', 'dagger'] });
    expect(foxCustomMelee.weapons.map((w) => w.defId)).toEqual(['dagger', 'dagger']);
    expect(fox.stats.moveSpeed).toBeGreaterThan(260);
    expect(fox.triggerActiveSkill(idleInput)).toBe(true);
    expect(fox.ultZones.some((z) => z.kind === 'flame_vortex')).toBe(true);
    expect(fox.playerSpeedBoostTimer).toBeGreaterThan(3);

    // 雷霆机甲猫：高血高甲 + 电磁震荡（清周围敌弹 + 击退受伤）
    const mecha = new GameEngine(() => 0.5);
    mecha.startNewRun('mecha_cat', 'mecha_cat_neon');
    expect(mecha.stats.maxHp).toBe(130);
    expect(mecha.stats.armor).toBe(3);
    mecha.projectiles.push({
      id: 999,
      fromEnemy: true,
      x: mecha.playerX + 80,
      y: mecha.playerY,
      prevX: mecha.playerX + 80,
      prevY: mecha.playerY,
      vx: -50,
      vy: 0,
      angle: Math.PI,
      damage: 10,
      radius: 6,
      color: '#f0abfc',
      pierceLeft: 0,
      hitIds: new Set(),
      lifeSec: 2,
      knockback: 0,
      critChance: 0,
    });
    expect(mecha.triggerActiveSkill(idleInput)).toBe(true);
    expect(mecha.projectiles.filter((p) => p.fromEnemy)).toHaveLength(0);

    // 影皇灵猫：开局双二阶神器 + 影阵双斩（起点与终点双爆斩）
    const king = new GameEngine(() => 0.5);
    king.startNewRun('shadow_king', 'shadow_king_astral');
    expect(king.weapons[0].tier).toBe(2);
    expect(king.weapons[1].tier).toBe(2);
    expect(king.triggerActiveSkill(idleInput)).toBe(true);
    expect(king.slashBursts).toHaveLength(2);
  });

  it('persists progress-based and ad-based dual-track unlocks for heroes and skins', () => {
    const map = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };

    const store = new ProgressStore(backend);
    expect(store.isHeroUnlocked('star_cat')).toBe(true);
    expect(store.isHeroUnlocked('flame_fox')).toBe(false);
    expect(store.isSkinUnlocked('star_cat_sakura')).toBe(false);

    // V1.30 阶梯式条件解锁：早期 55 击杀 / 第 4 波不会过早白送全员，确保成长成就感
    const earlyRun = store.recordRunResult(55, 4, false);
    expect(earlyRun.newHeroes).toHaveLength(0);
    expect(earlyRun.newSkins).toHaveLength(0);

    // 累计斩敌达 400 只 + 通关 CH.01「夜竹幽林」 -> 解锁赤焰狐忍、雷霆机甲猫与新人破冰皮肤绯樱夜刃；鎏金星皇走星尘/广告双轨不再过早白送
    const unlocked = store.recordRunResult(360, 12, true, 50, { chapterId: 'bamboo' });
    expect(unlocked.newHeroes).toContain('flame_fox');
    expect(unlocked.newHeroes).toContain('mecha_cat');
    expect(unlocked.newSkins).toContain('star_cat_sakura');
    expect(unlocked.newSkins).not.toContain('star_cat_gold');

    // 广告双轨解锁：影皇灵猫需 2 次激励广告，第 1 次进度 1/2，第 2 次永久解锁并自动选中
    const w1 = store.recordHeroAdWatch('shadow_king');
    expect(w1.unlocked).toBe(false);
    expect(w1.done).toBe(1);
    const w2 = store.recordHeroAdWatch('shadow_king');
    expect(w2.unlocked).toBe(true);
    expect(store.getSelectedHeroId()).toBe('shadow_king');

    // 重新加载持久化存储后状态完整保留
    const reloaded = new ProgressStore(backend);
    expect(reloaded.isHeroUnlocked('shadow_king')).toBe(true);
    expect(reloaded.isSkinUnlocked('star_cat_sakura')).toBe(true);
    expect(reloaded.getSelectedHeroId()).toBe('shadow_king');
  });
});

describe('Milestone 1: 12 Weapons, 5 Synergies, Shop Lock/Sell, Pause & DPS', () => {
  it('exposes 12 weapons, 5 synergies, and 20 items and activates 6-blade wave & chain lightning', () => {
    expect(WEAPON_LIST).toHaveLength(12);
    expect(SYNERGY_LIST).toHaveLength(5);
    expect(ITEMS).toHaveLength(40);

    const engine = new GameEngine(() => 0.1);
    engine.startNewRun('star_cat');
    engine.weapons = [];
    // 装配 6 把剑刃武器激活 6 阶剑刃质变（挥砍发射穿透星刃剑气）
    for (let i = 0; i < 6; i++) {
      engine.addOrMergeWeapon(i % 2 === 0 ? 'katana' : 'scythe', 1, false);
    }
    expect(engine.getSynergyLevel('blade')).toBe(6);

    engine.spawnEnemyAt('golem', engine.playerX + 70, engine.playerY);
    let spawnedWave = false;
    for (let i = 0; i < 40; i++) {
      engine.step(0.02, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
      if (engine.projectiles.some((p) => p.shape === 'wave')) spawnedWave = true;
    }
    expect(spawnedWave).toBe(true);
    expect(engine.getDamageBreakdown()[0].damage).toBeGreaterThan(0);

    // 磁暴电弧圈命中触发连锁闪电弧
    const coilEngine = new GameEngine(() => 0.5);
    coilEngine.startNewRun('star_cat');
    coilEngine.weapons = [];
    coilEngine.enemies = [];
    coilEngine.addOrMergeWeapon('arc_coil', 1, false);
    coilEngine.spawnEnemyAt('golem', coilEngine.playerX + 75, coilEngine.playerY);
    coilEngine.spawnEnemyAt('golem', coilEngine.playerX + 145, coilEngine.playerY + 20);
    let sawLightning = false;
    for (let i = 0; i < 50; i++) {
      coilEngine.step(0.02, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
      if (coilEngine.lightningBolts.length > 0) sawLightning = true;
    }
    expect(sawLightning).toBe(true);
  });

  it('supports shop offer locking across rerolls, weapon selling, pause freeze, and combo tracking', () => {
    const engine = new GameEngine(() => 0.45);
    engine.startNewRun('star_cat');

    // 暂停冻结时间
    const tBefore = engine.waveTimeLeft;
    expect(engine.togglePause(true)).toBe(true);
    engine.step(0.05, { moveX: 1, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(engine.waveTimeLeft).toBe(tBefore);
    expect(engine.togglePause(false)).toBe(false);

    // 进入商店验证锁定商品在刷新后保留 & 出售武器返金
    engine.waveTimeLeft = 0.01;
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(engine.phase).toBe('shop');

    const firstOffer = engine.shopOffers[0];
    expect(engine.toggleLockOffer(firstOffer.offerId)).toBe(true);
    engine.rerollShop(true);
    expect(engine.shopOffers.some((o) => o.offerId === firstOffer.offerId && o.locked)).toBe(true);

    // 出售第 2 把武器返还金币，且保留最后 1 把武器不可售出
    const goldBefore = engine.gold;
    const refund = engine.sellWeapon(engine.weapons[1].uid);
    expect(refund).toBeGreaterThan(0);
    expect(engine.gold).toBe(goldBefore + refund);
    expect(engine.weapons).toHaveLength(1);
    expect(engine.sellWeapon(engine.weapons[0].uid)).toBe(0);
  });
});

describe('Milestone 2: Star Talents, Daily Quests & Hero Trial Quota', () => {
  it('grants stardust on run end, upgrades permanent talents, and applies them to GameEngine', () => {
    const map = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };

    const store = new ProgressStore(backend, () => '2026-12-01');
    const res = store.recordRunResult(120, 6, true, 30);
    expect(res.stardustEarned).toBeGreaterThanOrEqual(80);
    expect(store.getSnapshot().stardust).toBe(res.stardustEarned);

    // 升级强韧心核 + 招财嗅觉
    expect(store.upgradeTalent('vitality')).toBe(true);
    expect(store.upgradeTalent('fortune')).toBe(true);
    expect(store.getTalentLevel('vitality')).toBe(1);
    expect(store.getTalentLevel('fortune')).toBe(1);

    // 天赋生效于新对局
    const engine = new GameEngine(() => 0.5);
    engine.startNewRun('star_cat', undefined, store.getTalentLevels());
    expect(engine.stats.maxHp).toBe(108);
    expect(engine.gold).toBe(15);

    // 广告双倍星尘加成
    const before = store.getSnapshot().stardust;
    store.grantBonusStardust(res.stardustEarned);
    expect(store.getSnapshot().stardust).toBe(before + res.stardustEarned);
  });

  it('tracks daily quests, claims rewards once, enforces 2 hero trials/day, and resets next day', () => {
    const map = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    let day = '2026-12-01';
    const store = new ProgressStore(backend, () => day);

    // 每日免费试玩额度 1 次（免广告直接试玩，次日自动重置）
    expect(store.getRemainingHeroTrials()).toBe(1);
    expect(store.consumeHeroTrial()).toBe(true);
    expect(store.consumeHeroTrial()).toBe(false);

    // 完成高斩敌/高连斩/高波次对局 -> 推进并领奖每日悬赏（V1.5 扩充为 5 项阶梯任务）
    store.recordRunResult(140, 5, false, 35);
    store.recordRunResult(140, 5, false, 35);
    const quests = store.getDailyQuestStates();
    expect(quests).toHaveLength(5);
    const ready = quests.filter((q) => q.completed && !q.claimed);
    expect(ready.length).toBeGreaterThanOrEqual(3);

    const dustBefore = store.getSnapshot().stardust;
    const reward = store.claimDailyQuest(ready[0].def.id);
    expect(reward).toBe(ready[0].def.rewardStardust);
    expect(store.getSnapshot().stardust).toBe(dustBefore + reward);
    // 不可重复领取
    expect(store.claimDailyQuest(ready[0].def.id)).toBe(0);

    // 每日全勤星辰宝箱：完成 >=3 项每日悬赏后可开启 +180 星尘且不可重复领取
    const chestBefore = store.getDailyBonusChestState();
    expect(chestBefore.ready).toBe(true);
    const chestReward = store.claimDailyBonusChest();
    expect(chestReward).toBe(180);
    expect(store.claimDailyBonusChest()).toBe(0);

    // 次日自动重置试玩次数、悬赏进度与全勤宝箱状态
    day = '2026-12-02';
    expect(store.getRemainingHeroTrials()).toBe(1);
    expect(store.getDailyQuestStates().every((q) => q.current === 0 && !q.claimed)).toBe(true);
    expect(store.getDailyBonusChestState().claimed).toBe(false);
  });
});

describe('Milestone 3: 3 Chapters, New Enemies/Bosses, Elite Blessings & Endless Mode', () => {
  it('defines 3 chapters with stepped 12/15/15 wave counts, 9 golden blessings, and dynamic endless waves', () => {
    expect(CHAPTER_LIST).toHaveLength(3);
    expect(BLESSINGS).toHaveLength(9);
    expect(CHAPTERS.bamboo.waves).toHaveLength(12);
    expect(CHAPTERS.shrine.waves).toHaveLength(15);
    expect(CHAPTERS.void.waves).toHaveLength(15);
    for (const ch of CHAPTER_LIST) {
      expect(ch.waves[ch.waves.length - 1].bossKind).toBe(ch.bossKind);
    }
    const w15 = getWaveSpecForRun('bamboo', 14, true);
    expect(w15.wave).toBe(15);
    expect(w15.bossKind).toBeTruthy();

    // 确认无尽模式击败第 10 层 Boss 后不误判通关、不清零装备：先弹「首领讨伐」金色祝福，选完无缝进黑市！
    const engine = new GameEngine(() => 0.5);
    engine.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    engine.addOrMergeWeapon('laser_prism', 3, false);
    const weaponCountBefore = engine.weapons.length;
    engine.startWave(9);
    engine.enemies = [];
    engine.waveTimeLeft = 0.01;
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(engine.phase).toBe('blessing');
    expect(engine.blessingSource).toBe('boss');
    expect(engine.endlessBossKills).toBe(1);
    expect(engine.weapons).toHaveLength(weaponCountBefore);
    engine.chooseBlessing(engine.pendingBlessings[0].id);
    expect(engine.phase).toBe('shop');
    expect(engine.weapons).toHaveLength(weaponCountBefore);
  });

  it('drops treasure chest from elite kill, triggers 3-choose-1 blessing + ad 2-pick, and splits data splitter', () => {
    const engine = new GameEngine(() => 0.3);
    engine.startNewRun('star_cat', undefined, {}, { chapterId: 'void', endless: false });
    engine.enemies = [];

    // 分裂数据体死亡时分裂出 2 只小史莱姆
    const sp = engine.spawnEnemyAt('splitter', engine.playerX + 120, engine.playerY, false);
    sp.hp = 0;
    engine.step(0.02, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(engine.enemies.filter((e) => e.kind === 'slime')).toHaveLength(2);

    // 金冠精英死亡掉落宝箱 -> 拾取后弹出三选一金色祝福 -> 广告三选二全拿
    const elite = engine.spawnEnemyAt('samurai', engine.playerX + 12, engine.playerY, true);
    elite.hp = 0;
    engine.step(0.02, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(engine.phase).toBe('blessing');
    expect(engine.pendingBlessings).toHaveLength(3);

    expect(engine.grantExtraBlessingPickWithAd()).toBe(true);
    expect(engine.blessingPicksRemaining).toBe(2);
    const firstId = engine.pendingBlessings[0].id;
    const secondId = engine.pendingBlessings[1].id;
    expect(engine.chooseBlessing(firstId)).toBe(true);
    expect(engine.phase).toBe('blessing');
    expect(engine.chooseBlessing(secondId)).toBe(true);
    expect(engine.phase).toBe('combat');
    expect(engine.ownedBlessings).toContain(firstId);
    expect(engine.ownedBlessings).toContain(secondId);
  });

  it('unlocks Chapter 2 and Endless Mode on Chapter 1 clear and records endless leaderboard', () => {
    const map = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    const store = new ProgressStore(backend, () => '2026-12-01');
    expect(store.isChapterUnlocked('bamboo')).toBe(true);
    expect(store.isChapterUnlocked('shrine')).toBe(false);
    expect(store.isEndlessUnlocked()).toBe(false);

    store.recordRunResult(180, 10, true, 40, { chapterId: 'bamboo', endless: false, heroName: '星刃猫侠' });
    expect(store.isChapterUnlocked('shrine')).toBe(true);
    expect(store.isEndlessUnlocked()).toBe(true);

    store.recordRunResult(260, 14, false, 52, { chapterId: 'bamboo', endless: true, heroName: '赤焰狐忍' });
    expect(store.getSnapshot().bestEndlessWave).toBe(14);
    expect(store.getSnapshot().endlessRecords[0].wave).toBe(14);
  });
});

describe('Milestone 4: Frost Cat, Cyber Rabbit, Ad Rate Cap, Codex & Settings', () => {
  it('triggers Frost Nova slow and Cyber Rabbit 12-shot barrage + overdrive', () => {
    const input = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };

    const frost = new GameEngine(() => 0.5);
    frost.startNewRun('frost_blade', 'frost_blade_aurora');
    const target = frost.spawnEnemyAt('golem', frost.playerX + 100, frost.playerY);
    expect(frost.triggerActiveSkill(input)).toBe(true);
    expect(target.slowTimer).toBeGreaterThan(2);

    const rabbit = new GameEngine(() => 0.5);
    rabbit.startNewRun('cyber_rabbit', 'cyber_rabbit_neon');
    expect(rabbit.triggerActiveSkill(input)).toBe(true);
    for (let i = 0; i < 8; i++) rabbit.step(0.05, input);
    expect(rabbit.projectiles.length).toBeGreaterThanOrEqual(12);
    expect(rabbit.playerOverdriveTimer).toBeGreaterThan(2.5);
  });

  it('enforces rewarded-ad shop reroll caps (1/wave, 5/run, +1 per endless boss) and persists codex, quality mode, and save reset', () => {
    const engine = new GameEngine(() => 0.4);
    engine.startNewRun('star_cat');
    engine.waveTimeLeft = 0.01;
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(engine.phase).toBe('shop');

    // 每波限 1 次广告刷新，同波第 2 次被拒
    expect(engine.getMaxAdRerollsForRun()).toBe(5);
    expect(engine.rerollShop(true)).toBe(true);
    expect(engine.canAdRerollShop()).toBe(false);
    expect(engine.rerollShop(true)).toBe(false);

    // 跨波次累计用满 5 次后，普通局全局达到上限被拒
    for (let w = 1; w <= 4; w++) {
      engine.shopFreeRerollsUsed = 0;
      expect(engine.rerollShop(true)).toBe(true);
    }
    engine.shopFreeRerollsUsed = 0;
    expect(engine.getRemainingAdRerollsForRun()).toBe(0);
    expect(engine.rerollShop(true)).toBe(false);

    // 无尽模式每击败 1 位首领自动补充 +1 次本局广告刷新上限
    engine.endlessMode = true;
    engine.endlessBossKills = 1;
    expect(engine.getMaxAdRerollsForRun()).toBe(6);
    expect(engine.getRemainingAdRerollsForRun()).toBe(1);
    expect(engine.rerollShop(true)).toBe(true);

    // 普通模式用过 1 次复活后，通关携装续战无尽重置 1 次无尽独立复活额度
    engine.endlessMode = false;
    engine.revivedThisRun = true;
    engine.phase = 'victory';
    expect(engine.continueIntoEndless()).toBe(true);
    expect(engine.revivedThisRun).toBe(false);

    const map = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    const store = new ProgressStore(backend, () => '2026-12-01');
    expect(store.recordDiscovery('weapon', 'scythe')).toBe(true);
    expect(store.recordDiscovery('enemy', 'boss_fox')).toBe(true);
    store.setQualityMode('eco');
    expect(store.getQualityMode()).toBe('eco');

    const reloaded = new ProgressStore(backend, () => '2026-12-01');
    expect(reloaded.getSnapshot().codex.weapons).toContain('scythe');
    expect(reloaded.getQualityMode()).toBe('eco');

    reloaded.resetAllProgress();
    expect(reloaded.getQualityMode()).toBe('high');
    expect(reloaded.getSnapshot().codex.enemies).toHaveLength(0);
  });
});

describe('V1.0 RC Completeness: Compliance, FTUE, Volumes & Background Safety', () => {
  it('persists independent audio volumes and FTUE flags and resets cleanly', () => {
    const map = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    const store = new ProgressStore(backend, () => '2026-12-01');
    expect(store.getBgmVolume()).toBeCloseTo(0.75, 2);
    expect(store.getSfxVolume()).toBeCloseTo(0.85, 2);
    expect(store.getSnapshot().tutorialSeenCombat).toBe(false);
    expect(store.getSnapshot().tutorialSeenShop).toBe(false);

    store.setAudioVolumes(0.35, 1.5); // sfx clamps to 1
    store.markTutorialSeen('combat');
    store.markTutorialSeen('shop');

    const reloaded = new ProgressStore(backend, () => '2026-12-01');
    expect(reloaded.getBgmVolume()).toBeCloseTo(0.35, 2);
    expect(reloaded.getSfxVolume()).toBeCloseTo(1, 2);
    expect(reloaded.getSnapshot().tutorialSeenCombat).toBe(true);
    expect(reloaded.getSnapshot().tutorialSeenShop).toBe(true);

    reloaded.resetAllProgress();
    expect(reloaded.getBgmVolume()).toBeCloseTo(0.75, 2);
    expect(reloaded.getSnapshot().tutorialSeenCombat).toBe(false);
    expect(reloaded.getSnapshot().tutorialSeenShop).toBe(false);
  });

  it('handles SoundEngine volume clamping, UI click, boss warning, and background mute safely in headless Node', () => {
    const sound = new SoundEngine();
    sound.setVolumes(-0.5, 1.8);
    expect(sound.getBgmVolume()).toBe(0);
    expect(sound.getSfxVolume()).toBe(1);
    expect(() => sound.playUiClick()).not.toThrow();
    expect(() => sound.playBossWarning()).not.toThrow();
    expect(() => sound.setBackgroundMuted(true)).not.toThrow();
    expect(() => sound.setBackgroundMuted(false)).not.toThrow();
  });

  it('exports TapTap compliance texts for CADPA 12+, Privacy Policy, and Health Notice', () => {
    expect(AGE_RATING_TITLE).toContain('12+');
    expect(AGE_RATING_CONTENT.length).toBeGreaterThanOrEqual(3);
    expect(PRIVACY_POLICY_TITLE).toContain('隐私');
    expect(PRIVACY_POLICY_CONTENT.length).toBeGreaterThanOrEqual(3);
    expect(HEALTH_GAME_NOTICE).toContain('抵制不良游戏');
  });

  it('computes distortion-free logical viewports for desktop, phone portrait, and phone landscape', () => {
    const desktop = computeLogicalViewport(1120, 720);
    expect(desktop).toEqual({ viewW: 1120, viewH: 720, orientation: 'landscape' });

    const portrait = computeLogicalViewport(390, 844);
    expect(portrait.orientation).toBe('portrait');
    expect(Math.abs(portrait.viewW / portrait.viewH - 390 / 844)).toBeLessThan(0.01);

    const landscape = computeLogicalViewport(844, 390);
    expect(landscape.orientation).toBe('landscape');
    expect(Math.abs(landscape.viewW / landscape.viewH - 844 / 390)).toBeLessThan(0.01);

    const pBounds = computeCameraBounds(portrait.viewW, portrait.viewH, 'portrait');
    expect(ARENA_W).toBe(2200);
    expect(ARENA_H).toBe(1720);
    expect(pBounds.minY).toBeLessThanOrEqual(-180);
    expect(pBounds.maxY).toBeGreaterThanOrEqual(ARENA_H - portrait.viewH + 250);
    expect(pBounds.focusOffsetY).toBeGreaterThan(0);
  });

  it('calculates safe-area and top-right capsule avoidance when mini-game runtime APIs exist', () => {
    const g = globalThis as unknown as { wx?: unknown };
    const prev = g.wx;
    g.wx = {
      getWindowInfo: () => ({
        windowWidth: 390,
        windowHeight: 844,
        statusBarHeight: 47,
        safeArea: { left: 0, right: 390, top: 47, bottom: 810, width: 390, height: 763 },
      }),
      getMenuButtonBoundingClientRect: () => ({
        left: 296,
        right: 383,
        top: 51,
        bottom: 83,
        width: 87,
        height: 32,
      }),
    };
    try {
      const adapter = new TapPlatformAdapter();
      const insets = adapter.getSafeInsets();
      expect(insets.top).toBe(47);
      expect(insets.bottom).toBe(34);
      expect(insets.capsuleRight).toBeGreaterThanOrEqual(94);
    } finally {
      g.wx = prev;
    }
  });
});


describe('V1.1 Playtest Overhaul: Swarm Rush, Signature Beams, Ult 2x Gold Magnet & Heirloom Loadout', () => {
  it('triggers Swarm Rush from Wave 3 onward at <=12s remaining and spawns a dense wave ring', () => {
    const engine = new GameEngine(() => 0.4);
    engine.startNewRun('star_cat');
    engine.startWave(2); // 第 3 波起触发怪潮来袭
    engine.enemies = [];
    engine.waveTimeLeft = 11.9;
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(engine.swarmRushTriggered).toBe(true);
    expect(engine.swarmRushBannerTimer).toBeGreaterThan(1.5);
    expect(engine.enemies.length).toBeGreaterThanOrEqual(12);
  });

  it('fires continuous sweeping neon beam for laser_prism and awards magnetized gold on Ult kill', () => {
    const engine = new GameEngine(() => 0.2);
    engine.startNewRun('star_cat', undefined, {}, {
      customStarterWeaponIds: ['laser_prism', 'wand'],
    });
    engine.enemies = [];
    const e1 = engine.spawnEnemyAt('slime', engine.playerX + 120, engine.playerY);
    const e2 = engine.spawnEnemyAt('slime', engine.playerX + 200, engine.playerY);
    e1.hp = 500;
    e2.hp = 500;
    for (const w of engine.weapons) w.cooldownTimer = 0;
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    const laserWeapon = engine.weapons.find((w) => w.defId === 'laser_prism')!;
    expect(laserWeapon.laserActiveTimer ?? 0).toBeGreaterThan(1.0);
    expect(e1.hp).toBeLessThan(500);
    expect(e2.hp).toBeLessThan(500);

    // 大招击杀掉落 2 倍金币且直接磁吸 + 释放产生光柱/冲击波 + 击杀缩减冷却
    const victim = engine.spawnEnemyAt('slime', engine.playerX + 80, engine.playerY);
    victim.hp = 10;
    const baseDrop = victim.goldDrop;
    expect(engine.triggerActiveSkill({ moveX: 1, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false })).toBe(true);
    expect(engine.ultCutInTimer).toBeGreaterThan(0.2);
    expect(engine.shockwaves.length).toBeGreaterThanOrEqual(1);
    const cdAfterUlt = engine.dashCooldown;
    engine.hitstopTimer = 0;
    engine.step(0.02, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    const ultGold = engine.pickups.find((pk) => pk.kind === 'gold');
    expect(ultGold).toBeDefined();
    expect(ultGold!.value).toBeGreaterThanOrEqual(Math.round(baseDrop * 1.15));
    expect(ultGold!.magnetized).toBe(true);
    expect(engine.dashCooldown).toBeLessThan(cdAfterUlt);
  });

  it('persists custom dual starter weapons and Lv.5 Heirloom Tier-2 start in ProgressStore', () => {
    const map = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    const store = new ProgressStore(backend, () => '2026-12-02');
    store.recordDiscovery('weapon', 'laser_prism');
    expect(store.setHeroLoadoutSlot('star_cat', 0, 'laser_prism')).toBe(true);
    expect(store.getHeroLoadout('star_cat')[0]).toBe('laser_prism');

    // 累计击杀带出熟练度直达 Lv.5 传家宝
    const res = store.recordRunResult(320, 8, false, 45, {
      weaponKills: { laser_prism: 310 },
      weaponMaxTier: { laser_prism: 3 },
    });
    expect(res.masteryUps.some((m) => m.weaponId === 'laser_prism' && m.newLevel === 5)).toBe(true);

    // 重新从存档加载验证持久化，并在开局自动装配二阶传家宝
    const reloaded = new ProgressStore(backend, () => '2026-12-02');
    expect(reloaded.getHeroLoadout('star_cat')[0]).toBe('laser_prism');
    expect(reloaded.getWeaponMastery('laser_prism').level).toBe(5);

    const engine = new GameEngine(() => 0.5);
    engine.startNewRun('star_cat', undefined, {}, {
      customStarterWeaponIds: reloaded.getHeroLoadout('star_cat'),
      weaponMastery: reloaded.getWeaponMasteryLevelMap(),
    });
    expect(engine.weapons[0].defId).toBe('laser_prism');
    expect(engine.weapons[0].tier).toBe(2);
  });
});


describe('V1.2 Depth Overhaul: Boss Phase-2, New Tactical Enemies, T3/T4 Evolutions & 3-Element Reactions', () => {
  it('scales Boss HP steeply and triggers 50% HP Phase-2 enrage with transition shield', () => {
    const engine = new GameEngine(() => 0.5);
    engine.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo' });
    engine.startWave(engine.getTotalWavesInChapter() - 1);
    const boss = engine.getActiveBoss();
    expect(boss).not.toBeNull();
    expect(boss!.maxHp).toBeGreaterThanOrEqual(15000);
    expect(boss!.bossPhase).toBe(1);

    boss!.hp = Math.floor(boss!.maxHp * 0.48);
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(boss!.bossPhase).toBe(2);
    expect(boss!.phaseTransitionTimer).toBeGreaterThan(0.8);
    expect(engine.shockwaves.length).toBeGreaterThanOrEqual(1);
  });

  it('triggers Plasma Burst (fire+thunder + chain arc), Quench Shatter (fire+ice + 3 shards), and Mag-Lock (ice+thunder stun + shatter)', () => {
    const engine = new GameEngine(() => 0.5);
    engine.startNewRun('star_cat');
    engine.enemies = [];

    // 淬裂（火 + 冰）：触发高额爆发 + 迸射 3 枚霜火碎刃
    const eQuench = engine.spawnEnemyAt('golem', engine.playerX + 90, engine.playerY);
    eQuench.hp = 1000;
    eQuench.slowTimer = 2.0; // 已附着冰
    engine.weapons = [];
    engine.addOrMergeWeapon('dagger', 1, false); // 火属性
    engine.weapons[0].cooldownTimer = 0;
    for (let i = 0; i < 6; i++) {
      engine.step(0.04, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    }
    expect(engine.floatingTexts.some((ft) => ft.text.includes('淬裂'))).toBe(true);

    // 磁锁（冰 + 雷）：触发电磁定身 + 破甲
    const eLock = engine.spawnEnemyAt('golem', engine.playerX + 120, engine.playerY);
    eLock.hp = 1000;
    eLock.slowTimer = 2.0;
    engine.weapons = [];
    engine.addOrMergeWeapon('laser_prism', 1, false); // 雷属性
    engine.weapons[0].cooldownTimer = 0;
    engine.step(0.04, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(eLock.stunTimer).toBeGreaterThan(0.5);
    expect(eLock.shatterTimer).toBeGreaterThan(2.5);
    expect(engine.floatingTexts.some((ft) => ft.text.includes('磁锁'))).toBe(true);

    // 电浆爆（火 + 雷）：触发电浆爆破 + 连锁电弧
    engine.enemies = [];
    const ePlasma = engine.spawnEnemyAt('golem', engine.playerX + 100, engine.playerY);
    const eNearby = engine.spawnEnemyAt('golem', engine.playerX + 170, engine.playerY);
    ePlasma.hp = 1000;
    eNearby.hp = 1000;
    ePlasma.burnTimer = 2.0;
    engine.weapons = [];
    engine.addOrMergeWeapon('laser_prism', 1, false); // 雷属性
    engine.weapons[0].cooldownTimer = 0;
    engine.step(0.04, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(engine.floatingTexts.some((ft) => ft.text.includes('电浆爆'))).toBe(true);
    expect(eNearby.hp).toBeLessThan(1000);
  });

  it('evolves Tier 3/4 weapons mechanically and runs assassin stealth-blink & frost_archer chill AI', () => {
    const engine = new GameEngine(() => 0.4);
    engine.startNewRun('star_cat');
    engine.enemies = [];
    engine.weapons = [];
    engine.addOrMergeWeapon('laser_prism', 4, false);
    const dummy = engine.spawnEnemyAt('golem', engine.playerX + 150, engine.playerY);
    dummy.hp = 5000;
    engine.weapons[0].cooldownTimer = 0;
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    // T4 聚能激光柱应同时开启 3 束持续扇形星穹死光
    expect(engine.weapons[0].laserActiveTimer ?? 0).toBeGreaterThan(1.0);
    expect(engine.weapons[0].laserBeamCount ?? 0).toBeGreaterThanOrEqual(3);

    // 虚空瞬影刺客进入隐身蓄力并设置闪现落点
    const ass = engine.spawnEnemyAt('assassin', engine.playerX + 180, engine.playerY);
    ass.aiTimer = 0.01;
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(ass.aiState).toBe('charge');
    expect(ass.cloakAlpha).toBeLessThan(0.5);
    expect(ass.blinkTargetX).toBeDefined();
  });
});


describe('V1.3 Economy Tightening, 3-Cap Escalating Rerolls, 6th-Slot T4 Guarantee & 3-Phase Nightmare Boss', () => {
  it('caps gold rerolls at 2/wave with escalating costs, inflates shop prices per wave, and preserves locked prices', () => {
    const engine = new GameEngine(() => 0.4);
    engine.startNewRun('star_cat');
    engine.waveTimeLeft = 0.01;
    engine.enemies = [];
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(engine.phase).toBe('shop');
    engine.gold = 999;

    const w1Price = engine.getInflatedShopPrice(20);
    const c1 = engine.shopRerollCost;
    expect(engine.rerollShop(false)).toBe(true);
    const c2 = engine.shopRerollCost;
    expect(c2).toBeGreaterThan(c1);
    expect(engine.rerollShop(false)).toBe(true);
    // 第 3 次金币刷新被拒绝（每波限 2 次）
    expect(engine.rerollShop(false)).toBe(false);
    // 看广告刷新独立于金币刷新，但遵循每波 1 次频控（防白嫖破坏经济）
    expect(engine.rerollShop(true)).toBe(true);
    expect(engine.rerollShop(true)).toBe(false);

    // 锁定商品跨波次保价，而新波次基础物价随波次通胀
    const lockedOffer = engine.shopOffers[0];
    const lockedPrice = lockedOffer.price;
    engine.toggleLockOffer(lockedOffer.offerId);
    engine.startWave(5);
    const w6Price = engine.getInflatedShopPrice(20);
    expect(w6Price).toBeGreaterThan(w1Price);
    engine.waveTimeLeft = 0.01;
    engine.enemies = [];
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(engine.shopOffers.find((o) => o.offerId === lockedOffer.offerId)?.price).toBe(lockedPrice);
  });

  it('guarantees a matching Tier-3 offer when 6 slots are full with a Tier-3 weapon in the 6th slot', () => {
    const engine = new GameEngine(() => 0.5);
    engine.startNewRun('star_cat');
    engine.weapons = [];
    for (let i = 0; i < 5; i++) engine.addOrMergeWeapon('katana', 4, false);
    engine.addOrMergeWeapon('laser_prism', 3, false); // 第 6 槽 3 阶
    engine.waveTimeLeft = 0.01;
    engine.enemies = [];
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(engine.phase).toBe('shop');

    const matchOffer = engine.shopOffers.find(
      (o) => o.kind === 'weapon' && o.defId === 'laser_prism' && o.tier === 3,
    );
    expect(matchOffer).toBeDefined();
    engine.gold = 500;
    expect(engine.buyShopOffer(matchOffer!.offerId)).toBe('merged');
    expect(engine.weapons.find((w) => w.defId === 'laser_prism')?.tier).toBe(4);
  });

  it('runs CatGod 3-phase boss fight: 70% Shield Pylons (65% DR) and 35% 4-way rotating laser grid', () => {
    const engine = new GameEngine(() => 0.5);
    engine.startNewRun('star_cat', undefined, {}, { chapterId: 'void' });
    engine.startWave(engine.getTotalWavesInChapter() - 1);
    const boss = engine.getActiveBoss();
    expect(boss?.kind).toBe('boss_catgod');

    // 70% 血触发双护盾充能塔
    boss!.hp = Math.floor(boss!.maxHp * 0.68);
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(boss!.bossPhase).toBe(2);
    expect(engine.hasActiveBossPylon()).toBe(true);
    expect(engine.enemies.filter((e) => e.bossPylon)).toHaveLength(2);

    // 35% 血触发终极矩阵狂暴 + 4 向旋转天基激光网
    boss!.phaseTransitionTimer = 0;
    boss!.hp = Math.floor(boss!.maxHp * 0.34);
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(boss!.bossPhase).toBe(3);
    expect(engine.rotatingLasers.some((l) => l.count === 4)).toBe(true);
  });

  it('plays 1.65s Boss death supernova showcase then declares Victory without waiting for wave timer', () => {
    const engine = new GameEngine(() => 0.5);
    engine.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false });
    engine.startWave(engine.getTotalWavesInChapter() - 1);
    const boss = engine.getActiveBoss();
    expect(boss).not.toBeNull();
    expect(engine.waveTimeLeft).toBeGreaterThan(30);
    boss!.hp = 0;
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    // V1.30：击杀瞬间保留 1.65s 战斗舞台供玩家完整欣赏 Boss 超新星爆裂演出，同时给予无敌保护
    expect(engine.phase).toBe('combat');
    expect(engine.bossDeathLingerTimer).toBeGreaterThan(1.2);
    expect(engine.bossDeathEffects.length).toBeGreaterThanOrEqual(1);
    expect(engine.playerInvincibleTimer).toBeGreaterThanOrEqual(1.8);
    // 推进 1.75s 演出结束，无需等待波次倒计时耗尽即进入胜利结算
    for (let i = 0; i < 35; i++) {
      engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    }
    expect(engine.phase).toBe('victory');
    expect(engine.waveTimeLeft).toBeGreaterThan(25);
  });

  it('scales talent costs exponentially for long-term progression and tracks 24 tiered milestones', () => {
    const c0 = getTalentUpgradeCost('vitality', 0);
    const c5 = getTalentUpgradeCost('vitality', 5);
    const c10 = getTalentUpgradeCost('vitality', 10);
    expect(c5).toBeGreaterThan(c0 * 4);
    expect(c10).toBeGreaterThan(c5 * 3);

    const map = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    const store = new ProgressStore(backend, () => '2026-12-02');
    expect(store.getMilestoneStates()).toHaveLength(108);

    store.recordRunResult(320, 10, true, 40, { chapterId: 'bamboo' });
    const msList = store.getMilestoneStates();
    const killsMs = msList.find((m) => m.def.id === 'ms_kills_300');
    const clearMs = msList.find((m) => m.def.id === 'ms_clear_bamboo');
    expect(killsMs?.completed).toBe(true);
    expect(clearMs?.completed).toBe(true);
    expect(store.getUnclaimedQuestCount()).toBeGreaterThanOrEqual(2);

    const beforeDust = store.getSnapshot().stardust;
    const reward = store.claimMilestone('ms_clear_bamboo');
    expect(reward).toBe(clearMs!.def.rewardStardust);
    expect(store.getSnapshot().stardust).toBe(beforeDust + reward);
    expect(store.claimMilestone('ms_clear_bamboo')).toBe(0);
  });

  it('supports V1.6 seamless Endless continuation (no gear wipe), Endless economy decay, multi-affix elites & 3-phase Boss gates', () => {
    // 1. 章节通关后携装续战无尽，100% 保留全部武器与属性
    const engine = new GameEngine(() => 0.45);
    engine.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false });
    engine.addOrMergeWeapon('scythe', 4, false);
    const savedWeapons = engine.weapons.map((w) => `${w.defId}:${w.tier}`);
    engine.startWave(engine.getTotalWavesInChapter() - 1);
    const boss = engine.getActiveBoss()!;
    expect(boss.kind).toBe('boss_samurai');
    expect(boss.maxHp).toBeGreaterThan(20000); // V1.6 重塑 Boss 血量大幅增强

    // 2. Boss 三阶段硬锁血阀（70% -> P2 鬼刃疾风双旋激光；35% -> P3 修罗血樱召唤护卫）
    boss.hp = Math.floor(boss.maxHp * 0.69);
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(boss.bossPhase).toBe(2);
    expect(engine.rotatingLasers.length).toBeGreaterThanOrEqual(1);
    boss.phaseTransitionTimer = 0;
    boss.hp = Math.floor(boss.maxHp * 0.34);
    engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(boss.bossPhase).toBe(3);
    expect(engine.enemies.some((e) => e.isSummonedMinion)).toBe(true);

    // 击杀 Boss 播放 1.65s 阵亡爆裂演出 -> 触发章节通关 -> 点击携装续战无尽 -> 保留装备进入首领祝福强化再进黑市
    boss.hp = 0;
    for (let i = 0; i < 36; i++) {
      engine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    }
    expect(engine.phase).toBe('victory');
    expect(engine.continueIntoEndless()).toBe(true);
    expect(engine.endlessMode).toBe(true);
    expect(engine.phase).toBe('blessing');
    expect(engine.weapons.map((w) => `${w.defId}:${w.tier}`)).toEqual(savedWeapons);
    engine.chooseBlessing(engine.pendingBlessings[0].id);
    expect(engine.phase).toBe('shop');

    // 3. 无尽模式经济压缩：掉率低于普通模式 42%、金币倍率低于 1、商店物价通胀更陡
    expect(engine.getEndlessGoldDropChance()).toBeLessThan(0.32);
    expect(engine.getEndlessGoldValueMult()).toBeLessThan(0.85);
    const endlessPrice = engine.getInflatedShopPrice(20);
    const normalEngine = new GameEngine(() => 0.45);
    normalEngine.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false });
    normalEngine.waveIndex = engine.waveIndex;
    expect(endlessPrice).toBeGreaterThan(normalEngine.getInflatedShopPrice(20));

    // 4. 多词缀高强精英怪（14× 血量 + 词缀主动技）
    normalEngine.startWave(4);
    const baseMob = normalEngine.spawnEnemyAt('samurai', normalEngine.playerX + 180, normalEngine.playerY, false);
    const eliteMob = normalEngine.spawnEnemyAt('samurai', normalEngine.playerX + 200, normalEngine.playerY, true);
    expect(eliteMob.eliteAffix).toBeTruthy();
    expect(eliteMob.maxHp).toBeGreaterThanOrEqual(baseMob.maxHp * 9);
    eliteMob.eliteAffix = 'vanguard';
    eliteMob.eliteSkillTimer = 0.01;
    normalEngine.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(eliteMob.shieldTimer).toBeGreaterThan(2);
  });

  it('implements V1.7 distinct 6-hero sustained ultimates & balanced longer cooldowns (longest CD for mecha_cat sky thunder storm)', () => {
    const idleInput = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };

    // 1. 初始免费角色星刃猫侠：瞬步斩机制保留，CD 加长至 7.5s
    const starEngine = new GameEngine(() => 0.4);
    starEngine.startNewRun('star_cat');
    expect(starEngine.getEffectiveSkillCooldown()).toBeCloseTo(7.5, 1);
    const startX = starEngine.playerX;
    expect(starEngine.triggerActiveSkill({ ...idleInput, moveX: 1 })).toBe(true);
    expect(starEngine.playerX).toBeGreaterThan(startX + 120);
    expect(starEngine.dashCooldown).toBeCloseTo(7.5, 1);

    // 2. 雷霆机甲猫：CD 全员最长（结束后 9.5s，含 5.2s 持续总周期 14.7s），召唤持续 5.2s 天雷劫域不断从天劈雷！
    const mechaEngine = new GameEngine(() => 0.4);
    mechaEngine.startNewRun('mecha_cat');
    expect(mechaEngine.getEffectiveSkillCooldown()).toBeCloseTo(9.5, 1);
    expect(mechaEngine.getEffectiveSkillCooldown()).toBeGreaterThan(starEngine.getEffectiveSkillCooldown());
    const target = mechaEngine.spawnEnemyAt('golem', mechaEngine.playerX + 120, mechaEngine.playerY, false);
    const hpBefore = target.hp;
    expect(mechaEngine.triggerActiveSkill(idleInput)).toBe(true);
    expect(mechaEngine.ultZones.some((z) => z.kind === 'thunder_storm')).toBe(true);
    for (let i = 0; i < 16; i++) mechaEngine.step(0.05, idleInput); // 推进 0.8s，多次劈雷
    expect(mechaEngine.lightningBolts.length).toBeGreaterThan(0);
    expect(target.hp).toBeLessThan(hpBefore);

    // 3. 霜月剑猫：4.5s 极寒冰域，到期引爆终焉碎冰核爆
    const frostEngine = new GameEngine(() => 0.4);
    frostEngine.startNewRun('frost_blade');
    expect(frostEngine.triggerActiveSkill(idleInput)).toBe(true);
    const fZone = frostEngine.ultZones.find((z) => z.kind === 'frost_domain');
    expect(fZone).toBeDefined();
    frostEngine.hitstopTimer = 0;
    fZone!.life = 0.02;
    const frostTarget = frostEngine.spawnEnemyAt('golem', fZone!.x + 60, fZone!.y, false);
    const frostHpBefore = frostTarget.hp;
    frostEngine.step(0.05, idleInput);
    expect(frostEngine.ultZones).toHaveLength(0);
    expect(frostTarget.hp).toBeLessThan(frostHpBefore);
    expect(frostTarget.stunTimer).toBeGreaterThanOrEqual(0.9);

    // 4. 赤焰狐忍 / 星穹双枪兔 / 影皇灵猫均生成各自独特持续领域
    for (const [hid, expectedKind] of [
      ['flame_fox', 'flame_vortex'],
      ['cyber_rabbit', 'bullet_storm'],
      ['shadow_king', 'shadow_singularity'],
    ] as const) {
      const eng = new GameEngine(() => 0.4);
      eng.startNewRun(hid);
      expect(eng.getEffectiveSkillCooldown()).toBeGreaterThanOrEqual(6.0);
      expect(eng.triggerActiveSkill(idleInput)).toBe(true);
      expect(eng.ultZones.some((z) => z.kind === expectedKind)).toBe(true);
    }
  });

  it('fixes V1.8 audit P0/P1 issues: shadow_king Tier-2 with custom loadout, incremental run recording, revive pylon safety, auto-chest & boss enrage', () => {
    const idleInput = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };

    // P0 #1: 影皇灵猫在传入 customStarterWeaponIds（大厅配装）时仍正确保留开局双二阶！
    const sk = new GameEngine(() => 0.5);
    sk.startNewRun('shadow_king', undefined, {}, { customStarterWeaponIds: ['scythe', 'smg'], weaponMastery: {} });
    expect(sk.weapons).toHaveLength(2);
    expect(sk.weapons[0].tier).toBe(2);
    expect(sk.weapons[1].tier).toBe(2);

    // P0 #2: 复活 / 续战无尽增量结算绝不重复增加 runsToday 与重复发星尘
    const map = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    const store = new ProgressStore(backend, () => '2026-12-02');
    const first = store.recordRunResult(100, 10, true, 30, { chapterId: 'bamboo', weaponKills: { katana: 60 } });
    const second = store.recordRunResult(40, 14, false, 40, {
      chapterId: 'bamboo',
      endless: true,
      weaponKills: { katana: 25 },
      incremental: true,
      stardustAlreadyAwarded: first.stardustEarned,
      totalRunKillsForStardust: 140,
    });
    expect(store.getSnapshot().totalKills).toBe(140);
    expect(store.getSnapshot().daily.runsToday).toBe(1);
    expect(store.getWeaponMastery('katana').kills).toBe(85);
    expect(second.stardustEarned).toBeLessThan(first.stardustEarned);

    // P1 #2: 复活清红圈与旋转激光，但不误删 Boss 护盾充能塔
    const bossEng = new GameEngine(() => 0.5);
    bossEng.startNewRun('star_cat', undefined, {}, { chapterId: 'void', endless: false });
    bossEng.startWave(bossEng.getTotalWavesInChapter() - 1);
    const catgod = bossEng.getActiveBoss()!;
    catgod.hp = Math.floor(catgod.maxHp * 0.68);
    bossEng.step(0.05, idleInput);
    const pylon = bossEng.enemies.find((e) => e.bossPylon)!;
    pylon.x = bossEng.playerX + 80;
    pylon.y = bossEng.playerY;
    bossEng.hazards.push({ id: 999, x: bossEng.playerX, y: bossEng.playerY, radius: 60, delaySec: 0.5, maxDelaySec: 0.5, damage: 20, color: '#f43f5e', detonated: false });
    bossEng.phase = 'defeat';
    bossEng.playerHp = 0;
    expect(bossEng.reviveWithAd()).toBe(true);
    expect(bossEng.hasActiveBossPylon()).toBe(true);
    expect(bossEng.hazards).toHaveLength(0);
    expect(bossEng.rotatingLasers).toHaveLength(0);

    // P1 #3: 精英最后 1 秒掉落未拾取的星辰宝箱过波自动开启三选一祝福后再进黑市
    const chestEng = new GameEngine(() => 0.5);
    chestEng.startNewRun('star_cat');
    chestEng.pickups.push({ id: 777, kind: 'chest', x: 100, y: 100, value: 1, magnetized: false, lifeSec: 30 });
    chestEng.waveTimeLeft = 0.01;
    chestEng.step(0.05, idleInput);
    expect(chestEng.phase).toBe('blessing');
    expect(chestEng.blessingReturnPhase).toBe('shop');
    chestEng.chooseBlessing(chestEng.pendingBlessings[0].id);
    expect(chestEng.phase).toBe('shop');

    // P1 #4: Boss 波倒计时归零若 Boss 仍存活，触发超时死斗狂暴
    const enrageEng = new GameEngine(() => 0.5);
    enrageEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false });
    enrageEng.startWave(enrageEng.getTotalWavesInChapter() - 1);
    const samuraiBoss = enrageEng.getActiveBoss()!;
    const origDmg = samuraiBoss.damage;
    enrageEng.waveTimeLeft = 0.01;
    enrageEng.step(0.05, idleInput);
    expect(enrageEng.bossEnraged).toBe(true);
    expect(samuraiBoss.damage).toBeGreaterThan(origDmg);
    expect(enrageEng.phase).toBe('combat');
  });

  it('keeps V1.9 Tier-4 laser_prism buttery smooth: zero crit hitstop, bounded VFX pools, same-shot dedup & showDamageNumbers toggle', () => {
    const eng = new GameEngine(() => 0.12);
    eng.startNewRun('star_cat', undefined, {}, { chapterId: 'void' });
    eng.weapons = [];
    for (let i = 0; i < 6; i++) eng.addOrMergeWeapon(i < 2 ? 'laser_prism' : 'arc_coil', 4, false);
    eng.stats.burnOnCrit = true;
    eng.stats.critBonus = 0.45;
    eng.startWave(8);
    for (let i = 0; i < 60; i++) {
      const ang = -0.25 + (i % 15) * 0.035;
      const dist = 100 + Math.floor(i / 15) * 65;
      const e = eng.spawnEnemyAt('golem', eng.playerX + Math.cos(ang) * dist, eng.playerY + Math.sin(ang) * dist);
      e.burnTimer = 3;
    }
    for (const w of eng.weapons) w.cooldownTimer = 0;
    const input = { moveX: 0, moveY: 0, aimWorldX: eng.playerX + 300, aimWorldY: eng.playerY, manualAim: true };
    let hitstopFrames = 0;
    for (let f = 0; f < 30; f++) {
      if (eng.hitstopTimer > 0) hitstopFrames++;
      eng.step(1 / 60, input);
      expect(eng.floatingTexts.length).toBeLessThanOrEqual(48);
      expect(eng.lightningBolts.length).toBeLessThanOrEqual(22);
      expect(eng.shockwaves.length).toBeLessThanOrEqual(14);
      expect(eng.beams.length).toBeLessThanOrEqual(16);
      expect(eng.particles.length).toBeLessThanOrEqual(220);
    }
    expect(hitstopFrames).toBe(0);

    // 关闭伤害数字飘字后，纯数字飘字不再产生，但状态文本依然保留
    eng.floatingTexts = [];
    eng.showDamageNumbers = false;
    const dummy = eng.spawnEnemyAt('golem', eng.playerX + 120, eng.playerY, false);
    for (const w of eng.weapons) {
      w.cooldownTimer = 0;
      w.laserTickTimer = 0;
    }
    eng.step(1 / 60, input);
    expect(dummy.hp).toBeLessThan(dummy.maxHp);
    expect(eng.floatingTexts.every((ft) => !ft.isNumericDamage)).toBe(true);
  });

  it('enforces V1.10 gold proximity-merge + 45-cap (zero gold lost), heal cap, split projectile caps (protecting Boss core), and full VFX caps', () => {
    const eng = new GameEngine(() => 0.15);
    eng.startNewRun('cyber_rabbit', undefined, {}, { chapterId: 'void' });
    eng.startWave(8);
    eng.pickups = [];

    // 1. 金币近邻合并（56px 内自动合并成一颗）
    eng.pushGoldPickup(400, 400, 5, false);
    eng.pushGoldPickup(420, 410, 8, false);
    eng.pushGoldPickup(415, 395, 12, false);
    expect(eng.pickups.filter((p) => p.kind === 'gold')).toHaveLength(1);
    expect(eng.pickups[0].value).toBe(25);

    // 2. 金币地面硬上限 45 颗 + 溢出价值 100% 吸收无损
    eng.pickups = [];
    let expectedTotal = 0;
    for (let i = 0; i < 120; i++) {
      const gx = 80 + (i % 15) * 90;
      const gy = 80 + Math.floor(i / 15) * 110;
      const val = 4 + (i % 5);
      expectedTotal += val;
      eng.pushGoldPickup(gx, gy, val, false);
    }
    const goldItems = eng.pickups.filter((p) => p.kind === 'gold');
    expect(goldItems.length).toBeLessThanOrEqual(45);
    const actualTotal = goldItems.reduce((sum, pk) => sum + pk.value, 0);
    expect(actualTotal).toBe(expectedTotal);
    expect(goldItems.some((pk) => pk.value >= 12)).toBe(true);

    // 3. 血包上限 12 颗
    for (let i = 0; i < 24; i++) eng.pushHealPickup(100 + i * 20, 200, 14);
    expect(eng.pickups.filter((p) => p.kind === 'heal').length).toBeLessThanOrEqual(12);

    // 4. 玩家子弹与敌方弹幕分池设限，且绝不挤掉 Boss 核心弹幕
    eng.projectiles = [];
    eng.pushProjectile({
      id: 90001,
      fromEnemy: true,
      isBossCore: true,
      x: 500,
      y: 500,
      prevX: 500,
      prevY: 500,
      vx: 100,
      vy: 0,
      angle: 0,
      damage: 25,
      radius: 8,
      color: '#f43f5e',
      pierceLeft: 1,
      hitIds: new Set(),
      lifeSec: 3,
      knockback: 0,
      critChance: 0,
    });
    for (let i = 0; i < 200; i++) {
      eng.pushProjectile({
        id: 10000 + i,
        fromEnemy: false,
        x: 300,
        y: 300,
        prevX: 300,
        prevY: 300,
        vx: 400,
        vy: 0,
        angle: 0,
        damage: 10,
        radius: 5,
        color: '#38bdf8',
        pierceLeft: 1,
        hitIds: new Set(),
        lifeSec: 1,
        knockback: 40,
        critChance: 0.1,
      });
    }
    for (let i = 0; i < 120; i++) {
      eng.pushProjectile({
        id: 20000 + i,
        fromEnemy: true,
        x: 600,
        y: 600,
        prevX: 600,
        prevY: 600,
        vx: -100,
        vy: 0,
        angle: Math.PI,
        damage: 10,
        radius: 5,
        color: '#c084fc',
        pierceLeft: 1,
        hitIds: new Set(),
        lifeSec: 2,
        knockback: 0,
        critChance: 0,
      });
    }
    expect(eng.projectiles.filter((p) => !p.fromEnemy).length).toBeLessThanOrEqual(150);
    expect(eng.projectiles.filter((p) => p.fromEnemy).length).toBeLessThanOrEqual(85);
    expect(eng.projectiles.some((p) => p.id === 90001 && p.isBossCore)).toBe(true);

    // 5. 4 神阶霰弹 + 神阶手雷 + 神阶法杖全量压测：冲击波/刀光/残影/飘字全受上限约束
    eng.weapons = [];
    eng.addOrMergeWeapon('shotgun', 4, false);
    eng.addOrMergeWeapon('shotgun', 4, false);
    eng.addOrMergeWeapon('shotgun', 4, false);
    eng.addOrMergeWeapon('shotgun', 4, false);
    eng.addOrMergeWeapon('thunder_bomb', 4, false);
    eng.addOrMergeWeapon('wand', 4, false);
    eng.projectiles = [];
    for (let i = 0; i < 50; i++) {
      const ang = -0.3 + (i % 10) * 0.06;
      const dist = 110 + Math.floor(i / 10) * 55;
      const e = eng.spawnEnemyAt('golem', eng.playerX + Math.cos(ang) * dist, eng.playerY + Math.sin(ang) * dist);
      e.hp = 8000;
      e.maxHp = 8000;
    }
    const input = { moveX: 0, moveY: 0, aimWorldX: eng.playerX + 260, aimWorldY: eng.playerY, manualAim: true };
    for (let f = 0; f < 36; f++) {
      if (f % 6 === 0) for (const w of eng.weapons) w.cooldownTimer = 0;
      eng.step(1 / 60, input);
      expect(eng.projectiles.filter((p) => !p.fromEnemy).length).toBeLessThanOrEqual(150);
      expect(eng.shockwaves.length).toBeLessThanOrEqual(14);
      expect(eng.slashBursts.length).toBeLessThanOrEqual(14);
      expect(eng.afterimages.length).toBeLessThanOrEqual(12);
      expect(eng.hazards.length).toBeLessThanOrEqual(16);
      expect(eng.floatingTexts.length).toBeLessThanOrEqual(48);
    }

    // 6. ProgressStore 性能角标设置持久化
    const map = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    const store = new ProgressStore(backend, () => '2026-12-02');
    expect(store.getShowPerfOverlay()).toBe(false);
    store.setShowPerfOverlay(true);
    const reloaded = new ProgressStore(backend, () => '2026-12-02');
    expect(reloaded.getShowPerfOverlay()).toBe(true);
  });

  it('pauses sustained ult cooldown until duration ends and runs continuous sweeping laser_prism with staggered ticks', () => {
    // 1. 持续型大招（赤焰狐忍 4s 焚天炎轮）：持续期间锁 CD（即使击杀也不减 CD），结束后才开始倒计时 6.5s
    const fox = new GameEngine(() => 0.5);
    fox.startNewRun('flame_fox');
    fox.enemies = [];
    for (let i = 0; i < 6; i++) {
      const m = fox.spawnEnemyAt('slime', fox.playerX + 60, fox.playerY + (i - 2) * 14);
      m.hp = 10;
    }
    const idle = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };
    expect(fox.triggerActiveSkill(idle)).toBe(true);
    const initialCd = fox.dashCooldown;
    expect(initialCd).toBeCloseTo(6.5, 1);
    expect(fox.getActiveUltRemaining()?.life).toBeGreaterThan(3.5);

    // 推进 2.0 秒（大招仍在持续，且期间击杀周围小怪）：CD 必须纹丝不动！
    for (let i = 0; i < 40; i++) fox.step(0.05, idle);
    expect(fox.getActiveUltRemaining()).not.toBeNull();
    expect(fox.dashCooldown).toBeCloseTo(initialCd, 2);

    // 再推进 2.5 秒让 4s 炎轮自然结束 -> 此时 CD 开始正常倒计时
    for (let i = 0; i < 50; i++) fox.step(0.05, idle);
    expect(fox.getActiveUltRemaining()).toBeNull();
    expect(fox.dashCooldown).toBeLessThan(initialCd);
    expect(fox.dashCooldown).toBeGreaterThan(5.0);

    // 2. 持续扫射激光（双神阶 laser_prism）：持续 1.25s 平滑跳伤 + 错峰相位 + 结束后进入充能 CD
    const laserEng = new GameEngine(() => 0.5);
    laserEng.startNewRun('star_cat');
    laserEng.weapons = [];
    laserEng.addOrMergeWeapon('laser_prism', 4, false);
    laserEng.addOrMergeWeapon('laser_prism', 4, false);
    laserEng.enemies = [];
    const bossDummy = laserEng.spawnEnemyAt('golem', laserEng.playerX + 180, laserEng.playerY);
    bossDummy.hp = 5000;
    bossDummy.maxHp = 5000;
    for (const w of laserEng.weapons) w.cooldownTimer = 0;

    laserEng.step(0.02, idle);
    const [l0, l1] = laserEng.weapons;
    expect(l0.laserActiveTimer ?? 0).toBeGreaterThan(1.1);
    expect(l1.laserActiveTimer ?? 0).toBeGreaterThan(1.1);
    // 槽位 0 与槽位 1 跳伤计时器错峰，不会挤在同一帧爆发
    expect(Math.abs((l0.laserTickTimer ?? 0) - (l1.laserTickTimer ?? 0))).toBeGreaterThan(0.02);
    const hpAfterIgnition = bossDummy.hp;
    expect(hpAfterIgnition).toBeLessThan(5000);

    // 持续照射 1.0 秒内持续跳伤（血量显著继续下降）
    for (let i = 0; i < 20; i++) laserEng.step(0.05, idle);
    expect(bossDummy.hp).toBeLessThan(hpAfterIgnition - 60);

    // 超过 1.25 秒照射结束后自动收光进入充能冷却
    for (let i = 0; i < 10; i++) laserEng.step(0.05, idle);
    expect(l0.laserActiveTimer ?? 0).toBe(0);
    expect(l0.cooldownTimer).toBeGreaterThan(0);
  });

  it('applies V1.13 Goldilocks Boss/Elite/Tier rebalance, 0.55s element ICD, dual-track directional kick + Trauma shake, ray-wall clipping & shake toggle', () => {
    // 1. 普通模式经济 50% 掉金 + 第 1 章 Boss 血量精准调至 ~31k + 进 Boss 房前至少回血至 65%
    const eng = new GameEngine(() => 0.4);
    eng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false });
    expect(eng.getEndlessGoldDropChance()).toBeCloseTo(0.34, 2);
    eng.playerHp = 10; // 模拟 Boss 前残血
    eng.startWave(eng.getTotalWavesInChapter() - 1);
    const boss = eng.getActiveBoss()!;
    expect(boss.maxHp).toBeGreaterThan(30000);
    expect(boss.maxHp).toBeLessThan(40000);
    expect(eng.waveTimeLeft).toBeGreaterThanOrEqual(75);
    expect(eng.playerHp).toBeGreaterThanOrEqual(Math.round(eng.stats.maxHp * 0.65));

    // 2. 重武器（雷鸣手雷）开火产生定向后坐力（camKickX < 0，且封顶 <= 4.5px），但不触发无序白噪 Trauma
    eng.weapons = [];
    eng.addOrMergeWeapon('thunder_bomb', 4, false);
    eng.enemies = [];
    const target = eng.spawnEnemyAt('golem', eng.playerX + 150, eng.playerY, true);
    target.hp = 50000;
    target.maxHp = 50000;
    for (const w of eng.weapons) w.cooldownTimer = 0;
    eng.shakeTrauma = 0;
    eng.camKickX = 0;
    eng.camKickY = 0;
    eng.step(0.02, { moveX: 0, moveY: 0, aimWorldX: target.x, aimWorldY: target.y, manualAim: true });
    expect(eng.shakeTrauma).toBe(0);
    expect(eng.camKickX).toBeLessThan(-1);
    expect(Math.hypot(eng.camKickX, eng.camKickY)).toBeLessThanOrEqual(4.51);

    // 3. 属性共鸣单怪 0.55s 内置冷却（ICD）：触发一次淬裂后短时间内不再无限连环淬裂
    target.slowTimer = 3;
    target.burnTimer = 0;
    target.elementReactionCd = 0;
    eng.floatingTexts = [];
    // 第一次火伤命中冰缓怪 -> 触发淬裂并进入 0.55s ICD
    (eng as unknown as { applyElementalStatus: (e: typeof target, el: 'fire' | 'ice' | 'thunder', d: number, s?: number) => void }).applyElementalStatus(target, 'fire', 100, undefined);
    expect(target.elementReactionCd).toBeCloseTo(0.55, 2);
    const reactCount1 = eng.floatingTexts.filter((f) => f.text === '🔥淬裂!').length;
    expect(reactCount1).toBe(1);
    // ICD 期间再强塞冰+火 -> 不会再次触发淬裂
    target.slowTimer = 3;
    (eng as unknown as { applyElementalStatus: (e: typeof target, el: 'fire' | 'ice' | 'thunder', d: number, s?: number) => void }).applyElementalStatus(target, 'fire', 100, undefined);
    expect(eng.floatingTexts.filter((f) => f.text === '🔥淬裂!').length).toBe(1);

    // 4. GDC Trauma 防抖门控：120ms 内重复小震合并，且 trauma 永远封顶 <= 1.0；关闭开关后双轨均归零
    eng.triggerShake(0.2, 6);
    const firstTrauma = eng.shakeTrauma;
    expect(firstTrauma).toBeGreaterThan(0.5);
    eng.triggerShake(0.2, 5); // 门控内较小震动被合并忽略
    expect(eng.shakeTrauma).toBe(firstTrauma);
    eng.triggerShake(0.4, 99);
    expect(eng.shakeTrauma).toBeLessThanOrEqual(1);

    eng.screenShakeEnabled = false;
    eng.shakeTrauma = 0;
    eng.camKickX = 0;
    eng.camKickY = 0;
    eng.triggerShake(0.4, 12);
    eng.triggerDirectionalKick(0, 3.5);
    expect(eng.shakeTrauma).toBe(0);
    expect(eng.camKickX).toBe(0);

    // 5. 精确射线求交：贴右墙斜射 45° 时精确截在 x = ARENA_W - 16，且保持 45° 不弯折
    const hit = clipRayToArena(ARENA_W - 116, 400, Math.PI / 4, 480);
    expect(hit.x).toBeCloseTo(ARENA_W - 16, 2);
    expect(hit.y).toBeCloseTo(500, 2);

    // 6. ProgressStore 屏幕震动开关持久化
    const map = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    const store = new ProgressStore(backend, () => '2026-12-02');
    expect(store.getScreenShakeEnabled()).toBe(true);
    store.setScreenShakeEnabled(false);
    const reloaded = new ProgressStore(backend, () => '2026-12-02');
    expect(reloaded.getScreenShakeEnabled()).toBe(false);
  });

  it('supports V1.14 ProgressStore.claimAllCompletedRewards atomically across daily quests, bonus chest & milestones', () => {
    const map = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    const store = new ProgressStore(backend, () => '2026-12-03');
    // 模拟完成两局高波次通关并大量击杀，同时满足多项每日悬赏、全勤宝箱和永久成就
    store.recordRunResult(600, 10, true, 60, { chapterId: 'bamboo', weaponKills: { katana: 400 } });
    store.recordRunResult(450, 10, true, 50, { chapterId: 'bamboo', weaponKills: { katana: 300 } });

    const expectedCount = store.getUnclaimedQuestCount();
    const expectedReward = store.getUnclaimedRewardTotal();
    expect(expectedCount).toBeGreaterThanOrEqual(3);
    expect(expectedReward).toBeGreaterThan(0);

    const stardustBefore = store.getSnapshot().stardust;
    const claimed = store.claimAllCompletedRewards();
    expect(claimed.count).toBe(expectedCount);
    expect(claimed.totalReward).toBe(expectedReward);
    expect(store.getSnapshot().stardust).toBe(stardustBefore + expectedReward);
    expect(store.getUnclaimedQuestCount()).toBe(0);
    expect(store.getUnclaimedRewardTotal()).toBe(0);

    // 再次调用绝不重复发放
    const second = store.claimAllCompletedRewards();
    expect(second.count).toBe(0);
    expect(second.totalReward).toBe(0);
    expect(store.getSnapshot().stardust).toBe(stardustBefore + expectedReward);
  });

  it('restores V1.15 punchy shotgun directional kick & gated burst shake', () => {
    const eng = new GameEngine(() => 0.45);
    eng.startNewRun('star_cat');
    eng.weapons = [];
    eng.addOrMergeWeapon('shotgun', 3, false);
    eng.spawnEnemyAt('slime', eng.playerX + 120, eng.playerY, false);
    eng.camKickX = 0;
    eng.camKickY = 0;
    eng.shakeTrauma = 0;
    eng.weapons[0].cooldownTimer = 0;

    eng.step(0.02, { moveX: 0, moveY: 0, aimWorldX: eng.playerX + 120, aimWorldY: eng.playerY, manualAim: true });
    // T3 霰弹枪开火：强定向后坐（> 3.0px 且 <= 4.5px）+ 门控低幅爆震
    expect(Math.hypot(eng.camKickX, eng.camKickY)).toBeGreaterThan(3.0);
    expect(Math.hypot(eng.camKickX, eng.camKickY)).toBeLessThanOrEqual(4.51);
    expect(eng.shakeTrauma).toBeGreaterThanOrEqual(0.32);
    expect(eng.shakeTrauma).toBeLessThanOrEqual(0.5);
  });

  it('self-heals Canvas2D DPR transform every frame & on contextrestored in RigRenderer (V1.15 mobile half-screen fix)', () => {
    const transformCalls: Array<[number, number, number, number, number, number]> = [];
    const listeners = new Map<string, Array<() => void>>();
    const noop = () => {};
    const mockGrad = { addColorStop: noop };
    const mockCtx = {
      setTransform: (a: number, b: number, c: number, d: number, e: number, f: number) => {
        transformCalls.push([a, b, c, d, e, f]);
      },
      save: noop,
      restore: noop,
      translate: noop,
      rotate: noop,
      scale: noop,
      beginPath: noop,
      closePath: noop,
      moveTo: noop,
      lineTo: noop,
      arc: noop,
      ellipse: noop,
      rect: noop,
      roundRect: noop,
      quadraticCurveTo: noop,
      bezierCurveTo: noop,
      fill: noop,
      stroke: noop,
      fillRect: noop,
      strokeRect: noop,
      clearRect: noop,
      fillText: noop,
      strokeText: noop,
      drawImage: noop,
      setLineDash: noop,
      createRadialGradient: () => mockGrad,
      createLinearGradient: () => mockGrad,
      measureText: () => ({ width: 10 }),
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      font: '12px sans-serif',
      textAlign: 'left',
      textBaseline: 'alphabetic',
    };
    const mockCanvas = {
      width: 0,
      height: 0,
      clientWidth: 390,
      clientHeight: 844,
      getContext: () => mockCtx,
      addEventListener: (ev: string, fn: () => void) => {
        const list = listeners.get(ev) ?? [];
        list.push(fn);
        listeners.set(ev, list);
      },
    } as unknown as HTMLCanvasElement;

    const prevWindow = (globalThis as unknown as { window?: unknown }).window;
    (globalThis as unknown as { window?: { devicePixelRatio: number } }).window = { devicePixelRatio: 2 };
    try {
      const renderer = new RigRenderer(mockCanvas);
      const expectedDpr = computeBudgetDpr(renderer.viewW, renderer.viewH, 2, false);
      expect(expectedDpr).toBeGreaterThan(1.5);
      expect(mockCanvas.width).toBe(Math.round(renderer.viewW * expectedDpr));
      expect(mockCanvas.height).toBe(Math.round(renderer.viewH * expectedDpr));
      expect(mockCanvas.width * mockCanvas.height).toBeLessThanOrEqual(HIGH_QUALITY_MAX_PIXELS + 5000);

      // 模拟移动端 WebView GPU 上下文重置：清空 transform 记录，调用 render() 必须重新锁定 (expectedDpr,0,0,expectedDpr,0,0)
      transformCalls.length = 0;
      const eng = new GameEngine(() => 0.5);
      eng.startNewRun('star_cat');
      renderer.render(eng, 0.016);
      expect(transformCalls[0]).toEqual([expectedDpr, 0, 0, expectedDpr, 0, 0]);

      // 模拟浏览器派发 contextrestored 事件：同样立即重设 DPR 矩阵
      transformCalls.length = 0;
      for (const fn of listeners.get('contextrestored') ?? []) fn();
      expect(transformCalls[0]).toEqual([expectedDpr, 0, 0, expectedDpr, 0, 0]);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as unknown as { window?: unknown }).window;
      } else {
        (globalThis as unknown as { window?: unknown }).window = prevWindow;
      }
    }
  });

  it('enforces V1.17 2.1M unified pixel budget DPR & persistent 60/90/120 targetFps setting', () => {
    // 1. 桌面横屏 / 手机横屏 / 手机竖屏全部落在 210 万像素预算内，省电模式恒为 1×
    for (const [w, h] of [
      [1120, 720],
      [1342, 620],
      [520, 1125],
    ] as const) {
      const dpr = computeBudgetDpr(w, h, 2, false);
      expect(dpr).toBeGreaterThan(1.4);
      expect(dpr).toBeLessThanOrEqual(2);
      expect(Math.round(w * dpr) * Math.round(h * dpr)).toBeLessThanOrEqual(HIGH_QUALITY_MAX_PIXELS + 5000);
      expect(computeBudgetDpr(w, h, 3, true)).toBe(1);
    }

    // 2. ProgressStore targetFps 默认 120，支持 60/90/120 持久化
    const map = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    const store = new ProgressStore(backend, () => '2026-12-03');
    expect(store.getTargetFps()).toBe(120);
    store.setTargetFps(90);
    expect(new ProgressStore(backend, () => '2026-12-03').getTargetFps()).toBe(90);
    store.setTargetFps(60);
    expect(new ProgressStore(backend, () => '2026-12-03').getTargetFps()).toBe(60);
  });

  it('composes V1.20 bespoke Boss themes (character-driven tempo, not sped-up combat) & supports Codex Jukebox preview', () => {
    const sfx = new SoundEngine();
    expect(MUSIC_CATALOG).toHaveLength(4);

    const combatBpms = new Set<number>();
    const bossBpms = new Set<number>();

    for (const theme of ['bamboo', 'shrine', 'void', 'endless'] as const) {
      sfx.setMusicTheme(theme);
      expect(sfx.getMusicTheme()).toBe(theme);

      sfx.setMusicMode('menu');
      const menuBpm = sfx.getCurrentBpm();
      expect(menuBpm).toBeGreaterThanOrEqual(88);

      sfx.setMusicMode('combat');
      const combatBpm = sfx.getCurrentBpm();
      expect(combatBpm).toBeGreaterThan(menuBpm);
      combatBpms.add(combatBpm);

      sfx.setMusicMode('boss');
      sfx.setBossPhase(1);
      const p1 = sfx.getCurrentBpm();
      sfx.setBossPhase(2);
      const p2 = sfx.getCurrentBpm();
      sfx.setBossPhase(3);
      const p3 = sfx.getCurrentBpm();
      expect(p2).toBeGreaterThan(p1);
      expect(p3).toBeGreaterThan(p2);
      bossBpms.add(p1);
    }

    // 四张地图战斗与 Boss 速度曲线彼此独立
    expect(combatBpms.size).toBe(4);
    expect(bossBpms.size).toBe(4);

    // 核心设计验证：第3章「零号机械猫神」采用厚重神谕半拍重工（104→109→115 BPM），刻意比 132 BPM 战斗曲更沉稳压迫，绝非简单加速
    sfx.previewTrack('void', 'combat', 1);
    const voidCombatBpm = sfx.getCurrentBpm();
    sfx.previewTrack('void', 'boss', 1);
    expect(sfx.getMusicTheme()).toBe('void');
    expect(sfx.getMusicMode()).toBe('boss');
    expect(sfx.getBossPhase()).toBe(1);
    expect(sfx.getCurrentTrackTitle()).toBe('零号神谕');
    expect(sfx.getCurrentBpm()).toBeLessThan(voidCombatBpm);
    expect(sfx.getCurrentBpm()).toBe(104);

    // 试听间切曲验证：第1章《影刃断月》& 第2章《九尾绯祭》
    sfx.previewTrack('bamboo', 'boss', 2);
    expect(sfx.getCurrentTrackTitle()).toBe('影刃断月');
    expect(sfx.getBossPhase()).toBe(2);
    expect(sfx.getCurrentBpm()).toBe(121);

    sfx.previewTrack('shrine', 'boss', 3);
    expect(sfx.getCurrentTrackTitle()).toBe('九尾绯祭');
    expect(sfx.getBossPhase()).toBe(3);
    expect(sfx.getCurrentBpm()).toBe(135);
  });

  it('implements V1.23 Endless Pacing & Cap Controls (Elite Pool Isolation, Relic Hard Caps, 3.5% Blood Core, +8% Overclock & Cluster Spawning)', () => {
    // 1. 清晰文案核查：全面用「暴击回血」替代「暴击汲灵」
    const vampBlessing = BLESSINGS.find((b) => b.id === 'blessing_vamp')!;
    expect(vampBlessing.description).toContain('暴击回血');
    expect(vampBlessing.description).not.toContain('汲灵');
    for (const item of ITEMS) expect(item.description).not.toContain('汲灵');
    for (const hero of HERO_LIST) expect(hero.statBadges.join(' ')).not.toContain('汲灵');

    // 2. 无尽因子曲线 + 奇数层精英频率（第 12 层不刷精英，第 13 层刷精英，防止每波狂掉箱子）
    expect(getWaveSpecForRun('bamboo', 11, true).hasElite).toBe(false);
    expect(getWaveSpecForRun('bamboo', 12, true).hasElite).toBe(true);

    const e1 = new GameEngine(() => 0.45);
    e1.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    e1.endlessBossKills = 2;
    e1.startWave(14); // 第 15 层
    const bossFromCh1 = e1.getActiveBoss()!;

    const e3 = new GameEngine(() => 0.45);
    e3.startNewRun('star_cat', undefined, {}, { chapterId: 'void', endless: true });
    e3.endlessBossKills = 2;
    e3.startWave(14);
    const bossFromCh3 = e3.getActiveBoss()!;

    expect(bossFromCh1.kind).toBe('boss_catgod');
    expect(bossFromCh1.maxHp).toBe(bossFromCh3.maxHp);
    expect(bossFromCh1.maxHp).toBeGreaterThan(150_000);
    expect(bossFromCh1.maxHp).toBeLessThan(220_000);

    const e20 = new GameEngine(() => 0.45);
    e20.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    e20.endlessBossKills = 3;
    e20.startWave(19); // 第 20 层
    expect(e20.getActiveBoss()!.maxHp).toBeGreaterThan(bossFromCh1.maxHp);
    expect(getEndlessScaling(14, 2).phase).toBe(1);
    expect(getEndlessScaling(20, 4).phase).toBe(2);
    expect(getEndlessScaling(35, 7).phase).toBe(3);

    // 3. 精英宝箱抽池隔离：即使 9 个常规祝福全部已拿满，精英宝箱仍回归常规池（rng=0.45 > 0.15 时 3 张全为常规祝福，绝不整盘塞无尽圣遗物！）
    const normalIds = new Set(BLESSINGS.map((b) => b.id));
    const apexIds = new Set(ENDLESS_APEX_BLESSINGS.map((b) => b.id));
    e1.ownedBlessings = BLESSINGS.map((b) => b.id);
    e1.stats.burnOnCrit = true;
    e1.stats.healOnGold = true;
    e1.openBlessingSelection('elite', 'combat');
    expect(e1.pendingBlessings).toHaveLength(3);
    for (const pick of e1.pendingBlessings) {
      expect(normalIds.has(pick.id)).toBe(true);
      expect(apexIds.has(pick.id)).toBe(false);
    }

    // 4. 5 大无尽圣遗物硬上限验证：叠满上限后不再出现在 Boss 抽池；黄金壁垒单层封顶 +60 生命、血铸星核为 3.5% 生命转伤
    e1.ownedBlessings = [];
    e1.gold = 9999; // 远超 40*60=2400，应严格封顶在单层 +60
    const hpBefore = e1.stats.maxHp;
    const baseBefore = e1.getWeaponEffectiveBaseDamage({ baseDamage: 24 });
    e1.pendingBlessings = [
      ENDLESS_APEX_BLESSINGS.find((b) => b.id === 'endless_phase_shield')!,
      ENDLESS_APEX_BLESSINGS.find((b) => b.id === 'endless_gold_bastion')!,
      ENDLESS_APEX_BLESSINGS.find((b) => b.id === 'endless_blood_core')!,
    ];
    e1.blessingPicksRemaining = 3;
    expect(e1.chooseBlessing('endless_phase_shield')).toBe(true);
    expect(e1.chooseBlessing('endless_gold_bastion')).toBe(true);
    expect(e1.chooseBlessing('endless_blood_core')).toBe(true);
    // 黄金壁垒 (+12 base + 60 cap) + 血铸星核 (+15) = +87 maxHp
    expect(e1.stats.maxHp).toBe(hpBefore + 87);
    expect(e1.getWeaponEffectiveBaseDamage({ baseDamage: 24 })).toBeCloseTo(
      baseBefore + e1.stats.maxHp * 0.035,
      2,
    );

    // 把 5 个无尽圣遗物全部填到 maxStacks，下一次 Boss 宝箱自动回落到常规祝福
    for (const relic of ENDLESS_APEX_BLESSINGS) {
      const cap = relic.maxStacks ?? 1;
      while (e1.getBlessingStackCount(relic.id) < cap) {
        e1.ownedBlessings.push(relic.id);
      }
    }
    e1.openBlessingSelection('boss', 'shop');
    expect(e1.pendingBlessings).toHaveLength(3);
    for (const pick of e1.pendingBlessings) {
      expect(normalIds.has(pick.id)).toBe(true);
    }

    // 5. 验证相位护盾进波充能挡致命伤 + 16 层小队成群刷怪（同屏 <= 98）
    e1.phase = 'shop';
    e1.enterNextWaveFromShop(); // waveIndex = 15 (第 16 层)
    expect(e1.playerShieldCharges).toBe(1);
    const hpAtWaveStart = e1.playerHp;
    const attacker = e1.spawnEnemyAt('samurai', e1.playerX, e1.playerY, false);
    attacker.damage = 9999;
    e1.playerInvincibleTimer = 0;
    e1.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(e1.playerShieldCharges).toBe(0);
    expect(e1.playerHp).toBe(hpAtWaveStart);
    expect(e1.phase).toBe('combat');

    // 6. 温和线性超限锻造（+8%/级）+ 六神装智能商店转轨
    e1.phase = 'shop';
    e1.weapons = [];
    for (let i = 0; i < 6; i++) {
      e1.addOrMergeWeapon('katana', 4, false);
    }
    e1.gold = 99999;
    e1.rerollShop(true);
    const weaponOffers = e1.shopOffers.filter((o) => o.kind === 'weapon');
    const itemOffers = e1.shopOffers.filter((o) => o.kind === 'item');
    const overclockOffer = weaponOffers.find((o) => o.isOverclock)!;
    const swapWeaponOffer = weaponOffers.find((o) => !o.isOverclock)!;
    expect(weaponOffers).toHaveLength(2); // 1 超限核心 + 1 高阶换装武器
    expect(overclockOffer).toBeDefined();
    expect(swapWeaponOffer).toBeDefined();
    expect(itemOffers).toHaveLength(2);
    expect(e1.buyShopOffer(overclockOffer.offerId)).toBe('overclocked');
    expect(e1.getWeaponOverclockBonuses({ overclockLevel: 2 }).dmgMult).toBeCloseTo(1.3, 4);
    expect(e1.getWeaponOverclockBonuses({ overclockLevel: 5 }).dmgMult).toBeCloseTo(1.75, 4);
  });

  it('implements V1.24 fair 6-slot overclock roll & laser_prism Boss/Elite priority targeting', () => {
    // 1. 聚能激光柱在普通怪更近时，依然优先锁定射程内的首领（Boss），其次锁定精英（Elite）
    const eng = new GameEngine(() => 0.5);
    eng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false });
    eng.weapons = [];
    eng.addOrMergeWeapon('laser_prism', 4, false);
    eng.enemies = [];

    const nearSlime = eng.spawnEnemyAt('slime', eng.playerX + 70, eng.playerY, false);
    const elite = eng.spawnEnemyAt('samurai', eng.playerX - 240, eng.playerY, true);
    expect(eng.findPriorityTarget(eng.playerX, eng.playerY, 500)?.id).toBe(elite.id);

    const boss = eng.spawnEnemyAt('boss_samurai', eng.playerX, eng.playerY - 360, false);
    expect(eng.findPriorityTarget(eng.playerX, eng.playerY, 500)?.id).toBe(boss.id);
    // 实战开火验证：激光自动瞄向上方的 Boss（angle ≈ -PI/2），而不是右方近处的史莱姆（angle ≈ 0）
    eng.weapons[0].cooldownTimer = 0;
    eng.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(nearSlime.hp).toBe(nearSlime.maxHp);
    expect(eng.weapons[0].attackTargetAngle).toBeLessThan(-1.0);

    // 2. 6 槽公平超限抽池：6 把不同神阶武器同级时，右侧 4~6 号槽也能公平抽到（消除稳定排序只取前 3 槽的偏差）
    let curRng = 0.05;
    const fairEng = new GameEngine(() => curRng);
    fairEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    fairEng.phase = 'shop';
    fairEng.weapons = [];
    const sixIds = ['katana', 'spear', 'shotgun', 'smg', 'wand', 'laser_prism'];
    for (const wid of sixIds) fairEng.addOrMergeWeapon(wid, 4, false);

    const rolledIds = new Set<string>();
    for (const r of [0.05, 0.25, 0.42, 0.58, 0.75, 0.92]) {
      curRng = r;
      fairEng.shopFreeRerollsUsed = 0;
      fairEng.shopFreeRerollsTotalUsed = 0;
      fairEng.rerollShop(true);
      const oc = fairEng.shopOffers.find((o) => o.isOverclock);
      if (oc) rolledIds.add(oc.defId);
    }
    expect(rolledIds.size).toBe(6);
    expect(rolledIds.has('smg')).toBe(true);
    expect(rolledIds.has('wand')).toBe(true);
    expect(rolledIds.has('laser_prism')).toBe(true);
  });

  it('implements V1.25 stepped 12/15/15 waves, horde waves, dual-elite affix safety, next-wave preview & Boss P2 lieutenants', () => {
    const idle = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };

    // 1. 阶梯波次与黑市下一波预告元数据
    const ch1 = new GameEngine(() => 0.42);
    ch1.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false });
    expect(ch1.getTotalWavesInChapter()).toBe(12);
    ch1.startWave(3); // 第 4 波，下一波第 5 波为狂潮波
    expect(getWavePreviewInfo(ch1.getNextWaveSpec()).waveType).toBe('horde');
    ch1.startWave(7); // 第 8 波，下一波第 9 波为错峰双精英波
    const w9Preview = getWavePreviewInfo(ch1.getNextWaveSpec());
    expect(w9Preview.waveType).toBe('elite');
    expect(w9Preview.isDualElite).toBe(true);
    expect(getWaveEliteCount(ch1.getNextWaveSpec())).toBe(2);

    // 2. 独立狂潮波：开局触发横幅、成群低血怪（0.72× 血量）
    ch1.startWave(4); // W5 妖林狂潮
    ch1.enemies = [];
    const baseSlime = ch1.spawnEnemyAt('slime', 100, 100, false);
    const normalSlimeHp = baseSlime.maxHp;
    ch1.enemies = [];
    ch1.waveTimeLeft = ch1.getCurrentWaveSpec().durationSec - 1.3;
    ch1.step(0.05, idle);
    expect(ch1.swarmRushBannerTimer).toBeGreaterThan(1.5);
    const hordeSlime = ch1.enemies.find((e) => e.kind === 'slime');
    expect(hordeSlime).toBeDefined();
    expect(hordeSlime!.maxHp).toBeLessThan(normalSlimeHp);

    // 3. 双精英波（错峰 & 同台）：词缀强制互斥、CH.01/双雷域禁第二只旋转激光、血量 0.78× 平衡
    let fixedRng = 0.38; // 对应 9 词缀 ELITE_AFFIX_LIST[3] = storm_caller
    const dualEng = new GameEngine(() => fixedRng);
    dualEng.startNewRun('star_cat', undefined, {}, { chapterId: 'shrine', endless: false });
    dualEng.startWave(12); // CH.02 W13 双精英同台（eliteStagger: false）
    const singleRefElite = dualEng.spawnEnemyAt('golem', 200, 200, true);
    const singleRefHp = singleRefElite.maxHp;
    dualEng.enemies = [];
    dualEng.waveTimeLeft = dualEng.getCurrentWaveSpec().durationSec * 0.8;
    dualEng.step(0.05, idle);
    const firstElites = dualEng.enemies.filter((e) => e.isElite);
    expect(firstElites).toHaveLength(1);
    expect(firstElites[0].eliteAffix).toBe('storm_caller');
    expect(firstElites[0].maxHp).toBeLessThan(Math.round(singleRefHp * 0.85));

    // 同台模式 3.5 秒后自动刷出第 2 只，且绝不能再是 storm_caller（step 单帧上限 0.05s，跑 80 步 = 4.0s）
    dualEng.stats.maxHp = 99999;
    dualEng.playerHp = 99999;
    dualEng.weapons = [];
    for (let i = 0; i < 80; i++) dualEng.step(0.05, idle);
    const bothElites = dualEng.enemies.filter((e) => e.isElite);
    expect(bothElites).toHaveLength(2);
    expect(bothElites[1].eliteAffix).not.toBe(bothElites[0].eliteAffix);
    expect(bothElites[1].eliteAffix).not.toBe('storm_caller');

    // 4. Boss 波关闭通用 12s 怪潮；CH.01 Boss P2 不刷副官（新手友好）
    ch1.startWave(ch1.getTotalWavesInChapter() - 1);
    const ch1Boss = ch1.getActiveBoss()!;
    ch1.waveTimeLeft = 10;
    ch1.step(0.05, idle);
    expect(ch1.swarmRushTriggered).toBe(false);
    ch1Boss.hp = Math.floor(ch1Boss.maxHp * 0.68);
    ch1.step(0.05, idle);
    expect(ch1Boss.bossPhase).toBe(2);
    expect(ch1.hasActiveBossLieutenant()).toBe(false);

    // 5. CH.02 Boss P2 召唤轻型职能副官（白名单词缀不含 storm_caller，击破不掉宝箱，触发回血+大招减CD+Boss破防易伤）
    const ch2 = new GameEngine(() => 0.4);
    ch2.startNewRun('star_cat', undefined, {}, { chapterId: 'shrine', endless: false });
    ch2.startWave(ch2.getTotalWavesInChapter() - 1); // W15 九尾炎魔狐
    const foxBoss = ch2.getActiveBoss()!;
    foxBoss.hp = Math.floor(foxBoss.maxHp * 0.68);
    ch2.step(0.05, idle);
    expect(foxBoss.bossPhase).toBe(2);
    expect(ch2.hasActiveBossLieutenant()).toBe(true);
    const lt = ch2.enemies.find((e) => e.isBossLieutenant)!;
    expect(['vanguard', 'berserk']).toContain(lt.eliteAffix);

    // 击破副官验证破局收益：回复生命、减大招 CD、施加 Boss 5s 破防且不掉宝箱
    ch2.playerHp = Math.round(ch2.stats.maxHp * 0.4);
    const hpBefore = ch2.playerHp;
    ch2.dashCooldown = 6;
    const chestsBefore = ch2.pickups.filter((p) => p.kind === 'chest').length;
    lt.hp = 0;
    ch2.step(0.05, idle);
    expect(ch2.hasActiveBossLieutenant()).toBe(false);
    expect(ch2.playerHp).toBeGreaterThan(hpBefore);
    expect(ch2.dashCooldown).toBeLessThan(3);
    expect(ch2.pickups.filter((p) => p.kind === 'chest').length).toBe(chestsBefore);
    expect(foxBoss.bossBreakTimer ?? 0).toBeGreaterThan(4);

    // 6. 无尽模式第 15 层 Boss P2 同样召唤护卫副官，且无尽第 4/8/12 层为狂潮波
    expect(getWaveSpecForRun('bamboo', 3, true).isHorde).toBe(true);
    expect(getWaveSpecForRun('bamboo', 10, true).eliteCount).toBe(2);
    const endEng = new GameEngine(() => 0.4);
    endEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    endEng.startWave(14); // 第 15 层无尽 Boss
    const endBoss = endEng.getActiveBoss()!;
    endBoss.hp = Math.floor(endBoss.maxHp * 0.68);
    endEng.step(0.05, idle);
    expect(endEng.hasActiveBossLieutenant()).toBe(true);
  });

  it('reworks Shadow King ult: 6.0s instant CD, dual start/end singularities (3.5s), 4-zone FIFO finisher cap & no self-CDR loop', () => {
    const idle = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };
    const rightInput = { moveX: 1, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };

    const sk = new GameEngine(() => 0.45);
    sk.startNewRun('shadow_king');
    sk.weapons = [];
    sk.enemies = [];
    expect(sk.getEffectiveSkillCooldown()).toBeCloseTo(6.0, 4);

    // 1. 起点 + 终点同时部署 2 座 155px / 3.5s 影阵，释放即进 CD（不阻塞 getActiveUltRemaining）
    const startX = sk.playerX;
    const startY = sk.playerY;
    expect(sk.triggerDashSlash(rightInput)).toBe(true);
    const zonesAfter1 = sk.ultZones.filter((z) => z.kind === 'shadow_singularity');
    expect(zonesAfter1).toHaveLength(2);
    expect(Math.hypot(zonesAfter1[0].x - startX, zonesAfter1[0].y - startY)).toBeLessThan(1);
    expect(Math.hypot(zonesAfter1[1].x - sk.playerX, zonesAfter1[1].y - sk.playerY)).toBeLessThan(1);
    expect(zonesAfter1[0].radius).toBeCloseTo(155, 1);
    expect(zonesAfter1[0].maxLife).toBeCloseTo(3.5, 2);
    expect(sk.getActiveUltRemaining()).toBeNull();
    expect(sk.hasBlockingActiveUlt()).toBe(false);

    // 2. 冷却立即随时间倒数，且技能自身暴击/击杀绝不自刷 CD（先跳过起手顿帧 hitstop，再推进 0.4s 触发第 1 跳）
    sk.hitstopTimer = 0;
    const cdStart = sk.dashCooldown;
    const dummyInZone = sk.spawnEnemyAt('golem', zonesAfter1[0].x, zonesAfter1[0].y, false);
    dummyInZone.hp = 50000;
    dummyInZone.maxHp = 50000;
    for (let i = 0; i < 8; i++) sk.step(0.05, idle);
    expect(dummyInZone.hp).toBeLessThan(dummyInZone.maxHp);
    expect(sk.dashCooldown).toBeCloseTo(cdStart - 0.4, 2);

    // 3. 武器暴击可正常缩减 CD；满 CDR 下限封底为 3.0s
    sk.stats.skillCdMult = 0.45;
    expect(sk.getEffectiveSkillCooldown()).toBeCloseTo(3.0, 4);

    // 4. 连续施法 3 轮：场上影阵严格上限 4 座，第 3 轮 FIFO 淘汰最旧 2 座并引爆 1.25× 残影终结斩（遵守 1.5s 绝对重施间隔）
    const oldestX = zonesAfter1[0].x;
    const oldestY = zonesAfter1[0].y;
    sk.dashCooldown = 0;
    expect(sk.triggerDashSlash(rightInput)).toBe(false); // 1.5s 绝对重施保护拦截瞬间连放
    sk.elapsedSec += 1.6;
    expect(sk.triggerDashSlash(rightInput)).toBe(true);
    expect(sk.ultZones.filter((z) => z.kind === 'shadow_singularity')).toHaveLength(MAX_SHADOW_SINGULARITIES);

    const finisherTarget = sk.spawnEnemyAt('golem', oldestX, oldestY, false);
    finisherTarget.hp = 50000;
    finisherTarget.maxHp = 50000;
    sk.dashCooldown = 0;
    sk.elapsedSec += 1.6;
    expect(sk.triggerDashSlash(rightInput)).toBe(true);
    expect(sk.ultZones.filter((z) => z.kind === 'shadow_singularity')).toHaveLength(MAX_SHADOW_SINGULARITIES);
    expect(finisherTarget.hp).toBeLessThan(finisherTarget.maxHp);
  });

  it('enforces V1.25 Endless-only overclock, splitter no-gold children, anti-camp hazard & Endless 3-elite/multi-LT escalation', () => {
    const idle = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };

    // 1. 超限锻造（神阶+N）严格限定为无尽模式专属：普通模式满 6 把 4 阶后为「1 高阶换装武器 + 3 去重模组」且拒绝超限
    const norm = new GameEngine(() => 0.3);
    norm.startNewRun('star_cat', undefined, {}, { chapterId: 'void', endless: false });
    norm.phase = 'shop';
    norm.weapons = [];
    for (let i = 0; i < 6; i++) norm.addOrMergeWeapon('katana', 4, false);
    norm.gold = 9999;
    norm.rerollShop(true);
    expect(norm.shopOffers.some((o) => o.isOverclock)).toBe(false);
    expect(norm.shopOffers.filter((o) => o.kind === 'weapon')).toHaveLength(1);
    const normItems = norm.shopOffers.filter((o) => o.kind === 'item');
    expect(normItems).toHaveLength(3);
    expect(new Set(normItems.map((o) => o.defId)).size).toBe(3); // 同轮模组互不重复
    expect(norm.addOrMergeWeapon('katana', 4, true, true)).toBe('full');
    expect(norm.weapons[0].overclockLevel).toBe(0);
    expect(
      norm.canBuyOffer({
        offerId: 9999,
        kind: 'weapon',
        defId: 'katana',
        tier: 4,
        isOverclock: true,
        price: 10,
        sold: false,
        locked: false,
      }),
    ).toBe(false);

    // 2. 分裂数据体分裂出的 2 只史莱姆标记 isSummonedMinion=true，击杀不掉金币
    const spEng = new GameEngine(() => 0.05);
    spEng.startNewRun('star_cat', undefined, {}, { chapterId: 'void', endless: false });
    spEng.enemies = [];
    const sp = spEng.spawnEnemyAt('splitter', spEng.playerX + 140, spEng.playerY, false);
    sp.hp = 0;
    spEng.step(0.05, idle);
    const children = spEng.enemies.filter((e) => e.kind === 'slime');
    expect(children).toHaveLength(2);
    expect(children.every((c) => c.isSummonedMinion === true)).toBe(true);
    spEng.pickups = [];
    for (const c of children) c.hp = 0;
    spEng.step(0.05, idle);
    expect(spEng.pickups.filter((p) => p.kind === 'gold')).toHaveLength(0);

    // 3. 防站桩挂机反制（CH.03 站桩 >= 4.5s 在脚下刷定点红圈预警）
    const campEng = new GameEngine(() => 0.5);
    campEng.startNewRun('star_cat', undefined, {}, { chapterId: 'void', endless: false });
    campEng.enemies = [];
    campEng.hazards = [];
    campEng.stats.maxHp = 99999;
    campEng.playerHp = 99999;
    for (let i = 0; i < 95; i++) campEng.step(0.05, idle); // 4.75s 站桩
    expect(campEng.hazards.length).toBeGreaterThanOrEqual(1);

    // 4. 无尽 W21 三精英波：最多 2 个星辰宝箱，第 3 只精英爆高额磁吸赏金 + 回血；3 只词缀互不重复且至多 1 只雷域
    const triEng = new GameEngine(() => 0.65);
    triEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    triEng.startWave(20); // 无尽第 21 层（三精英）
    expect(getWaveEliteCount(triEng.getCurrentWaveSpec())).toBe(3);
    triEng.stats.maxHp = 99999;
    triEng.playerHp = 50000;
    triEng.weapons = [];
    triEng.enemies = [];
    // 先触发第 1 只、4 秒后触发第 2 只（同台模式），再推进至 52% 触发第 3 只
    triEng.waveTimeLeft = triEng.getCurrentWaveSpec().durationSec * 0.8;
    triEng.step(0.05, idle);
    for (let i = 0; i < 80; i++) triEng.step(0.05, idle);
    triEng.waveTimeLeft = triEng.getCurrentWaveSpec().durationSec * 0.5;
    triEng.step(0.05, idle);
    const triElites = triEng.enemies.filter((e) => e.isElite);
    expect(triElites).toHaveLength(3);
    const affixSet = new Set(triElites.map((e) => e.eliteAffix));
    expect(affixSet.size).toBe(3);
    expect(triElites.filter((e) => e.eliteAffix === 'storm_caller').length).toBeLessThanOrEqual(1);

    // 击杀全部 3 只精英：前 2 只掉宝箱，第 3 只不弹第 3 个宝箱而直接回血+爆磁吸赏金
    triEng.pickups = [];
    const hpBeforeThird = triEng.playerHp;
    for (const el of triElites) el.hp = 0;
    triEng.step(0.05, idle);
    expect(triEng.pickups.filter((p) => p.kind === 'chest')).toHaveLength(2);
    expect(triEng.playerHp).toBeGreaterThan(hpBeforeThird);

    // 5. 无尽 W30 深渊首领：P2 双子副官齐出（不同词缀），清掉后再进 P3 补 1 只
    const abyssEng = new GameEngine(() => 0.4);
    abyssEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    abyssEng.startWave(29); // 无尽第 30 层 Boss
    expect(abyssEng.getCurrentWaveSpec().durationSec).toBe(95);
    const abyssBoss = abyssEng.getActiveBoss()!;
    abyssBoss.hp = Math.floor(abyssBoss.maxHp * 0.68);
    abyssEng.step(0.05, idle);
    const p2Lts = abyssEng.enemies.filter((e) => e.isBossLieutenant);
    expect(p2Lts).toHaveLength(2);
    expect(p2Lts[0].eliteAffix).not.toBe(p2Lts[1].eliteAffix);
    for (const lt of p2Lts) lt.hp = 0;
    abyssEng.step(0.05, idle);
    abyssBoss.phaseTransitionTimer = 0;
    abyssBoss.hp = Math.floor(abyssBoss.maxHp * 0.34);
    abyssEng.step(0.05, idle);
    expect(abyssEng.enemies.filter((e) => e.isBossLieutenant && e.hp > 0)).toHaveLength(1);
  });

  it('decouples swap-weapon from overclock (supports multiple T4 duplicates) & fixes Endless W25+ Boss damage with % armor', () => {
    const idle = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };

    // 1. 无尽模式已装 1 把 T4 聚能激光柱且有空槽位时，购买常规 T4 聚能激光柱独立装备为第 2 把（不被已有 T4 吞成超限！）
    const swapEng = new GameEngine(() => 0.4);
    swapEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    swapEng.phase = 'shop';
    swapEng.weapons = [];
    swapEng.addOrMergeWeapon('laser_prism', 4, false);
    expect(swapEng.addOrMergeWeapon('laser_prism', 4, true, false)).toBe('equipped');
    expect(swapEng.weapons.filter((w) => w.defId === 'laser_prism' && w.tier === 4)).toHaveLength(2);
    expect(swapEng.weapons[0].overclockLevel).toBe(0);
    // 而通过超限核心购买（isOverclockPurchase=true）才会精准触发超限 +1
    expect(swapEng.addOrMergeWeapon('laser_prism', 4, true, true)).toBe('overclocked');
    expect(swapEng.weapons[0].overclockLevel).toBe(1);

    // 2. 无尽 W25 Boss 伤害不再双重叠乘至 645+，且 30 护甲提供 ~62.5% 百分比减伤，告别一碰即秒
    const w25 = new GameEngine(() => 0.5);
    w25.startNewRun('mecha_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    w25.endlessBossKills = 4;
    w25.startWave(24); // 第 25 层无尽首领
    const boss = w25.getActiveBoss()!;
    expect(boss.damage).toBeGreaterThan(150);
    expect(boss.damage).toBeLessThan(260);

    w25.stats.maxHp = 500;
    w25.playerHp = 500;
    w25.stats.armor = 30;
    w25.stats.dodgeChance = 0;
    w25.playerShieldCharges = 0;
    w25.playerInvincibleTimer = 0;
    expect(w25.getEffectiveArmorReductionPct()).toBeCloseTo(30 / 48, 3);
    // 让 Boss 与玩家发生接触伤害，验证单次承伤远低于 110 且绝不被秒杀
    boss.x = w25.playerX;
    boss.y = w25.playerY;
    w25.step(0.05, idle);
    const dmgTaken = 500 - w25.playerHp;
    expect(dmgTaken).toBeGreaterThan(40);
    expect(dmgTaken).toBeLessThan(115);
    expect(w25.phase).toBe('combat');
  });

  it('implements Brotato-style dynamic shop weights (early weapons -> late items), slot-preserving lock & Fisher-Yates shuffle', () => {
    // 确定性线性同余伪随机器，确保统计与洗牌断言 100% 稳定可复现
    const makeLcg = (seed: number) => {
      let s = seed >>> 0;
      return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return s / 4294967296;
      };
    };

    // 1. 前期 W1 武器产出显著高于后期 W7，且 W1 每轮在 2~3 把之间随机波动
    const earlyEng = new GameEngine(makeLcg(12345));
    earlyEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false });
    earlyEng.phase = 'shop';
    earlyEng.waveIndex = 0; // W1
    let earlyWeaponSum = 0;
    let saw3WeaponsEarly = false;
    let saw2WeaponsEarly = false;
    const firstSlotKinds = new Set<string>();
    for (let i = 0; i < 30; i++) {
      earlyEng.shopFreeRerollsUsed = 0;
      earlyEng.shopFreeRerollsTotalUsed = 0;
      earlyEng.rerollShop(true);
      const wc = earlyEng.shopOffers.filter((o) => o.kind === 'weapon').length;
      earlyWeaponSum += wc;
      expect(wc).toBeGreaterThanOrEqual(2);
      expect(wc).toBeLessThanOrEqual(3);
      if (wc === 3) saw3WeaponsEarly = true;
      if (wc === 2) saw2WeaponsEarly = true;
      firstSlotKinds.add(earlyEng.shopOffers[0].kind);
    }
    expect(saw2WeaponsEarly).toBe(true);
    expect(saw3WeaponsEarly).toBe(true);
    // 洗牌后槽 0 既可能出武器也可能出模组（不再固定左武器右模组）
    expect(firstSlotKinds.has('weapon')).toBe(true);
    expect(firstSlotKinds.has('item')).toBe(true);

    const lateEng = new GameEngine(makeLcg(12345));
    lateEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false });
    lateEng.phase = 'shop';
    lateEng.waveIndex = 6; // W7
    let lateWeaponSum = 0;
    for (let i = 0; i < 30; i++) {
      lateEng.shopFreeRerollsUsed = 0;
      lateEng.shopFreeRerollsTotalUsed = 0;
      lateEng.rerollShop(true);
      lateWeaponSum += lateEng.shopOffers.filter((o) => o.kind === 'weapon').length;
    }
    expect(earlyWeaponSum).toBeGreaterThan(lateWeaponSum);

    // 2. 锁定第 3 槽（index 2）后，刷新时锁定卡稳稳留在 index 2 原位不跑位
    const pinnedOffer = earlyEng.shopOffers[2];
    earlyEng.toggleLockOffer(pinnedOffer.offerId);
    for (let i = 0; i < 8; i++) {
      earlyEng.shopFreeRerollsUsed = 0;
      earlyEng.shopFreeRerollsTotalUsed = 0;
      earlyEng.rerollShop(true);
      expect(earlyEng.shopOffers[2].offerId).toBe(pinnedOffer.offerId);
    }

    // 3. 无尽满 6 神装：既出现「1 超限 + 1 换装 + 2 模组」也出现「1 超限 + 3 模组」，同轮模组绝不重复
    const endEng = new GameEngine(makeLcg(67890));
    endEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    endEng.phase = 'shop';
    endEng.waveIndex = 15;
    endEng.weapons = [];
    for (let i = 0; i < 6; i++) endEng.addOrMergeWeapon('katana', 4, false);
    let sawWithSwap = false;
    let saw3Items = false;
    for (let i = 0; i < 30; i++) {
      endEng.shopFreeRerollsUsed = 0;
      endEng.shopFreeRerollsTotalUsed = 0;
      endEng.rerollShop(true);
      const ocs = endEng.shopOffers.filter((o) => o.isOverclock);
      const swaps = endEng.shopOffers.filter((o) => o.kind === 'weapon' && !o.isOverclock);
      const items = endEng.shopOffers.filter((o) => o.kind === 'item');
      expect(ocs).toHaveLength(1);
      expect(new Set(items.map((o) => o.defId)).size).toBe(items.length);
      if (swaps.length === 1 && items.length === 2) sawWithSwap = true;
      if (swaps.length === 0 && items.length === 3) saw3Items = true;
    }
    expect(sawWithSwap).toBe(true);
    expect(saw3Items).toBe(true);
  });

  it('validates TapTap pre-launch compliance cleanup (IP skin migration, clean copy & AdManager placeholder guard)', async () => {
    // 1. EVA IP 皮肤已下架替换为原创「紫电先锋」，且老玩家存档中的 mecha_cat_eva 无缝迁移到 mecha_cat_neon
    expect(HERO_SKINS.some((s) => s.id === 'mecha_cat_eva' || s.name.includes('初号'))).toBe(false);
    const neonSkin = HERO_SKINS.find((s) => s.id === 'mecha_cat_neon');
    expect(neonSkin?.name).toBe('紫电先锋');

    const mem = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => mem.set(k, v),
    };
    mem.set(
      'cat_blade_brawl_progress_v1',
      JSON.stringify({
        version: 5,
        selectedHeroId: 'mecha_cat',
        unlockedHeroIds: ['star_cat', 'mecha_cat'],
        unlockedSkinIds: ['star_cat_default', 'mecha_cat_default', 'mecha_cat_eva'],
        selectedSkinByHero: { mecha_cat: 'mecha_cat_eva' },
        skinAdProgress: { mecha_cat_eva: 1 },
      }),
    );
    const migrated = new ProgressStore(backend, () => '2026-12-03');
    expect(migrated.getSnapshot().unlockedSkinIds).toContain('mecha_cat_neon');
    expect(migrated.getSnapshot().unlockedSkinIds).not.toContain('mecha_cat_eva');
    expect(migrated.getSelectedSkinId('mecha_cat')).toBe('mecha_cat_neon');
    expect(migrated.getSnapshot().skinAdProgress['mecha_cat_neon']).toBe(1);

    // 2. 敏感文案审查：章节/音乐目录/武器/道具均不包含高敏词
    const allCopy = [
      ...CHAPTER_LIST.map((c) => `${c.name} ${c.bossName} ${c.subtitle}`),
      ...MUSIC_CATALOG.map((m) => `${m.bossName} ${m.bossTitle}`),
      ...WEAPON_LIST.map((w) => `${w.name} ${w.description} ${w.evolutionT3 ?? ''} ${w.evolutionT4 ?? ''}`),
      ...ITEMS.map((it) => `${it.name} ${it.description}`),
      ...ENDLESS_APEX_BLESSINGS.map((b) => `${b.name} ${b.description}`),
    ].join(' ');
    for (const banned of ['武士骨兵', '骷髅', '黑市', '死光', '血月', '血铸', '竹林鬼武者', '九尾炎魔狐', '初号紫机']) {
      expect(allCopy).not.toContain(banned);
    }

    // 3. AdManager 已接入 TapTap 正式激励视频位 (1065042)，支持单例复用 + show失败自动load重试 + isEnded校验 + 占位符安全拦截
    const ad = new AdManager();
    expect(ad.isAdUnitConfigured('shop_refresh')).toBe(true);
    expect(ad.getAdUnitId('shop_refresh')).toBe(TAPTAP_AD_SPACE_PORTRAIT);
    expect(ad.isAdUnitConfigured('shop_refresh', 'REPLACE_WITH_TEST')).toBe(false);

    type MockCloseCb = (res?: { isEnded?: boolean }) => void;
    type MockErrCb = (err: unknown) => void;
    const g = globalThis as unknown as {
      tap?: {
        createRewardedVideoAd?: (opts: { adUnitId: string }) => {
          load(): Promise<void>;
          show(): Promise<void>;
          onClose(cb: MockCloseCb): void;
          offClose(cb: MockCloseCb): void;
          onError(cb: MockErrCb): void;
          offError(cb: MockErrCb): void;
        };
      };
    };
    const prevTap = g.tap;
    let createCalls = 0;
    let loadCalls = 0;
    let showCalls = 0;
    let createdWithId = '';
    let closeCb: MockCloseCb | null = null;
    let shouldFirstShowReject = true;
    let nextIsEnded = true;
    try {
      g.tap = {
        createRewardedVideoAd: (opts) => {
          createCalls++;
          createdWithId = opts.adUnitId;
          return {
            load: async () => {
              loadCalls++;
            },
            show: async () => {
              showCalls++;
              if (shouldFirstShowReject) {
                shouldFirstShowReject = false;
                throw new Error('not loaded yet');
              }
              queueMicrotask(() => closeCb?.({ isEnded: nextIsEnded }));
            },
            onClose: (cb) => {
              closeCb = cb;
            },
            offClose: (cb) => {
              if (closeCb === cb) closeCb = null;
            },
            onError: () => {},
            offError: () => {},
          };
        },
      };

      // (a) 占位符安全拦截：误传 REPLACE_WITH_* 时不调 SDK 且返回 false
      expect(await ad.showRewardedVideo('shop_refresh', 'REPLACE_WITH_TEST')).toBe(false);
      expect(createCalls).toBe(0);

      // (b) 正式广告位：首次 show() 抛错自动 load() -> show() 重试，且 isEnded=true 发放奖励
      let beforeHooks = 0;
      let afterHooks = 0;
      ad.setHooks({
        onBeforeShow: () => {
          beforeHooks++;
        },
        onAfterClose: () => {
          afterHooks++;
        },
      });
      expect(await ad.showRewardedVideo('shop_refresh')).toBe(true);
      expect(createdWithId).toBe(TAPTAP_AD_SPACE_PORTRAIT);
      expect(createCalls).toBe(1);
      expect(loadCalls).toBe(1);
      expect(showCalls).toBe(2);
      expect(beforeHooks).toBe(1);
      expect(afterHooks).toBe(1);

      // (c) 单例复用 + 中途关闭 (isEnded=false) 不发奖
      nextIsEnded = false;
      expect(await ad.showRewardedVideo('revive')).toBe(false);
      expect(createCalls).toBe(1); // 同 adUnitId 严格复用单例
      expect(beforeHooks).toBe(2);
      expect(afterHooks).toBe(2);
    } finally {
      if (prevTap === undefined) delete g.tap;
      else g.tap = prevTap;
    }
  });

  it('supports Brotato-style discrete mid-run checkpoint resume (anti-SL shop/blessing, no double-heal), A/B backup recovery & checksum save codes', () => {
    // 1. 局内商店断点导出与恢复（防 SL 固化 4 张货架 + 锁定态 + 超限级 + 广告频控计数）
    const eng = new GameEngine(() => 0.42);
    eng.startNewRun('mecha_cat', 'mecha_cat_neon', { vitality: 2 }, { chapterId: 'shrine', endless: true });
    eng.weapons = [];
    eng.addOrMergeWeapon('katana', 4, false);
    eng.weapons[0].overclockLevel = 2;
    eng.weapons[0].damageDealt = 12345;
    eng.addOrMergeWeapon('laser_prism', 3, false);
    eng.gold = 321;
    eng.totalKills = 456;
    eng.waveIndex = 14;
    eng.playerHp = 77;
    eng.revivedThisRun = true;
    eng.endlessBossKills = 2;
    eng.phase = 'shop';
    eng.shopFreeRerollsUsed = 0;
    eng.shopFreeRerollsTotalUsed = 0;
    eng.rerollShop(true);
    eng.shopFreeRerollsUsed = 1;
    eng.shopFreeRerollsTotalUsed = 3;
    eng.shopGoldRerollsUsed = 1;
    const lockedId = eng.shopOffers[0].offerId;
    eng.toggleLockOffer(lockedId);

    const shopCp = eng.exportRunCheckpoint(1796292000000);
    expect(shopCp).not.toBeNull();
    expect(shopCp!.resumePhase).toBe('shop');

    const restoredShop = new GameEngine(() => 0.99);
    expect(restoredShop.restoreRunCheckpoint(shopCp!)).toBe(true);
    expect(restoredShop.phase).toBe('shop');
    expect(restoredShop.chapterId).toBe('shrine');
    expect(restoredShop.endlessMode).toBe(true);
    expect(restoredShop.waveIndex).toBe(14);
    expect(restoredShop.gold).toBe(321);
    expect(restoredShop.totalKills).toBe(456);
    expect(restoredShop.playerHp).toBe(77);
    expect(restoredShop.revivedThisRun).toBe(true);
    expect(restoredShop.weapons).toHaveLength(2);
    expect(restoredShop.weapons[0].overclockLevel).toBe(2);
    expect(restoredShop.weapons[0].damageDealt).toBe(12345);
    expect(restoredShop.shopFreeRerollsUsed).toBe(1);
    expect(restoredShop.shopFreeRerollsTotalUsed).toBe(3);
    // 防 SL：强退重进后 4 张货架与锁定态完全一致
    expect(restoredShop.shopOffers.map((o) => `${o.kind}:${o.defId}:${o.price}:${o.locked}`)).toEqual(
      eng.shopOffers.map((o) => `${o.kind}:${o.defId}:${o.price}:${o.locked}`),
    );

    // 2. 战斗波次起点恢复：精确保持战前血量，绝不重复触发过波回血
    restoredShop.enterNextWaveFromShop();
    restoredShop.playerHp = 62;
    const waveCp = restoredShop.exportRunCheckpoint();
    expect(waveCp!.resumePhase).toBe('combat_wave_start');
    const restoredCombat = new GameEngine(() => 0.5);
    expect(restoredCombat.restoreRunCheckpoint(waveCp!)).toBe(true);
    expect(restoredCombat.phase).toBe('combat');
    expect(restoredCombat.waveIndex).toBe(15);
    expect(restoredCombat.playerHp).toBe(62);
    expect(restoredCombat.enemies.length).toBeGreaterThan(0);

    // 3. 结算态不导出断点快照（防死亡强退逃死）
    restoredCombat.phase = 'defeat';
    expect(restoredCombat.exportRunCheckpoint()).toBeNull();

    // 4. ProgressStore A/B 双槽防损档：主存档截断损坏后自动从备份槽无感恢复并自愈
    const mem = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => mem.set(k, v),
    };
    const storeA = new ProgressStore(backend, () => '2026-12-03');
    storeA.grantBonusStardust(260);
    storeA.recordRunResult(120, 8, false, 45, { chapterId: 'bamboo', endless: false });
    storeA.saveRunCheckpoint(shopCp!, {
      runCounted: true,
      recordedKills: 100,
      recordedStardust: 25,
      recordedWeaponKills: { katana: 60 },
      doubledStardust: false,
      isTrial: false,
    });
    expect(storeA.hasRunCheckpoint()).toBe(true);
    expect(storeA.loadRunCheckpoint()!.settlement.recordedKills).toBe(100);

    // 模拟主存档写入中断损坏
    mem.set('cat_blade_brawl_progress_v1', '{corrupted_json');
    const recovered = new ProgressStore(backend, () => '2026-12-03');
    expect(recovered.getSnapshot().stardust).toBeGreaterThanOrEqual(260);
    expect(mem.get('cat_blade_brawl_progress_v1')!.startsWith('{')).toBe(true);

    // 5. 存档码导出 / 跨设备导入 + FNV-1a 校验和防篡改
    const code = recovered.exportSaveCode();
    expect(code.startsWith('CBB1:')).toBe(true);

    const newDeviceMem = new Map<string, string>();
    const newDeviceStore = new ProgressStore(
      {
        getItem: (k) => newDeviceMem.get(k) ?? null,
        setItem: (k, v) => newDeviceMem.set(k, v),
      },
      () => '2026-12-03',
    );
    expect(newDeviceStore.importSaveCode('INVALID_CODE').ok).toBe(false);
    expect(newDeviceStore.importSaveCode(code.slice(0, -4) + 'AAAA').ok).toBe(false);
    expect(newDeviceStore.importSaveCode(code).ok).toBe(true);
    expect(newDeviceStore.getSnapshot().stardust).toBe(recovered.getSnapshot().stardust);
    expect(newDeviceStore.getSnapshot().totalKills).toBe(recovered.getSnapshot().totalKills);

    // 6. 竖屏左右手大招键热区偏好持久化、跨设备同步与重置恢复默认右置
    expect(recovered.getSkillHand()).toBe('right');
    recovered.setSkillHand('left');
    expect(recovered.getSkillHand()).toBe('left');
    const codeWithHand = recovered.exportSaveCode();
    expect(newDeviceStore.importSaveCode(codeWithHand).ok).toBe(true);
    expect(newDeviceStore.getSkillHand()).toBe('left');

    // resetAllProgress 同步清理断点档并恢复右手默认布局
    recovered.resetAllProgress();
    expect(recovered.hasRunCheckpoint()).toBe(false);
    expect(recovered.getSkillHand()).toBe('right');
  });

  it('bakes seamless BGM loops via OfflineAudioContext with peak normalization and falls back cleanly when unavailable', async () => {
    const g = globalThis as unknown as {
      AudioContext?: unknown;
      OfflineAudioContext?: unknown;
    };
    const prevAudioCtx = g.AudioContext;
    const prevOfflineCtx = g.OfflineAudioContext;

    const makeParam = (init = 0) => ({
      value: init,
      setValueAtTime: () => {},
      linearRampToValueAtTime: () => {},
      exponentialRampToValueAtTime: () => {},
      setTargetAtTime: () => {},
      cancelScheduledValues: () => {},
    });
    const makeNode = () => ({
      connect: () => {},
      disconnect: () => {},
    });
    const makeBuffer = (channels: number, length: number, sampleRate: number) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: (ch: number) => data[ch],
      };
    };

    let liveConvolverCalls = 0;
    let offlineConvolverCalls = 0;
    let startedLoopBuffers: Array<{ loop: boolean; buffer: ReturnType<typeof makeBuffer> }> = [];

    class MockBaseCtx {
      public sampleRate = 48000;
      public currentTime = 0;
      public state = 'running';
      public destination = makeNode();
      public resume() {
        this.state = 'running';
        return Promise.resolve();
      }
      public suspend() {
        this.state = 'suspended';
        return Promise.resolve();
      }
      public createGain() {
        return { ...makeNode(), gain: makeParam(1) };
      }
      public createOscillator() {
        return {
          ...makeNode(),
          type: 'sine',
          frequency: makeParam(440),
          detune: makeParam(0),
          start: () => {},
          stop: () => {},
          onended: null as null | (() => void),
        };
      }
      public createBiquadFilter() {
        return { ...makeNode(), type: 'lowpass', frequency: makeParam(1000), Q: makeParam(1) };
      }
      public createDelay() {
        return { ...makeNode(), delayTime: makeParam(0.25) };
      }
      public createDynamicsCompressor() {
        return {
          ...makeNode(),
          threshold: makeParam(-10),
          knee: makeParam(12),
          ratio: makeParam(12),
          attack: makeParam(0.002),
          release: makeParam(0.12),
        };
      }
      public createWaveShaper() {
        return { ...makeNode(), curve: null };
      }
      public createBuffer(ch: number, len: number, sr: number) {
        return makeBuffer(ch, len, sr);
      }
      public createBufferSource() {
        const node = {
          ...makeNode(),
          buffer: null as ReturnType<typeof makeBuffer> | null,
          loop: false,
          loopStart: 0,
          loopEnd: 0,
          onended: null as null | (() => void),
          start: () => {
            if (node.loop && node.buffer) {
              startedLoopBuffers.push({ loop: node.loop, buffer: node.buffer });
            }
          },
          stop: () => {},
        };
        return node;
      }
      public createConvolver() {
        liveConvolverCalls++;
        return { ...makeNode(), buffer: null };
      }
    }

    class MockOfflineCtx extends MockBaseCtx {
      private readonly ch: number;
      private readonly len: number;
      constructor(ch: number, len: number, sr: number) {
        super();
        this.ch = ch;
        this.len = len;
        this.sampleRate = sr;
      }
      public override createConvolver() {
        offlineConvolverCalls++;
        return { ...makeNode(), buffer: null };
      }
      public startRendering() {
        const buf = makeBuffer(this.ch, this.len, this.sampleRate);
        // 模拟存在 > 1.0 峰值，检验离线烘焙自动软限幅到 <= 0.86
        for (let c = 0; c < this.ch; c++) {
          const arr = buf.getChannelData(c);
          for (let i = 0; i < arr.length; i++) {
            arr[i] = Math.sin(i * 0.05) * 1.4;
          }
        }
        return Promise.resolve(buf);
      }
    }

    try {
      g.AudioContext = MockBaseCtx;
      g.OfflineAudioContext = MockOfflineCtx;

      const sfx = new SoundEngine();
      sfx.previewTrack('bamboo', 'combat');
      await new Promise((r) => setTimeout(r, 15));

      expect(sfx.getBgmPlaybackEngine()).toBe('offline-baked');
      expect(sfx.getBakedCacheSize()).toBe(1);
      // 实时 AudioContext 绝不创建高耗 ConvolverNode，混响全部在离线烘焙里一次性算完
      expect(liveConvolverCalls).toBe(0);
      expect(offlineConvolverCalls).toBe(1);
      expect(startedLoopBuffers).toHaveLength(1);
      // 验证烘焙结果已做 <= 0.86 峰值安全保护（防手机扬声器削波）
      const ch0 = startedLoopBuffers[0].buffer.getChannelData(0);
      let peak = 0;
      for (let i = 0; i < ch0.length; i++) {
        const a = Math.abs(ch0[i]);
        if (a > peak) peak = a;
      }
      expect(peak).toBeGreaterThan(0.8);
      expect(peak).toBeLessThanOrEqual(0.8601);

      // 静音时干净停止离线循环
      sfx.toggleMute();
      expect(sfx.getBgmPlaybackEngine()).toBe('idle');

      // 无 OfflineAudioContext 时优雅降级为实时调度
      delete g.OfflineAudioContext;
      const fallbackSfx = new SoundEngine();
      fallbackSfx.previewTrack('shrine', 'menu');
      expect(fallbackSfx.getBgmPlaybackEngine()).toBe('realtime');
      fallbackSfx.toggleMute();
      expect(fallbackSfx.getBgmPlaybackEngine()).toBe('idle');

      // 校验大厂级静态 MP3 模式：22 首静态轨（含 2 首新增战曲）+ 0.25s 周期不变循环点
      const specs = listAllBgmTrackSpecs();
      expect(specs).toHaveLength(22);
      expect(BGM_MP3_PAD_SEC).toBeCloseTo(0.25, 3);

      const gWin = globalThis as unknown as {
        window?: { location: { href: string } };
        fetch?: (url: string) => Promise<{ ok: boolean; headers: { get: (k: string) => string }; arrayBuffer: () => Promise<ArrayBuffer> }>;
      };
      const prevWin = gWin.window;
      const prevFetch = gWin.fetch;
      const fetchedUrls: string[] = [];
      const startedStaticLoops: Array<{ loopStart: number; loopEnd: number }> = [];

      class MockStaticAudioCtx extends MockBaseCtx {
        public decodeAudioData(_buf: ArrayBuffer, okCb?: (b: ReturnType<typeof makeBuffer>) => void) {
          // 返回 10.5s 含首尾 0.25s 缓冲窗的模拟解码音频
          const decoded = makeBuffer(2, Math.round(10.5 * 44100), 44100);
          okCb?.(decoded);
          return Promise.resolve(decoded);
        }
        public override createBufferSource() {
          const base = super.createBufferSource();
          const origStart = base.start;
          base.start = () => {
            origStart();
            if (base.loop) {
              startedStaticLoops.push({ loopStart: base.loopStart, loopEnd: base.loopEnd });
            }
          };
          return base;
        }
      }

      try {
        g.AudioContext = MockStaticAudioCtx;
        gWin.window = { location: { href: 'https://cat-blade-brawl.gcrdev.top/' } };
        gWin.fetch = async (url: string) => {
          fetchedUrls.push(url);
          return {
            ok: true,
            headers: { get: () => 'audio/mpeg' },
            arrayBuffer: async () => new ArrayBuffer(4096),
          };
        };
        const mp3Sfx = new SoundEngine();
        mp3Sfx.previewTrack('bamboo', 'menu');
        await new Promise((r) => setTimeout(r, 20));

        expect(mp3Sfx.getBgmPlaybackEngine()).toBe('static-mp3');
        expect(fetchedUrls.some((u) => u.endsWith('/audio/bgm/bamboo_menu_p1.mp3'))).toBe(true);
        // 大厅播放后自动静默预载当前地图战斗曲
        expect(fetchedUrls.some((u) => u.endsWith('/audio/bgm/bamboo_combat_p1.mp3'))).toBe(true);
        expect(startedStaticLoops).toHaveLength(1);
        expect(startedStaticLoops[0].loopStart).toBeCloseTo(BGM_MP3_PAD_SEC, 3);
        expect(startedStaticLoops[0].loopEnd).toBeCloseTo(BGM_MP3_PAD_SEC + 10.0, 2);
        mp3Sfx.toggleMute();
        expect(mp3Sfx.getBgmPlaybackEngine()).toBe('idle');
      } finally {
        if (prevWin === undefined) delete gWin.window;
        else gWin.window = prevWin;
        if (prevFetch === undefined) delete gWin.fetch;
        else gWin.fetch = prevFetch;
      }
    } finally {
      if (prevAudioCtx === undefined) delete g.AudioContext;
      else g.AudioContext = prevAudioCtx;
      if (prevOfflineCtx === undefined) delete g.OfflineAudioContext;
      else g.OfflineAudioContext = prevOfflineCtx;
    }
  });

  it('persists hapticsEnabled across save-code roundtrips and invokes mini-game vibrateShort', () => {
    const makeMem = (): StorageBackend => {
      const m = new Map<string, string>();
      return {
        getItem: (k) => m.get(k) ?? null,
        setItem: (k, v) => {
          m.set(k, v);
        },
      };
    };
    const store = new ProgressStore(makeMem());
    expect(store.getHapticsEnabled()).toBe(true);
    store.setHapticsEnabled(false);
    expect(store.getHapticsEnabled()).toBe(false);

    const code = store.exportSaveCode();
    const store2 = new ProgressStore(makeMem());
    const res = store2.importSaveCode(code);
    expect(res.ok).toBe(true);
    expect(store2.getHapticsEnabled()).toBe(false);

    const calls: string[] = [];
    const g = globalThis as unknown as { wx?: unknown };
    const prevWx = g.wx;
    g.wx = {
      vibrateShort: (opts: { type?: string }) => {
        calls.push(opts.type ?? 'default');
      },
    };
    try {
      const adapter = new TapPlatformAdapter();
      adapter.vibrate('medium');
      expect(calls).toEqual(['medium']);
    } finally {
      if (prevWx === undefined) delete g.wx;
      else g.wx = prevWx;
    }
  });

  it('T4 spear thrusts piercing thunder_lance that triggers primary + 1-hop chained secondary sky-lightnings (capped, zero recursion)', () => {
    const eng = new GameEngine(() => 0.5);
    eng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo' });
    eng.weapons = [];
    eng.addOrMergeWeapon('spear', 4, false);
    eng.enemies = [];

    // 3 只敌人处于中距（超出纯近战 145px 但位于 T4 雷枪 210px 触发与 305px 枪芒射程内），彼此相距 90px
    const e1 = eng.spawnEnemyAt('golem', eng.playerX + 185, eng.playerY);
    const e2 = eng.spawnEnemyAt('golem', eng.playerX + 245, eng.playerY - 75);
    const e3 = eng.spawnEnemyAt('golem', eng.playerX + 245, eng.playerY + 75);
    const e4 = eng.spawnEnemyAt('golem', eng.playerX + 325, eng.playerY);
    for (const e of [e1, e2, e3, e4]) {
      e.hp = 5000;
      e.maxHp = 5000;
      e.speed = 0;
    }

    const idleInput = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };
    eng.weapons[0].cooldownTimer = 0;
    let sawLance = false;
    let maxBolts = 0;
    for (let f = 0; f < 30; f++) {
      eng.step(1 / 60, idleInput);
      if (eng.projectiles.some((p) => p.shape === 'thunder_lance')) sawLance = true;
      maxBolts = Math.max(maxBolts, eng.lightningBolts.length);
    }

    expect(sawLance).toBe(true);
    // 1 道主落雷 + 2 道传导弧 + 2 道副落雷 = 5 道闪电（严格单跳封顶，绝不无限递归）
    expect(maxBolts).toBeGreaterThanOrEqual(5);
    expect(maxBolts).toBeLessThanOrEqual(8);
    expect(e1.hp).toBeLessThan(5000);
    expect(e2.hp).toBeLessThan(5000);
    expect(e3.hp).toBeLessThan(5000);
  });

  it('T4 dagger throws crossed flame_daggers every 3rd swing, T4 scythe launches crimson_wave, and thunder_bomb emits emp_blast', () => {
    const idleInput = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };

    // 1. 疾风双刃 T4：第 3 斩甩出 2 道交叉炽焰飞刃
    const engDagger = new GameEngine(() => 0.5);
    engDagger.startNewRun('star_cat');
    engDagger.weapons = [];
    engDagger.addOrMergeWeapon('dagger', 4, false);
    engDagger.enemies = [];
    const dTarget = engDagger.spawnEnemyAt('golem', engDagger.playerX + 95, engDagger.playerY);
    dTarget.hp = 9999;
    dTarget.maxHp = 9999;
    dTarget.speed = 0;
    engDagger.weapons[0].shotsFired = 2;
    engDagger.weapons[0].cooldownTimer = 0;
    let sawFlameDaggers = 0;
    for (let f = 0; f < 15; f++) {
      engDagger.step(1 / 60, idleInput);
      sawFlameDaggers = Math.max(
        sawFlameDaggers,
        engDagger.projectiles.filter((p) => p.shape === 'flame_dagger').length,
      );
    }
    expect(sawFlameDaggers).toBe(2);

    // 2. 绯月镰刀 T4：挥砍推出穿透血月炎浪
    const engScythe = new GameEngine(() => 0.5);
    engScythe.startNewRun('star_cat');
    engScythe.weapons = [];
    engScythe.addOrMergeWeapon('scythe', 4, false);
    engScythe.enemies = [];
    const sTarget = engScythe.spawnEnemyAt('golem', engScythe.playerX + 145, engScythe.playerY);
    sTarget.hp = 9999;
    sTarget.maxHp = 9999;
    sTarget.speed = 0;
    engScythe.weapons[0].cooldownTimer = 0;
    let sawCrimsonWave = false;
    for (let f = 0; f < 15; f++) {
      engScythe.step(1 / 60, idleInput);
      if (engScythe.projectiles.some((p) => p.shape === 'crimson_wave')) sawCrimsonWave = true;
    }
    expect(sawCrimsonWave).toBe(true);

    // 3. 雷鸣手雷命中引爆专属 5 层 emp_blast
    const engBomb = new GameEngine(() => 0.5);
    engBomb.startNewRun('star_cat');
    engBomb.weapons = [];
    engBomb.addOrMergeWeapon('thunder_bomb', 4, false);
    engBomb.enemies = [];
    const bTarget = engBomb.spawnEnemyAt('golem', engBomb.playerX + 120, engBomb.playerY);
    bTarget.hp = 9999;
    bTarget.maxHp = 9999;
    bTarget.speed = 0;
    engBomb.weapons[0].cooldownTimer = 0;
    let sawEmpBlast = false;
    for (let f = 0; f < 30; f++) {
      engBomb.step(1 / 60, idleInput);
      if (engBomb.shockwaves.some((sw) => sw.kind === 'emp_blast')) sawEmpBlast = true;
    }
    expect(sawEmpBlast).toBe(true);
  });

  it('keeps WaveShaper saturation curve zero-centered (no DC offset) and quantizes Boss P1->P2->P3 transitions to musical beats', async () => {
    const sfx = new SoundEngine();
    const curve = sfx.getSaturationCurve();
    expect(curve.length).toBe(257);
    expect(curve[128]).toBe(0);
    for (let k = 1; k <= 128; k++) {
      expect(curve[128 + k]).toBeCloseTo(-curve[128 - k], 6);
    }

    const g = globalThis as unknown as {
      AudioContext?: unknown;
      window?: { location: { href: string } };
      fetch?: (url: string) => Promise<{
        ok: boolean;
        headers: { get: (k: string) => string };
        arrayBuffer: () => Promise<ArrayBuffer>;
      }>;
    };
    const prevAudioCtx = g.AudioContext;
    const prevWin = g.window;
    const prevFetch = g.fetch;

    const makeParam = () => ({
      value: 1,
      setValueAtTime: () => {},
      linearRampToValueAtTime: () => {},
      exponentialRampToValueAtTime: () => {},
      setTargetAtTime: () => {},
      cancelScheduledValues: () => {},
    });
    const makeNode = () => ({ connect: () => {}, disconnect: () => {} });
    const makeBuffer = (ch: number, len: number, sr: number) => ({
      numberOfChannels: ch,
      length: len,
      sampleRate: sr,
      duration: len / sr,
      getChannelData: () => new Float32Array(len),
    });

    const starts: Array<{ when: number; offset: number; loopStart: number; loopEnd: number }> = [];
    const fetchedUrls: string[] = [];
    let mockNow = 10.0;

    class MockBossAudioCtx {
      public state = 'running';
      public sampleRate = 44100;
      public destination = makeNode();
      public get currentTime() {
        return mockNow;
      }
      public resume() {
        return Promise.resolve();
      }
      public createGain() {
        return { ...makeNode(), gain: makeParam() };
      }
      public createDynamicsCompressor() {
        return {
          ...makeNode(),
          threshold: makeParam(),
          knee: makeParam(),
          ratio: makeParam(),
          attack: makeParam(),
          release: makeParam(),
        };
      }
      public createBuffer(ch: number, len: number, sr: number) {
        return makeBuffer(ch, len, sr);
      }
      public decodeAudioData(_buf: ArrayBuffer, okCb?: (b: ReturnType<typeof makeBuffer>) => void) {
        // 统一返回 9.0s 含首尾 0.25s 缓冲窗的解码音频（覆盖 endless_boss p1/p2/p3 全部时长）
        const decoded = makeBuffer(2, Math.round(9.0 * 44100), 44100);
        okCb?.(decoded);
        return Promise.resolve(decoded);
      }
      public createBufferSource() {
        const node = {
          ...makeNode(),
          buffer: null as ReturnType<typeof makeBuffer> | null,
          loop: false,
          loopStart: 0,
          loopEnd: 0,
          onended: null as null | (() => void),
          start: (when = 0, offset = 0) => {
            if (node.loop) {
              starts.push({ when, offset, loopStart: node.loopStart, loopEnd: node.loopEnd });
            }
          },
          stop: () => {},
        };
        return node;
      }
    }

    try {
      g.AudioContext = MockBossAudioCtx;
      g.window = { location: { href: 'https://cat-blade-brawl.gcrdev.top/' } };
      g.fetch = async (url: string) => {
        fetchedUrls.push(url);
        return {
          ok: true,
          headers: { get: () => 'audio/mpeg' },
          arrayBuffer: async () => new ArrayBuffer(4096),
        };
      };

      const bossSfx = new SoundEngine();
      bossSfx.unlockAudio();
      // 原子化切入无尽 Boss P1：只拉取 endless_boss_p1，且自动同时预载 p2 & p3（绝不误拉 menu/combat）
      bossSfx.setMusicState('endless', 'boss', 1);
      await new Promise((r) => setTimeout(r, 25));

      expect(fetchedUrls.some((u) => u.endsWith('/audio/bgm/endless_boss_p1.mp3'))).toBe(true);
      expect(fetchedUrls.some((u) => u.endsWith('/audio/bgm/endless_boss_p2.mp3'))).toBe(true);
      expect(fetchedUrls.some((u) => u.endsWith('/audio/bgm/endless_boss_p3.mp3'))).toBe(true);
      expect(fetchedUrls.some((u) => u.endsWith('/audio/bgm/endless_menu_p1.mp3'))).toBe(false);
      expect(starts).toHaveLength(1);
      expect(starts[0].when).toBeCloseTo(10.0, 3);
      expect(starts[0].offset).toBeCloseTo(BGM_MP3_PAD_SEC, 3);

      // 模拟播放到第 2 小节中间（2.1s 后，约第 4.55 拍），Boss 转入 P2
      const p1LoopDur = starts[0].loopEnd - starts[0].loopStart;
      mockNow = 12.1;
      bossSfx.setMusicState('endless', 'boss', 2);
      expect(starts).toHaveLength(2);
      // P2 应排程在下一拍（> mockNow，等待不超过 1 拍），且落点位于第 5 拍（5/16）而非跳回第 1 拍！
      const p2 = starts[1];
      const p2LoopDur = p2.loopEnd - p2.loopStart;
      expect(p2.when).toBeGreaterThan(mockNow);
      expect(p2.when - mockNow).toBeLessThanOrEqual(p1LoopDur / 16 + 0.05);
      expect(p2.offset).toBeCloseTo(BGM_MP3_PAD_SEC + (5 / 16) * p2LoopDur, 3);

      // 模拟玩家高爆发在下一拍到达前 0.02s 瞬间打进 P3：复用同一目标拍点无缝升级到 P3
      mockNow = 12.12;
      bossSfx.setMusicState('endless', 'boss', 3);
      expect(starts).toHaveLength(3);
      const p3 = starts[2];
      const p3LoopDur = p3.loopEnd - p3.loopStart;
      expect(p3.when).toBeCloseTo(p2.when, 4);
      expect(p3.offset).toBeCloseTo(BGM_MP3_PAD_SEC + (5 / 16) * p3LoopDur, 3);

      // 图鉴试听仍应立即从 Bar 1 Beat 1 起播
      mockNow = 15.0;
      bossSfx.previewTrack('endless', 'boss', 2);
      expect(starts).toHaveLength(4);
      expect(starts[3].when).toBeCloseTo(15.0, 3);
      expect(starts[3].offset).toBeCloseTo(BGM_MP3_PAD_SEC, 3);
    } finally {
      if (prevAudioCtx === undefined) delete g.AudioContext;
      else g.AudioContext = prevAudioCtx;
      if (prevWin === undefined) delete g.window;
      else g.window = prevWin;
      if (prevFetch === undefined) delete g.fetch;
      else g.fetch = prevFetch;
    }
  });

  it('renders all 12 regular mobs via zero-shadowBlur procedural mobRig across states & LOD and triggers attackSwing recoil', () => {
    const regularKinds = Object.values(ENEMIES)
      .filter((d) => !d.isBoss && !d.labOnly && d.kind !== 'loot_goblin')
      .map((d) => d.kind);
    expect(regularKinds).toHaveLength(12);

    let shadowBlurTouched = false;
    let gradientCreated = false;
    let drawCalls = 0;
    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      set shadowBlur(_v: number) {
        shadowBlurTouched = true;
      },
      createLinearGradient() {
        gradientCreated = true;
        return { addColorStop: () => {} };
      },
      createRadialGradient() {
        gradientCreated = true;
        return { addColorStop: () => {} };
      },
      save() {},
      restore() {},
      translate() {},
      rotate() {},
      scale() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      quadraticCurveTo() {},
      arc() {},
      ellipse() {},
      roundRect() {},
      fillRect() {
        drawCalls++;
      },
      strokeRect() {
        drawCalls++;
      },
      fill() {
        drawCalls++;
      },
      stroke() {
        drawCalls++;
      },
    } as unknown as CanvasRenderingContext2D;

    const states: Array<{ aiState: 'chase' | 'charge' | 'action'; attackSwing: number; col: string; compact: boolean }> = [
      { aiState: 'chase', attackSwing: 0, col: '#10b981', compact: false },
      { aiState: 'charge', attackSwing: 0, col: '#10b981', compact: false },
      { aiState: 'action', attackSwing: 0.62, col: '#ffffff', compact: false },
      { aiState: 'action', attackSwing: 0.35, col: '#7dd3fc', compact: true },
      { aiState: 'chase', attackSwing: 0, col: '#334155', compact: false },
    ];

    for (const kind of regularKinds) {
      const def = ENEMIES[kind];
      for (const st of states) {
        const mob = {
          id: 7,
          kind,
          x: 0,
          y: 0,
          vx: 40,
          vy: 0,
          knockVx: 0,
          knockVy: 0,
          radius: def.radius,
          hp: Math.round(def.baseHp * 0.4),
          maxHp: def.baseHp,
          speed: def.speed,
          damage: def.damage,
          goldDrop: def.goldDrop,
          facingX: 1 as const,
          walkPhase: 2.3,
          hitSquash: 0,
          flashTimer: st.col === '#ffffff' ? 0.08 : 0,
          attackSwing: st.attackSwing,
          aiState: st.aiState,
          aiTimer: 0.25,
          aimAngle: 0,
          cloakAlpha: st.aiState === 'charge' ? 0.24 : 1,
          isBoss: false,
        };
        const handled = drawLiveMobRig(mockCtx, mob, def.radius, st.col, 1.8, st.compact);
        expect(handled).toBe(true);
      }
    }
    expect(drawCalls).toBeGreaterThan(200);
    // 严格遵守 120 FPS 性能铁律：98 怪海下零 shadowBlur、零每怪 Gradient GC 分配
    expect(shadowBlurTouched).toBe(false);
    expect(gradientCreated).toBe(false);

    // 验证 samurai 近身挥刀与 golem 近身重砸在 GameEngine 中能正常触发 3 阶段 attackSwing
    const eng = new GameEngine(() => 0.5);
    eng.startNewRun('star_cat');
    eng.weapons = [];
    eng.enemies = [];
    const sam = eng.spawnEnemyAt('samurai', eng.playerX + 38, eng.playerY);
    sam.aiTimer = 0;
    const gol = eng.spawnEnemyAt('golem', eng.playerX - 42, eng.playerY);
    gol.aiTimer = 0;
    eng.step(0.02, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(sam.attackSwing).toBeGreaterThan(0.8);
    expect(gol.attackSwing).toBeGreaterThan(0.8);
  });

  it('supports deterministic balance simulation, endless wave jumping, telemetry ledger & multi-wave sweep', async () => {
    const {
      SIM_BUILD_PRESETS,
      applySimBuildToEngine,
      cloneBuildConfig,
      createSeededRng,
      diffSnapshots,
      formatSweepReportMarkdown,
      runEndlessSweepSim,
      runHeadlessWaveSim,
    } = await import('../src/dev/BalanceSimulator');

    // 1. 验证任意无尽跳波 + 自由配装（6槽武器+阶数+超限+圣遗物+持有金币黄金壁垒）
    const cfg50 = cloneBuildConfig(SIM_BUILD_PRESETS.endgame_hp_scale_w50);
    const eng = new GameEngine(createSeededRng(cfg50.seed));
    applySimBuildToEngine(eng, cfg50);
    expect(eng.endlessMode).toBe(true);
    expect(eng.waveIndex).toBe(49); // 第 50 层
    expect(eng.endlessBossKills).toBe(9); // 前 49 层共经历 9 次 Boss
    expect(eng.weapons).toHaveLength(6);
    expect(eng.weapons.every((w) => w.tier === 4 && w.overclockLevel === 10)).toBe(true);
    expect(eng.stats.phaseShieldMax).toBe(3);
    expect(eng.playerShieldCharges).toBe(3);
    expect(eng.stats.hpToDamageRatio).toBeCloseTo(0.07, 4);
    expect(eng.stats.maxHp).toBeGreaterThan(500);

    // 2. 固定种子确定性复现（同一配置两次跑 Boss 木桩结果完全一致）
    const dummyCfg = {
      ...cloneBuildConfig(SIM_BUILD_PRESETS.crit_katana_w30),
      scenario: 'dummy_boss' as const,
      controlMode: 'stationary' as const,
    };
    const r1 = runHeadlessWaveSim(dummyCfg, 6);
    const r2 = runHeadlessWaveSim(dummyCfg, 6);
    expect(r1.snapshot.totalEffectiveDamage).toBeGreaterThan(5000);
    expect(r1.snapshot.totalEffectiveDamage).toBe(r2.snapshot.totalEffectiveDamage);
    expect(r1.snapshot.effectiveDps).toBeCloseTo(r2.snapshot.effectiveDps, 4);
    expect(r1.snapshot.sources.length).toBeGreaterThanOrEqual(2);
    expect(r1.snapshot.ehp).toBeGreaterThan(r1.snapshot.maxHp);

    // 3. 多波段无尽扫描 + A/B 对比 + Markdown 报告导出
    const sweepCfg = cloneBuildConfig(SIM_BUILD_PRESETS.mid_w15);
    const sweep = runEndlessSweepSim(sweepCfg, [5, 10], 45);
    expect(sweep.rows).toHaveLength(2);
    expect(sweep.highestClearedWave).toBeGreaterThanOrEqual(5);
    expect(sweep.avgEffectiveDps).toBeGreaterThan(100);
    const diff = diffSnapshots(sweep.rows[0].snapshot, sweep.rows[1].snapshot);
    expect(Number.isFinite(diff.effectiveDpsDeltaPct)).toBe(true);
    const md = formatSweepReportMarkdown(sweep, sweepCfg);
    expect(md).toContain('数值模拟报告');
    expect(md).toContain('| W5 |');
    expect(md).toContain('| W10 |');
  });

  it('implements V1.29 pure percentage armor, zero-fake boss phase gate, crit lifesteal ICD/cap, W31+ smooth endless & uncapped chapter/endless sim', async () => {
    const {
      SIM_BUILD_PRESETS,
      applySimBuildToEngine,
      cloneBuildConfig,
      createSeededRng,
      runChapterSweepSim,
    } = await import('../src/dev/BalanceSimulator');

    // 1. 纯百分比护甲（护甲 300 面对 100 伤为 75% 减伤 = 25 伤，不再被旧固定兜底打成 1 伤）
    const armorEng = new GameEngine(() => 0.99);
    armorEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false });
    armorEng.stats.armor = 300;
    armorEng.stats.dodgeChance = 0;
    armorEng.stats.maxHp = 200;
    armorEng.playerHp = 200;
    armorEng.playerInvincibleTimer = 0;
    armorEng.enemies = [];
    const hitMob = armorEng.spawnEnemyAt('samurai', armorEng.playerX, armorEng.playerY, false);
    hitMob.damage = 100;
    armorEng.step(0.02, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(armorEng.playerHp).toBe(175);

    // 2. 无尽 W31+ 线性物价与连续性（W30 连续衔接，W100 物价远低于旧版指数崩盘价）
    const econ = new GameEngine(() => 0.5);
    econ.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    econ.waveIndex = 29;
    const p30 = econ.getInflatedShopPrice(20);
    econ.waveIndex = 99;
    const p100 = econ.getInflatedShopPrice(20);
    expect(p30).toBeGreaterThan(350);
    expect(p100).toBe(Math.round(p30 * (1 + 0.025 * 70)));
    expect(p100).toBeLessThan(2000);

    // 3. 无尽 W31+ 锚定平滑幂曲线 + 无 120 波上限（支持直接跳 W150）
    const cfg150 = { ...cloneBuildConfig(SIM_BUILD_PRESETS.endgame_hp_scale_w50), waveNumber: 150 };
    const eng150 = new GameEngine(createSeededRng(cfg150.seed));
    applySimBuildToEngine(eng150, cfg150);
    expect(eng150.waveIndex).toBe(149);
    expect(eng150.endlessBossKills).toBe(29);
    const boss150 = eng150.getActiveBoss();
    expect(boss150).toBeDefined();
    expect(Number.isFinite(boss150!.maxHp)).toBe(true);

    // 4. 普通章节全波扫测（自动适配章节总波数，CH.01 = 12 波）
    const chSweep = runChapterSweepSim(
      { ...cloneBuildConfig(SIM_BUILD_PRESETS.newbie_ch1), chapterId: 'bamboo', endless: false },
      15,
    );
    expect(chSweep.rows).toHaveLength(12);
    expect(chSweep.modeLabel).toContain('CH.01');
  });

  it('implements V1.30 22-track radio BGM, 24 categorized tiered achievements, and progressive chapter/endless unlock ladder', () => {
    // 1. 音乐系统：2 首新增高燃战曲 + 6 首无尽轮播池 + 22 首静态 MP3 清单
    expect(BONUS_COMBAT_CATALOG).toHaveLength(2);
    expect(ENDLESS_COMBAT_RADIO_POOL).toHaveLength(6);
    expect(ENDLESS_COMBAT_RADIO_POOL).toContain('neon_rush');
    expect(ENDLESS_COMBAT_RADIO_POOL).toContain('crimson_storm');
    const specs = listAllBgmTrackSpecs();
    expect(specs.some((s) => s.fileName === 'neon_rush_combat_p1.mp3')).toBe(true);
    expect(specs.some((s) => s.fileName === 'crimson_storm_combat_p1.mp3')).toBe(true);

    // 2. 24 项分级分类成就 + 技巧攻坚 / 无尽深渊 / 构筑大师触发校验
    const map = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    const store = new ProgressStore(backend, () => '2026-12-05');
    const initialMs = store.getMilestoneStates();
    expect(initialMs).toHaveLength(108);
    const categories = new Set(initialMs.map((m) => m.def.category));
    expect(categories).toEqual(new Set(MILESTONE_CATEGORY_ORDER));

    // 模拟高难无复活通关 CH.02 + 满 6 羁绊 + 六柄 T4 + 超频 +10 + 180 连击
    store.recordRunResult(2600, 15, true, 180, {
      chapterId: 'shrine',
      revivedThisRun: false,
      maxSynergyLevel: 6,
      t4WeaponCount: 6,
      maxOverclockLevel: 10,
    });
    const afterChallenge = store.getMilestoneStates();
    expect(afterChallenge.find((m) => m.def.id === 'ms_no_revive_high')?.completed).toBe(true);
    expect(afterChallenge.find((m) => m.def.id === 'ms_six_synergy')?.completed).toBe(true);
    expect(afterChallenge.find((m) => m.def.id === 'ms_six_t4')?.completed).toBe(true);
    expect(afterChallenge.find((m) => m.def.id === 'ms_overclock_5')?.completed).toBe(true);
    expect(afterChallenge.find((m) => m.def.id === 'ms_combo_100')?.completed).toBe(true);

    // 3. 阶梯式角色/皮肤条件解锁：CH.02 通关解锁星穹双枪兔，无尽 W50/W80 解锁终极荣誉皮肤；广告直解仍可用
    expect(store.isHeroUnlocked('cyber_rabbit')).toBe(true);
    expect(store.isHeroUnlocked('frost_blade')).toBe(true); // 2600 >= 1500
    expect(store.isHeroUnlocked('shadow_king')).toBe(false); // 需通关 CH.03 或看 2 次广告
    expect(store.isSkinUnlocked('shadow_king_crimson')).toBe(false);

    const endlessRun50 = store.recordRunResult(400, 50, false, 120, { chapterId: 'bamboo', endless: true });
    expect(endlessRun50.newSkins).toContain('mecha_cat_obsidian');
    expect(store.isSkinUnlocked('shadow_king_crimson')).toBe(false);

    const endlessRun80 = store.recordRunResult(600, 80, false, 160, { chapterId: 'bamboo', endless: true });
    expect(endlessRun80.newSkins).toContain('shadow_king_crimson');
    expect(store.isSkinUnlocked('shadow_king_crimson')).toBe(true);

    // 广告直解通道 100% 保留（V1.51 克制门槛：玉兔鎏金 1 次广告直解）
    const adSkin1 = store.recordSkinAdWatch('cyber_rabbit_moon');
    expect(adSkin1.unlocked).toBe(true);
    expect(store.isSkinUnlocked('cyber_rabbit_moon')).toBe(true);
  });

  it('implements V1.31 lab calibration (EHP damageTakenMult, 3rd-elite heal telemetry, fixed seed, legal validation, continuous sim) & endgame pacing', async () => {
    const {
      CombatLedger,
      SIM_BUILD_PRESETS,
      applySimBuildToEngine,
      cloneBuildConfig,
      runContinuousProgressionSim,
      sanitizeSimBuild,
      validateSimBuild,
    } = await import('../src/dev/BalanceSimulator');

    // 1. 构筑合法性校验与一键合规修正
    const illegal = cloneBuildConfig(SIM_BUILD_PRESETS.endgame_hp_scale_w50);
    illegal.endless = false;
    illegal.weapons[0].tier = 2;
    illegal.weapons[0].overclock = 5;
    illegal.blessings.endless_phase_shield = 5;
    const vBad = validateSimBuild(illegal);
    expect(vBad.isLegal).toBe(false);
    expect(vBad.violations.length).toBeGreaterThanOrEqual(3);
    const sanitized = sanitizeSimBuild(illegal);
    expect(validateSimBuild(sanitized).isLegal).toBe(true);

    // 2. 实验室 EHP 纳入 damageTakenMult + 实机固定种子可复现 + Boss 单体 DPS 独立统计
    const engA = new GameEngine();
    const engB = new GameEngine();
    const cfg = cloneBuildConfig(SIM_BUILD_PRESETS.mid_w15);
    cfg.blessings.endless_blood_oath = 2; // damageTakenMult = 1.15^2 = 1.3225
    applySimBuildToEngine(engA, cfg);
    applySimBuildToEngine(engB, cfg);
    const ledgerA = new CombatLedger();
    ledgerA.reset(engA.stats.maxHp);
    engA.onCombatTelemetry = (ev) => ledgerA.record(ev);
    const idleInput = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };
    for (let i = 0; i < 15; i++) {
      engA.step(1 / 60, idleInput);
      engB.step(1 / 60, idleInput);
      ledgerA.advanceTime(1 / 60, engA);
    }
    expect(engA.enemies.length).toBe(engB.enemies.length);
    const snapA = ledgerA.getSnapshot(engA, cfg);
    expect(snapA.damageTakenMult).toBeCloseTo(1.2, 3);
    const expectedEhp = Math.round(
      engA.stats.maxHp /
        Math.max(0.05, (1 - engA.getEffectiveArmorReductionPct()) * (1 - engA.getEffectiveDodgeChance()) * engA.stats.damageTakenMult),
    );
    expect(snapA.ehp).toBe(expectedEhp);

    // 3. 第 3 只精英回血必须完整上报 heal 遥测（不再漏记为 0）
    const healEng = new GameEngine(() => 0.5);
    healEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    healEng.startWave(8);
    healEng.playerHp = 20;
    const healLedger = new CombatLedger();
    healLedger.reset(healEng.stats.maxHp);
    healEng.onCombatTelemetry = (ev) => healLedger.record(ev);
    // 连续击杀 3 只精英（前 2 只掉宝箱，第 3 只触发赏金回血并上报 encounter 治疗遥测）
    healEng.weapons = [];
    for (let k = 0; k < 3; k++) {
      const el = healEng.spawnEnemyAt('samurai', healEng.playerX + 180, healEng.playerY, true);
      el.hp = 0;
      healEng.step(0.02, idleInput);
    }
    const healSnap = healLedger.getSnapshot(healEng);
    expect(healSnap.healBySource.encounter).toBeGreaterThan(0);

    // 4. V1.31 正式数值：重复常规祝福第 3 层起平滑递减 + 暴击溢出转爆伤 + 星核 2.0× 基伤软封顶 + 相位盾每波充能 +1
    const balEng = new GameEngine(() => 0.5);
    balEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    const hp0 = balEng.stats.maxHp;
    balEng.grantBlessingForSim('blessing_aegis');
    const gain1 = balEng.stats.maxHp - hp0;
    balEng.grantBlessingForSim('blessing_aegis');
    const gain2 = balEng.stats.maxHp - hp0 - gain1;
    balEng.grantBlessingForSim('blessing_aegis');
    const gain3 = balEng.stats.maxHp - hp0 - gain1 - gain2;
    expect(gain1).toBe(40);
    expect(gain2).toBe(gain1); // 第 1~2 层 100% 满额，普通章 0 影响
    expect(gain3).toBeLessThan(gain1); // 第 3 层起递减

    expect(balEng.getEffectiveCritDamageMult(0.8)).toBe(2);
    expect(balEng.getEffectiveCritDamageMult(1.5)).toBeCloseTo(2.325, 3);
    expect(balEng.getEffectiveCritDamageMult(4.0)).toBe(3);

    balEng.stats.hpToDamageRatio = 0.07;
    balEng.stats.maxHp = 3000;
    expect(balEng.getHpToBaseDamageBonus(24)).toBeLessThanOrEqual(36);

    // V1.32 常态移速软封顶（<=450 满额、>450 保留 25%、封顶 550 px/s）与 W31~50 无尽 Boss 血量平滑过渡 85%
    balEng.stats.moveSpeed = 420;
    expect(balEng.getEffectiveMoveSpeed()).toBeCloseTo(420, 2);
    balEng.stats.moveSpeed = 650;
    expect(balEng.getEffectiveMoveSpeed()).toBeCloseTo(500, 2);
    balEng.stats.moveSpeed = 1200;
    expect(balEng.getEffectiveMoveSpeed()).toBe(550);
    // 狂契三层加算精确 +30%（1.30×）
    balEng.grantBlessingForSim('endless_blood_oath');
    balEng.grantBlessingForSim('endless_blood_oath');
    balEng.grantBlessingForSim('endless_blood_oath');
    expect(balEng.stats.damageTakenMult).toBeCloseTo(1.3, 4);
    // 无尽 W30 Boss 与普通怪倍率一致，W50 起 Boss 平滑降至同级曲线的 85%
    expect(getEndlessScaling(29, 5, 'boss').hpMult).toBeCloseTo(getEndlessScaling(29, 5, 'normal').hpMult, 4);
    expect(getEndlessScaling(49, 9, 'boss').hpMult / getEndlessScaling(49, 9, 'normal').hpMult).toBeCloseTo(0.85, 3);

    // V1.48 相位盾：每波开场直接回满全部相位护盾层数（3 层圣遗物每波直接回满 3 层）
    balEng.grantBlessingForSim('endless_phase_shield');
    balEng.grantBlessingForSim('endless_phase_shield');
    balEng.grantBlessingForSim('endless_phase_shield');
    balEng.playerShieldCharges = 1;
    balEng.startWave(5);
    expect(balEng.playerShieldCharges).toBe(3);

    // 5. 连续成长模拟确定性复现（同种子 W1->W5 结果一致）
    const r1 = runContinuousProgressionSim({ heroId: 'shadow_king', endless: true, talentPreset: 'max', masteryLevel: 5, seed: 17, targetWave: 5 });
    const r2 = runContinuousProgressionSim({ heroId: 'shadow_king', endless: true, talentPreset: 'max', masteryLevel: 5, seed: 17, targetWave: 5 });
    expect(r1.highestClearedWave).toBe(r2.highestClearedWave);
    expect(r1.finalMaxHp).toBe(r2.finalMaxHp);
    expect(r1.finalItemCount).toBe(r2.finalItemCount);
  });

  it('enforces P0/P1 build input validation, fixed-step 60Hz/120Hz zero-drift, dynamic diminishing blessing preview & mistake recovery probe', async () => {
    const {
      applySimBuildToEngine,
      CombatLedger,
      parseSimBuildJson,
      runMultiSeedContinuousSim,
      sanitizeSimBuild,
      SIM_BUILD_PRESETS,
      validateSimBuild,
    } = await import('../src/dev/BalanceSimulator');

    // 1. 严格输入校验：拦截 T5 武器、无效 ID、负数道具、小数祝福、非法波次与损坏 JSON
    const badCfg = {
      ...SIM_BUILD_PRESETS.endgame_hp_scale_w50,
      heroId: 'unknown_hero' as never,
      waveNumber: 30.5,
      heldGold: -50,
      weapons: [
        { defId: 'katana', tier: 5 as never, overclock: 2 },
        { defId: 'nonexistent_weapon', tier: 2 as never, overclock: 0 },
      ],
      items: {
        steel_plate: -3,
        invalid_item: 2,
      },
      blessings: {
        blessing_aegis: 2.7,
        invalid_blessing: 1,
      },
    };
    const vBad = validateSimBuild(badCfg);
    expect(vBad.isLegal).toBe(false);
    expect(vBad.violations.some((m) => m.includes('T1~T4'))).toBe(true);
    expect(vBad.violations.some((m) => m.includes('无效武器 ID'))).toBe(true);
    expect(vBad.violations.some((m) => m.includes('非负有限整数'))).toBe(true);
    expect(vBad.violations.some((m) => m.includes('无效祝福 ID'))).toBe(true);

    // 一键合规必须彻底清洗为 100% 合法构筑，且原始非法配置直接送入引擎也不崩溃
    const cleaned = sanitizeSimBuild(badCfg);
    expect(validateSimBuild(cleaned).isLegal).toBe(true);
    expect(cleaned.weapons).toHaveLength(1);
    expect(cleaned.weapons[0].tier).toBe(4);
    expect(cleaned.items.steel_plate).toBeUndefined();
    expect(cleaned.blessings.blessing_aegis).toBe(2);
    expect(cleaned.blessings.invalid_blessing).toBeUndefined();

    const safeEng = new GameEngine(() => 0.5);
    expect(() => applySimBuildToEngine(safeEng, badCfg)).not.toThrow();
    expect(safeEng.weapons[0].tier).toBe(4);

    // 外部异常 JSON 安全解析不抛异常
    const parsedBroken = parseSimBuildJson('{ bad json');
    expect(parsedBroken.ok).toBe(false);
    const parsedIllegal = parseSimBuildJson(JSON.stringify(badCfg));
    expect(parsedIllegal.ok).toBe(true);
    if (parsedIllegal.ok) {
      expect(parsedIllegal.validation.isLegal).toBe(false);
    }

    // 2. 固定 1/60s 逻辑步长累加器：60Hz 与 120Hz 渲染循环在 6 秒内产生 0.00% 比特级一致伤害
    const runFixedAccum = (frameHz: number, totalSec: number) => {
      const eng = new GameEngine(() => 0.5);
      const cfg = { ...SIM_BUILD_PRESETS.frost_thunder_w30, scenario: 'dummy_boss' as const, seed: 17 };
      applySimBuildToEngine(eng, cfg);
      const ledger = new CombatLedger();
      ledger.reset(eng.stats.maxHp);
      eng.onCombatTelemetry = (ev) => ledger.record(ev);
      const FIXED_DT = 1 / 60;
      const frameDt = 1 / frameHz;
      const idle = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };
      let accum = 0;
      const frames = Math.round(totalSec * frameHz);
      for (let f = 0; f < frames; f++) {
        accum += frameDt;
        while (accum >= FIXED_DT - 1e-9) {
          accum -= FIXED_DT;
          eng.step(FIXED_DT, idle);
          ledger.advanceTime(FIXED_DT, eng);
        }
      }
      return ledger.getSnapshot(eng, cfg).totalRawDamage;
    };
    const dmg60 = runFixedAccum(60, 6);
    const dmg120 = runFixedAccum(120, 6);
    expect(dmg60).toBeGreaterThan(1000);
    expect(dmg120).toBe(dmg60);

    // 3. 祝福卡动态收益预览与实际应用 100% 单一事实来源一致（第 3 次量子圣盾精确 +29 血 / +2 甲 / 72%）
    const prevEng = new GameEngine(() => 0.5);
    prevEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    prevEng.grantBlessingForSim('blessing_aegis');
    prevEng.grantBlessingForSim('blessing_aegis');
    const preview3 = prevEng.getNextBlessingPreview('blessing_aegis')!;
    expect(preview3.isDiminished).toBe(true);
    expect(preview3.nextStack).toBe(3);
    expect(preview3.scale).toBeCloseTo(0.8, 4);
    expect(preview3.effectiveEffects.maxHp).toBe(32);
    expect(preview3.effectiveEffects.armor).toBe(2);
    expect(prevEng.getBlessingDiminishScale(BLESSINGS.find((b) => b.id === 'blessing_aegis')!, 10)).toBeCloseTo(0.5, 4);

    const hpBefore3 = prevEng.stats.maxHp;
    const armorBefore3 = prevEng.stats.armor;
    prevEng.grantBlessingForSim('blessing_aegis');
    expect(prevEng.stats.maxHp - hpBefore3).toBe(preview3.effectiveEffects.maxHp);
    expect(prevEng.stats.armor - armorBefore3).toBe(preview3.effectiveEffects.armor);

    // 4. 狂契分组 (maxPactStacks=0)、单次失误探针与多种子汇总器工作正常
    const multi = runMultiSeedContinuousSim({
      heroId: 'shadow_king',
      seeds: [17, 29],
      endless: true,
      talentPreset: 'max',
      masteryLevel: 5,
      targetWave: 10,
      maxPactStacks: 0,
      mistakeProbeWaves: [5],
    });
    expect(multi.runs).toHaveLength(2);
    expect(multi.runs.every((r) => r.finalPactStacks === 0)).toBe(true);
    expect(multi.mistakeProbeCount).toBe(2);
    expect(multi.runs[0].bossFights.length).toBeGreaterThanOrEqual(1);
    expect(multi.slowestBoss).not.toBeNull();
  });

  it('fixes 90/120Hz FixedStepAccumulator launch/restart/slow-mo, Burn DoT lethal Boss settlement (exactly-once), and formal player hit probe', async () => {
    const {
      applySimBuildToEngine,
      CombatLedger,
      FixedStepAccumulator,
      SIM_BUILD_PRESETS,
    } = await import('../src/dev/BalanceSimulator');

    // 1. 共享 FixedStepAccumulator：60Hz / 90Hz / 120Hz 启动、重开与慢速播放(0.25x)绝不卡死在 t=0，且跨帧率伤害 0.00% 漂移
    const runSharedStepper = (frameHz: number, totalSec: number, timeScale = 1, restartMidway = false) => {
      const eng = new GameEngine(() => 0.5);
      const cfg = { ...SIM_BUILD_PRESETS.frost_thunder_w30, scenario: 'dummy_boss' as const, seed: 17 };
      const ledger = new CombatLedger();
      const stepper = new FixedStepAccumulator(1 / 60);
      const idle = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };
      const launch = () => {
        stepper.reset();
        applySimBuildToEngine(eng, cfg);
        ledger.reset(eng.stats.maxHp);
        eng.onCombatTelemetry = (ev) => ledger.record(ev);
      };
      launch();
      if (restartMidway) {
        // 先在目标高刷下跑 1 秒，再显式重开校验重置后仍可正常推进
        for (let f = 0; f < frameHz; f++) {
          stepper.advance((1 / frameHz) * timeScale, (dt) => {
            eng.step(dt, idle);
            ledger.advanceTime(dt, eng);
          });
        }
        launch();
      }
      const frames = Math.round((totalSec / timeScale) * frameHz);
      for (let f = 0; f < frames; f++) {
        stepper.advance((1 / frameHz) * timeScale, (dt) => {
          eng.step(dt, idle);
          ledger.advanceTime(dt, eng);
        });
      }
      return {
        elapsedSec: eng.elapsedSec,
        totalRawDamage: ledger.getSnapshot(eng, cfg).totalRawDamage,
      };
    };

    const r60 = runSharedStepper(60, 6);
    const r90 = runSharedStepper(90, 6);
    const r120 = runSharedStepper(120, 6);
    const r120Restart = runSharedStepper(120, 6, 1, true);
    const r120SlowMo = runSharedStepper(120, 1.5, 0.25);

    expect(r60.elapsedSec).toBeCloseTo(6, 2);
    expect(r90.elapsedSec).toBeCloseTo(6, 2);
    expect(r120.elapsedSec).toBeCloseTo(6, 2);
    expect(r120Restart.elapsedSec).toBeCloseTo(6, 2);
    expect(r120SlowMo.elapsedSec).toBeCloseTo(1.5, 2);
    expect(r60.totalRawDamage).toBeGreaterThan(1000);
    expect(r90.totalRawDamage).toBe(r60.totalRawDamage);
    expect(r120.totalRawDamage).toBe(r60.totalRawDamage);
    expect(r120Restart.totalRawDamage).toBe(r60.totalRawDamage);
    expect(r120SlowMo.totalRawDamage).toBeGreaterThan(0);

    // 2. 灼烧尾刀击败 Boss 最小复现：必须当帧完成正式击杀结算（遥测、总击杀、武器击杀、掉落与死亡演出），且过波时不重复结算
    const burnEng = new GameEngine(() => 0.5);
    burnEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    burnEng.startWave(4); // 第 5 层 Boss 波
    burnEng.weapons = []; // 卸载武器，确保仅由灼烧 DoT 造成尾刀
    const boss = burnEng.getActiveBoss()!;
    expect(boss).toBeTruthy();
    boss.bossPhase = 3; // 越过锁血门槛
    boss.hp = 5;
    boss.burnTimer = 2.0;
    boss.burnDps = 40;
    boss.burnTickAccum = 0.49;
    boss.lastHitWeaponDefId = 'katana';

    let bossKillTelemetries = 0;
    burnEng.onCombatTelemetry = (ev) => {
      if (ev.kind === 'kill' && ev.targetRole === 'boss') bossKillTelemetries += 1;
    };
    const killsBefore = burnEng.totalKills;
    const katanaKillsBefore = burnEng.weaponKillsThisRun.katana ?? 0;
    const idle = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };

    burnEng.step(1 / 60, idle);
    expect(bossKillTelemetries).toBe(1);
    expect(burnEng.totalKills).toBe(killsBefore + 1);
    expect(burnEng.weaponKillsThisRun.katana).toBe(katanaKillsBefore + 1);
    expect(burnEng.bossDeathLingerTimer).toBeGreaterThan(0);
    expect(burnEng.pickups.length).toBeGreaterThan(0);

    // 继续步进过完 1.65s 死亡演出并进入过波结算，Boss 击杀数必须严格保持 1（绝不重复结算）
    for (let s = 0; s < 140; s++) {
      if (burnEng.phase !== 'combat') break;
      burnEng.step(1 / 60, idle);
    }
    expect(bossKillTelemetries).toBe(1);
    expect(burnEng.phase).not.toBe('combat');

    // 3. 失误探针复用正式受击链 applyControlledPlayerHitForSim：严格按 scaledRaw -> armorPct 取整，保留 0.72s 受击无敌帧与遥测
    const hitEng = new GameEngine(() => 0.01); // 极小 rng，若未强制跳过闪避必定闪避
    hitEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: true });
    hitEng.stats.dodgeChance = 0.5;
    hitEng.stats.armor = 18; // 精确 50% 减伤
    hitEng.stats.damageTakenMult = 1.3;
    hitEng.stats.maxHp = 800;
    hitEng.playerHp = 800;
    hitEng.playerShieldCharges = 2;
    let recordedHitTaken = -1;
    hitEng.onCombatTelemetry = (ev) => {
      if (ev.kind === 'player_hit' && !ev.dodged && !ev.shielded) recordedHitTaken = ev.taken;
    };
    const hitRes = hitEng.applyControlledPlayerHitForSim(1001, {
      bypassShield: true,
      bypassDodge: true,
      bypassInvuln: true,
    });
    const expectedScaled = Math.round(1001 * 1.3);
    const expectedTaken = Math.max(1, Math.round(expectedScaled * (1 - 18 / 36)));
    expect(hitEng.playerShieldCharges).toBe(0);
    expect(hitRes.dodged).toBe(false);
    expect(hitRes.shielded).toBe(false);
    expect(hitRes.taken).toBe(expectedTaken);
    expect(recordedHitTaken).toBe(expectedTaken);
    expect(hitEng.playerInvincibleTimer).toBeCloseTo(0.72, 2);
  });

  it('implements V1.33 108-achievement Starlight Honors system (unique IDs, 24 legacy preserved, V4->V5 migration, live trackers, ranks/titles & next-goal hint)', () => {
    // 1. 严格 108 项唯一成就、6 大分类配比、6 项隐藏功勋、防通胀星尘预算、24 项原 ID 100% 保留、零敏感词
    expect(MILESTONES).toHaveLength(108);
    expect(new Set(MILESTONES.map((m) => m.id)).size).toBe(108);
    const byCat = Object.fromEntries(
      MILESTONE_CATEGORY_ORDER.map((c) => [c, MILESTONES.filter((m) => m.category === c).length]),
    );
    expect(byCat).toEqual({
      heroes: 18,
      arsenal: 24,
      combat: 14,
      challenge: 16,
      builds: 16,
      endless: 20,
    });
    const secrets = MILESTONES.filter((m) => m.secret);
    expect(secrets).toHaveLength(6);
    for (const s of secrets) {
      expect(s.secretHint && s.secretHint.length > 5).toBe(true);
    }

    const legacy24Ids = [
      'ms_kills_300',
      'ms_kills_1500',
      'ms_kills_5000',
      'ms_kills_20000',
      'ms_combo_100',
      'ms_combo_250',
      'ms_clear_bamboo',
      'ms_clear_shrine',
      'ms_clear_void',
      'ms_no_revive_high',
      'ms_six_synergy',
      'ms_six_t4',
      'ms_total_clears_5',
      'ms_endless_15',
      'ms_endless_30',
      'ms_endless_50',
      'ms_endless_80',
      'ms_overclock_5',
      'ms_codex_weapons',
      'ms_codex_enemies',
      'ms_codex_blessings',
      'ms_all_heroes',
      'ms_heirloom_1',
      'ms_heirloom_4',
    ];
    const allIds = new Set(MILESTONES.map((m) => m.id));
    for (const oldId of legacy24Ids) {
      expect(allIds.has(oldId)).toBe(true);
    }

    const totalStardustPool = MILESTONES.reduce((acc, m) => acc + m.rewardStardust, 0);
    expect(totalStardustPool).toBeGreaterThanOrEqual(22000);
    expect(totalStardustPool).toBeLessThanOrEqual(34000);

    const achText = MILESTONES.map((m) => `${m.title} ${m.desc} ${m.secretHint ?? ''}`).join(' ');
    for (const banned of ['武士骨兵', '骷髅', '黑市', '死光', '血月', '血铸', '初号紫机']) {
      expect(achText).not.toContain(banned);
    }

    // 2. V4 老存档无损迁移到 V5：已领老成就保留、老数据自动追溯点亮新段位与新成就
    const mem = new Map<string, string>();
    const backend: StorageBackend = {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => mem.set(k, v),
    };
    mem.set(
      'cat_blade_brawl_progress_v1',
      JSON.stringify({
        version: 4,
        selectedHeroId: 'star_cat',
        unlockedHeroIds: ['star_cat', 'flame_fox', 'mecha_cat', 'frost_blade', 'cyber_rabbit', 'shadow_king'],
        unlockedSkinIds: HERO_SKINS.slice(0, 6).map((s) => s.id),
        totalKills: 55000,
        bestComboEver: 520,
        totalClears: 21,
        clearedChapters: ['bamboo', 'shrine', 'void'],
        bestEndlessWave: 105,
        bestOverclockEver: 11,
        claimedMilestoneIds: ['ms_kills_300', 'ms_clear_bamboo'],
        weaponMastery: {
          katana: { kills: 500, maxTier: 4, level: 5 },
          crossbow: { kills: 400, maxTier: 4, level: 5 },
        },
        talents: {
          vitality: 12,
          might: 12,
          agility: 10,
          fortune: 10,
          focus: 10,
          haste: 10,
        },
      }),
    );
    const migrated = new ProgressStore(backend, () => '2026-12-06');
    const snap = migrated.getSnapshot();
    expect(snap.version).toBe(6);
    expect(snap.claimedMilestoneIds).toContain('ms_kills_300');
    expect(snap.claimedMilestoneIds).toContain('ms_clear_bamboo');
    const migMs = migrated.getMilestoneStates();
    expect(migMs.find((m) => m.def.id === 'ms_kills_50000')?.completed).toBe(true);
    expect(migMs.find((m) => m.def.id === 'ms_combo_500')?.completed).toBe(true);
    expect(migMs.find((m) => m.def.id === 'ms_endless_100')?.completed).toBe(true);
    expect(migMs.find((m) => m.def.id === 'ms_overclock_10')?.completed).toBe(true);
    expect(migMs.find((m) => m.def.id === 'ms_heirloom_w_katana')?.completed).toBe(true);
    expect(migMs.find((m) => m.def.id === 'ms_skins_6')?.completed).toBe(true);
    expect(migMs.find((m) => m.def.id === 'ms_max_all_talents')?.completed).toBe(true);

    // 段位与可佩戴称号切换校验
    const rankInfo = migrated.getAchievementRankInfo();
    expect(rankInfo.points).toBeGreaterThanOrEqual(400);
    expect(rankInfo.currentRank.rank).toBeGreaterThanOrEqual(3);
    const targetTitle = rankInfo.unlockedTitles[rankInfo.unlockedTitles.length - 1];
    expect(migrated.equipTitle(targetTitle.titleId)).toBe(true);
    expect(migrated.getAchievementRankInfo().equippedTitle.titleId).toBe(targetTitle.titleId);
    // 未解锁最高段位称号禁止装备
    const lockedTop = ACHIEVEMENT_RANKS[ACHIEVEMENT_RANKS.length - 1];
    if (rankInfo.points < lockedTop.minPoints) {
      expect(migrated.equipTitle(lockedTop.titleId)).toBe(false);
    }

    // 3. 局内 GameEngine 实时埋点 + syncLiveRunAchievements 不重复累加总击杀 + recordRunResult 结算全指标
    const eng = new GameEngine(() => 0.42);
    eng.startNewRun('frost_blade', undefined, {}, { chapterId: 'void', endless: false });
    eng.weapons = [];
    for (let i = 0; i < 6; i++) {
      eng.addOrMergeWeapon('katana', 4, false);
    }
    eng.weapons[0].damageDealt = 1_250_000;
    eng.stats.armor = 58;
    eng.stats.critBonus = 1.25;
    eng.stats.moveSpeed = 590;
    eng.stats.maxHp = 1120;
    eng.stats.dodgeChance = 0.62;
    eng.triggerDashSlash({ moveX: 1, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false }); // 释放 1 次英雄主动大招

    const metrics = eng.getRunAchievementMetrics();
    expect(metrics.onlyMeleeWeapons).toBe(true);
    expect(metrics.onlyRangedWeapons).toBe(false);
    expect(metrics.sixSameWeapon).toBe(true);
    expect(metrics.sixT4Weapons).toBe(true);
    expect(metrics.sixSynergyTags).toContain('blade');
    expect(metrics.maxArmor75).toBe(true);
    expect(metrics.critOverflow120).toBe(true);
    expect(metrics.highSpeed480).toBe(true);
    expect(metrics.highHp1000).toBe(true);
    expect(metrics.maxDodge60).toBe(true);
    expect(metrics.ultCasts).toBe(1);
    expect(metrics.shopRerollsUsed).toBe(0);
    expect(metrics.maxSingleWeaponDamage).toBe(1_250_000);

    const freshMem = new Map<string, string>();
    const freshStore = new ProgressStore(
      {
        getItem: (k) => freshMem.get(k) ?? null,
        setItem: (k, v) => freshMem.set(k, v),
      },
      () => '2026-12-06',
    );
    // 实时同步传入 liveDeltaKills=320 时可触发即时弹窗判断，但不得提前篡改 totalKills 防止结算双倍计数
    const liveStates = freshStore.syncLiveRunAchievements(metrics, 120, { liveDeltaKills: 320 });
    expect(liveStates.find((m) => m.def.id === 'ms_kills_300')?.completed).toBe(true);
    expect(freshStore.getSnapshot().totalKills).toBe(0);
    expect(freshStore.getMilestoneStates().find((m) => m.def.id === 'ms_max_armor_75')?.completed).toBe(true);
    expect(freshStore.getMilestoneStates().find((m) => m.def.id === 'ms_syn6_blade')?.completed).toBe(true);

    // 正式通关结算：点亮英雄制霸、零复活虚空、纯近战、六把相同武器、零刷宗师、百万兵锋
    freshStore.recordRunResult(320, 20, true, 120, {
      chapterId: 'void',
      heroId: 'frost_blade',
      revivedThisRun: false,
      deltaElitesKilled: 6,
      deltaBossesKilled: 2,
      achMetrics: metrics,
    });
    expect(freshStore.getSnapshot().totalKills).toBe(320);
    expect(freshStore.getSnapshot().totalElitesKilled).toBe(6);
    expect(freshStore.getSnapshot().totalBossesKilled).toBe(2);
    const settled = freshStore.getMilestoneStates();
    expect(settled.find((m) => m.def.id === 'ms_hero_frost_blade_clear')?.completed).toBe(true);
    expect(settled.find((m) => m.def.id === 'ms_hero_frost_blade_void')?.completed).toBe(true);
    expect(settled.find((m) => m.def.id === 'ms_no_revive_void')?.completed).toBe(true);
    expect(settled.find((m) => m.def.id === 'ms_only_melee_clear')?.completed).toBe(true);
    expect(settled.find((m) => m.def.id === 'ms_six_same_weapon')?.completed).toBe(true);
    expect(settled.find((m) => m.def.id === 'ms_secret_zero_reroll')?.completed).toBe(true);
    expect(settled.find((m) => m.def.id === 'ms_weapon_dmg_1m')?.completed).toBe(true);

    // 战后「距下一个功勋仅一步之遥」推荐必须跳过已完成与神秘隐藏项，且每条链只推当前激活阶
    const recs = freshStore.getNextRecommendedMilestones(3, 'frost_blade');
    expect(recs.length).toBe(3);
    for (const r of recs) {
      expect(r.completed).toBe(false);
      expect(Boolean(r.def.secret)).toBe(false);
    }
  });

  it('implements V1.34–V1.36 completeness upgrade (40 items + passive hooks, Crisis Lv.0-5, deterministic Daily Run, arena crates/altars, career & 7-day goals)', () => {
    // 1. 40 件道具完整性、唯一性、零敏感词、正负博弈安全钳制与 maxStacks 上限拦截
    expect(ITEMS).toHaveLength(40);
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(40);
    const allItemCopy = ITEMS.map((i) => `${i.name} ${i.description} ${i.passiveSummary ?? ''}`).join(' ');
    for (const banned of ['武士骨兵', '骷髅', '黑市', '死光', '血月', '血铸', '初号紫机']) {
      expect(allItemCopy).not.toContain(banned);
    }

    const eng = new GameEngine(() => 0.42);
    eng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false });
    eng.gold = 500;
    eng.grantItemForSim('glass_prism');
    eng.grantItemForSim('adrenaline_vial');
    eng.grantItemForSim('sniper_monocle');
    expect(eng.stats.maxHp).toBeGreaterThanOrEqual(40);
    expect(eng.stats.armor).toBeGreaterThanOrEqual(0);
    expect(eng.stats.lifesteal).toBeGreaterThanOrEqual(0);
    expect(eng.stats.pickupRange).toBeGreaterThanOrEqual(55);

    // 机制钩子实测：gold_overdrive / bunker_gyro / ult_echo_core / guardian_aegis / momentum_boots / maxStacks
    const dmgBeforeGoldCore = eng.getEffectiveTotalDamageMult();
    eng.grantItemForSim('gold_overdrive');
    expect(eng.getEffectiveTotalDamageMult()).toBeCloseTo(dmgBeforeGoldCore + 0.25, 2); // 500金 -> +25%
    eng.grantItemForSim('gold_overdrive'); // 达 maxStacks=2
    eng.phase = 'shop';
    expect(
      eng.canBuyOffer({
        offerId: 999,
        kind: 'item',
        defId: 'gold_overdrive',
        price: 28,
        sold: false,
        locked: false,
      }),
    ).toBe(false);

    eng.grantItemForSim('bunker_gyro');
    eng.grantItemForSim('ult_echo_core');
    eng.grantItemForSim('guardian_aegis');
    eng.grantItemForSim('momentum_boots');
    eng.grantItemForSim('auto_drone_pod');
    eng.startWave(0);
    expect(eng.playerShieldCharges).toBeGreaterThanOrEqual(1); // guardian_aegis 开波临时护盾

    const idle = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };
    const asBeforeBunker = eng.getEffectiveAttackSpeedMult(false);
    for (let i = 0; i < 60; i++) eng.step(1 / 60, idle); // 静止 1.0s 激活阵地陀螺仪
    expect(eng.bunkerActiveTimer).toBeGreaterThan(0);
    expect(eng.getEffectiveAttackSpeedMult(false)).toBeGreaterThan(asBeforeBunker);

    eng.triggerDashSlash(idle);
    expect(eng.ultEchoTimer).toBeGreaterThan(3.5); // 奥义回响核激活

    const moveRight = { moveX: 1, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };
    for (let i = 0; i < 150; i++) eng.step(1 / 60, moveRight); // 移动蓄满动能蓄力靴 + 触发浮游自律机
    expect(eng.getOwnedItemSummary().length).toBeGreaterThanOrEqual(8);

    // 2. 星穹危机 Lv.0–5 曲线、波次精英变化、Lv.5 关底护卫精英与 ProgressStore 阶梯解锁 + 星尘加成
    const w4Lv0 = getWaveSpecForRun('bamboo', 3, false, 0);
    const w4Lv1 = getWaveSpecForRun('bamboo', 3, false, 1);
    const w10Lv4 = getWaveSpecForRun('bamboo', 9, false, 4);
    expect(w4Lv0.hasElite).toBeFalsy();
    expect(w4Lv1.hasElite).toBe(true);
    expect(w10Lv4.eliteCount).toBe(2);

    const c5Eng = new GameEngine(() => 0.35);
    c5Eng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false, crisisLevel: 5 });
    c5Eng.startWave(11); // V1.47 关底 Boss 波：Lv.5 升级为生态双王协战（竹林影武者 × 青铜饕餮）
    expect(c5Eng.getActiveBosses()).toHaveLength(2);
    expect(c5Eng.getActiveBosses().map((b) => b.kind)).toEqual(['boss_samurai', 'boss_taotie']);
    expect(CRISIS_LEVELS[5].stardustBonusPct).toBe(1.0);

    const mem = new Map<string, string>();
    const store = new ProgressStore(
      { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) },
      () => '2026-12-06',
    );
    expect(store.getMaxCrisisUnlocked()).toBe(0);
    const lv0Res = store.recordRunResult(200, 12, true, 50, {
      chapterId: 'bamboo',
      heroId: 'star_cat',
      crisisLevel: 0,
      totalRunDamage: 420000,
      runDurationSec: 360,
      finalWeapons: [{ defId: 'katana', tier: 4, overclockLevel: 0 }],
    });
    expect(store.getMaxCrisisUnlocked()).toBe(1);
    expect(store.getHeroMaxCrisisCleared('star_cat')).toBe(0);

    const lv1Res = store.recordRunResult(200, 12, true, 50, {
      chapterId: 'bamboo',
      heroId: 'star_cat',
      crisisLevel: 1,
    });
    expect(store.getMaxCrisisUnlocked()).toBe(2);
    expect(store.getHeroMaxCrisisCleared('star_cat')).toBe(1);
    expect(lv1Res.stardustEarned).toBeGreaterThan(lv0Res.stardustEarned);

    // 3. 零后端每日异变特训：同日期 100% 确定性一致 + 10首领混编(W6中段/W12关底) + 词条生效 + 三档进度奖励防重复领取
    const specA = getDailyChallengeSpec('2026-12-06');
    const specB = getDailyChallengeSpec('2026-12-06');
    expect(specA).toEqual(specB);
    expect(specA.totalWaves).toBe(12);
    expect(DAILY_BOSS_POOL).toContain(specA.midBossKind);
    expect(DAILY_BOSS_POOL).toContain(specA.finalBossKind);
    expect(specA.midBossKind).not.toBe(specA.finalBossKind);

    const dailyEng = new GameEngine(() => 0.5);
    dailyEng.startNewRun('star_cat', undefined, {}, {
      dailyChallenge: {
        ...specA,
        mutatorIds: ['full_rack_start', 'fate_shelf'],
      },
    });
    expect(dailyEng.weapons).toHaveLength(4); // full_rack_start 开局 4 把 T2
    expect(dailyEng.weapons.every((w) => w.tier === 2)).toBe(true);
    dailyEng.startWave(5); // 第 6 波每日随机中段首领
    expect(dailyEng.getCurrentWaveSpec().bossKind).toBe(specA.midBossKind);
    expect(dailyEng.getCurrentWaveSpec().isMidBoss).toBe(true);
    dailyEng.startWave(11); // 第 12 波每日随机关底首领
    expect(dailyEng.getCurrentWaveSpec().bossKind).toBe(specA.finalBossKind);

    // 新词条 mono_armory（开局 3 把同款二阶自动合成 T3+T2）与 swarm_rush（非首领波缩短时长 & +450 分）
    const monoEng = new GameEngine(() => 0.5);
    monoEng.startNewRun('star_cat', undefined, {}, {
      dailyChallenge: {
        ...specA,
        mutatorIds: ['mono_armory', 'swarm_rush'],
        monoWeaponId: 'katana',
      },
    });
    expect(monoEng.weapons.map((w) => `${w.defId}:T${w.tier}`).sort()).toEqual(['katana:T2', 'katana:T3']);
    monoEng.startWave(0);
    expect(monoEng.getCurrentWaveSpec().durationSec).toBeLessThan(22);

    dailyEng.phase = 'shop';
    expect(dailyEng.canGoldRerollShop()).toBe(false); // fate_shelf 禁止手动刷新
    // 每日异变特训断点导出与恢复必须 100% 保留 dailyDateKey 与 12 波上限
    const dailyCp = dailyEng.exportRunCheckpoint();
    expect(dailyCp?.dailyDateKey).toBe('2026-12-06');
    const restoredDailyEng = new GameEngine(() => 0.5);
    expect(restoredDailyEng.restoreRunCheckpoint(dailyCp!)).toBe(true);
    expect(restoredDailyEng.dailyChallenge?.dateKey).toBe('2026-12-06');
    expect(restoredDailyEng.getTotalWavesInChapter()).toBe(12);

    const dScore = calculateDailyChallengeScore(12, 500, 0.85, 320, true, false);
    const dScoreRush = calculateDailyChallengeScore(12, 500, 0.85, 320, true, false, false, true);
    expect(dScore).toBeGreaterThan(4000);
    expect(dScoreRush).toBe(dScore + 450);
    expect(getDailyChallengeGrade(5200, true).grade).toBe('S');
    expect(getDailyChallengeGrade(4100, true).grade).toBe('A');
    expect(getDailyChallengeGrade(2200, false).grade).toBe('B');
    expect(getDailyChallengeGrade(800, false).grade).toBe('C');
    const dRes1 = store.recordRunResult(300, 12, true, 90, {
      chapterId: specA.chapterId,
      heroId: specA.heroId,
      isDailyChallenge: true,
      dailyScore: dScore,
    });
    const dRes2 = store.recordRunResult(300, 12, true, 90, {
      chapterId: specA.chapterId,
      heroId: specA.heroId,
      isDailyChallenge: true,
      dailyScore: dScore + 100,
    });
    expect(dRes1.stardustEarned - dRes2.stardustEarned).toBe(420); // 首日 +80 参与 +100 破W6中段 +240 首通仅发一次
    expect(store.getDailyChallengeState().midRewardClaimedToday).toBe(true);
    expect(store.getDailyChallengeState().clearedToday).toBe(true);

    // 4. 生涯档案与新手 7 日星途目标校验
    const career = store.getCareerStats();
    expect(career.totalRuns).toBeGreaterThanOrEqual(4);
    expect(career.bestRunDamage).toBe(420000);
    expect(career.recentRuns.length).toBeGreaterThanOrEqual(1);
    const sevenStates = store.getSevenDayStates();
    expect(sevenStates).toHaveLength(7);
    expect(sevenStates[0].completed).toBe(true);
    expect(store.claimSevenDayGoal(1)).toBe(120);
    expect(store.claimSevenDayGoal(1)).toBe(0);
  });

  it('guarantees global volume bus recovery after settings adjustment and independent BGM/SFX toggles (V1.37)', () => {
    const g = globalThis as unknown as { AudioContext?: unknown };
    const prevAudioCtx = g.AudioContext;

    const makeParam = (initial = 0) => {
      const p = {
        value: initial,
        setValueAtTime: (v: number) => {
          p.value = v;
        },
        linearRampToValueAtTime: (v: number) => {
          p.value = v;
        },
        exponentialRampToValueAtTime: (v: number) => {
          p.value = v;
        },
        setTargetAtTime: (v: number) => {
          p.value = v;
        },
        cancelScheduledValues: () => {},
      };
      return p;
    };
    const makeNode = () => ({ connect: () => {}, disconnect: () => {} });
    class MockVolAudioCtx {
      public state = 'running';
      public currentTime = 1.0;
      public sampleRate = 44100;
      public destination = {};
      public resume() {
        this.state = 'running';
        return Promise.resolve();
      }
      public suspend() {
        this.state = 'suspended';
        return Promise.resolve();
      }
      public createGain() {
        return { ...makeNode(), gain: makeParam(1) };
      }
      public createBiquadFilter() {
        return { ...makeNode(), type: 'lowpass', frequency: makeParam(20000), Q: makeParam(1) };
      }
      public createDynamicsCompressor() {
        return {
          ...makeNode(),
          threshold: makeParam(-2),
          knee: makeParam(6),
          ratio: makeParam(12),
          attack: makeParam(0.002),
          release: makeParam(0.1),
        };
      }
      public createOscillator() {
        return {
          ...makeNode(),
          type: 'sine',
          frequency: makeParam(440),
          detune: makeParam(0),
          onended: null as null | (() => void),
          start: () => {},
          stop: () => {},
        };
      }
      public createBuffer(ch: number, len: number, sr: number) {
        const channels = Array.from({ length: ch }, () => new Float32Array(len));
        return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: (i: number) => channels[i] };
      }
      public createBufferSource() {
        return {
          ...makeNode(),
          buffer: null,
          loop: false,
          loopStart: 0,
          loopEnd: 0,
          onended: null as null | (() => void),
          start: () => {},
          stop: () => {},
        };
      }
      public createDelay() {
        return { ...makeNode(), delayTime: makeParam(0.2) };
      }
      public createWaveShaper() {
        return { ...makeNode(), curve: null };
      }
    }

    try {
      g.AudioContext = MockVolAudioCtx;
      const sfx = new SoundEngine();
      sfx.unlockAudio();
      sfx.setMusicState('bamboo', 'combat');

      // 1. 验证基于真实 MP3 EBU R128 实测数据的逐曲响度归一化与混音余量：
      // - 同为 80% 时，SFX 总线高于 BGM 总线；
      // - 实测最响的 void_boss_p2 (-14.2 LUFS) 自动压低至 ~0.54x，实测较轻的 shrine_combat_p1 (-20.2 LUFS) 保持 ~1.08x，消除 6dB 切曲响度跳变！
      sfx.setVolumes(0.8, 0.8);
      const bambooDbg = sfx.getAudioDebugState();
      expect(bambooDbg.bgmGainValue).toBeGreaterThan(0.65);
      expect(bambooDbg.sfxGainValue).toBeGreaterThan(bambooDbg.bgmGainValue);

      sfx.setMusicState('shrine', 'combat');
      const shrineCombatGain = sfx.getAudioDebugState().bgmGainValue;
      sfx.setMusicState('void', 'boss', 2);
      const voidBossP2Gain = sfx.getAudioDebugState().bgmGainValue;
      expect(voidBossP2Gain).toBeLessThan(shrineCombatGain * 0.56);
      expect(voidBossP2Gain).toBeGreaterThan(shrineCombatGain * 0.44);
      sfx.setMusicState('bamboo', 'combat');

      // 2. 复现并回归验证致命静音 Bug：进入 silent 暂停态 -> 调大/调小音量 -> 回到 combat 必须立即恢复非零音量！
      sfx.setMusicState('bamboo', 'silent');
      sfx.setBgmVolume(0.9, true);
      sfx.setSfxVolume(0.55, true);
      sfx.setMusicState('bamboo', 'combat');
      const afterUp = sfx.getAudioDebugState();
      expect(afterUp.bgmMode).toBe('combat');
      expect(afterUp.bgmGainValue).toBeGreaterThan(0.25);
      expect(afterUp.sfxGainValue).toBeGreaterThan(0.4);

      // 调小音量再切回同样绝不能归零
      sfx.setMusicState('bamboo', 'silent');
      sfx.setBgmVolume(0.35, true);
      sfx.setSfxVolume(0.35, true);
      sfx.setMusicState('bamboo', 'combat');
      const afterDown = sfx.getAudioDebugState();
      expect(afterDown.bgmGainValue).toBeGreaterThan(0.05);
      expect(afterDown.sfxGainValue).toBeGreaterThan(0.2);

      // 3. 暂停柔和低通幕布可平滑切入与解除（进入音频设置实时试听不中断 BGM）
      sfx.setPausedMuffle(true);
      expect(sfx.isPausedMuffled()).toBe(true);
      sfx.setPausedMuffle(false);
      expect(sfx.isPausedMuffled()).toBe(false);

      // 4. 独立 SFX / BGM 开关互不误伤，且拖动滑块 > 0 自动恢复开启
      sfx.toggleSfx();
      expect(sfx.isSfxEnabled()).toBe(false);
      expect(sfx.isBgmEnabled()).toBe(true);
      expect(sfx.getAudioDebugState().sfxGainValue).toBe(0);
      expect(sfx.getAudioDebugState().bgmGainValue).toBeGreaterThan(0);

      sfx.setSfxVolume(0.85, true);
      expect(sfx.isSfxEnabled()).toBe(true);
      expect(sfx.getAudioDebugState().sfxGainValue).toBeGreaterThan(0.8);

      sfx.toggleBgm();
      expect(sfx.isBgmEnabled()).toBe(false);
      expect(sfx.isSfxEnabled()).toBe(true);
      expect(sfx.getAudioDebugState().bgmGainValue).toBe(0);
      expect(sfx.getAudioDebugState().sfxGainValue).toBeGreaterThan(0.8);

      // 5. 滑块拉到 0% 时图标状态同步为“关闭”，再次点击音乐/音效按钮自动恢复上次非零音量（绝不出现图标亮着却没声）
      sfx.setBgmVolume(0, false);
      expect(sfx.isBgmEnabled()).toBe(false);
      expect(sfx.toggleBgm()).toBe(true);
      expect(sfx.getBgmVolume()).toBeGreaterThan(0.2);
      expect(sfx.getAudioDebugState().bgmGainValue).toBeGreaterThan(0.1);

      sfx.setSfxVolume(0, false);
      expect(sfx.isSfxEnabled()).toBe(false);
      expect(sfx.toggleSfx()).toBe(true);
      expect(sfx.getSfxVolume()).toBeGreaterThan(0.5);
      expect(sfx.getAudioDebugState().sfxGainValue).toBeGreaterThan(0.5);

      // 清理实时调度定时器
      sfx.toggleMute();
    } finally {
      if (prevAudioCtx === undefined) delete g.AudioContext;
      else g.AudioContext = prevAudioCtx;
    }
  });

  it('emits distinct weapon SFX, elite kill, and multi-stage Boss death audio events (V1.37)', () => {
    const eng = new GameEngine(() => 0.45);
    const events: string[] = [];
    eng.onSound = (ev) => events.push(ev);

    // 1. 验证多样化武器开火均能发出专属签名音效（含此前无开火音效的磁暴电弧圈、聚能激光柱、镰刀、双刃、法杖、飞刃、弩、手雷）
    const testWeaponPairs: Array<[string, string]> = [
      ['scythe', 'slash_heavy'],
      ['dagger', 'dagger'],
      ['crossbow', 'crossbow'],
      ['wand', 'magic_cast'],
      ['chakram', 'chakram'],
      ['arc_coil', 'arc_zap'],
      ['laser_prism', 'laser'],
      ['thunder_bomb', 'bomb_launch'],
    ];

    for (const [wid, expectedEv] of testWeaponPairs) {
      events.length = 0;
      eng.startNewRun('star_cat');
      eng.weapons = [];
      eng.addOrMergeWeapon(wid, 1, false);
      eng.enemies = [];
      const dummy = eng.spawnEnemyAt('golem', eng.playerX + 70, eng.playerY, false);
      dummy.hp = 5000;
      dummy.maxHp = 5000;
      for (let step = 0; step < 30; step++) {
        eng.step(1 / 60, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
      }
      expect(events, `weapon ${wid} should emit ${expectedEv}`).toContain(expectedEv);
    }

    // 2. 验证精英击杀触发专属 elite_kill 音效
    events.length = 0;
    eng.startNewRun('star_cat');
    eng.enemies = [];
    const elite = eng.spawnEnemyAt('samurai', eng.playerX + 60, eng.playerY, true);
    elite.hp = 1;
    for (let step = 0; step < 25; step++) {
      eng.step(1 / 60, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    }
    expect(events).toContain('elite_kill');

    // 3. 验证 Boss 阵亡发出三段式史诗音效（boss_death -> 4段 boss_burst -> boss_supernova）
    events.length = 0;
    eng.startNewRun('star_cat');
    eng.enemies = [];
    const boss = eng.spawnEnemyAt('boss_samurai', eng.playerX + 85, eng.playerY, false);
    boss.hp = 1;
    for (let step = 0; step < 30; step++) {
      eng.step(1 / 60, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
      if (events.includes('boss_death')) break;
    }
    expect(events).toContain('boss_death');
    for (let step = 0; step < 80; step++) {
      eng.step(1 / 60, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    }
    expect(events.filter((e) => e === 'boss_burst').length).toBeGreaterThanOrEqual(4);
    expect(events).toContain('boss_supernova');

    // 4. 全量音效事件在 headless SoundEngine 中播放零异常
    const sfx = new SoundEngine();
    for (const ev of [
      'slash',
      'slash_heavy',
      'dagger',
      'thrust',
      'shoot',
      'crossbow',
      'shotgun',
      'bomb_launch',
      'bomb_explode',
      'laser',
      'arc_zap',
      'magic_cast',
      'chakram',
      'hit',
      'crit',
      'kill',
      'elite_kill',
      'boss_burst',
      'boss_death',
      'boss_supernova',
      'gold',
      'dash',
      'ult',
      'hurt',
      'buy',
      'merge',
      'wave_clear',
    ] as const) {
      expect(() => sfx.play(ev)).not.toThrow();
    }
    expect(() => sfx.playSfxVolumePreview(false)).not.toThrow();
    expect(() => sfx.playSfxVolumePreview(true)).not.toThrow();
  });

  it('supports 100% free lossless single-level refund and full talent respec with zero drift or double-claim exploits (V1.38)', () => {
    const mem = new Map<string, string>();
    let today = '2026-12-06';
    const backend = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v) };
    // 模拟累计登录 2 天以解锁 7 日星途 Day 2（强化任意天赋累计达到 3 级）
    const day1Store = new ProgressStore(backend, () => today);
    day1Store.grantBonusStardust(5000);
    today = '2026-12-07';
    const store = new ProgressStore(backend, () => today);
    const initialDust = store.getSnapshot().stardust;

    // 初始空天赋状态：洗点与单级退回均安全返回 0
    expect(store.getTalentLevelSummary()).toEqual({ investedLevels: 0, maxLevels: 64 });
    expect(store.getTotalTalentInvestedStardust()).toBe(0);
    expect(store.refundTalent('vitality')).toBe(0);
    expect(store.resetAllTalents()).toEqual({ refundedStardust: 0, levelsCleared: 0 });

    // 多项天赋升级并精确验证花费与统计
    expect(store.upgradeTalent('vitality')).toBe(true);
    expect(store.upgradeTalent('vitality')).toBe(true);
    expect(store.upgradeTalent('might')).toBe(true);
    expect(store.upgradeTalent('haste')).toBe(true);
    expect(store.upgradeTalent('fortune')).toBe(true);
    const investedAfterUp = store.getTotalTalentInvestedStardust();
    expect(store.getTalentLevelSummary().investedLevels).toBe(5);
    expect(store.getSnapshot().stardust + investedAfterUp).toBe(initialDust);

    // 领取 7 日目标 Day 2（强化任意天赋累计达到 3 级，奖励 +150 星尘），验证洗点重升绝不可重复白嫖
    expect(store.claimSevenDayGoal(2)).toBe(150);
    const dustAfterGoal = store.getSnapshot().stardust;

    // 单级回退：精准返还该级原价，降至 0 级时自动清理键
    const vitRefund2 = store.getTalentRefundAmount('vitality');
    expect(store.refundTalent('vitality')).toBe(vitRefund2);
    expect(store.getTalentLevel('vitality')).toBe(1);
    const fortuneRefund1 = store.getTalentRefundAmount('fortune');
    expect(store.refundTalent('fortune')).toBe(fortuneRefund1);
    expect(store.getTalentLevel('fortune')).toBe(0);
    expect(store.getTalentLevels().fortune).toBeUndefined();

    // 一键全部洗点：100% 精确返还剩余全部星尘（±0 误差），且总星尘严格等于初始星尘 + Day2 奖励
    const expectedRemainInvested = store.getTotalTalentInvestedStardust();
    const respec = store.resetAllTalents();
    expect(respec).toEqual({ refundedStardust: expectedRemainInvested, levelsCleared: 3 });
    expect(store.getTalentLevelSummary().investedLevels).toBe(0);
    expect(store.getTotalTalentInvestedStardust()).toBe(0);
    expect(store.getSnapshot().stardust).toBe(initialDust + 150);
    expect(dustAfterGoal + vitRefund2 + fortuneRefund1 + expectedRemainInvested).toBe(initialDust + 150);

    // 洗点后重新升级 3 级，Day 2 目标依然处于已领状态不可重复领奖
    expect(store.upgradeTalent('might')).toBe(true);
    expect(store.upgradeTalent('might')).toBe(true);
    expect(store.upgradeTalent('focus')).toBe(true);
    expect(store.claimSevenDayGoal(2)).toBe(0);
    // 再次全洗回到原样
    const respec2 = store.resetAllTalents();
    expect(respec2.levelsCleared).toBe(3);
    expect(store.getSnapshot().stardust).toBe(initialDust + 150);
  });

  it('implements prioritized horde-survivor SFX hierarchy: shield_block, player_dodge, boss_telegraph & 4-boss synth voices', () => {
    const eng = new GameEngine(() => 0.1);
    const events: string[] = [];
    eng.onSound = (ev) => events.push(ev);

    // 1. 闪避与护盾抵挡各自触发精准微反馈（护盾不再误报商店 merge）
    eng.startNewRun('star_cat');
    eng.playerInvincibleTimer = 0;
    eng.stats.dodgeChance = 0.5;
    expect(eng.applyControlledPlayerHitForSim(20).dodged).toBe(true);
    expect(events).toContain('player_dodge');

    events.length = 0;
    eng.playerInvincibleTimer = 0;
    eng.playerShieldCharges = 1;
    expect(eng.applyControlledPlayerHitForSim(20, { bypassDodge: true }).shielded).toBe(true);
    expect(events).toContain('shield_block');
    expect(events).not.toContain('merge');

    // 2. 高威胁怪物预警（赤狼冲锋蓄力、妖术师施法）& Boss 大招触发专属事件
    events.length = 0;
    eng.enemies = [];
    const wolf = eng.spawnEnemyAt('wolf', eng.playerX + 160, eng.playerY, false);
    wolf.aiTimer = 0;
    const mage = eng.spawnEnemyAt('mage', eng.playerX + 200, eng.playerY, false);
    mage.aiState = 'charge';
    mage.aiTimer = 0;
    eng.step(1 / 60, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(events).toContain('enemy_charge');
    expect(events).toContain('enemy_cast');

    events.length = 0;
    const boss = eng.spawnEnemyAt('boss_catgod', eng.playerX + 180, eng.playerY, false);
    eng.triggerBossUltimate(boss);
    expect(events).toContain('boss_telegraph');

    // 3. 四大首领、六大英雄大招与全量事件在 headless SoundEngine 中播放零异常
    const sfx = new SoundEngine();
    for (const bk of ['boss_samurai', 'boss_fox', 'boss_catgod', 'boss'] as const) {
      sfx.setActiveBossKind(bk);
      expect(sfx.getActiveBossKind()).toBe(bk);
      expect(() => sfx.playBossWarning(bk)).not.toThrow();
      for (const bev of ['boss_atk', 'boss_telegraph', 'boss_phase', 'boss_death', 'boss_burst', 'boss_supernova'] as const) {
        expect(() => sfx.play(bev)).not.toThrow();
      }
    }
    for (const hid of ['star_cat', 'flame_fox', 'mecha_cat', 'frost_blade', 'cyber_rabbit', 'shadow_king'] as const) {
      sfx.setActiveHeroId(hid);
      expect(sfx.getActiveHeroId()).toBe(hid);
      expect(() => sfx.play('ult')).not.toThrow();
    }
    for (const ev of [
      'res_plasma',
      'res_shatter',
      'res_maglock',
      'enemy_charge',
      'enemy_cast',
      'enemy_explode',
      'shield_block',
      'player_dodge',
      'low_hp',
      'heal',
      'crate_break',
      'overdrive_activate',
      'magnet_pulse',
      'altar_tick',
      'altar_pact',
    ] as const) {
      expect(() => sfx.play(ev)).not.toThrow();
    }
  });

  it('delivers V1.45 multiplicative overdrive, remote crate reward orb, full-HP nano-shield conversion & altar pact banner', () => {
    const eng = new GameEngine(() => 0.5);
    const sounds: string[] = [];
    eng.onSound = (ev) => sounds.push(ev);
    eng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false });
    eng.enemies = [];

    // 1. 过载晶核采用独立真乘区 ×1.50（即便后期已有高攻速叠层，依然获得实打实的 1.50× 飞跃！）
    eng.stats.attackSpeedMult = 3.0;
    const baseSpd = eng.getEffectiveAttackSpeedMult(false);
    expect(baseSpd).toBeCloseTo(3.0, 4);
    eng.devSpawnArenaProp('overdrive');
    expect(eng.supplyCrates).toHaveLength(1);
    const odCrate = eng.supplyCrates[0];
    // 模拟远程投射物打爆补给箱（距离 > 80px）：先生成飞向主角的高亮能量飞星
    odCrate.x = eng.playerX + 260;
    odCrate.y = eng.playerY;
    odCrate.hp = 10;
    eng.projectiles.push({
      id: 9999,
      fromEnemy: false,
      x: odCrate.x,
      y: odCrate.y,
      prevX: odCrate.x - 10,
      prevY: odCrate.y,
      vx: 100,
      vy: 0,
      angle: 0,
      radius: 8,
      damage: 40,
      pierceLeft: 1,
      color: '#38bdf8',
      lifeSec: 1,
      knockback: 0,
      critChance: 0,
      hitIds: new Set<number>(),
    });
    eng.step(1 / 60, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(eng.supplyCrates).toHaveLength(0);
    expect(eng.arenaRewardOrbs).toHaveLength(1);
    expect(eng.playerOverdriveTimer).toBe(0);

    // 飞星飞行 0.28s 抵达主角身体后正式结算过载超频（攻速 ×1.50、顶部横幅与专属音效）
    for (let i = 0; i < 20; i++) {
      eng.step(1 / 60, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    }
    expect(eng.arenaRewardOrbs).toHaveLength(0);
    expect(eng.playerOverdriveTimer).toBeGreaterThan(5.8);
    expect(eng.getEffectiveAttackSpeedMult(false)).toBeCloseTo(baseSpd * 1.5, 4);
    expect(eng.lastArenaBanner?.kind).toBe('overdrive');
    expect(sounds).toContain('overdrive_activate');

    // 2. 满血吃到修复箱：溢出自动转化为 8s 临时纳米护盾（可抵挡 1 次伤害！）
    eng.playerHp = eng.stats.maxHp;
    eng.playerShieldCharges = 0;
    eng.playerTempShieldTimer = 0;
    eng.devSpawnArenaProp('heal');
    eng.supplyCrates[0].x = eng.playerX + 10;
    eng.supplyCrates[0].y = eng.playerY;
    eng.step(1 / 60, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(eng.playerTempShieldTimer).toBeGreaterThan(7.5);
    expect(eng.playerHealFlashTimer).toBeGreaterThan(0.5);
    expect(eng.lastArenaBanner?.kind).toBe('heal');
    expect(sounds).toContain('heal');

    // 验证临时纳米护盾可完整抵挡 1 次致命攻击
    const hpBeforeHit = eng.playerHp;
    eng.playerInvincibleTimer = 0;
    const hitRes = eng.applyControlledPlayerHitForSim(999, { bypassDodge: true });
    expect(hitRes.shielded).toBe(true);
    expect(eng.playerTempShieldTimer).toBe(0);
    expect(eng.playerHp).toBe(hpBeforeHit);

    // 3. 星涡磁铁箱：全场吸附并触发磁铁脉冲与专属横幅
    eng.pushGoldPickup(eng.playerX + 420, eng.playerY, 20);
    eng.devSpawnArenaProp('magnet');
    eng.supplyCrates[0].x = eng.playerX + 12;
    eng.supplyCrates[0].y = eng.playerY;
    eng.step(1 / 60, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(eng.playerMagnetPulseTimer).toBeGreaterThan(0.9);
    expect(eng.pickups.every((pk) => pk.magnetized)).toBe(true);
    expect(eng.lastArenaBanner?.kind).toBe('magnet');
    expect(sounds).toContain('magnet_pulse');

    // 4. 风险契约祭坛：站圈 1.8s 触发充能提示音、安全扣血（不致死）、金币入账与血契横幅
    const goldBefore = eng.gold;
    eng.devSpawnArenaProp('altar');
    expect(eng.riskAltar).not.toBeNull();
    eng.riskAltar!.x = eng.playerX;
    eng.riskAltar!.y = eng.playerY;
    for (let i = 0; i < 120; i++) {
      eng.step(1 / 60, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    }
    expect(eng.riskAltar).toBeNull();
    expect(eng.gold).toBeGreaterThan(goldBefore);
    expect(eng.playerHp).toBeGreaterThanOrEqual(1);
    expect(eng.lastArenaBanner?.kind).toBe('altar');
    expect(sounds).toContain('altar_tick');
    expect(sounds).toContain('altar_pact');
  });

  it('promotes all V1.46 bosses, 9 champion elites & loot goblin into prod and verifies all core mechanics', () => {
    // 1. V1.46 正式转正：现网精英词缀 9 种、10 位首领与黄金盗宝怪全部解除 labOnly 正式服役
    expect(ELITE_AFFIX_LIST).toHaveLength(9);
    expect(LAB_BOSS_KINDS).toEqual([
      'boss_taotie',
      'boss_zhulong',
      'boss_spider',
      'boss_astrolabe',
      'boss_twins',
      'boss_xuanwu',
    ]);
    expect(LAB_ELITE_AFFIX_LIST).toEqual(['star_jelly', 'neon_musician', 'mohist_box', 'qin_vanguard']);
    for (const aff of LAB_ELITE_AFFIX_LIST) {
      expect(ELITE_AFFIX_LIST).toContain(aff);
    }
    expect(ENEMIES.loot_goblin.labOnly).toBeFalsy();
    for (const k of LAB_BOSS_KINDS) {
      expect(ENEMIES[k].isBoss).toBe(true);
      expect(ENEMIES[k].labOnly).toBeFalsy();
    }

    const eng = new GameEngine();
    eng.sandboxMode = true;
    eng.startNewRun('star_cat', undefined, undefined, { chapterId: 'bamboo', endless: false });
    eng.weapons = [];
    eng.enemies = [];

    // 2. 烛龙星虺：初始化 9 节物理链 + 触发 4 拍大招 + P2 刷日月星珠 + 抢碎星珠触发永夜麻痹破防
    const zhulong = eng.spawnEnemyAt('boss_zhulong', eng.playerX + 240, eng.playerY, false);
    expect(zhulong.bossSegments).toHaveLength(9);
    eng.forceBossPhase(zhulong, 2);
    eng.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(zhulong.bossPhase).toBe(2);
    const sunOrb = eng.enemies.find((e) => e.bossNodeKind === 'sun_orb');
    expect(sunOrb).toBeDefined();
    sunOrb!.hp = 0;
    eng.step(0.02, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(zhulong.stunTimer ?? 0).toBeGreaterThan(1.5);
    expect(zhulong.bossBreakTimer ?? 0).toBeGreaterThan(2.5);

    // 3. 盘丝织命姬：触发 4 拍大招拉出绯金天网 + 彩灯傀儡茧
    eng.enemies = [];
    eng.bossLines = [];
    const spider = eng.spawnEnemyAt('boss_spider', eng.playerX + 240, eng.playerY, false);
    eng.triggerBossUltimate(spider);
    for (let i = 0; i < 40; i++) {
      eng.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    }
    expect(eng.enemies.some((e) => e.bossNodeKind === 'lantern_cocoon')).toBe(true);

    // 4. 浑天星仪：12 宫浑天裁决翡翠生门无伤躲避并反向破防首领
    eng.enemies = [];
    eng.astrolabeZones = [];
    const astro = eng.spawnEnemyAt('boss_astrolabe', eng.playerX + 220, eng.playerY, false);
    eng.triggerBossUltimate(astro);
    for (let i = 0; i < 20; i++) {
      eng.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    }
    expect(eng.astrolabeZones.length).toBeGreaterThanOrEqual(1);
    const zone = eng.astrolabeZones[0];
    // 把主角移动到翡翠生门扇区内部，验证引爆后 0 掉血 + 首领破防！
    eng.playerX = zone.x + Math.cos(zone.safeAngle) * 160;
    eng.playerY = zone.y + Math.sin(zone.safeAngle) * 160;
    const hpBeforeUlt = eng.playerHp;
    for (let i = 0; i < 40; i++) {
      eng.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    }
    expect(eng.playerHp).toBe(hpBeforeUlt);
    expect(astro.bossBreakTimer ?? 0).toBeGreaterThan(0.5);

    // 5. 黄金盗宝怪：0 接触伤 + 击杀爆金币喷泉与随机补给箱
    eng.enemies = [];
    eng.supplyCrates = [];
    eng.pickups = [];
    const goblin = eng.spawnEnemyAt('loot_goblin', eng.playerX + 10, eng.playerY, false);
    expect(goblin.goblinEscapeTimer).toBe(12);
    const hpBeforeGoblin = eng.playerHp;
    eng.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(eng.playerHp).toBe(hpBeforeGoblin);
    goblin.x = eng.playerX + 180;
    goblin.y = eng.playerY;
    goblin.hp = 0;
    eng.step(0.02, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(eng.supplyCrates.length).toBeGreaterThanOrEqual(1);
    expect(eng.pickups.reduce((s, p) => s + p.value, 0)).toBeGreaterThanOrEqual(24);

    // 6. 霓虹乐伎：金弦护佑连线赋予友军回血与 35% 减伤
    eng.enemies = [];
    const musician = eng.spawnEnemyAt('samurai', eng.playerX + 200, eng.playerY, true, {
      allowedAffixes: ['neon_musician'],
    });
    const ally = eng.spawnEnemyAt('samurai', eng.playerX + 240, eng.playerY + 40, false);
    musician.eliteSkillTimer = 0;
    for (let i = 0; i < 20; i++) {
      eng.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    }
    expect(musician.healerLinkTargetIds).toContain(ally.id);
    expect(ally.healerBuffTimer ?? 0).toBeGreaterThan(0);

    // 7. 青铜饕餮：三连狂撞大招收尾触发引擎过热破防易伤
    eng.enemies = [];
    const taotie = eng.spawnEnemyAt('boss_taotie', eng.playerX + 200, eng.playerY, false);
    eng.triggerBossUltimate(taotie);
    for (let i = 0; i < 60; i++) {
      eng.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    }
    expect(taotie.overheatTimer ?? 0).toBeGreaterThan(0);
    expect(taotie.bossBreakTimer ?? 0).toBeGreaterThan(0);

    // 8. 日月双灵：召唤时同步伴生望舒，打击望舒直接扣减曦和共享血池且 P2 曦和启盾转火望舒
    eng.enemies = [];
    const twins = eng.spawnEnemyAt('boss_twins', eng.playerX + 220, eng.playerY, false);
    const moon = eng.enemies.find((e) => e.bossNodeKind === 'moon_twin' && e.bossNodeOwnerId === twins.id);
    expect(moon).toBeDefined();
    eng.forceBossPhase(twins, 2);
    eng.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(twins.twinShieldSide).toBe('sun');
    const hpBeforeMoonHit = twins.hp;
    (eng as unknown as { damageEnemy: (...args: unknown[]) => void }).damageEnemy(
      moon,
      120,
      false,
      moon!.x - 40,
      moon!.y,
      0,
      'skill',
      false,
    );
    expect(twins.hp).toBeLessThan(hpBeforeMoonHit);

    // 9. 玄武穹盾：正面八卦重盾减伤 65%，绕背切橙金核打出 +45% 破核伤害
    eng.enemies = [];
    const xuanwu = eng.spawnEnemyAt('boss_xuanwu', eng.playerX + 240, eng.playerY, false);
    xuanwu.shieldFacingAngle = 0; // 朝向右 (+x)
    xuanwu.overheatTimer = 0;
    const hpStart = xuanwu.hp;
    // 正面命中（从右侧 +x 打入）
    (eng as unknown as { damageEnemy: (...args: unknown[]) => void }).damageEnemy(
      xuanwu,
      200,
      false,
      xuanwu.x + 80,
      xuanwu.y,
      0,
      'skill',
      false,
    );
    const frontDmg = hpStart - xuanwu.hp;
    const hpAfterFront = xuanwu.hp;
    // 绕背命中（从左侧 -x 打入）
    (eng as unknown as { damageEnemy: (...args: unknown[]) => void }).damageEnemy(
      xuanwu,
      200,
      false,
      xuanwu.x - 80,
      xuanwu.y,
      0,
      'skill',
      false,
    );
    const rearDmg = hpAfterFront - xuanwu.hp;
    expect(rearDmg).toBeGreaterThan(frontDmg * 3);

    // 10. 墨家千机匣：召唤 3 只脉冲机关鸟，清完触发魔方破防！
    eng.enemies = [];
    const box = eng.spawnEnemyAt('samurai', eng.playerX + 200, eng.playerY, true, {
      allowedAffixes: ['mohist_box'],
    });
    box.eliteSkillTimer = 0;
    for (let i = 0; i < 20; i++) {
      eng.step(0.05, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    }
    const birds = eng.enemies.filter((e) => e.bossNodeKind === 'mech_bird' && e.bossNodeOwnerId === box.id);
    expect(birds.length).toBeGreaterThanOrEqual(1);
    for (const b of birds) b.hp = 0;
    eng.step(0.02, { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false });
    expect(box.bossBreakTimer ?? 0).toBeGreaterThan(1.5);
  });

  it('wires V1.46 main-chapter Mid-Bosses (2-phase + Gold Blessing), 50-layer 10-Boss Endless rotation, neon_musician cap & surprise Loot Goblin', () => {
    const idle = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };

    // 1. 主线 3 章中段首领（CH.01 W6 / CH.02 W8 / CH.03 W8）：生态随机抽签、2 阶段封顶、击败发金色祝福不误判通关
    const midChecks: Array<{ ch: 'bamboo' | 'shrine' | 'void'; waveIdx: number; pool: string[] }> = [
      { ch: 'bamboo', waveIdx: 5, pool: ['boss_taotie', 'boss_zhulong'] },
      { ch: 'shrine', waveIdx: 7, pool: ['boss_spider', 'boss_twins'] },
      { ch: 'void', waveIdx: 7, pool: ['boss_astrolabe', 'boss_xuanwu'] },
    ];
    for (const mc of midChecks) {
      const eng = new GameEngine(() => 0.1);
      eng.startNewRun('star_cat', undefined, {}, { chapterId: mc.ch, endless: false });
      eng.startWave(mc.waveIdx);
      const spec = eng.getCurrentWaveSpec();
      expect(spec.isMidBoss).toBe(true);
      const preview = getWavePreviewInfo(spec);
      expect(preview.badgeText).toContain('中段首领');

      const midBoss = eng.getActiveBoss();
      expect(midBoss).toBeTruthy();
      expect(mc.pool).toContain(midBoss!.kind);
      expect(midBoss!.isMidBoss).toBe(true);

      // 降到 20% 血量时，中段首领应停留在 P2 觉醒（不触发 P3 狂暴）
      midBoss!.hp = Math.max(1, Math.floor(midBoss!.maxHp * 0.2));
      eng.step(0.05, idle);
      expect(midBoss!.bossPhase).toBe(2);
      eng.step(0.05, idle);
      expect(midBoss!.bossPhase).toBe(2);

      // 击杀中段首领后等超新星击败演出（bossDeathLingerTimer）结束结算：必出金色祝福并衔接进店，绝不提前 victory！
      const goldBefore = eng.gold;
      for (const e of eng.enemies) e.hp = 0;
      for (let s = 0; s < 50 && eng.phase === 'combat'; s++) eng.step(0.05, idle);
      expect(eng.phase).toBe('blessing');
      expect(eng.gold).toBeGreaterThanOrEqual(goldBefore + 30);
    }

    // 2. 无尽模式 W5~W50 十王 50 层轮换：保留前 3 王老锚点，W20 终焉双刃机皇，W25~W50 轮值 6 位神话首领
    const expectedEndless = [
      'boss_samurai',
      'boss_fox',
      'boss_catgod',
      'boss',
      'boss_taotie',
      'boss_zhulong',
      'boss_spider',
      'boss_twins',
      'boss_astrolabe',
      'boss_xuanwu',
    ];
    for (let idx = 0; idx < expectedEndless.length; idx++) {
      const waveIdx = (idx + 1) * 5 - 1; // W5..W50 (0-based 4..49)
      const spec = getWaveSpecForRun('bamboo', waveIdx, true);
      expect(spec.bossKind).toBe(expectedEndless[idx]);
    }
    expect(ENEMIES.boss.baseHp).toBeGreaterThan(ENEMIES.boss_catgod.baseHp);

    // 3. 双精英波霓虹乐伎最多 1 只（防双奶互相抬血卡死），且 getActiveEliteChampion() 可正确捕获顶栏战将
    const healerEng = new GameEngine(() => 0.72); // Math.floor(0.72 * 9) = 6 → neon_musician
    healerEng.startNewRun('star_cat', undefined, {}, { chapterId: 'shrine', endless: false });
    healerEng.startWave(12); // CH.02 W13 双精英同台
    healerEng.stats.maxHp = 99999;
    healerEng.playerHp = 99999;
    healerEng.weapons = [];
    healerEng.waveTimeLeft = healerEng.getCurrentWaveSpec().durationSec * 0.8;
    for (let i = 0; i < 85; i++) healerEng.step(0.05, idle);
    const spawnedElites = healerEng.enemies.filter((e) => e.isElite);
    expect(spawnedElites.length).toBeGreaterThanOrEqual(2);
    expect(spawnedElites.filter((e) => e.eliteAffix === 'neon_musician')).toHaveLength(1);
    expect(healerEng.getActiveEliteChampion()).toBeTruthy();

    // 4. 黄金盗宝怪惊喜波次事件：主线 W9 保底触发（非 Boss 波、单局上限 1 次）
    const gobEng = new GameEngine(() => 0.5);
    gobEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false });
    gobEng.startWave(8); // CH.01 W9（非 Boss 波）
    gobEng.stats.maxHp = 99999;
    gobEng.playerHp = 99999;
    gobEng.weapons = [];
    gobEng.waveElapsedSec = 10;
    gobEng.step(0.05, idle);
    expect(gobEng.enemies.some((e) => e.kind === 'loot_goblin')).toBe(true);
  });

  it('implements V1.47 Multi-Boss / Duo-Boss system: Attack Token stagger, Survivor Boost 1v1, Endless W50/W55+, Crisis D5 & Daily duo_boss', () => {
    const idle = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };

    // 1. 5 组非对称精选黄金 CP & 无尽 W50 毕业首战 + W55+ 二周目双王轮换
    expect(DUO_BOSS_PAIRS).toHaveLength(5);
    const w50 = getWaveSpecForRun('bamboo', 49, true); // 第 50 层
    expect(w50.bossKind).toBe('boss_xuanwu');
    expect(w50.bossKind2).toBe('boss_zhulong');
    expect(w50.duoTitle).toBe('龟蛇龙阵');
    expect(w50.maxAlive).toBeLessThanOrEqual(12);
    expect(getWavePreviewInfo(w50).badgeText).toContain('双王');

    for (let i = 0; i < DUO_BOSS_PAIRS.length; i++) {
      const waveIdx = 54 + i * 5; // W55, W60, W65, W70, W75
      const spec = getWaveSpecForRun('bamboo', waveIdx, true);
      expect(spec.bossKind).toBe(DUO_BOSS_PAIRS[i].primary);
      expect(spec.bossKind2).toBe(DUO_BOSS_PAIRS[i].secondary);
      expect(spec.duoTitle).toBe(DUO_BOSS_PAIRS[i].title);
    }

    // 2. 主线危机 D5 关底双王协战（净空场地、双王 0.62× 血量）+ Attack Token 全局大招互斥与 4.5s 错峰冷却
    const eng = new GameEngine(() => 0.25);
    eng.startNewRun('star_cat', undefined, {}, { chapterId: 'shrine', endless: false, crisisLevel: 5 });
    eng.startWave(14); // CH.02 D5 W15: 九尾炎灵狐 × 盘丝织命姬
    const duo = eng.getActiveBosses();
    expect(duo).toHaveLength(2);
    expect(duo[0].kind).toBe('boss_fox');
    expect(duo[1].kind).toBe('boss_spider');
    expect(duo[0].isDuoBoss).toBe(true);
    expect(duo[1].isDuoBoss).toBe(true);
    // 净空场地：开局零小怪干扰
    expect(eng.enemies.filter((e) => !e.isBoss && !e.bossNodeKind)).toHaveLength(0);

    // 令牌独占测试：主王成功持令牌开启 4 拍大招，副王同帧尝试开大必须被拒绝！
    const ok1 = eng.triggerBossUltimate(duo[0]);
    expect(ok1).toBe(true);
    expect(eng.bossUltTokenOwnerId).toBe(duo[0].id);
    const ok2 = eng.triggerBossUltimate(duo[1]);
    expect(ok2).toBe(false);
    expect(eng.bossUltTokenOwnerId).toBe(duo[0].id);

    // 主王大招结束后自动释放令牌并施加 4.5s 全局喘息冷却，期间副王仍不可抢开大
    duo[0].bossUltTimer = 0;
    eng.step(0.05, idle);
    expect(eng.bossUltTokenOwnerId).toBeNull();
    expect(eng.bossUltGlobalCooldown).toBeGreaterThan(4.0);
    expect(eng.triggerBossUltimate(duo[1])).toBe(false);

    // 冷却归零后副王可顺利接棒持令牌开大
    eng.bossUltGlobalCooldown = 0;
    expect(eng.triggerBossUltimate(duo[1])).toBe(true);
    expect(eng.bossUltTokenOwnerId).toBe(duo[1].id);

    // 3. 残存者赋能（Survivor Boost）：斩杀主王不结束波次，回血 +15%，并让副王进入残存暴走 1v1 决战
    eng.stats.maxHp = 200;
    eng.playerHp = 100;
    const speedBefore = duo[1].speed;
    duo[0].hp = 0;
    eng.step(0.05, idle);
    expect(eng.phase).toBe('combat');
    expect(eng.bossDeathLingerTimer).toBe(0);
    expect(eng.playerHp).toBeGreaterThan(100);
    expect(duo[1].survivorBoosted).toBe(true);
    expect(duo[1].speed).toBeGreaterThan(speedBefore);
    expect(duo[1].bossPhase).toBeGreaterThanOrEqual(2);

    // 斩杀残存副王后进入超新星演出并正常通关 victory
    duo[1].hp = 0;
    for (let s = 0; s < 50 && eng.phase === 'combat'; s++) eng.step(0.05, idle);
    expect(eng.phase).toBe('victory');

    // 4. 每日特训「双王降临」异变积分加成校验
    const baseDaily = calculateDailyChallengeScore(12, 300, 1, 240, true, false, false);
    const duoDaily = calculateDailyChallengeScore(12, 300, 1, 240, true, false, true);
    expect(duoDaily).toBe(baseDaily + 550);

    // 5. 默认黄金甜点竞技场 2200×1720 与运行时热切缩放 setArenaSize() 实体平移/夹紧校验
    expect(ARENA_W).toBe(2200);
    expect(ARENA_H).toBe(1720);
    const arenaEng = new GameEngine(() => 0.4);
    arenaEng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false });
    expect(arenaEng.arenaW).toBe(2200);
    expect(arenaEng.arenaH).toBe(1720);
    arenaEng.setArenaSize(2800, 2200);
    expect(arenaEng.arenaW).toBe(2800);
    expect(arenaEng.arenaH).toBe(2200);
    expect(arenaEng.playerX).toBe(1400);
    expect(arenaEng.playerY).toBe(1100);
    arenaEng.setArenaSize(1800, 1380);
    expect(arenaEng.arenaW).toBe(1800);
    expect(arenaEng.arenaH).toBe(1380);
    expect(arenaEng.playerX).toBe(900);
    expect(arenaEng.playerY).toBe(690);
  });

  it('auto-scales Balance Lab builds legally up and down across waves (W1 -> W50 -> W100 -> W150 -> CH.01 W12)', async () => {
    const { scaleSimBuildToWave, SIM_BUILD_PRESETS, validateSimBuild } = await import('../src/dev/BalanceSimulator');
    // 1. 新增 W100 / W150 双王预设 100% 合法
    expect(validateSimBuild(SIM_BUILD_PRESETS.endgame_duo_w100).isLegal).toBe(true);
    expect(validateSimBuild(SIM_BUILD_PRESETS.endgame_apex_w150).isLegal).toBe(true);

    // 2. 从 W50 切到 W100、W150 时武器超限、金币、模组、圣遗物自动成长且始终合法
    const base50 = SIM_BUILD_PRESETS.endgame_hp_scale_w50;
    const w100 = scaleSimBuildToWave(base50, 100, true);
    const w150 = scaleSimBuildToWave(w100, 150, true);
    expect(validateSimBuild(w100).isLegal).toBe(true);
    expect(validateSimBuild(w150).isLegal).toBe(true);
    expect(w100.weapons[0].overclock).toBeGreaterThan(base50.weapons[0].overclock);
    expect(w150.weapons[0].overclock).toBeGreaterThan(w100.weapons[0].overclock);
    expect(w100.heldGold).toBeGreaterThan(base50.heldGold);
    expect(w150.items.whetstone).toBeGreaterThan(w100.items.whetstone);
    // 保留玩家当前选择的英雄与核心武器种类
    expect(w100.heroId).toBe(base50.heroId);
    expect(w100.weapons[0].defId).toBe(base50.weapons[0].defId);

    // 3. 往回切到 W1 或普通章节 CH.01 W12 时自动降级并清除超限/无尽圣遗物，保持 100% 合法
    const w1 = scaleSimBuildToWave(w150, 1, true);
    expect(validateSimBuild(w1).isLegal).toBe(true);
    expect(w1.weapons.length).toBeLessThanOrEqual(3);
    expect(w1.weapons[0].tier).toBe(1);
    expect(w1.weapons[0].overclock).toBe(0);

    const ch1w12 = scaleSimBuildToWave(w150, 12, false);
    expect(validateSimBuild(ch1w12).isLegal).toBe(true);
    expect(ch1w12.endless).toBe(false);
    expect(ch1w12.weapons.every((wp) => wp.overclock === 0)).toBe(true);
  });

  it('uses V1.48 edge-aware targeting, upgraded 12-weapon ranges & tactical-objective priority with self-defense override', () => {
    // 1. 全 12 把武器均已按 2200×1720 大图视野升级射程
    const byId = new Map(WEAPON_LIST.map((w) => [w.id, w]));
    expect(byId.get('dagger')!.range).toBeGreaterThanOrEqual(112);
    expect(byId.get('katana')!.range).toBeGreaterThanOrEqual(136);
    expect(byId.get('shotgun')!.range).toBeGreaterThanOrEqual(325);
    expect(byId.get('crossbow')!.range).toBeGreaterThanOrEqual(435);
    expect(byId.get('laser_prism')!.range).toBeGreaterThanOrEqual(510);

    const eng = new GameEngine(() => 0.5);
    eng.sandboxMode = true;
    eng.startNewRun('star_cat', undefined, {}, { chapterId: 'bamboo', endless: false });
    eng.enemies = [];

    // 2. 表面边缘距离索敌：大体型 Boss（半径 48）中心距 142px > 双刃射程 112px，但边缘距仅 94px <= 112px，必须能顺利锁定并触发！
    const bigBoss = eng.spawnEnemyAt('boss_xuanwu', eng.playerX + 142, eng.playerY, false);
    expect(bigBoss.radius).toBeGreaterThanOrEqual(42);
    expect(eng.findNearestEnemy(eng.playerX, eng.playerY, 112)?.id).toBe(bigBoss.id);

    // 3. 远程战术节点智能加权：黄金盗宝怪（240px）与普通史莱姆（180px）同在射程内时，优先锁定盗宝怪；
    //    但若史莱姆贴脸（边缘距 <= 95px）则立刻切回近身自保！
    eng.enemies = [];
    const slimeMid = eng.spawnEnemyAt('slime', eng.playerX + 180, eng.playerY, false);
    const goblin = eng.spawnEnemyAt('loot_goblin', eng.playerX + 240, eng.playerY, false);
    expect(eng.findSmartRangedTarget(eng.playerX, eng.playerY, 435)?.id).toBe(goblin.id);

    slimeMid.x = eng.playerX + 75;
    expect(eng.findSmartRangedTarget(eng.playerX, eng.playerY, 435)?.id).toBe(slimeMid.id);
  });

  it('calculates inflation-aware overclock weapon sell values in Endless with zero buy/sell arbitrage', () => {
    const eng = new GameEngine(() => 0.5);
    eng.startNewRun('star_cat', undefined, {}, { chapterId: 'void', endless: true });
    eng.waveIndex = 91; // W92 无尽深渊
    const t3Buy = eng.getInflatedShopPrice(Math.round(28 * 3.2)); // 聚能激光柱 T3 买入价 (~3343)
    const t3Sell = eng.getWeaponSellValue({ defId: 'laser_prism', tier: 3, overclockLevel: 0 });
    const t4Oc0Sell = eng.getWeaponSellValue({ defId: 'laser_prism', tier: 4, overclockLevel: 0 });
    const t4Oc8Sell = eng.getWeaponSellValue({ defId: 'laser_prism', tier: 4, overclockLevel: 8 });
    const t4Oc9Sell = eng.getWeaponSellValue({ defId: 'laser_prism', tier: 4, overclockLevel: 9 });
    const oc9Buy = eng.getInflatedShopPrice(Math.round(28 * 2.15 * (1 + 8 * 0.04)));

    // 1. 高层神阶+8 回收残值大幅提升（不再是区区 +96 金），且随超限递增
    expect(t4Oc8Sell).toBeGreaterThan(2000);
    expect(t4Oc8Sell).toBeGreaterThan(t4Oc0Sell);
    expect(t4Oc9Sell).toBeGreaterThan(t4Oc8Sell);
    // 2. 严格防套利：同波买入 T3 立刻卖出必亏、同波买入 +1 超限立刻卖出增量严格低于超限买入价
    expect(t3Sell).toBeLessThan(t3Buy * 0.5);
    expect(t4Oc9Sell - t4Oc8Sell).toBeLessThan(oc9Buy * 0.5);
  });

  it('prevents burn DoT from healing Mid-Bosses (like boss_astrolabe) back to 35% HP in phase 2', () => {
    const eng = new GameEngine(() => 0.1);
    const idle = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };
    eng.startNewRun('star_cat', undefined, {}, { chapterId: 'void', endless: false });
    eng.startWave(7); // CH.03 W8 中段首领：浑天星仪
    const midBoss = eng.getActiveBoss();
    expect(midBoss).toBeTruthy();
    expect(midBoss!.kind).toBe('boss_astrolabe');
    expect(midBoss!.isMidBoss).toBe(true);

    // 进入 P2 并将血量降至 20%（远低于 35% 门槛）且挂上高额灼烧，验证灼烧只会正常扣血直至击杀，绝不回弹到 35%
    midBoss!.bossPhase = 2;
    midBoss!.bossIntroTimer = 0;
    const startHp = Math.floor(midBoss!.maxHp * 0.2);
    midBoss!.hp = startHp;
    midBoss!.burnTimer = 4.0;
    midBoss!.burnDps = Math.ceil(startHp * 0.8);
    midBoss!.burnTickAccum = 0.49;

    // 远离武器射程，纯验证灼烧 DoT 扣血
    eng.playerX = midBoss!.x + 650;
    eng.playerY = midBoss!.y;
    eng.step(0.02, idle);
    expect(midBoss!.hp).toBeLessThan(startHp); // 绝不能被回血拉回 35%!

    // 继续步进 3 秒，灼烧能正常将中段首领烧死到 <= 0
    for (let i = 0; i < 60; i++) {
      if (eng.phase !== 'combat') break;
      eng.step(0.05, idle);
    }
    expect(midBoss!.hp).toBeLessThanOrEqual(0);
  });

  it('hardens V1.50 audit invariants: boss-node death loop safety, revive preserves moon_twin & clears telegraphs, neon_musician ignores Boss, fate_shelf blocks rerollShop', () => {
    const idle = { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };
    const eng = new GameEngine(() => 0.3);
    eng.startNewRun('star_cat', undefined, {}, {
      dailyChallenge: {
        ...getDailyChallengeSpec('2026-12-08'),
        mutatorIds: ['greed_feast', 'fate_shelf'],
      },
    });
    // 1. 命运货架内核级禁止手动刷新
    eng.phase = 'shop';
    eng.gold = 999;
    expect(eng.canGoldRerollShop()).toBe(false);
    expect(eng.rerollShop(false)).toBe(false);

    // 2. 击杀带多个伴生节点的 Boss（且节点位于数组前部）时，flushDeadEnemies / updateEnemies 绝不越界崩溃
    eng.phase = 'combat';
    eng.enemies = [];
    const spider = eng.spawnEnemyAt('boss_spider', eng.playerX + 350, eng.playerY, false);
    const cocoon1 = eng.spawnEnemyAt('slime', eng.playerX + 200, eng.playerY, false);
    cocoon1.bossNodeKind = 'lantern_cocoon';
    cocoon1.bossNodeOwnerId = spider.id;
    const cocoon2 = eng.spawnEnemyAt('slime', eng.playerX + 240, eng.playerY, false);
    cocoon2.bossNodeKind = 'lantern_cocoon';
    cocoon2.bossNodeOwnerId = spider.id;
    // 刻意将伴生节点排在 Boss 之前，制造 filter 缩表后索引越界的极端条件
    eng.enemies = [cocoon1, cocoon2, spider];
    spider.hp = 0;
    expect(() => eng.step(0.016, idle)).not.toThrow();
    expect(eng.enemies.some((en) => en.bossNodeOwnerId === spider.id)).toBe(false);

    // 3. 广告复活保留阴阳双子伴生体「望舒」，并清空 bossLines & astrolabeZones
    eng.enemies = [];
    const twins = eng.spawnEnemyAt('boss_twins', eng.playerX + 120, eng.playerY, false);
    const moon = eng.enemies.find((en) => en.bossNodeKind === 'moon_twin' && en.bossNodeOwnerId === twins.id);
    expect(moon).toBeTruthy();
    moon!.x = eng.playerX + 60;
    moon!.y = eng.playerY;
    eng.astrolabeZones.push({
      id: 99901,
      x: eng.playerX,
      y: eng.playerY,
      radius: 400,
      safeAngle: 0,
      safeHalfAngle: 0.4,
      sectorCount: 12,
      rotation: 0,
      warmupSec: 1.0,
      maxWarmupSec: 1.0,
      detonateLife: 0.4,
      maxDetonateLife: 0.4,
      detonated: false,
      damage: 40,
      sourceBossId: twins.id,
    });
    eng.phase = 'defeat';
    eng.revivedThisRun = false;
    expect(eng.reviveWithAd()).toBe(true);
    expect(eng.enemies.some((en) => en.bossNodeKind === 'moon_twin')).toBe(true);
    expect(eng.astrolabeZones).toHaveLength(0);
    expect(eng.bossLines).toHaveLength(0);

    // 4. 霓虹乐师不会给 Boss 牵线奶血
    eng.enemies = [];
    const bossTarget = eng.spawnEnemyAt('boss_samurai', eng.playerX + 420, eng.playerY, false);
    bossTarget.hp = Math.floor(bossTarget.maxHp * 0.6);
    const musician = eng.spawnEnemyAt('slime', bossTarget.x + 80, bossTarget.y, true);
    musician.eliteAffix = 'neon_musician';
    musician.aiState = 'charge';
    musician.eliteChargeSkill = 'primary';
    musician.aiTimer = 0.01;
    eng.step(0.02, idle);
    expect(bossTarget.healerBuffTimer ?? 0).toBe(0);
  });
});
