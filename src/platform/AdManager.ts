/**
 * TapTap 小游戏激励视频统一适配层
 * - 本地浏览器调试阶段自动 Mock 通过并执行暂停/静音钩子
 * - 上线 TapTap 小游戏时仅需将正式 adUnitId 填入 AD_UNIT_MAP，核心业务零修改
 */

export type AdScene =
  | 'shop_refresh'
  | 'revive'
  | 'double_gold'
  | 'double_stardust'
  | 'unlock_hero'
  | 'unlock_skin'
  | 'hero_trial'
  | 'blessing_extra';

const AD_UNIT_MAP: Record<AdScene, string> = {
  shop_refresh: 'REPLACE_WITH_TAPTAP_SHOP_REFRESH_AD_UNIT_ID',
  revive: 'REPLACE_WITH_TAPTAP_REVIVE_AD_UNIT_ID',
  double_gold: 'REPLACE_WITH_TAPTAP_DOUBLE_GOLD_AD_UNIT_ID',
  double_stardust: 'REPLACE_WITH_TAPTAP_DOUBLE_STARDUST_AD_UNIT_ID',
  unlock_hero: 'REPLACE_WITH_TAPTAP_UNLOCK_HERO_AD_UNIT_ID',
  unlock_skin: 'REPLACE_WITH_TAPTAP_UNLOCK_SKIN_AD_UNIT_ID',
  hero_trial: 'REPLACE_WITH_TAPTAP_HERO_TRIAL_AD_UNIT_ID',
  blessing_extra: 'REPLACE_WITH_TAPTAP_BLESSING_EXTRA_AD_UNIT_ID',
};

interface MiniGameAd {
  load(): Promise<void>;
  show(): Promise<void>;
  onClose(cb: (res?: { isEnded?: boolean }) => void): void;
  offClose?(cb: (res?: { isEnded?: boolean }) => void): void;
  onError(cb: (err: unknown) => void): void;
  offError?(cb: (err: unknown) => void): void;
}

interface MiniGameRuntime {
  createRewardedVideoAd?(opts: { adUnitId: string }): MiniGameAd;
}

export class AdManager {
  private showing = false;
  private hooks: { onBeforeShow?: () => void; onAfterClose?: () => void } = {};

  public setHooks(hooks: { onBeforeShow?: () => void; onAfterClose?: () => void }): void {
    this.hooks = hooks;
  }

  public getPlatformName(): string {
    const g = globalThis as unknown as { tap?: MiniGameRuntime; wx?: MiniGameRuntime };
    return g.tap || g.wx ? 'taptap-minigame' : 'web-mock';
  }

  public async showRewardedVideo(scene: AdScene): Promise<boolean> {
    if (this.showing) return false;
    this.showing = true;
    this.hooks.onBeforeShow?.();

    let ok = false;
    try {
      const g = globalThis as unknown as { tap?: MiniGameRuntime; wx?: MiniGameRuntime };
      const rt = g.tap ?? g.wx;
      if (!rt?.createRewardedVideoAd) {
        ok = true; // Web Mock
      } else {
        const ad = rt.createRewardedVideoAd({ adUnitId: AD_UNIT_MAP[scene] });
        ok = await new Promise<boolean>((resolve) => {
          let done = false;
          const finish = (rewarded: boolean) => {
            if (done) return;
            done = true;
            ad.offClose?.(onClose);
            ad.offError?.(onError);
            resolve(rewarded);
          };
          const onClose = (res?: { isEnded?: boolean }) => finish(Boolean(res?.isEnded));
          const onError = () => finish(false);
          ad.onClose(onClose);
          ad.onError(onError);
          ad.load()
            .then(() => ad.show())
            .catch(() => finish(false));
        });
      }
    } catch {
      ok = false;
    } finally {
      this.showing = false;
      this.hooks.onAfterClose?.();
    }
    return ok;
  }
}

export const adManager = new AdManager();
