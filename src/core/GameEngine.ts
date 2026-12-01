import {
  ENEMIES,
  getWeaponSellPrice,
  ITEMS,
  SYNERGY_LIST,
  TIER_META,
  WEAPON_LIST,
  WEAPONS,
} from './catalog';
import { BLESSINGS, CHAPTERS, ChapterWaveSpec, getWaveSpecForRun } from './chapters';
import { HEROES, resolveHeroSkin } from './heroes';
import { lerpAngle, PhysicsChain } from './ik';
import { TalentLevels, TALENTS } from './meta';
import {
  ActiveSynergyState,
  AfterimageEntity,
  BlessingDef,
  ChapterId,
  EnemyEntity,
  EnemyKind,
  EquippedWeapon,
  FloatingTextEntity,
  GamePhase,
  HazardZoneEntity,
  HeroDef,
  HeroId,
  HeroSkinDef,
  LightningBoltEntity,
  ParticleEntity,
  PickupEntity,
  PlayerStats,
  ProjectileEntity,
  ShopOffer,
  SlashBurstEntity,
  Vec2,
  WeaponTag,
  WeaponTier,
} from './types';

export const ARENA_W = 1480;
export const ARENA_H = 1040;
export const MAX_WEAPONS = 6;

export type SoundEvent =
  | 'slash'
  | 'thrust'
  | 'shoot'
  | 'shotgun'
  | 'hit'
  | 'crit'
  | 'kill'
  | 'gold'
  | 'dash'
  | 'hurt'
  | 'buy'
  | 'merge'
  | 'wave_clear';

export interface InputState {
  moveX: number;
  moveY: number;
  aimWorldX: number | null;
  aimWorldY: number | null;
  manualAim: boolean;
}

/**
 * 纯 TypeScript 动作肉鸽核心引擎（零 DOM 依赖，可直接在 Node 单元测试或迁入 Cocos Creator）
 */
export class GameEngine {
  public phase: GamePhase = 'menu';
  public paused = false;
  public chapterId: ChapterId = 'bamboo';
  public endlessMode = false;
  public waveIndex = 0;
  public waveTimeLeft = 0;
  public totalKills = 0;
  public gold = 0;
  public revivedThisRun = false;
  public comboCount = 0;
  public comboTimer = 0;
  public maxCombo = 0;
  public skillDamageDealt = 0;
  public ownedBlessings: string[] = [];
  public pendingBlessings: BlessingDef[] = [];
  public blessingPicksRemaining = 0;
  public blessingExtraAdsUsed = 0;

  public activeHeroId: HeroId = 'star_cat';
  public activeSkinId: string = HEROES.star_cat.defaultSkinId;

  // 玩家状态
  public playerX = ARENA_W / 2;
  public playerY = ARENA_H / 2;
  public playerVx = 0;
  public playerVy = 0;
  public playerHp = 100;
  public playerFacingX: 1 | -1 = 1;
  public playerLookAngle = 0;
  public playerWalkPhase = 0;
  public playerMoving = false;
  public playerInvincibleTimer = 0;
  public playerHurtFlash = 0;
  public playerBodyLean = 0;
  public playerDashTimer = 0;
  public playerSpeedBoostTimer = 0;
  public playerOverdriveTimer = 0;
  public ecoMode = false;
  public shopFreeRerollsUsed = 0;
  public readonly maxFreeRerollsPerWave = 2;
  /** 主角与武器挥砍/射击的全身联动状态（蓄力压缩 / 挥劈前冲 / 护目镜闪光） */
  public playerAttackPhase: 'none' | 'windup' | 'strike' = 'none';
  public playerAttackAnim = 0;
  public playerAttackAngle = 0;
  public dashCooldown = 0;
  public dashMaxCooldown = 2.2;
  public readonly scarf = new PhysicsChain(5, 8.5, ARENA_W / 2, ARENA_H / 2);

  public stats: PlayerStats = this.createDefaultStats();
  public ownedItems: string[] = [];
  public weapons: EquippedWeapon[] = [];

  // 世界实体
  public enemies: EnemyEntity[] = [];
  public projectiles: ProjectileEntity[] = [];
  public pickups: PickupEntity[] = [];
  public particles: ParticleEntity[] = [];
  public floatingTexts: FloatingTextEntity[] = [];
  public afterimages: AfterimageEntity[] = [];
  public slashBursts: SlashBurstEntity[] = [];
  public lightningBolts: LightningBoltEntity[] = [];
  public hazards: HazardZoneEntity[] = [];

  // 商店
  public shopOffers: ShopOffer[] = [];
  public shopRerollCost = 6;

  // 镜头震动 & 微顿帧
  public shakeTime = 0;
  public shakeMagnitude = 0;
  public hitstopTimer = 0;
  public elapsedSec = 0;

  // 音效 & 图鉴发现回调（由表现层注入，内核无 DOM/音频依赖）
  public onSound?: (event: SoundEvent) => void;
  public onDiscover?: (kind: 'weapon' | 'enemy' | 'blessing', id: string) => void;

  private prevWalkSin = 0;
  private spawnTimer = 0;
  private nextId = 1;
  private dashTrailAccum = 0;
  private eliteSpawnedThisWave = false;

  constructor(private readonly rng: () => number = Math.random) {}

  private createDefaultStats(): PlayerStats {
    return {
      maxHp: 100,
      damageMult: 1,
      attackSpeedMult: 1,
      moveSpeed: 235,
      critBonus: 0,
      lifesteal: 0,
      armor: 0,
      pickupRange: 105,
      dodgeChance: 0,
      skillCdMult: 1,
      goldBonusPct: 0,
      bonusPierce: 0,
      waveBonusGold: 0,
      burnOnCrit: false,
      healOnSkill: 0,
      healOnGold: false,
    };
  }

  public getSynergyStates(): ActiveSynergyState[] {
    const counts: Record<WeaponTag, number> = {
      blade: 0,
      gun: 0,
      thunder: 0,
      arcane: 0,
      swift: 0,
    };
    for (const w of this.weapons) {
      const def = WEAPONS[w.defId];
      if (!def) continue;
      for (const tag of def.tags) {
        counts[tag] += 1;
      }
    }
    return SYNERGY_LIST.map((def) => {
      const count = counts[def.tag];
      const activeLevel: 0 | 2 | 4 | 6 = count >= 6 ? 6 : count >= 4 ? 4 : count >= 2 ? 2 : 0;
      return { def, count, activeLevel };
    });
  }

  public getSynergyLevel(tag: WeaponTag): 0 | 2 | 4 | 6 {
    let count = 0;
    for (const w of this.weapons) {
      const def = WEAPONS[w.defId];
      if (def?.tags.includes(tag)) count += 1;
    }
    return count >= 6 ? 6 : count >= 4 ? 4 : count >= 2 ? 2 : 0;
  }

  public getEffectiveMoveSpeed(): number {
    const swiftLv = this.getSynergyLevel('swift');
    return this.stats.moveSpeed * (swiftLv >= 2 ? 1.1 : 1);
  }

  public getEffectiveDodgeChance(): number {
    const swiftLv = this.getSynergyLevel('swift');
    return Math.min(0.6, this.stats.dodgeChance + (swiftLv >= 2 ? 0.06 : 0));
  }

  public getEffectiveCritBonus(): number {
    const swiftLv = this.getSynergyLevel('swift');
    return this.stats.critBonus + (swiftLv >= 4 ? 0.15 : 0);
  }

  public getEffectiveAttackSpeedMult(isRanged: boolean): number {
    const gunLv = this.getSynergyLevel('gun');
    const swiftLv = this.getSynergyLevel('swift');
    const gunBonus = isRanged && gunLv >= 4 ? 0.2 : 0;
    const swiftBonus = swiftLv >= 6 ? (this.getEffectiveMoveSpeed() * 0.25) / 235 : 0;
    const overdriveBonus = this.playerOverdriveTimer > 0 ? 0.55 : 0;
    return Math.max(0.35, this.stats.attackSpeedMult + gunBonus + swiftBonus + overdriveBonus);
  }

  public getEffectiveSkillCooldown(): number {
    const hero = this.getActiveHero();
    const arcaneLv = this.getSynergyLevel('arcane');
    const cdMult = Math.max(0.35, this.stats.skillCdMult * (arcaneLv >= 2 ? 0.85 : 1));
    return (hero.skill.cooldownSec * cdMult) / Math.max(0.5, this.stats.attackSpeedMult);
  }

  public getComboGoldBonusPct(): number {
    if (this.comboCount >= 50) return 0.3;
    if (this.comboCount >= 25) return 0.2;
    if (this.comboCount >= 10) return 0.1;
    return 0;
  }

  public getDamageBreakdown(): Array<{ label: string; color: string; damage: number; share: number }> {
    const entries: Array<{ label: string; color: string; damage: number }> = [];
    for (const w of this.weapons) {
      const def = WEAPONS[w.defId];
      const tm = TIER_META[w.tier];
      entries.push({
        label: `${def.name}(${tm.label})`,
        color: def.color,
        damage: Math.round(w.damageDealt),
      });
    }
    const hero = this.getActiveHero();
    entries.push({
      label: `${hero.skill.icon} ${hero.skill.name}`,
      color: this.getActiveSkin().palette.skillPrimary,
      damage: Math.round(this.skillDamageDealt),
    });
    const total = entries.reduce((acc, e) => acc + e.damage, 0);
    return entries
      .sort((a, b) => b.damage - a.damage)
      .map((e) => ({
        ...e,
        share: total > 0 ? e.damage / total : 0,
      }));
  }

  public togglePause(force?: boolean): boolean {
    if (this.phase !== 'combat') {
      this.paused = false;
      return false;
    }
    this.paused = force !== undefined ? force : !this.paused;
    return this.paused;
  }

  public getActiveHero(): HeroDef {
    return HEROES[this.activeHeroId];
  }

  public getActiveSkin(): HeroSkinDef {
    return resolveHeroSkin(this.activeHeroId, this.activeSkinId);
  }

  /**
   * 切换大厅舞台预览角色与皮肤（同步切换手中展示的初始武器）
   */
  public setPreviewHero(heroId: HeroId, skinId?: string): void {
    const hero = HEROES[heroId];
    const skin = resolveHeroSkin(heroId, skinId);
    this.activeHeroId = hero.id;
    this.activeSkinId = skin.id;
    this.dashMaxCooldown = hero.skill.cooldownSec;
    if (this.phase === 'menu') {
      this.weapons = [];
      for (const sw of hero.starterWeapons) {
        this.addOrMergeWeapon(sw.defId, sw.tier, false);
      }
      this.positionWeaponsForPreview();
    }
  }

  private positionWeaponsForPreview(): void {
    const count = this.weapons.length;
    for (let i = 0; i < count; i++) {
      const w = this.weapons[i];
      const slot = this.getWeaponSlotOffset(i, count);
      w.mountX = this.playerX + slot.x;
      w.mountY = this.playerY + slot.y;
      w.aimAngle = slot.x >= 0 ? -0.15 : Math.PI + 0.15;
      w.renderAngle = w.aimAngle;
    }
  }

