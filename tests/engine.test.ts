import { describe, expect, it } from 'vitest';
import { GameEngine } from '@core/GameEngine';
import { HERO_LIST, HERO_SKINS } from '@core/heroes';
import { PhysicsChain, solveTwoBoneIK } from '@core/ik';
import { AdManager } from '@platform/AdManager';
import { ProgressStore, StorageBackend } from '@platform/ProgressStore';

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
    expect(engine.enemies.length).toBeGreaterThanOrEqual(5);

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
  it('provides 4 distinct heroes and 12 skins with unique starter loadouts and active skills', () => {
    expect(HERO_LIST).toHaveLength(4);
    expect(HERO_SKINS).toHaveLength(12);

    const idleInput = { moveX: 1, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };

    // 赤焰狐忍：开局双匕首 + 移速/暴击加成 + 烈焰旋风斩（双环斩 + 移速爆发）
    const fox = new GameEngine(() => 0.5);
    fox.startNewRun('flame_fox', 'flame_fox_snow');
    expect(fox.weapons).toHaveLength(2);
    expect(fox.weapons[0].defId).toBe('dagger');
    expect(fox.weapons[1].defId).toBe('dagger');
    expect(fox.stats.moveSpeed).toBeGreaterThan(260);
    expect(fox.triggerActiveSkill(idleInput)).toBe(true);
    expect(fox.slashBursts).toHaveLength(2);
    expect(fox.playerSpeedBoostTimer).toBeGreaterThan(1);

    // 雷霆机甲猫：高血高甲 + 电磁震荡（清周围敌弹 + 击退受伤）
    const mecha = new GameEngine(() => 0.5);
    mecha.startNewRun('mecha_cat', 'mecha_cat_eva');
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

    // 进度解锁：斩敌 55 只 + 抵达第 4 波 -> 自动免费解锁赤焰狐忍、雷霆机甲猫、绯樱夜刃与鎏金星皇
    const unlocked = store.recordRunResult(55, 4, false);
    expect(unlocked.newHeroes).toContain('flame_fox');
    expect(unlocked.newHeroes).toContain('mecha_cat');
    expect(unlocked.newSkins).toContain('star_cat_sakura');
    expect(unlocked.newSkins).toContain('star_cat_gold');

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
