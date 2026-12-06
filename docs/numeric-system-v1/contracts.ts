/** DESIGN CONTRACT ONLY. External proposal; not imported by the game. */
export type DamageOrigin = 'weapon' | 'hero_skill' | 'reaction' | 'weapon_secondary' | 'item_proc' | 'dot' | 'enemy';
export type ElementTag = 'fire' | 'ice' | 'thunder';
export type DamageShape = 'direct' | 'projectile' | 'area' | 'chain' | 'periodic';
export type NumberUnit = 'hp' | 'hp_per_second' | 'seconds' | 'fraction' | 'pixels' | 'gold' | 'count';
export type ModifierBucket = 'base_flat' | 'outgoing_add' | 'attack_speed_add' | 'crit_chance_add' | 'armor_flat' | 'target_taken_add' | 'move_speed_add' | 'pickup_add' | 'skill_cd_product' | 'heal_flat' | 'dodge_add' | 'gold_add' | 'pierce_flat' | 'income_flat' | 'ability_flag' | 'shield_count' | 'conversion_parameter';
export interface EffectDefinition {
  readonly id: string;
  readonly version: string;
  readonly attribute: string;
  readonly unit: NumberUnit;
  readonly bucket: ModifierBucket;
  readonly magnitude: number;
  readonly requiredTags?: readonly string[];
  readonly excludedTags?: readonly string[];
  readonly lifetime: 'instant' | 'run' | 'wave' | 'duration';
  readonly durationSec?: number;
  readonly periodSec?: number;
  readonly stacking: 'add' | 'refresh' | 'highest' | 'independent';
  readonly stackScope: 'source' | 'target' | 'actor';
  readonly maxStacks?: number;
  readonly durationOnStack?: 'refresh' | 'extend' | 'unchanged';
  readonly capture: 'attack_creation' | 'each_execution';
}
export interface RuntimeEffect { id: string; sourceId: number; stacks: number; expiresAtTick?: number; nextExecutionTick?: number; }
export interface AttackSnapshot {
  readonly balanceVersion: string;
  readonly sourceActorId: number;
  readonly sourceContentId: string;
  readonly rootAttackId: number;
  readonly origin: DamageOrigin;
  readonly tags: readonly string[];
  readonly baseAfterGrowth: number;
  readonly outgoingMultiplier: number;
  readonly critChance: number;
  readonly critPolicy: 'roll' | 'guaranteed' | 'disabled';
}
export type DamageAmount =
  | { stage: 'base'; snapshot: AttackSnapshot; attackCoefficient: number }
  | { stage: 'outgoing_resolved'; preTargetDamage: number; parentEventId: number; sourceSnapshot: AttackSnapshot };
export interface DamageRequest {
  eventId: number; targetId: number; origin: DamageOrigin; shape: DamageShape; element?: ElementTag;
  amount: DamageAmount;
  triggerPolicyId: string; effectFamilyId?: string;
}
export interface DamageBreakdown {
  eventId: number; rootAttackId: number; parentEventId?: number; sourceId: string; targetId: number;
  sourceBase: number; growthMultiplier: number; attackCoefficient: number; outgoingMultiplier: number;
  damageCrit: boolean; critMultiplier: number; preTargetDamage: number;
  targetAmplification: number; ordinaryDefenseFactor: number; transitionFactor: number;
  afterOrdinaryFactors: number; afterHitCap: number; afterPhaseGate: number;
  effectiveDamage: number; overkill: number; hitCapLoss: number; phaseGateLoss: number;
}
export interface HealBreakdown {
  tick: number; source: string; attempted: number; effective: number; overheal: number;
  sourceBudgetLimited: number; combinedBudgetLimited: number; encounterRewardExempt: boolean;
}
export interface ScenarioSpec {
  balanceVersion: string; sourceHash: string; seed: number; tickHz: 60;
  mode: 'formula' | 'controlled_bench' | 'real_combat' | 'real_progression';
  heroId: string; training: Record<string, number>;
  weapons: Array<{ id: string; tier: 1|2|3|4; overclock: number }>;
  effectsInOrder: Array<{ id: string; count: number }>;
  purchasePolicyId?: string; movementPolicyId?: string; skillPolicyId?: string;
  ads: boolean; maxWave: number; observationLimitSec: number;
}
