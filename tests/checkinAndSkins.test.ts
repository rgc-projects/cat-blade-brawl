import { describe, expect, it } from 'vitest';
import { HERO_SKINS, SKIN_BY_ID } from '@core/heroes';
import { DAILY_CHECKIN_REWARDS } from '@core/meta';
import { ProgressStore } from '@platform/ProgressStore';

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

describe('V1.51 Daily 7-Day Cyclic Check-In & Skin Stardust Economy', () => {
  it('supports base claim, same-day ad double catch-up, non-resetting skip days, and 7-day cycle wrap', () => {
    const storage = new MemoryStorage();
    let currentDay = '2026-12-09';
    const store = new ProgressStore(storage, () => currentDay);

    // Day 1: fresh state
    const s1 = store.getDailyCheckInState();
    expect(s1.cycle).toBe(1);
    expect(s1.activeDay).toBe(1);
    expect(s1.canClaimBaseToday).toBe(true);
    expect(s1.canCatchUpDoubleToday).toBe(false);
    expect(s1.todayReward.baseStardust).toBe(120);

    // Claim base (+120)
    const r1 = store.claimDailyCheckIn(false);
    expect(r1).toEqual({ ok: true, stardustAwarded: 120, day: 1, doubled: false });
    expect(store.getSnapshot().stardust).toBe(120);
    expect(store.claimDailyCheckIn(false).ok).toBe(false);

    // Same-day catch-up double (+120 -> 240)
    const afterBase = store.getDailyCheckInState();
    expect(afterBase.canClaimBaseToday).toBe(false);
    expect(afterBase.canCatchUpDoubleToday).toBe(true);
    expect(afterBase.slots[0].status).toBe('claimed_can_double');

    const catchUp = store.claimDailyCheckInDoubleCatchUp();
    expect(catchUp).toEqual({ ok: true, stardustAwarded: 120, day: 1 });
    expect(store.getSnapshot().stardust).toBe(240);
    expect(store.claimDailyCheckInDoubleCatchUp().ok).toBe(false);
    expect(store.getDailyCheckInState().slots[0].status).toBe('claimed_doubled');

    // Skip 3 calendar days -> does NOT reset streak, advances to Day 2
    currentDay = '2026-12-13';
    const s2 = store.getDailyCheckInState();
    expect(s2.cycle).toBe(1);
    expect(s2.activeDay).toBe(2);
    expect(s2.slots[0].status).toBe('past');
    expect(s2.slots[1].status).toBe('today');

    // Direct double claim on Day 2 (+320)
    const r2 = store.claimDailyCheckIn(true);
    expect(r2).toEqual({ ok: true, stardustAwarded: 320, day: 2, doubled: true });
    expect(store.getSnapshot().stardust).toBe(560);
    expect(store.getDailyCheckInState().canCatchUpDoubleToday).toBe(false);

    // Advance Days 3..7 and verify Day 7 gives 600 base / 1200 double and wraps cleanly to Cycle 2 Day 1
    const dates = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'];
    for (let i = 0; i < dates.length; i++) {
      currentDay = dates[i];
      const expectedDay = i + 3;
      const st = store.getDailyCheckInState();
      expect(st.activeDay).toBe(expectedDay);
      const claim = store.claimDailyCheckIn(expectedDay === 7);
      expect(claim.ok).toBe(true);
      if (expectedDay === 7) {
        expect(claim.stardustAwarded).toBe(DAILY_CHECKIN_REWARDS[6].baseStardust * 2);
      }
    }

    // Next calendar day enters Cycle 2 Day 1
    currentDay = '2026-12-19';
    const cycle2 = store.getDailyCheckInState();
    expect(cycle2.cycle).toBe(2);
    expect(cycle2.activeDay).toBe(1);
    expect(cycle2.canClaimBaseToday).toBe(true);
    expect(cycle2.slots[0].status).toBe('today');
  });

  it('enforces TapTap-friendly skin ad thresholds (10x 1-ad, 2x 2-ad), high endless wave gates (50/80), and stardust exchange', () => {
    const nonFreeSkins = HERO_SKINS.filter((s) => !s.unlock.free);
    expect(nonFreeSkins.length).toBe(12);
    const oneAdSkins = nonFreeSkins.filter((s) => (s.unlock.adWatchesRequired ?? 0) === 1);
    const twoAdSkins = nonFreeSkins.filter((s) => (s.unlock.adWatchesRequired ?? 0) === 2);
    expect(oneAdSkins.length).toBe(10);
    expect(twoAdSkins.map((s) => s.id).sort()).toEqual(['mecha_cat_obsidian', 'shadow_king_crimson']);
    expect(SKIN_BY_ID.mecha_cat_obsidian.unlock.endlessWaveRequired).toBe(50);
    expect(SKIN_BY_ID.shadow_king_crimson.unlock.endlessWaveRequired).toBe(80);

    const storage = new MemoryStorage();
    const store = new ProgressStore(storage, () => '2026-12-09');

    // Clearing CH.01 no longer auto-unlocks star_cat_gold or mecha_cat_neon
    store.recordRunResult(250, 12, true, 50, { chapterId: 'bamboo', heroId: 'star_cat' });
    expect(store.isSkinUnlocked('star_cat_gold')).toBe(false);
    expect(store.isSkinUnlocked('mecha_cat_neon')).toBe(false);

    // Stardust purchase rejected cleanly when short
    const shortRes = store.purchaseSkinWithStardust('flame_fox_snow');
    expect(shortRes.ok).toBe(false);
    expect(shortRes.cost).toBe(800);
    expect(shortRes.missing).toBeGreaterThan(0);

    // Grant enough stardust via daily check-in + runs and purchase flame_fox_snow
    store.claimDailyCheckIn(true); // +240
    store.recordRunResult(1200, 35, false, 120, { endless: true, heroId: 'star_cat' });
    store.recordRunResult(1200, 35, false, 120, { endless: true, heroId: 'star_cat' });
    const before = store.getSnapshot().stardust;
    expect(before).toBeGreaterThanOrEqual(800);
    const buyRes = store.purchaseSkinWithStardust('flame_fox_snow');
    expect(buyRes).toEqual({ ok: true, cost: 800, missing: 0 });
    expect(store.isSkinUnlocked('flame_fox_snow')).toBe(true);
    expect(store.getSelectedSkinId('flame_fox')).toBe('flame_fox_snow');
    expect(store.getSnapshot().stardust).toBe(before - 800);

    // Endless wave 50 unlocks mecha_cat_obsidian; 80 unlocks shadow_king_crimson
    store.recordRunResult(1200, 49, false, 120, { endless: true, heroId: 'mecha_cat' });
    expect(store.isSkinUnlocked('mecha_cat_obsidian')).toBe(false);
    store.recordRunResult(1500, 50, false, 140, { endless: true, heroId: 'mecha_cat' });
    expect(store.isSkinUnlocked('mecha_cat_obsidian')).toBe(true);
    expect(store.isSkinUnlocked('shadow_king_crimson')).toBe(false);
    store.recordRunResult(2000, 80, false, 200, { endless: true, heroId: 'shadow_king' });
    expect(store.isSkinUnlocked('shadow_king_crimson')).toBe(true);
  });

  it('preserves already-unlocked skins from legacy saves without dailyCheckIn field', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      'cat_blade_brawl_progress_v1',
      JSON.stringify({
        version: 6,
        stardust: 500,
        unlockedHeroIds: ['star_cat', 'mecha_cat'],
        unlockedSkinIds: ['star_cat_cyber', 'star_cat_gold', 'mecha_cat_default', 'mecha_cat_neon'],
        selectedSkinByHero: { star_cat: 'star_cat_gold', mecha_cat: 'mecha_cat_neon' },
      }),
    );

    const store = new ProgressStore(storage, () => '2026-12-09');
    expect(store.isSkinUnlocked('star_cat_gold')).toBe(true);
    expect(store.isSkinUnlocked('mecha_cat_neon')).toBe(true);
    expect(store.getSelectedSkinId('star_cat')).toBe('star_cat_gold');
    expect(store.getDailyCheckInState().activeDay).toBe(1);
    expect(store.getDailyCheckInState().canClaimBaseToday).toBe(true);
  });
});