  public startNewRun(
    heroId: HeroId = this.activeHeroId,
    skinId: string = this.activeSkinId,
    talents: TalentLevels = {},
    opts: { chapterId?: ChapterId; endless?: boolean } = {},
  ): void {
    const hero = HEROES[heroId];
    const skin = resolveHeroSkin(heroId, skinId);
    this.activeHeroId = hero.id;
    this.activeSkinId = skin.id;
    this.chapterId = opts.chapterId ?? 'bamboo';
    this.endlessMode = Boolean(opts.endless);
    this.dashMaxCooldown = hero.skill.cooldownSec;

    this.stats = this.createDefaultStats();
    this.applyItemEffects(hero.statBonuses);
    this.applyTalentBonuses(talents);

    this.ownedItems = [];
    this.ownedBlessings = [];
    this.pendingBlessings = [];
    this.blessingPicksRemaining = 0;
    this.blessingExtraAdsUsed = 0;
    this.weapons = [];
    this.shopOffers = [];
    this.gold = 12 + (talents.fortune ?? 0) * TALENTS.fortune.perLevelValue;
    this.totalKills = 0;
    this.waveIndex = 0;
    this.revivedThisRun = false;
    this.paused = false;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.skillDamageDealt = 0;
    this.playerSpeedBoostTimer = 0;
    this.playerOverdriveTimer = 0;
    this.shopFreeRerollsUsed = 0;
    this.playerHp = this.stats.maxHp;

    // 按当前出战英雄装配初始武器（允许双持同名 1 阶武器，如赤焰狐忍的双匕首）
    for (const sw of hero.starterWeapons) {
      this.addOrMergeWeapon(sw.defId, sw.tier, false);
    }

    this.startWave(0);
  }

  private applyTalentBonuses(talents: TalentLevels): void {
    const vit = talents.vitality ?? 0;
    const might = talents.might ?? 0;
    const agi = talents.agility ?? 0;
    const focus = talents.focus ?? 0;
    const haste = talents.haste ?? 0;

    if (vit > 0) this.stats.maxHp += vit * TALENTS.vitality.perLevelValue;
    if (might > 0) this.stats.damageMult += might * TALENTS.might.perLevelValue;
    if (agi > 0) this.stats.moveSpeed *= 1 + agi * TALENTS.agility.perLevelValue;
    if (focus > 0) this.stats.critBonus += focus * TALENTS.focus.perLevelValue;
    if (haste > 0) {
      this.stats.skillCdMult = Math.max(
        0.4,
        this.stats.skillCdMult * (1 - haste * TALENTS.haste.perLevelValue),
      );
    }
  }

  public startWave(index: number): void {
    const ch = CHAPTERS[this.chapterId];
    this.waveIndex = this.endlessMode ? index : Math.min(index, ch.waves.length - 1);
    const spec = this.getCurrentWaveSpec();
    this.phase = 'combat';
    this.waveTimeLeft = spec.durationSec;
    this.spawnTimer = 0.25;
    this.hitstopTimer = 0;
    this.dashCooldown = 0;
    this.eliteSpawnedThisWave = false;

    this.playerX = ARENA_W / 2;
    this.playerY = ARENA_H / 2;
    this.playerVx = 0;
    this.playerVy = 0;
    this.playerHp = Math.min(this.stats.maxHp, this.playerHp + Math.round(this.stats.maxHp * 0.25));
    this.playerInvincibleTimer = 0.8;
    this.scarf.reset(this.playerX, this.playerY - 4, this.playerFacingX);

    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.particles = [];
    this.floatingTexts = [];
    this.afterimages = [];
    this.slashBursts = [];
    this.lightningBolts = [];
    this.hazards = [];
    this.paused = false;

    for (const w of this.weapons) {
      w.animState = 'idle';
      w.animTimer = 0;
      w.cooldownTimer = 0.15;
      w.offsetAlongAim = 0;
      w.recoilVel = 0;
      w.angleHistory = [];
    }

    // 预刷 5 只外围先锋怪，确保开局 1.5 秒内即可挥刀交战
    for (let i = 0; i < 5; i++) {
      const kind = spec.pool[i % spec.pool.length];
      const ang = (i / 5) * Math.PI * 2 + 0.4;
      this.spawnEnemyAt(kind, this.playerX + Math.cos(ang) * 280, this.playerY + Math.sin(ang) * 230);
    }
    if (spec.bossKind) {
      this.spawnEnemyAt(spec.bossKind, this.playerX, this.playerY - 310);
    }
  }

  public getCurrentWaveSpec(): ChapterWaveSpec {
    return getWaveSpecForRun(this.chapterId, this.waveIndex, this.endlessMode);
  }

  public getTotalWavesInChapter(): number {
    return CHAPTERS[this.chapterId].waves.length;
  }

  public getActiveBoss(): EnemyEntity | null {
    return this.enemies.find((e) => e.isBoss && e.hp > 0) ?? null;
  }

  /** 打开精英宝箱三选一金色祝福 */
  public openBlessingSelection(): void {
    const available = BLESSINGS.filter((b) => !this.ownedBlessings.includes(b.id));
    const pool = available.length >= 3 ? [...available] : [...BLESSINGS];
    const picks: BlessingDef[] = [];
    for (let i = 0; i < 3 && pool.length > 0; i++) {
      const idx = Math.floor(this.rng() * pool.length);
      picks.push(pool.splice(idx, 1)[0]);
    }
    this.pendingBlessings = picks;
    this.blessingPicksRemaining = 1;
    this.phase = 'blessing';
    this.onSound?.('merge');
  }

  public chooseBlessing(blessingId: string): boolean {
    if (this.phase !== 'blessing') return false;
    const idx = this.pendingBlessings.findIndex((b) => b.id === blessingId);
    if (idx < 0) return false;
    const chosen = this.pendingBlessings.splice(idx, 1)[0];
    this.ownedBlessings.push(chosen.id);
    this.onDiscover?.('blessing', chosen.id);
    this.applyBlessingEffects(chosen);
    this.blessingPicksRemaining -= 1;
    this.onSound?.('buy');

    if (this.blessingPicksRemaining <= 0 || this.pendingBlessings.length === 0) {
      this.pendingBlessings = [];
      this.blessingPicksRemaining = 0;
      this.phase = 'combat';
      this.playerInvincibleTimer = Math.max(this.playerInvincibleTimer, 0.9);
    }
    return true;
  }

  /** 看广告「三选二全拿」（每局最多 2 次） */
  public grantExtraBlessingPickWithAd(): boolean {
    if (this.phase !== 'blessing' || this.blessingExtraAdsUsed >= 2) return false;
    if (this.pendingBlessings.length <= this.blessingPicksRemaining) return false;
    this.blessingExtraAdsUsed += 1;
    this.blessingPicksRemaining += 1;
    this.onSound?.('merge');
    return true;
  }

  private applyBlessingEffects(b: BlessingDef): void {
    const eff = b.effects;
    this.applyItemEffects(eff);
    if (eff.burnOnCrit) this.stats.burnOnCrit = true;
    if (eff.healOnSkill) this.stats.healOnSkill += eff.healOnSkill;
    if (eff.healOnGold) this.stats.healOnGold = true;
  }

  /**
   * 装备新武器或自动与同名同阶武器合成为更高阶（支持满 6 槽时原地合成）
   */
  public addOrMergeWeapon(
    defId: string,
    tier: WeaponTier = 1,
    allowMerge = true,
  ): 'equipped' | 'merged' | 'full' {
    // 优先检查能否与已有同名同阶武器直接合成（最高 4 阶）
    if (allowMerge && tier < 4) {
      const match = this.weapons.find((w) => w.defId === defId && w.tier === tier);
      if (match) {
        match.tier = (match.tier + 1) as WeaponTier;
        this.onSound?.('merge');
        // 连锁合成（如果升级后又凑齐一对）
        if (match.tier < 4) {
          const second = this.weapons.find(
            (w) => w.uid !== match.uid && w.defId === defId && w.tier === match.tier,
          );
          if (second) {
            match.tier = (match.tier + 1) as WeaponTier;
            match.damageDealt += second.damageDealt;
            this.weapons = this.weapons.filter((w) => w.uid !== second.uid);
          }
        }
        return 'merged';
      }
    }

    if (this.weapons.length >= MAX_WEAPONS) return 'full';

    this.weapons.push({
      uid: this.nextId++,
      defId,
      tier,
      cooldownTimer: 0.2,
      mountX: this.playerX,
      mountY: this.playerY,
      aimAngle: 0,
      renderAngle: 0,
      offsetAlongAim: 0,
      recoilVel: 0,
      muzzleFlashTimer: 0,
      animState: 'idle',
      animTimer: 0,
      swingDir: this.weapons.length % 2 === 0 ? 1 : -1,
      attackTargetAngle: 0,
      hitIdsThisSwing: new Set(),
      angleHistory: [],
      damageDealt: 0,
      shotsFired: 0,
    });
    this.onDiscover?.('weapon', defId);
    return 'equipped';
  }

  /** 出售多余武器腾出槽位凑羁绊（至少保留 1 把武器，返还 60% 阶数价值） */
  public sellWeapon(uid: number): number {
    if (this.phase !== 'shop' || this.weapons.length <= 1) return 0;
    const idx = this.weapons.findIndex((w) => w.uid === uid);
    if (idx < 0) return 0;
    const w = this.weapons[idx];
    const refund = getWeaponSellPrice(w.defId, w.tier);
    this.weapons.splice(idx, 1);
    this.gold += refund;
    this.onSound?.('gold');
    return refund;
  }

  /** 锁定/解锁黑市商品（锁定的商品刷新与跨波次都会保留） */
  public toggleLockOffer(offerId: number): boolean {
    if (this.phase !== 'shop') return false;
    const offer = this.shopOffers.find((o) => o.offerId === offerId);
    if (!offer || offer.sold) return false;
    offer.locked = !offer.locked;
    return offer.locked;
  }

  public canBuyOffer(offer: ShopOffer): boolean {
    if (offer.sold || this.gold < offer.price) return false;
    if (offer.kind === 'item') return true;
    const tier = offer.tier ?? 1;
    if (this.weapons.length < MAX_WEAPONS) return true;
    return tier < 4 && this.weapons.some((w) => w.defId === offer.defId && w.tier === tier);
  }

  public buyShopOffer(offerId: number): 'bought' | 'merged' | 'failed' {
    if (this.phase !== 'shop') return 'failed';
    const offer = this.shopOffers.find((o) => o.offerId === offerId);
    if (!offer || !this.canBuyOffer(offer)) return 'failed';

    this.gold -= offer.price;
    offer.sold = true;

    if (offer.kind === 'weapon') {
      const res = this.addOrMergeWeapon(offer.defId, offer.tier ?? 1);
      if (res === 'equipped') this.onSound?.('buy');
      return res === 'merged' ? 'merged' : 'bought';
    }

    const item = ITEMS.find((it) => it.id === offer.defId);
    if (item) {
      this.ownedItems.push(item.id);
      this.applyItemEffects(item.effects);
      this.onSound?.('buy');
    }
    return 'bought';
  }

