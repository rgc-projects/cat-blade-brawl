/**
 * 《猫刃突围》激励视频统一适配薄壳（由 `@rgc/game-kit` `AdController` + `virtual:rgc-sdk` 驱动）
 * - 保持与现有业务与单测 100% API 兼容（状态机、冷却防连点、超时熔断、防幽灵 show、切前台自愈、预加载）
 * - 额外获得 RemoteConfig `adsEnabled` 远程热开关与 `sdk.telemetry` 广告漏斗自动埋点
 * - 官方激励视频位（app_id=1118900）：竖屏 1065042 / 横屏 1065044
 */

import { sdk } from 'virtual:rgc-sdk';
import {
  AdController,
  isPlaceholderAdUnit,
  type AdFailureReason as SdkAdFailureReason,
  type AdHooks,
  type AdState,
} from '@rgc/game-kit/sdk';

export type { AdHooks, AdState };
export { isPlaceholderAdUnit };

export type AdScene =
  | 'shop_refresh'
  | 'revive'
  | 'double_gold'
  | 'double_stardust'
  | 'daily_checkin_double'
  | 'unlock_hero'
  | 'unlock_skin'
  | 'hero_trial'
  | 'blessing_extra';

export type AdFailureReason =
  | 'none'
  | 'busy'
  | 'cooldown'
  | 'not_configured'
  | 'incomplete'
  | 'timeout'
  | 'error';

export const TAPTAP_AD_SPACE_PORTRAIT = '1065042';
export const TAPTAP_AD_SPACE_LANDSCAPE = '1065044';

const AD_UNIT_MAP: Record<AdScene, string> = {
  shop_refresh: TAPTAP_AD_SPACE_PORTRAIT,
  revive: TAPTAP_AD_SPACE_PORTRAIT,
  double_gold: TAPTAP_AD_SPACE_PORTRAIT,
  double_stardust: TAPTAP_AD_SPACE_PORTRAIT,
  daily_checkin_double: TAPTAP_AD_SPACE_PORTRAIT,
  unlock_hero: TAPTAP_AD_SPACE_PORTRAIT,
  unlock_skin: TAPTAP_AD_SPACE_PORTRAIT,
  hero_trial: TAPTAP_AD_SPACE_PORTRAIT,
  blessing_extra: TAPTAP_AD_SPACE_PORTRAIT,
};

export interface MiniGameAd {
  load(): Promise<void>;
  show(): Promise<void>;
  onLoad?(cb: () => void): void;
  offLoad?(cb: () => void): void;
  onClose(cb: (res?: { isEnded?: boolean }) => void): void;
  offClose?(cb: (res?: { isEnded?: boolean }) => void): void;
  onError(cb: (err: unknown) => void): void;
  offError?(cb: (err: unknown) => void): void;
}

export interface AdManagerOptions {
  loadShowTimeoutMs?: number;
  showingSafetyTimeoutMs?: number;
  resumeGraceTimeoutMs?: number;
  minIntervalMs?: number;
  postClosePreloadDelayMs?: number;
}

function mapFailureReason(reason: SdkAdFailureReason): AdFailureReason {
  if (reason === 'disabled_by_config' || reason === 'unsupported') return 'error';
  return reason;
}

export class AdManager {
  private readonly controller: AdController;

  constructor(options: AdManagerOptions = {}) {
    this.controller = sdk.createAdController({
      units: {
        rewardedDefault: TAPTAP_AD_SPACE_PORTRAIT,
        rewardedLandscape: TAPTAP_AD_SPACE_LANDSCAPE,
      },
      loadShowTimeoutMs: options.loadShowTimeoutMs ?? 9000,
      showingSafetyTimeoutMs: options.showingSafetyTimeoutMs ?? 180_000,
      resumeGraceTimeoutMs: options.resumeGraceTimeoutMs ?? 2500,
      minIntervalMs: options.minIntervalMs ?? 0,
      postClosePreloadDelayMs: options.postClosePreloadDelayMs ?? 0,
    });
  }

  public setHooks(hooks: AdHooks): void {
    this.controller.setHooks(hooks);
  }

  public getState(): AdState {
    return this.controller.getState();
  }

  public isBusy(): boolean {
    return this.controller.isBusy();
  }

  public getLastFailureReason(): AdFailureReason {
    return mapFailureReason(this.controller.getLastFailureReason());
  }

  public getPlatformName(): string {
    if (sdk.platform.id === 'taptap') {
      const g = globalThis as unknown as { tap?: unknown; wx?: unknown };
      return g.tap || g.wx ? 'taptap-minigame' : 'web-mock';
    }
    return sdk.platform.id === 'web' ? 'web-mock' : sdk.platform.id;
  }

  public getAdUnitId(scene: AdScene, overrideAdUnitId?: string): string {
    if (overrideAdUnitId) return overrideAdUnitId;
    const baseId = AD_UNIT_MAP[scene];
    if (
      baseId === TAPTAP_AD_SPACE_PORTRAIT &&
      typeof window !== 'undefined' &&
      window.innerWidth > window.innerHeight &&
      window.innerWidth > 0 &&
      window.innerHeight > 0
    ) {
      return TAPTAP_AD_SPACE_LANDSCAPE;
    }
    return baseId;
  }

  public isAdUnitConfigured(scene: AdScene, overrideAdUnitId?: string): boolean {
    return !isPlaceholderAdUnit(this.getAdUnitId(scene, overrideAdUnitId));
  }

  public preload(scene: AdScene = 'shop_refresh', overrideAdUnitId?: string): void {
    this.controller.preload(scene, overrideAdUnitId);
  }

  public handleAppResume(): void {
    this.controller.handleAppResume();
  }

  public async showRewardedVideo(scene: AdScene, overrideAdUnitId?: string): Promise<boolean> {
    const res = await this.controller.showRewarded(scene, overrideAdUnitId);
    return res.rewarded;
  }
}

export const adManager = new AdManager({
  minIntervalMs: 450,
  postClosePreloadDelayMs: 600,
});
