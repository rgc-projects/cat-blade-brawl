import { describe, expect, it } from 'vitest';
import { GameEngine } from '@core/GameEngine';
import { PhysicsChain, solveTwoBoneIK } from '@core/ik';
import { AdManager } from '@platform/AdManager';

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