  private applyItemEffects(eff: (typeof ITEMS)[number]['effects']): void {
    if (eff.maxHp) {
      this.stats.maxHp = Math.max(40, this.stats.maxHp + eff.maxHp);
      this.playerHp = Math.max(1, Math.min(this.stats.maxHp, this.playerHp + Math.max(0, eff.maxHp)));
    }
    if (eff.damagePct) this.stats.damageMult += eff.damagePct;
    if (eff.attackSpeedPct) this.stats.attackSpeedMult += eff.attackSpeedPct;
    if (eff.moveSpeedPct) this.stats.moveSpeed *= 1 + eff.moveSpeedPct;
    if (eff.critPct) this.stats.critBonus += eff.critPct;
    if (eff.lifesteal) this.stats.lifesteal += eff.lifesteal;
    if (eff.armor) this.stats.armor += eff.armor;
    if (eff.pickupRangePct) this.stats.pickupRange *= 1 + eff.pickupRangePct;
    if (eff.dodgePct) this.stats.dodgeChance = Math.min(0.55, this.stats.dodgeChance + eff.dodgePct);
    if (eff.skillCdPct) this.stats.skillCdMult = Math.max(0.4, this.stats.skillCdMult * (1 - eff.skillCdPct));
    if (eff.goldBonusPct) this.stats.goldBonusPct += eff.goldBonusPct;
    if (eff.bonusPierce) this.stats.bonusPierce += eff.bonusPierce;
    if (eff.waveBonusGold) this.stats.waveBonusGold += eff.waveBonusGold;
  }

  public rerollShop(freeViaAd = false): boolean {
    if (this.phase !== 'shop') return false;
    if (freeViaAd) {
      if (this.shopFreeRerollsUsed >= this.maxFreeRerollsPerWave) return false;
      this.shopFreeRerollsUsed += 1;
    } else {
      if (this.gold < this.shopRerollCost) return false;
      this.gold -= this.shopRerollCost;
      this.shopRerollCost += 3;
    }
    this.generateShopOffers(true);
    this.onSound?.('buy');
    return true;
  }

  private generateShopOffers(preserveLocked = true): void {
    const kept: ShopOffer[] = preserveLocked
      ? this.shopOffers.filter((o) => !o.sold && o.locked)
      : [];
    const offers: ShopOffer[] = [...kept];
    const tierChance = Math.min(0.48, this.waveIndex * 0.085);
    const needed = Math.max(0, 4 - offers.length);

    for (let i = 0; i < needed; i++) {
      // 保证前 2 格优先出武器，提升凑羁绊与合成爽感
      const weaponCount = offers.filter((o) => o.kind === 'weapon').length;
      const isWeapon = weaponCount < 2 || this.rng() < 0.5;
      if (isWeapon) {
        const def = WEAPON_LIST[Math.floor(this.rng() * WEAPON_LIST.length)];
        const tier: WeaponTier = this.rng() < tierChance ? 2 : 1;
        offers.push({
          offerId: this.nextId++,
          kind: 'weapon',
          defId: def.id,
          tier,
          price: Math.round(def.price * (tier === 2 ? 1.85 : 1)),
          sold: false,
          locked: false,
        });
      } else {
        const item = ITEMS[Math.floor(this.rng() * ITEMS.length)];
        offers.push({
          offerId: this.nextId++,
          kind: 'item',
          defId: item.id,
          price: item.price,
          sold: false,
          locked: false,
        });
      }
    }
    this.shopOffers = offers;
  }

  public enterNextWaveFromShop(): void {
    if (this.phase !== 'shop') return;
    this.startWave(this.waveIndex + 1);
  }

