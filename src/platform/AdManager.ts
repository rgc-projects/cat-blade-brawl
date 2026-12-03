/**
 * TapTap 小游戏激励视频统一适配层
 * - 本地浏览器调试阶段自动 Mock 通过并执行暂停/静音钩子
 * - 正式提审 TapTap 前，请将 TapADN 后台创建的正式（或测试）adUnitId 填入 AD_UNIT_MAP
 * - 内置占位符安全拦截：若在 TapTap 真机容器中仍为 REPLACE_WITH_* 占位串，不会拿非法 ID 报错，而是安全返回 false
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

/**
 * 激励视频广告位 ID 映射表（支持多个场景共用 1~2 个 TapADN 激励视频位 ID，也可拆分归因）
 * ⚠️ 上线合规红线：调试期务必使用 TapTap 开发者工具提供的测试广告位 ID，严禁拿正式广告位自刷点击！
 */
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

function isPlaceholderAdUnit(adUnitId: string): boolean {
  return !adUnitId || adUnitId.startsWith('REPLACE_WITH_');
}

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

  /** 检查指定场景的广告位是否已配置为真实 ID（非 REPLACE_WITH_* 占位串） */
  public isAdUnitConfigured(scene: AdScene): boolean {
    return !isPlaceholderAdUnit(AD_UNIT_MAP[scene]);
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
        ok = true; // Web 本地调试 Mock
      } else {
        const adUnitId = AD_UNIT_MAP[scene];
        if (isPlaceholderAdUnit(adUnitId)) {
          // 占位符安全拦截：真机提审未填真实 adUnitId 时不抛 SDK 异常，友好回退
          ok = false;
        } else {
          const ad = rt.createRewardedVideoAd({ adUnitId });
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