  public reviveWithAd(): boolean {
    if (this.phase !== 'defeat' || this.revivedThisRun) return false;
    this.revivedThisRun = true;
    this.playerHp = this.stats.maxHp;
    this.playerInvincibleTimer = 2.6;
    this.phase = 'combat';

    // 震飞/清除周围 260px 非 Boss 妖灵
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const d = Math.hypot(e.x - this.playerX, e.y - this.playerY);
      if (d < 260) {
        if (e.isBoss) {
          const ang = Math.atan2(e.y - this.playerY, e.x - this.playerX);
          e.knockVx = Math.cos(ang) * 420;
          e.knockVy = Math.sin(ang) * 420;
        } else {
          this.spawnBurstParticles(e.x, e.y, '#22d3ee', 8);
          this.enemies.splice(i, 1);
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.fromEnemy);
    this.emitRing(this.playerX, this.playerY, '#22d3ee', 140);
    this.triggerShake(0.3, 8);
    this.onSound?.('merge');
    return true;
  }

  public triggerActiveSkill(input: InputState): boolean {
    return this.triggerDashSlash(input);
  }

  /**
   * 英雄专属主动技能分发（Space 空格 / 鼠标左键触发）
   * - 星刃猫侠：⚡ 瞬步斩（高速闪现 + 前方大弧星刃斩）
   * - 赤焰狐忍：🔥 烈焰旋风斩（360° 双环火刃旋风 + 1.6s 疾风加速）
   * - 雷霆机甲猫：🌩️ 电磁震荡（250px 超大电磁震荡击退 + 清除周围敌弹 + 短暂护盾）
   * - 影皇灵猫：🌌 影阵双斩（虚空瞬步 + 起点与终点双点引爆紫金影阵）
   */
  public triggerDashSlash(input: InputState): boolean {
    if (this.phase !== 'combat' || this.dashCooldown > 0) return false;

    const hero = this.getActiveHero();
    const skin = this.getActiveSkin();
    const primaryCol = skin.palette.skillPrimary;
    const secondaryCol = skin.palette.skillSecondary;
    const arcaneLv = this.getSynergyLevel('arcane');
    const skillScale = arcaneLv >= 4 ? 1.25 : 1;

    let dx = input.moveX;
    let dy = input.moveY;
    if (Math.hypot(dx, dy) < 0.1) {
      if (input.aimWorldX !== null && input.aimWorldY !== null) {
        dx = input.aimWorldX - this.playerX;
        dy = input.aimWorldY - this.playerY;
      } else {
        dx = this.playerFacingX;
        dy = 0;
      }
    }
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    if (Math.abs(dx) > 0.05) this.playerFacingX = dx > 0 ? 1 : -1;

    this.dashCooldown = this.getEffectiveSkillCooldown();
    if (this.stats.healOnSkill > 0) {
      this.playerHp = Math.min(this.stats.maxHp, this.playerHp + this.stats.healOnSkill);
      this.floatingTexts.push({
        x: this.playerX,
        y: this.playerY - 30,
        vy: -42,
        text: `+${this.stats.healOnSkill} HP`,
        color: '#34d399',
        crit: false,
        life: 0.65,
        maxLife: 0.65,
      });
    }
    // 6 灵能羁绊质变：释放主动技瞬间重置全部灵能武器冷却！
    if (arcaneLv >= 6) {
      for (const w of this.weapons) {
        if (WEAPONS[w.defId]?.tags.includes('arcane')) {
          w.cooldownTimer = 0;
        }
      }
    }
    const skillKind = hero.skill.kind;

    if (skillKind === 'frost_nova') {
      // ❄️ 绝对零度：210px 冰晶新星爆裂 + 全场命中敌人冰冻减速 65%（持续 2.4 秒）
      const cx = this.playerX;
      const cy = this.playerY;
      const radius = 210 * skillScale;
      this.playerDashTimer = 0.25;
      this.playerInvincibleTimer = Math.max(this.playerInvincibleTimer, 0.38);

      this.emitRing(cx, cy, primaryCol, radius);
      this.emitRing(cx, cy, secondaryCol, radius * 0.65);
      this.slashBursts.push({
        x: cx,
        y: cy,
        angle: this.elapsedSec,
        radius: radius * 0.88,
        spread: Math.PI * 1.96,
        color: primaryCol,
        life: 0.28,
        maxLife: 0.28,
      });
      this.spawnBurstParticles(cx, cy, secondaryCol, 18);

      const dmg = Math.round((30 + this.waveIndex * 8) * this.stats.damageMult * skillScale);
      let hitAny = false;
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - cx, e.y - cy) < radius + e.radius) {
          hitAny = true;
          e.slowTimer = Math.max(e.slowTimer ?? 0, 2.4);
          this.damageEnemy(e, dmg, true, cx, cy, 190, 'skill');
        }
      }
      this.hitstopTimer = hitAny ? 0.036 : 0;
      this.triggerShake(0.18, hitAny ? 6 : 3);
      this.onSound?.('merge');
      return true;
    }

    if (skillKind === 'bullet_barrage') {
      // 🔫 弹幕过载：向四周齐射 12 发穿透星弹 + 2 秒攻速超频 (+55%)
      const cx = this.playerX;
      const cy = this.playerY;
      this.playerDashTimer = 0.22;
      this.playerOverdriveTimer = 2.0;
      this.playerInvincibleTimer = Math.max(this.playerInvincibleTimer, 0.25);

      const shotCount = arcaneLv >= 4 ? 16 : 12;
      const baseDmg = Math.round((20 + this.waveIndex * 6) * this.stats.damageMult * skillScale);
      for (let k = 0; k < shotCount; k++) {
        const a = (k / shotCount) * Math.PI * 2 + this.elapsedSec * 0.6;
        const spd = 620;
        this.projectiles.push({
          id: this.nextId++,
          fromEnemy: false,
          x: cx + Math.cos(a) * 18,
          y: cy + Math.sin(a) * 18,
          prevX: cx,
          prevY: cy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          angle: a,
          damage: baseDmg,
          radius: 6,
          color: k % 2 === 0 ? primaryCol : secondaryCol,
          pierceLeft: 2 + this.stats.bonusPierce,
          hitIds: new Set(),
          lifeSec: 0.72,
          knockback: 140,
          critChance: 0.25 + this.getEffectiveCritBonus(),
          shape: 'bolt',
        });
      }
      this.emitRing(cx, cy, primaryCol, 110);
      this.spawnBurstParticles(cx, cy, secondaryCol, 14);
      this.triggerShake(0.14, 4.5);
      this.onSound?.('shotgun');
      return true;
    }

    if (skillKind === 'flame_whirlwind') {
      // 🔥 烈焰旋风斩：360° 双环烈焰斩 + 疾风移速爆发
      const cx = this.playerX;
      const cy = this.playerY;
      this.playerDashTimer = 0.28;
      this.playerSpeedBoostTimer = 1.6;
      this.playerInvincibleTimer = Math.max(this.playerInvincibleTimer, 0.32);

      this.slashBursts.push({
        x: cx,
        y: cy,
        angle: this.elapsedSec * 2,
        radius: 132 * skillScale,
        spread: Math.PI * 1.92,
        color: primaryCol,
        life: 0.26,
        maxLife: 0.26,
      });
      this.slashBursts.push({
        x: cx,
        y: cy,
        angle: this.elapsedSec * 2 + Math.PI,
        radius: 92 * skillScale,
        spread: Math.PI * 1.75,
        color: secondaryCol,
        life: 0.22,
        maxLife: 0.22,
      });
      this.emitRing(cx, cy, primaryCol, 140 * skillScale);
      this.spawnBurstParticles(cx, cy, secondaryCol, 16);

      const dmg = Math.round((30 + this.waveIndex * 8) * this.stats.damageMult * skillScale);
      let hitAny = false;
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - cx, e.y - cy) < 138 * skillScale + e.radius) {
          hitAny = true;
          this.damageEnemy(e, dmg, true, cx, cy, 300, 'skill');
        }
      }
      if (hitAny) {
        this.hitstopTimer = 0.036;
        this.triggerShake(0.2, 6.5);
      } else {
        this.triggerShake(0.1, 3);
      }
      this.onSound?.('slash');
      return true;
    }

    if (skillKind === 'emp_shockwave') {
      // 🌩️ 电磁震荡：超大半径电磁爆破 + 强击退 + 清弹幕 + 0.55s 无敌护盾
      const cx = this.playerX;
      const cy = this.playerY;
      this.playerDashTimer = 0.26;
      this.playerInvincibleTimer = Math.max(this.playerInvincibleTimer, 0.55);

      this.emitRing(cx, cy, primaryCol, 245 * skillScale);
      this.emitRing(cx, cy, secondaryCol, 165 * skillScale);
      this.slashBursts.push({
        x: cx,
        y: cy,
        angle: 0,
        radius: 215 * skillScale,
        spread: Math.PI * 1.96,
        color: primaryCol,
        life: 0.24,
        maxLife: 0.24,
      });
      this.spawnBurstParticles(cx, cy, secondaryCol, 20);

      // 清除周围敌方弹幕
      this.projectiles = this.projectiles.filter(
        (p) => !p.fromEnemy || Math.hypot(p.x - cx, p.y - cy) > 280 * skillScale,
      );

      const dmg = Math.round((34 + this.waveIndex * 9) * this.stats.damageMult * skillScale);
      let hitAny = false;
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - cx, e.y - cy) < 245 * skillScale + e.radius) {
          hitAny = true;
          this.damageEnemy(e, dmg, true, cx, cy, 460, 'skill');
        }
      }
      this.hitstopTimer = hitAny ? 0.042 : 0;
      this.triggerShake(0.24, hitAny ? 8 : 4);
      this.onSound?.('shotgun');
      return true;
    }

    // ⚡ 瞬步斩（star_cat）或 🌌 影阵双斩（shadow_king）
    const isShadowTwin = skillKind === 'shadow_twin_slash';
    const startX = this.playerX;
    const startY = this.playerY;
    const dashDist = isShadowTwin ? 195 : 175;
    const endX = Math.max(36, Math.min(ARENA_W - 36, startX + dx * dashDist));
    const endY = Math.max(36, Math.min(ARENA_H - 36, startY + dy * dashDist));
    const angle = Math.atan2(endY - startY, endX - startX);

    for (let i = 0; i < (isShadowTwin ? 6 : 5); i++) {
      const frac = i / (isShadowTwin ? 6 : 5);
      this.afterimages.push({
        x: startX + (endX - startX) * frac,
        y: startY + (endY - startY) * frac,
        facingX: this.playerFacingX,
        color: i % 2 === 0 ? primaryCol : secondaryCol,
        life: 0.26 - frac * 0.03,
        maxLife: 0.26,
      });
    }

    this.playerX = endX;
    this.playerY = endY;
    this.playerDashTimer = 0.22;
    this.playerInvincibleTimer = Math.max(this.playerInvincibleTimer, isShadowTwin ? 0.36 : 0.28);

    if (isShadowTwin) {
      this.slashBursts.push({
        x: startX,
        y: startY,
        angle: angle + Math.PI,
        radius: 108 * skillScale,
        spread: Math.PI * 1.9,
        color: secondaryCol,
        life: 0.24,
        maxLife: 0.24,
      });
      this.emitRing(startX, startY, primaryCol, 108 * skillScale);
      this.spawnBurstParticles(startX, startY, primaryCol, 10);
    }

    this.slashBursts.push({
      x: endX + dx * 16,
      y: endY + dy * 16,
      angle,
      radius: (isShadowTwin ? 126 : 112) * skillScale,
      spread: isShadowTwin ? Math.PI * 1.12 : Math.PI * 0.92,
      color: primaryCol,
      life: 0.23,
      maxLife: 0.23,
    });
    this.emitRing(endX, endY, primaryCol, (isShadowTwin ? 115 : 88) * skillScale);

    const dmg = Math.round(((isShadowTwin ? 38 : 32) + this.waveIndex * 8) * this.stats.damageMult * skillScale);
    let hitAny = false;
    const hitSet = new Set<number>();
    const sampleFracs = isShadowTwin ? [0, 0.35, 0.7, 1.0] : [0.35, 0.7, 1.0];
    for (const frac of sampleFracs) {
      const cx = startX + (endX - startX) * frac;
      const cy = startY + (endY - startY) * frac;
      const hitRadius = (isShadowTwin ? 105 : 92) * skillScale;
      for (const e of this.enemies) {
        if (hitSet.has(e.id) || e.hp <= 0) continue;
        if (Math.hypot(e.x - cx, e.y - cy) < hitRadius + e.radius) {
          hitSet.add(e.id);
          hitAny = true;
          this.damageEnemy(e, dmg, true, cx, cy, 320, 'skill');
        }
      }
    }

    if (hitAny) {
      this.hitstopTimer = isShadowTwin ? 0.044 : 0.038;
      this.triggerShake(0.18, isShadowTwin ? 7 : 6);
    } else {
      this.triggerShake(0.08, 2.5);
    }
    this.onSound?.('dash');
    return true;
  }

  public step(rawDt: number, input: InputState): void {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    if (dt <= 0) return;

    if (this.phase === 'combat' && this.paused) {
      return;
    }

    this.elapsedSec += dt;
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

    if (this.phase !== 'combat') {
      this.updateVisualLists(dt);
      return;
    }

    // 微顿帧（Hitstop）：实体物理短暂定格，但特效缓慢推进强化打击感
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateVisualLists(dt * 0.35);
      return;
    }

    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.playerInvincibleTimer > 0) this.playerInvincibleTimer = Math.max(0, this.playerInvincibleTimer - dt);
    if (this.playerHurtFlash > 0) this.playerHurtFlash = Math.max(0, this.playerHurtFlash - dt);
    if (this.playerDashTimer > 0) this.playerDashTimer = Math.max(0, this.playerDashTimer - dt);
    if (this.playerSpeedBoostTimer > 0) this.playerSpeedBoostTimer = Math.max(0, this.playerSpeedBoostTimer - dt);
    if (this.playerOverdriveTimer > 0) this.playerOverdriveTimer = Math.max(0, this.playerOverdriveTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer <= 0) this.comboCount = 0;
    }
    if (this.playerAttackAnim > 0) {
      this.playerAttackAnim = Math.max(0, this.playerAttackAnim - dt);
      if (this.playerAttackAnim <= 0) this.playerAttackPhase = 'none';
    }

    // 1. 玩家平滑惯性移动 + 椭圆脚步相位 + 脚步落地步尘
    this.updatePlayerMovement(dt, input);

    // 2. 波次计时与刷怪
    this.updateSpawner(dt);

    // 3. 更新 6 把可视化环身武器（独立瞄准 + 3 阶段挥砍/突刺/后坐力状态机）
    this.updateWeapons(dt, input);

    // 4. 更新弹道、地面预警区、敌人 AI、拾取物与粒子
    this.updateProjectiles(dt);
    this.updateHazards(dt);
    this.updateEnemies(dt);
    this.updatePickups(dt);
    this.updateVisualLists(dt);

    // 5. 波次结算判定（有 Boss 时需击败 Boss 才过波）
    this.waveTimeLeft = Math.max(0, this.waveTimeLeft - dt);
    const spec = this.getCurrentWaveSpec();
    const bossAlive = Boolean(spec.bossKind) && this.enemies.some((e) => e.isBoss);
    if (this.waveTimeLeft <= 0 && !bossAlive && this.phase === 'combat') {
      this.completeWave();
    }
  }

  private updatePlayerMovement(dt: number, input: InputState): void {
    let ix = input.moveX;
    let iy = input.moveY;
    const mag = Math.hypot(ix, iy);
    if (mag > 1) {
      ix /= mag;
      iy /= mag;
    }

    const speedBoost = this.playerSpeedBoostTimer > 0 ? 1.35 : 1;
    const effMoveSpeed = this.getEffectiveMoveSpeed();
    const targetVx = ix * effMoveSpeed * speedBoost;
    const targetVy = iy * effMoveSpeed * speedBoost;
    // 响应灵敏但有轻微弹性加速
    const accel = 16;
    this.playerVx += (targetVx - this.playerVx) * Math.min(1, accel * dt);
    this.playerVy += (targetVy - this.playerVy) * Math.min(1, accel * dt);

    this.playerX = Math.max(36, Math.min(ARENA_W - 36, this.playerX + this.playerVx * dt));
    this.playerY = Math.max(36, Math.min(ARENA_H - 36, this.playerY + this.playerVy * dt));

    const speed = Math.hypot(this.playerVx, this.playerVy);
    this.playerMoving = speed > 22;

    if (Math.abs(this.playerVx) > 12) {
      this.playerFacingX = this.playerVx > 0 ? 1 : -1;
    }

    // 身体随横向速度微倾（Brotato / Hades 级身体动势）
    const targetLean = (this.playerVx / Math.max(1, this.stats.moveSpeed)) * 0.16;
    this.playerBodyLean += (targetLean - this.playerBodyLean) * Math.min(1, 14 * dt);

    // 脚步相位推进 & 踩地步尘事件
    if (this.playerMoving) {
      const freq = 9 + (speed / 235) * 6.5;
      this.playerWalkPhase += freq * dt;
      const currSin = Math.sin(this.playerWalkPhase);
      if ((this.prevWalkSin < 0 && currSin >= 0) || (this.prevWalkSin > 0 && currSin <= 0)) {
        // 脚下星阵高速掠过时泛出轻盈青蓝悬浮微尘
        this.spawnFootstepDust(this.playerX, this.playerY + 14);
      }
      this.prevWalkSin = currSin;

      this.dashTrailAccum += dt;
      if (this.dashTrailAccum > (this.playerSpeedBoostTimer > 0 ? 0.09 : 0.16)) {
        this.dashTrailAccum = 0;
        const skin = this.getActiveSkin();
        this.afterimages.push({
          x: this.playerX,
          y: this.playerY,
          facingX: this.playerFacingX,
          color: this.playerSpeedBoostTimer > 0 ? skin.palette.skillSecondary : skin.palette.skillPrimary,
          life: 0.14,
          maxLife: 0.14,
        });
      }
    } else {
      // 静止时平滑复位双腿
      this.playerWalkPhase *= Math.max(0, 1 - 10 * dt);
      this.prevWalkSin = 0;
    }

    // 眼神看向最近敌人或鼠标方向
    const nearest = this.findNearestEnemy(this.playerX, this.playerY, 420);
    if (input.manualAim && input.aimWorldX !== null && input.aimWorldY !== null) {
      this.playerLookAngle = Math.atan2(input.aimWorldY - this.playerY, input.aimWorldX - this.playerX);
    } else if (nearest) {
      this.playerLookAngle = Math.atan2(nearest.y - this.playerY, nearest.x - this.playerX);
    } else if (this.playerMoving) {
      this.playerLookAngle = Math.atan2(this.playerVy, this.playerVx);
    }

    // 更新 4 节物理围巾链（根据反方向速度与轻微摇曳风力自然滞后）
    const windX = -this.playerVx * 0.55 - this.playerFacingX * 36;
    const windY = -this.playerVy * 0.45 + Math.sin(this.elapsedSec * 9) * 32;
    this.scarf.update(this.playerX - this.playerFacingX * 4, this.playerY - 4, windX, windY, dt);
  }

  private updateSpawner(dt: number): void {
    const spec = this.getCurrentWaveSpec();
    if (this.waveTimeLeft <= 1.5) return;

    // 精英波次中段刷新一只头顶金冠的精英宝箱怪
    if (spec.hasElite && !this.eliteSpawnedThisWave && this.waveTimeLeft <= spec.durationSec * 0.72) {
      this.eliteSpawnedThisWave = true;
      const eliteKind = spec.pool[spec.pool.length - 1] ?? 'samurai';
      const ang = this.rng() * Math.PI * 2;
      const sx = Math.max(64, Math.min(ARENA_W - 64, this.playerX + Math.cos(ang) * 340));
      const sy = Math.max(64, Math.min(ARENA_H - 64, this.playerY + Math.sin(ang) * 280));
      this.spawnEnemyAt(eliteKind, sx, sy, true);
      this.floatingTexts.push({
        x: sx,
        y: sy - 32,
        vy: -30,
        text: '★ 金冠精英登场!',
        color: '#fde047',
        crit: true,
        life: 1.4,
        maxLife: 1.4,
      });
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemies.length < spec.maxAlive) {
      this.spawnTimer = spec.spawnIntervalSec * (0.85 + this.rng() * 0.3);
      const kind = spec.pool[Math.floor(this.rng() * spec.pool.length)];
      const ang = this.rng() * Math.PI * 2;
      const dist = 420 + this.rng() * 140;
      const sx = Math.max(48, Math.min(ARENA_W - 48, this.playerX + Math.cos(ang) * dist));
      const sy = Math.max(48, Math.min(ARENA_H - 48, this.playerY + Math.sin(ang) * dist));
      this.spawnEnemyAt(kind, sx, sy, false);
    }
  }

  public spawnEnemyAt(kind: EnemyKind, x: number, y: number, isElite = false): EnemyEntity {
    const def = ENEMIES[kind];
    const ch = CHAPTERS[this.chapterId];
    const endlessExtra =
      this.endlessMode && this.waveIndex >= ch.waves.length
        ? Math.pow(1.16, this.waveIndex - ch.waves.length + 1)
        : 1;
    const hpScale = (1 + this.waveIndex * 0.22) * ch.hpMult * endlessExtra * (isElite ? 3.2 : 1);
    const dmgScale = (1 + this.waveIndex * 0.09) * ch.dmgMult * (isElite ? 1.25 : 1);
    const maxHp = Math.round(def.baseHp * hpScale);

    const enemy: EnemyEntity = {
      id: this.nextId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      hp: maxHp,
      maxHp,
      speed: def.speed * (1 + this.waveIndex * 0.022) * (isElite ? 1.08 : 1),
      damage: Math.round(def.damage * dmgScale),
      radius: Math.round(def.radius * (isElite ? 1.32 : 1)),
      goldDrop: Math.round(def.goldDrop * (isElite ? 3 : 1)),
      facingX: x >= this.playerX ? -1 : 1,
      walkPhase: this.rng() * Math.PI * 2,
      flashTimer: 0,
      hitSquash: 0,
      knockVx: 0,
      knockVy: 0,
      aiState: 'chase',
      aiTimer: 1.5 + this.rng() * 1.5,
      aimAngle: 0,
      attackSwing: 0,
      isBoss: Boolean(def.isBoss),
      isElite,
    };
    this.enemies.push(enemy);
    this.onDiscover?.('enemy', kind);
    return enemy;
  }

  private spawnHazard(x: number, y: number, radius: number, delaySec: number, damage: number, color: string): void {
    this.hazards.push({
      id: this.nextId++,
      x: Math.max(48, Math.min(ARENA_W - 48, x)),
      y: Math.max(48, Math.min(ARENA_H - 48, y)),
      radius,
      delaySec,
      maxDelaySec: delaySec,
      damage,
      color,
      detonated: false,
    });
  }

  private updateHazards(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.delaySec -= dt;
      if (h.delaySec <= 0) {
        this.emitRing(h.x, h.y, h.color, h.radius);
        this.spawnBurstParticles(h.x, h.y, h.color, 14);
        if (Math.hypot(this.playerX - h.x, this.playerY - h.y) <= h.radius + 10) {
          this.damagePlayer(h.damage);
        }
        this.hazards.splice(i, 1);
      }
    }
  }

  private getWeaponSlotOffset(index: number, total: number): Vec2 {
    // 对称环绕主角的 6 个经典 Brotato 挂载点（左右错落排开，清晰可见）
    const presets: Vec2[] = [
      { x: 28, y: 2 },
      { x: -28, y: 2 },
      { x: 34, y: -16 },
      { x: -34, y: -16 },
      { x: 24, y: 18 },
      { x: -24, y: 18 },
    ];
    if (total === 1) return { x: this.playerFacingX * 26, y: 2 };
    return presets[index % presets.length];
  }

  private updateWeapons(dt: number, input: InputState): void {
    const count = this.weapons.length;
    for (let i = 0; i < count; i++) {
      const w = this.weapons[i];
      const def = WEAPONS[w.defId];
      const tierMeta = TIER_META[w.tier];
      const slot = this.getWeaponSlotOffset(i, count);

      // 挂载点带轻微悬浮呼吸
      const hoverY = Math.sin(this.elapsedSec * 4.5 + i * 1.3) * 2.5;
      w.mountX = this.playerX + slot.x;
      w.mountY = this.playerY + slot.y + hoverY;

      if (w.muzzleFlashTimer > 0) w.muzzleFlashTimer = Math.max(0, w.muzzleFlashTimer - dt);

      // 弹簧阻尼模型更新后坐力回弹（非近战突刺状态时）
      if (w.animState === 'idle') {
        const force = -420 * w.offsetAlongAim - 26 * w.recoilVel;
        w.recoilVel += force * dt;
        w.offsetAlongAim += w.recoilVel * dt;
        if (Math.abs(w.offsetAlongAim) < 0.05 && Math.abs(w.recoilVel) < 0.5) {
          w.offsetAlongAim = 0;
          w.recoilVel = 0;
        }
      }

      // 瞄准目标（4 剑刃羁绊延长近战攻击范围）
      const bladeLv = this.getSynergyLevel('blade');
      const effectiveRange =
        def.style !== 'ranged' && bladeLv >= 4 ? def.range * 1.22 : def.range;
      const target = this.findNearestEnemy(w.mountX, w.mountY, effectiveRange * 1.25);
      let desiredAngle = this.playerFacingX > 0 ? 0 : Math.PI;
      if (input.manualAim && input.aimWorldX !== null && input.aimWorldY !== null) {
        desiredAngle = Math.atan2(input.aimWorldY - w.mountY, input.aimWorldX - w.mountX);
      } else if (target) {
        desiredAngle = Math.atan2(target.y - w.mountY, target.x - w.mountX);
      } else if (this.playerMoving) {
        desiredAngle = Math.atan2(this.playerVy, this.playerVx);
      }

      if (w.animState === 'idle') {
        w.aimAngle = lerpAngle(w.aimAngle, desiredAngle, Math.min(1, 14 * dt));
        w.renderAngle = w.aimAngle;
        if (w.angleHistory.length > 0) w.angleHistory.shift();
      }

      // 冷却与开火触发
      w.cooldownTimer -= dt;
      const canAttack =
        w.animState === 'idle' &&
        w.cooldownTimer <= 0 &&
        (target !== null && Math.hypot(target.x - w.mountX, target.y - w.mountY) <= effectiveRange);

      if (canAttack && target) {
        const atkSpeedMult = this.getEffectiveAttackSpeedMult(def.style === 'ranged');
        const effectiveCd = (def.cooldownSec * tierMeta.cdMult) / atkSpeedMult;
        w.cooldownTimer = Math.max(0.14, effectiveCd);
        w.attackTargetAngle = Math.atan2(target.y - w.mountY, target.x - w.mountX);
        w.aimAngle = w.attackTargetAngle;

        if (def.style === 'ranged') {
          this.fireRangedWeapon(w, def, tierMeta.dmgMult);
        } else {
          // 启动 3 阶段近战挥砍/突刺状态机
          w.animState = 'anticipation';
          w.animTimer = 0;
          w.hitIdsThisSwing.clear();
          w.angleHistory = [];
        }
      }

      // 推进近战 3 阶段动画状态机
      if (w.animState !== 'idle') {
        this.stepMeleeStateMachine(w, def, tierMeta.dmgMult, dt);
      }
    }
  }

  private stepMeleeStateMachine(
    w: EquippedWeapon,
    def: (typeof WEAPONS)[string],
    tierDmgMult: number,
    dt: number,
  ): void {
    w.animTimer += dt;
    const isThrust = def.style === 'thrust';
    const arc = def.swingArc ?? 2.1;
    const dir = w.swingDir;
    const durAnticipation = 0.085;
    const durStrike = 0.085;
    const durRecovery = 0.16;

    if (w.animState === 'anticipation') {
      const p = Math.min(1, w.animTimer / durAnticipation);
      const ease = p * p; // easeInQuad 蓄力拉紧
      // 同步触发主角上半身蓄力后拉联动
      this.playerAttackPhase = 'windup';
      this.playerAttackAnim = Math.max(this.playerAttackAnim, 0.1);
      this.playerAttackAngle = w.attackTargetAngle;
      if (isThrust) {
        w.renderAngle = w.attackTargetAngle;
        w.offsetAlongAim = -15 * ease;
      } else {
        w.renderAngle = w.attackTargetAngle - dir * (arc * 0.55 + 0.35 * ease);
        w.offsetAlongAim = -5 * ease;
      }
      if (p >= 1) {
        w.animState = 'strike';
        w.animTimer = 0;
        this.playerAttackPhase = 'strike';
        this.playerAttackAnim = 0.16;
        this.playerAttackAngle = w.attackTargetAngle;
        this.onSound?.(isThrust ? 'thrust' : 'slash');

        // 6 剑刃羁绊质变：每次近战挥砍额外发射一道穿透星刃剑气！
        if (!isThrust && this.getSynergyLevel('blade') >= 6) {
          const waveDmg = Math.round(def.baseDamage * tierDmgMult * this.stats.damageMult * 0.72);
          const ang = w.attackTargetAngle;
          const spd = 560;
          this.projectiles.push({
            id: this.nextId++,
            fromEnemy: false,
            sourceWeaponUid: w.uid,
            x: w.mountX + Math.cos(ang) * 28,
            y: w.mountY + Math.sin(ang) * 28,
            prevX: w.mountX,
            prevY: w.mountY,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            angle: ang,
            damage: waveDmg,
            radius: 11,
            color: def.color,
            pierceLeft: 4,
            hitIds: new Set(),
            lifeSec: 0.65,
            knockback: 140,
            critChance: def.critChance + this.getEffectiveCritBonus(),
            shape: 'wave',
          });
        }
      }
      return;
    }

    if (w.animState === 'strike') {
      const p = Math.min(1, w.animTimer / durStrike);
      const ease = 1 - Math.pow(2, -9 * p); // easeOutExpo 爆发快斩
      if (isThrust) {
        w.renderAngle = w.attackTargetAngle;
        w.offsetAlongAim = -15 + ease * 56;
      } else {
        const startA = w.attackTargetAngle - dir * (arc * 0.55 + 0.35);
        w.renderAngle = startA + dir * ease * (arc + 0.55);
        w.offsetAlongAim = 10 * Math.sin(p * Math.PI);
        w.angleHistory.push(w.renderAngle);
        if (w.angleHistory.length > 7) w.angleHistory.shift();
      }

      // 实时打击判定
      this.checkMeleeHits(w, def, tierDmgMult);

      if (p >= 1) {
        w.animState = 'recovery';
        w.animTimer = 0;
      }
      return;
    }

    if (w.animState === 'recovery') {
      const p = Math.min(1, w.animTimer / durRecovery);
      const ease = 1 - Math.cos(p * Math.PI * 0.5);
      if (isThrust) {
        w.offsetAlongAim = 41 * (1 - ease);
        w.renderAngle = w.attackTargetAngle;
      } else {
        const endA = w.attackTargetAngle + dir * (arc * 0.45 + 0.2);
        w.renderAngle = endA + (w.aimAngle - endA) * ease;
        w.offsetAlongAim *= 1 - ease;
        if (w.angleHistory.length > 0) w.angleHistory.shift();
      }
      if (p >= 1) {
        w.animState = 'idle';
        w.animTimer = 0;
        w.offsetAlongAim = 0;
        w.angleHistory = [];
        w.swingDir = (w.swingDir * -1) as 1 | -1; // 正反手交替挥砍！
      }
    }
  }

  private checkMeleeHits(
    w: EquippedWeapon,
    def: (typeof WEAPONS)[string],
    tierDmgMult: number,
  ): void {
    const isThrust = def.style === 'thrust';
    const bladeLv = this.getSynergyLevel('blade');
    const bladeDmgBonus = bladeLv >= 2 ? 1.15 : 1;
    const effectiveRange = bladeLv >= 4 ? def.range * 1.22 : def.range;
    const rawDmg = def.baseDamage * tierDmgMult * this.stats.damageMult * bladeDmgBonus;
    const critChance = def.critChance + this.getEffectiveCritBonus();

    for (const e of this.enemies) {
      if (e.hp <= 0 || w.hitIdsThisSwing.has(e.id)) continue;

      const dx = e.x - w.mountX;
      const dy = e.y - w.mountY;
      const dist = Math.hypot(dx, dy);
      if (dist > effectiveRange + e.radius) continue;

      const angToEnemy = Math.atan2(dy, dx);
      let diff = angToEnemy - w.attackTargetAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const hitCone = isThrust ? 0.34 : (def.swingArc ?? 2.1) * 0.58;
      if (Math.abs(diff) <= hitCone || dist < e.radius + 22) {
        w.hitIdsThisSwing.add(e.id);
        const isCrit = this.rng() < critChance;
        const dmg = Math.round(rawDmg * (isCrit ? 2 : 1));
        this.damageEnemy(e, dmg, isCrit, w.mountX, w.mountY, def.knockback, w.uid);
        // 磁暴电弧圈自带连锁电弧弹跳
        if (def.chainTargets && def.chainTargets > 0) {
          this.triggerChainLightning(e, Math.round(dmg * 0.65), def.chainTargets, w.uid, def.color);
        }
      }
    }
  }

  private fireRangedWeapon(
    w: EquippedWeapon,
    def: (typeof WEAPONS)[string],
    tierDmgMult: number,
  ): void {
    w.shotsFired += 1;
    const gunLv = this.getSynergyLevel('gun');
    const salvoMult = gunLv >= 6 && w.shotsFired % 4 === 0 ? 2 : 1;
    const count = (def.projectileCount ?? 1) * salvoMult;
    const spread = (def.spreadRad ?? 0) + (salvoMult > 1 ? 0.14 : 0);
    const speed = def.projectileSpeed ?? 560;
    const rawDmg = def.baseDamage * tierDmgMult * this.stats.damageMult;
    const critChance = def.critChance + this.getEffectiveCritBonus();
    const extraPierce = this.stats.bonusPierce + (gunLv >= 2 ? 1 : 0);

    const muzzleX = w.mountX + Math.cos(w.attackTargetAngle) * (def.visualLength + 4);
    const muzzleY = w.mountY + Math.sin(w.attackTargetAngle) * (def.visualLength + 4);

    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1) - 0.5;
      const ang = w.attackTargetAngle + t * spread + (this.rng() - 0.5) * 0.03;
      this.projectiles.push({
        id: this.nextId++,
        fromEnemy: false,
        sourceWeaponUid: w.uid,
        x: muzzleX,
        y: muzzleY,
        prevX: muzzleX,
        prevY: muzzleY,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        angle: ang,
        damage: Math.round(rawDmg),
        radius: def.id === 'shotgun' ? 4.5 : def.id === 'thunder_bomb' ? 7.5 : def.id === 'chakram' ? 8 : 5.5,
        color: def.color,
        pierceLeft: (def.pierce ?? 1) + extraPierce,
        hitIds: new Set(),
        lifeSec: (def.range * 1.25) / speed,
        knockback: def.knockback,
        critChance,
        explosiveRadius: def.explosiveRadius,
        shape: def.projectileShape ?? 'orb',
      });
    }

    // 真实弹簧阻尼后坐力冲量 + 枪口/杖尖闪光 + 主角微幅击发联动
    w.recoilVel = def.id === 'shotgun' || def.id === 'thunder_bomb' ? -390 : def.id === 'smg' ? -155 : -245;
    w.offsetAlongAim = def.id === 'smg' ? -3 : -5;
    w.muzzleFlashTimer = 0.085;
    if (this.playerAttackPhase !== 'strike') {
      this.playerAttackPhase = 'strike';
      this.playerAttackAnim = Math.max(this.playerAttackAnim, 0.09);
      this.playerAttackAngle = w.attackTargetAngle;
    }
    this.spawnBurstParticles(muzzleX, muzzleY, def.accentColor, def.id === 'shotgun' ? 7 : 4);
    if (def.id === 'shotgun' || def.id === 'thunder_bomb') {
      this.triggerShake(0.08, 3.2);
      this.onSound?.('shotgun');
    } else {
      this.onSound?.('shoot');
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.prevX = p.x;
      p.prevY = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.lifeSec -= dt;

      if (p.lifeSec <= 0 || p.x < 0 || p.x > ARENA_W || p.y < 0 || p.y > ARENA_H) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.fromEnemy) {
        if (Math.hypot(p.x - this.playerX, p.y - this.playerY) < 16 + p.radius) {
          this.damagePlayer(p.damage);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      let consumed = false;
      for (const e of this.enemies) {
        if (e.hp <= 0 || p.hitIds.has(e.id)) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius + 3) {
          p.hitIds.add(e.id);
          const isCrit = this.rng() < p.critChance;
          const dmg = Math.round(p.damage * (isCrit ? 2 : 1));
          this.damageEnemy(
            e,
            dmg,
            isCrit,
            p.x - p.vx * 0.02,
            p.y - p.vy * 0.02,
            p.knockback,
            p.sourceWeaponUid,
          );

          // 雷鸣手雷爆炸溅射 AoE
          if (p.explosiveRadius && p.explosiveRadius > 0) {
            this.emitRing(p.x, p.y, p.color, p.explosiveRadius);
            this.spawnBurstParticles(p.x, p.y, '#fb923c', 12);
            const splashDmg = Math.round(dmg * 0.72);
            for (const other of this.enemies) {
              if (other.id === e.id || other.hp <= 0) continue;
              if (Math.hypot(other.x - p.x, other.y - p.y) <= p.explosiveRadius + other.radius) {
                this.damageEnemy(other, splashDmg, false, p.x, p.y, 200, p.sourceWeaponUid, false);
              }
            }
          }

          p.pierceLeft -= 1;
          if (p.pierceLeft <= 0) {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) this.projectiles.splice(i, 1);
    }
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hp <= 0) {
        this.handleEnemyKilled(e);
        this.enemies.splice(i, 1);
        continue;
      }

      if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);
      if (e.hitSquash > 0) e.hitSquash = Math.max(0, e.hitSquash - dt * 6.5);
      if (e.attackSwing > 0) e.attackSwing = Math.max(0, e.attackSwing - dt * 4.5);
      if (e.slowTimer && e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);

      const dx = this.playerX - e.x;
      const dy = this.playerY - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;
      if (Math.abs(dx) > 4) e.facingX = dx > 0 ? 1 : -1;

      // 分物种智能动作状态机（冰冻减速期间移动速度降至 35%）
      const slowFactor = e.slowTimer && e.slowTimer > 0 ? 0.35 : 1;
      let moveSpeed = e.speed * slowFactor;
      if (e.kind === 'wolf') {
        e.aiTimer -= dt;
        if (e.aiState === 'chase' && e.aiTimer <= 0 && dist < 290) {
          e.aiState = 'charge';
          e.aiTimer = 0.55; // 低伏红线蓄力警告
          e.aimAngle = Math.atan2(dy, dx);
        } else if (e.aiState === 'charge') {
          moveSpeed = 12;
          if (e.aiTimer <= 0) {
            e.aiState = 'action';
            e.aiTimer = 0.42;
          }
        } else if (e.aiState === 'action') {
          e.vx = Math.cos(e.aimAngle) * e.speed * 3.1;
          e.vy = Math.sin(e.aimAngle) * e.speed * 3.1;
          if (e.aiTimer <= 0) {
            e.aiState = 'chase';
            e.aiTimer = 2.6 + this.rng();
          }
        }
      } else if (e.kind === 'mage') {
        e.aiTimer -= dt;
        if (e.aiState === 'chase') {
          moveSpeed = dist < 210 ? -e.speed * 0.4 : dist < 270 ? 0 : e.speed;
          if (e.aiTimer <= 0 && dist < 390) {
            e.aiState = 'charge';
            e.aiTimer = 0.55; // 举杖蓄力发光
            e.aimAngle = Math.atan2(dy, dx);
          }
        } else if (e.aiState === 'charge') {
          moveSpeed = 0;
          e.aimAngle = Math.atan2(dy, dx);
          if (e.aiTimer <= 0) {
            this.projectiles.push({
              id: this.nextId++,
              fromEnemy: true,
              x: e.x + Math.cos(e.aimAngle) * 18,
              y: e.y + Math.sin(e.aimAngle) * 18,
              prevX: e.x,
              prevY: e.y,
              vx: Math.cos(e.aimAngle) * 260,
              vy: Math.sin(e.aimAngle) * 260,
              angle: e.aimAngle,
              damage: e.damage,
              radius: 6,
              color: '#e879f9',
              pierceLeft: 1,
              hitIds: new Set(),
              lifeSec: 2.6,
              knockback: 0,
              critChance: 0,
            });
            e.aiState = 'chase';
            e.aiTimer = 2.3 + this.rng() * 0.8;
          }
        }
      } else if (e.kind === 'parasol') {
        // 纸伞妖灵：周期撑开红伞护盾（aiState='action' 时正面减伤 65% 且加速滑行）
        e.aiTimer -= dt;
        if (e.aiState === 'chase' && e.aiTimer <= 0) {
          e.aiState = 'action';
          e.aiTimer = 1.65;
          e.aimAngle = Math.atan2(dy, dx);
        } else if (e.aiState === 'action') {
          e.vx = nx * e.speed * 1.25;
          e.vy = ny * e.speed * 1.25;
          if (e.aiTimer <= 0) {
            e.aiState = 'chase';
            e.aiTimer = 2.4;
          }
        }
      } else if (e.kind === 'lantern') {
        // 鬼火自爆灯：靠近主角进入 0.9s 红圈蓄力，随后剧烈自爆！
        if (e.aiState === 'chase' && dist < 118) {
          e.aiState = 'charge';
          e.aiTimer = 0.85;
          this.spawnHazard(e.x, e.y, 78, 0.85, Math.round(e.damage * 1.25), '#fb923c');
        } else if (e.aiState === 'charge') {
          moveSpeed = 16;
          e.aiTimer -= dt;
          if (e.aiTimer <= 0) {
            e.hp = 0; // 自爆消失（由 hazard 完成伤害）
            this.enemies.splice(i, 1);
            continue;
          }
        }
      } else if (e.kind === 'turret') {
        // 脉冲激光塔：锁定红线蓄力后发射高速三连激光弹
        e.aiTimer -= dt;
        if (e.aiState === 'chase') {
          moveSpeed = dist < 240 ? -e.speed * 0.35 : dist < 330 ? 0 : e.speed;
          if (e.aiTimer <= 0 && dist < 430) {
            e.aiState = 'charge';
            e.aiTimer = 0.72;
            e.aimAngle = Math.atan2(dy, dx);
          }
        } else if (e.aiState === 'charge') {
          moveSpeed = 0;
          if (e.aiTimer <= 0) {
            for (const offset of [-0.14, 0, 0.14]) {
              const a = e.aimAngle + offset;
              this.projectiles.push({
                id: this.nextId++,
                fromEnemy: true,
                x: e.x + Math.cos(a) * 18,
                y: e.y + Math.sin(a) * 18,
                prevX: e.x,
                prevY: e.y,
                vx: Math.cos(a) * 340,
                vy: Math.sin(a) * 340,
                angle: a,
                damage: e.damage,
                radius: 5.5,
                color: '#f43f5e',
                pierceLeft: 1,
                hitIds: new Set(),
                lifeSec: 2.2,
                knockback: 0,
                critChance: 0,
                shape: 'beam',
              });
            }
            e.aiState = 'chase';
            e.aiTimer = 2.6;
          }
        }
      } else if (e.kind === 'samurai' || e.isBoss) {
        if (dist < e.radius + 48 && e.attackSwing <= 0) {
          e.attackSwing = 1.0; // 近身举刀挥砍动画
        }
        if (e.isBoss) {
          e.aiTimer -= dt;
          if (e.kind === 'boss_samurai') {
            // 竹林鬼武者：交替释放居合冲刺斩与 10 向青红剑气扇弹
            if (e.aiState === 'chase' && e.aiTimer <= 0) {
              if (this.rng() < 0.5) {
                e.aiState = 'charge';
                e.aiTimer = 0.65;
                e.aimAngle = Math.atan2(dy, dx);
              } else {
                e.aiTimer = 2.9;
                const baseA = Math.atan2(dy, dx);
                for (let k = -4; k <= 4; k++) {
                  const a = baseA + k * 0.22;
                  this.projectiles.push({
                    id: this.nextId++,
                    fromEnemy: true,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * 260,
                    vy: Math.sin(a) * 260,
                    angle: a,
                    damage: Math.round(e.damage * 0.75),
                    radius: 7,
                    color: '#34d399',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 2.8,
                    knockback: 0,
                    critChance: 0,
                    shape: 'wave',
                  });
                }
                this.emitRing(e.x, e.y, '#34d399', 105);
              }
            } else if (e.aiState === 'charge') {
              moveSpeed = 8;
              if (e.aiTimer <= 0) {
                e.aiState = 'action';
                e.aiTimer = 0.45;
              }
            } else if (e.aiState === 'action') {
              e.vx = Math.cos(e.aimAngle) * e.speed * 4.2;
              e.vy = Math.sin(e.aimAngle) * e.speed * 4.2;
              if (e.aiTimer <= 0) {
                e.aiState = 'chase';
                e.aiTimer = 2.7;
              }
            }
          } else if (e.kind === 'boss_fox') {
            // 九尾炎魔狐：3 处红圈火柱点名 + 12 向狐火螺旋弹幕
            if (e.aiTimer <= 0) {
              e.aiTimer = 2.8;
              if (this.rng() < 0.55) {
                for (let k = 0; k < 3; k++) {
                  const ang = (k / 3) * Math.PI * 2 + this.rng();
                  const off = k === 0 ? 0 : 95;
                  this.spawnHazard(
                    this.playerX + Math.cos(ang) * off,
                    this.playerY + Math.sin(ang) * off,
                    70,
                    1.05,
                    Math.round(e.damage * 0.9),
                    '#fb923c',
                  );
                }
              } else {
                for (let k = 0; k < 12; k++) {
                  const a = (k / 12) * Math.PI * 2 + this.elapsedSec * 1.4;
                  this.projectiles.push({
                    id: this.nextId++,
                    fromEnemy: true,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * 240,
                    vy: Math.sin(a) * 240,
                    angle: a,
                    damage: Math.round(e.damage * 0.72),
                    radius: 7,
                    color: '#fb923c',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 3.1,
                    knockback: 0,
                    critChance: 0,
                  });
                }
                this.emitRing(e.x, e.y, '#fbbf24', 110);
              }
            }
          } else if (e.kind === 'boss_catgod') {
            // 零号机械猫神：4 处轨道空袭红圈 + 14 向全屏等离子弹幕
            if (e.aiTimer <= 0) {
              e.aiTimer = 2.6;
              if (this.rng() < 0.5) {
                for (let k = 0; k < 4; k++) {
                  const ang = (k / 4) * Math.PI * 2 + this.elapsedSec;
                  this.spawnHazard(
                    this.playerX + Math.cos(ang) * (k === 0 ? 0 : 120),
                    this.playerY + Math.sin(ang) * (k === 0 ? 0 : 120),
                    74,
                    0.98,
                    Math.round(e.damage * 0.95),
                    '#c084fc',
                  );
                }
              } else {
                for (let k = 0; k < 14; k++) {
                  const a = (k / 14) * Math.PI * 2 + this.elapsedSec;
                  this.projectiles.push({
                    id: this.nextId++,
                    fromEnemy: true,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * 255,
                    vy: Math.sin(a) * 255,
                    angle: a,
                    damage: Math.round(e.damage * 0.74),
                    radius: 7,
                    color: '#67e8f9',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 3.2,
                    knockback: 0,
                    critChance: 0,
                    shape: 'beam',
                  });
                }
                this.emitRing(e.x, e.y, '#c084fc', 120);
              }
            }
          } else if (e.aiTimer <= 0) {
            e.aiTimer = 3.2;
            for (let k = 0; k < 8; k++) {
              const a = (k / 8) * Math.PI * 2 + this.elapsedSec;
              this.projectiles.push({
                id: this.nextId++,
                fromEnemy: true,
                x: e.x,
                y: e.y,
                prevX: e.x,
                prevY: e.y,
                vx: Math.cos(a) * 230,
                vy: Math.sin(a) * 230,
                angle: a,
                damage: Math.round(e.damage * 0.7),
                radius: 7,
                color: '#fb7185',
                pierceLeft: 1,
                hitIds: new Set(),
                lifeSec: 3.0,
                knockback: 0,
                critChance: 0,
              });
            }
            this.emitRing(e.x, e.y, '#f43f5e', 90);
          }
        }
      }

      if (e.aiState !== 'action') {
        e.vx = nx * moveSpeed;
        e.vy = ny * moveSpeed;
      }

      // 叠加击退衰减
      e.x = Math.max(24, Math.min(ARENA_W - 24, e.x + (e.vx + e.knockVx) * dt));
      e.y = Math.max(24, Math.min(ARENA_H - 24, e.y + (e.vy + e.knockVy) * dt));
      e.knockVx *= Math.pow(0.004, dt);
      e.knockVy *= Math.pow(0.004, dt);

      // 步态相位随速度自然推进
      const actualSpd = Math.hypot(e.vx, e.vy);
      e.walkPhase += (4 + actualSpd * 0.085) * dt;

      // 接触玩家扣血
      if (Math.hypot(this.playerX - e.x, this.playerY - e.y) < e.radius + 14) {
        this.damagePlayer(e.damage);
      }
    }

    // 简单软分离，避免怪群重叠成一坨
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      for (let j = i + 1; j < this.enemies.length; j++) {
        const b = this.enemies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.01 && d2 < minDist * minDist) {
          const d = Math.sqrt(d2);
          const push = (minDist - d) * 0.35;
          const px = (dx / d) * push;
          const py = (dy / d) * push;
          a.x -= px;
          a.y -= py;
          b.x += px;
          b.y += py;
        }
      }
    }
  }

  private damageEnemy(
    enemy: EnemyEntity,
    damage: number,
    crit: boolean,
    fromX: number,
    fromY: number,
    knockback: number,
    source?: number | 'skill',
    allowThunderProc = true,
  ): void {
    // 纸伞妖灵开伞护盾态减伤 65%
    const finalDamage =
      enemy.kind === 'parasol' && enemy.aiState === 'action' ? Math.max(1, Math.round(damage * 0.35)) : damage;
    enemy.hp -= finalDamage;
    enemy.flashTimer = 0.09;
    enemy.hitSquash = 1.0;

    // 累加武器或主动技伤害贡献统计
    if (source === 'skill') {
      this.skillDamageDealt += finalDamage;
    } else if (typeof source === 'number') {
      const w = this.weapons.find((it) => it.uid === source);
      if (w) w.damageDealt += finalDamage;
    }

    if (!enemy.isBoss && knockback > 0) {
      const dx = enemy.x - fromX;
      const dy = enemy.y - fromY;
      const d = Math.hypot(dx, dy) || 1;
      enemy.knockVx += (dx / d) * knockback;
      enemy.knockVy += (dy / d) * knockback;
    }

    if (crit && this.stats.lifesteal > 0) {
      this.playerHp = Math.min(this.stats.maxHp, this.playerHp + this.stats.lifesteal);
    }

    this.floatingTexts.push({
      x: enemy.x + (this.rng() - 0.5) * 14,
      y: enemy.y - enemy.radius - 6,
      vy: crit ? -68 : -48,
      text: crit ? `${finalDamage}!` : `${finalDamage}`,
      color: crit ? '#fde047' : '#f8fafc',
      crit,
      life: 0.62,
      maxLife: 0.62,
    });

    this.spawnBurstParticles(enemy.x, enemy.y, crit ? '#fde047' : '#67e8f9', crit ? 7 : 4);
    if (crit) {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.024);
      this.onSound?.('crit');
      // 金色祝福「烈焰爆裂」：暴击引爆范围炎爆
      if (this.stats.burnOnCrit && allowThunderProc) {
        this.emitRing(enemy.x, enemy.y, '#fb923c', 76);
        const burnDmg = Math.max(8, Math.round(finalDamage * 0.45));
        for (const other of this.enemies) {
          if (other.id === enemy.id || other.hp <= 0) continue;
          if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 76 + other.radius) {
            this.damageEnemy(other, burnDmg, false, enemy.x, enemy.y, 120, source, false);
          }
        }
      }
    } else {
      this.onSound?.('hit');
    }

    // ⚡ 雷霆羁绊特效结算（2件 22% 连锁 2 目标 / 4件 40% 连锁 4 目标 / 6件暴击落雷 AoE）
    if (allowThunderProc) {
      const thunderLv = this.getSynergyLevel('thunder');
      if (thunderLv >= 2) {
        const procChance = thunderLv >= 4 ? 0.4 : 0.22;
        if (this.rng() < procChance) {
          this.triggerChainLightning(
            enemy,
            Math.max(8, Math.round(damage * 0.55)),
            thunderLv >= 4 ? 4 : 2,
            source,
            '#fde047',
          );
        }
      }
      if (thunderLv >= 6 && crit) {
        // 6 雷霆质变：暴击召唤从天而降的落雷 AoE 轰击！
        this.lightningBolts.push({
          points: [
            { x: enemy.x + (this.rng() - 0.5) * 20, y: enemy.y - 190 },
            { x: enemy.x + (this.rng() - 0.5) * 26, y: enemy.y - 95 },
            { x: enemy.x, y: enemy.y },
          ],
          color: '#fef08a',
          life: 0.22,
          maxLife: 0.22,
          width: 4,
        });
        this.emitRing(enemy.x, enemy.y, '#fde047', 96);
        const strikeDmg = Math.max(18, Math.round(damage * 0.65));
        for (const other of this.enemies) {
          if (other.id === enemy.id || other.hp <= 0) continue;
          if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 96 + other.radius) {
            this.damageEnemy(other, strikeDmg, false, enemy.x, enemy.y, 160, source, false);
          }
        }
      }
    }
  }

  /** 连锁闪电弹跳（支持雷霆羁绊与磁暴电弧圈） */
  private triggerChainLightning(
    origin: EnemyEntity,
    chainDamage: number,
    maxBounces: number,
    source: number | 'skill' | undefined,
    color: string,
  ): void {
    const visited = new Set<number>([origin.id]);
    let curr: EnemyEntity = origin;
    const boltPts: Vec2[] = [{ x: curr.x, y: curr.y }];

    for (let b = 0; b < maxBounces; b++) {
      let next: EnemyEntity | null = null;
      let bestDist = 175;
      for (const cand of this.enemies) {
        if (cand.hp <= 0 || visited.has(cand.id)) continue;
        const d = Math.hypot(cand.x - curr.x, cand.y - curr.y);
        if (d < bestDist) {
          bestDist = d;
          next = cand;
        }
      }
      if (!next) break;
      visited.add(next.id);
      boltPts.push({ x: next.x, y: next.y });
      this.damageEnemy(next, chainDamage, false, curr.x, curr.y, 70, source, false);
      curr = next;
    }

    if (boltPts.length >= 2) {
      this.lightningBolts.push({
        points: boltPts,
        color,
        life: 0.18,
        maxLife: 0.18,
        width: 2.6,
      });
    }
  }

  private handleEnemyKilled(e: EnemyEntity): void {
    this.totalKills += 1;
    this.comboCount += 1;
    this.comboTimer = 3.5;
    if (this.comboCount > this.maxCombo) this.maxCombo = this.comboCount;

    const def = ENEMIES[e.kind];
    this.spawnBurstParticles(e.x, e.y, def.color, e.isBoss ? 26 : e.isElite ? 18 : 11);
    this.emitRing(e.x, e.y, def.accent, e.isBoss ? 120 : e.isElite ? 85 : 34);
    this.onSound?.('kill');

    // 分裂数据体死亡时分裂出 2 只小型急速史莱姆
    if (e.kind === 'splitter' && this.enemies.length < 65) {
      for (const offset of [-18, 18]) {
        const child = this.spawnEnemyAt('slime', e.x + offset, e.y + (this.rng() - 0.5) * 14, false);
        child.hp = Math.max(12, Math.round(child.hp * 0.55));
        child.maxHp = child.hp;
        child.radius = 11;
        child.speed *= 1.25;
      }
    }

    // 击杀金冠精英掉落「星辰宝箱」触发三选一金色祝福！
    if (e.isElite) {
      this.pickups.push({
        id: this.nextId++,
        kind: 'chest',
        x: e.x,
        y: e.y,
        value: 1,
        magnetized: false,
        lifeSec: 40,
      });
    }

    const goldMult = 1 + this.stats.goldBonusPct + this.getComboGoldBonusPct();
    const goldVal = Math.max(1, Math.round(e.goldDrop * goldMult));
    this.pickups.push({
      id: this.nextId++,
      kind: 'gold',
      x: e.x,
      y: e.y,
      value: goldVal,
      magnetized: false,
      lifeSec: 25,
    });

    if (e.isBoss || this.rng() < 0.09) {
      this.pickups.push({
        id: this.nextId++,
        kind: 'heal',
        x: e.x + 12,
        y: e.y - 8,
        value: e.isBoss ? 35 : 14,
        magnetized: false,
        lifeSec: 25,
      });
    }
  }

  private damagePlayer(rawDamage: number): void {
    if (this.playerInvincibleTimer > 0 || this.phase !== 'combat') return;

    // 闪避判定（来自影雾斗篷 / 迅捷羁绊）
    const dodge = this.getEffectiveDodgeChance();
    if (dodge > 0 && this.rng() < dodge) {
      this.playerInvincibleTimer = 0.3;
      this.floatingTexts.push({
        x: this.playerX,
        y: this.playerY - 28,
        vy: -52,
        text: '闪避!',
        color: '#34d399',
        crit: false,
        life: 0.6,
        maxLife: 0.6,
      });
      return;
    }

    const taken = Math.max(1, rawDamage - this.stats.armor);
    this.playerHp = Math.max(0, this.playerHp - taken);
    this.playerInvincibleTimer = 0.72;
    this.playerHurtFlash = 0.22;
    this.triggerShake(0.2, 6);
    this.floatingTexts.push({
      x: this.playerX,
      y: this.playerY - 28,
      vy: -55,
      text: `-${taken}`,
      color: '#fb7185',
      crit: true,
      life: 0.7,
      maxLife: 0.7,
    });
    this.onSound?.('hurt');

    if (this.playerHp <= 0) {
      this.phase = 'defeat';
    }
  }

  private updatePickups(dt: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.lifeSec -= dt;
      if (pk.lifeSec <= 0) {
        this.pickups.splice(i, 1);
        continue;
      }
      const dx = this.playerX - pk.x;
      const dy = this.playerY - pk.y;
      const d = Math.hypot(dx, dy);
      if (d < this.stats.pickupRange) pk.magnetized = true;
      if (pk.magnetized && d > 0.1) {
        const spd = 480;
        pk.x += (dx / d) * spd * dt;
        pk.y += (dy / d) * spd * dt;
      }
      if (d < 22 || (pk.kind === 'chest' && d < 32)) {
        if (pk.kind === 'gold') {
          this.gold += pk.value;
          if (this.stats.healOnGold) {
            this.playerHp = Math.min(this.stats.maxHp, this.playerHp + 1);
          }
          this.onSound?.('gold');
        } else if (pk.kind === 'chest') {
          this.pickups.splice(i, 1);
          this.openBlessingSelection();
          return;
        } else {
          this.playerHp = Math.min(this.stats.maxHp, this.playerHp + pk.value);
          this.floatingTexts.push({
            x: this.playerX,
            y: this.playerY - 26,
            vy: -45,
            text: `+${pk.value} HP`,
            color: '#34d399',
            crit: false,
            life: 0.65,
            maxLife: 0.65,
          });
          this.onSound?.('gold');
        }
        this.pickups.splice(i, 1);
      }
    }
  }

  private completeWave(): void {
    // 自动吸走场上残留金币，爽快不浪费
    for (const pk of this.pickups) {
      if (pk.kind === 'gold') this.gold += pk.value;
    }
    this.pickups = [];
    this.enemies = [];
    this.projectiles = [];
    this.hazards = [];
    this.onSound?.('wave_clear');

    const totalWaves = CHAPTERS[this.chapterId].waves.length;
    if (!this.endlessMode && this.waveIndex >= totalWaves - 1) {
      this.phase = 'victory';
      return;
    }

    this.gold += 14 + this.waveIndex * 4 + this.stats.waveBonusGold;
    this.shopRerollCost = 6;
    this.shopFreeRerollsUsed = 0;
    this.generateShopOffers(true);
    this.phase = 'shop';
  }

  private updateVisualLists(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.08, dt);
      p.vy *= Math.pow(0.08, dt);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.life -= dt;
      f.y += f.vy * dt;
      if (f.life <= 0) this.floatingTexts.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }

    for (let i = this.slashBursts.length - 1; i >= 0; i--) {
      this.slashBursts[i].life -= dt;
      if (this.slashBursts[i].life <= 0) this.slashBursts.splice(i, 1);
    }

    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      this.lightningBolts[i].life -= dt;
      if (this.lightningBolts[i].life <= 0) this.lightningBolts.splice(i, 1);
    }
  }

  public findNearestEnemy(x: number, y: number, maxRange: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDist = maxRange;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  private spawnFootstepDust(x: number, y: number): void {
    if (this.particles.length > 260) return;
    const skin = this.getActiveSkin();
    for (let i = 0; i < 2; i++) {
      this.particles.push({
        x: x + (this.rng() - 0.5) * 14,
        y: y + (this.rng() - 0.5) * 5,
        vx: -this.playerVx * 0.14 + (this.rng() - 0.5) * 24,
        vy: -this.playerVy * 0.12 - 6 - this.rng() * 12,
        size: 2.6 + this.rng() * 2.2,
        color: i === 0 ? skin.palette.ringPrimary : skin.palette.ringSecondary,
        life: 0.28,
        maxLife: 0.28,
        shape: 'dust',
      });
    }
  }

  private spawnBurstParticles(x: number, y: number, color: string, count: number): void {
    const cap = this.ecoMode ? 110 : 280;
    const actualCount = this.ecoMode ? Math.max(2, Math.ceil(count * 0.45)) : count;
    if (this.particles.length > cap) return;
    for (let i = 0; i < actualCount; i++) {
      const a = this.rng() * Math.PI * 2;
      const spd = 60 + this.rng() * 170;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.2 + this.rng() * 3,
        color,
        life: 0.24 + this.rng() * 0.16,
        maxLife: 0.4,
        shape: 'spark',
      });
    }
  }

  private emitRing(x: number, y: number, color: string, maxRadius: number): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: maxRadius,
      color,
      life: 0.28,
      maxLife: 0.28,
      shape: 'ring',
    });
  }

  private triggerShake(durationSec: number, magnitude: number): void {
    this.shakeTime = Math.max(this.shakeTime, durationSec);
    this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
  }
}
