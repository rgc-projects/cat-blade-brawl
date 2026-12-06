/**
 * TapTap 小游戏激励视频统一适配层（正式广告位版）
 * - 本地 Web 浏览器调试阶段自动识别无 tap/wx 运行时并走 Mock（仍执行暂停/静音钩子）
 * - TapTap 小游戏真机环境采用官方推荐单例模式（按 runtime + adUnitId 复用实例），
 *   并遵循 show() 失败自动 load() -> show() 重试与 res.isEnded 完整观看发奖校验
 * - 已接入《猫刃突围》(app_id=1118900) TapTap 官方正式激励视频广告位：
 *   - 竖屏（screen_orientation=1，主包方向）：1065042
 *   - 横屏（screen_orientation=0，宽屏容器自适应）：1065044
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

export const TAPTAP_AD_SPACE_PORTRAIT = '1065042';
export const TAPTAP_AD_SPACE_LANDSCAPE = '1065044';

/**
 * 激励视频广告位 ID 映射表（8 大主动激励场景统一接入 TapTap 官方正式激励视频位）
 * ⚠️ 上线合规红线：真机自测跑通 1~2 次即可，严禁高频自刷点击正式广告！
 */
const AD_UNIT_MAP: Record<AdScene, string> = {
  shop_refresh: TAPTAP_AD_SPACE_PORTRAIT,
  revive: TAPTAP_AD_SPACE_PORTRAIT,
  double_gold: TAPTAP_AD_SPACE_PORTRAIT,
  double_stardust: TAPTAP_AD_SPACE_PORTRAIT,
  unlock_hero: TAPTAP_AD_SPACE_PORTRAIT,
  unlock_skin: TAPTAP_AD_SPACE_PORTRAIT,
  hero_trial: TAPTAP_AD_SPACE_PORTRAIT,
  blessing_extra: TAPTAP_AD_SPACE_PORTRAIT,
};

export function isPlaceholderAdUnit(adUnitId: string): boolean {
  return !adUnitId || adUnitId.startsWith('REPLACE_WITH_');
}

interface MiniGameAd {
  load(): Promise<void>;
  show(): Promise<void>;
  onLoad?(cb: () => void): void;
  offLoad?(cb: () => void): void;
  onClose(cb: (res?: { isEnded?: boolean }) => void): void;
  offClose?(cb: (res?: { isEnded?: boolean }) => void): void;
  onError(cb: (err: unknown) => void): void;
  offError?(cb: (err: unknown) => void): void;
}

interface MiniGameRuntime {
  createRewardedVideoAd?(opts: { adUnitId: string; multiton?: boolean }): MiniGameAd;
}

export class AdManager {
  private showing = false;
  private hooks: { onBeforeShow?: () => void; onAfterClose?: () => void } = {};
  /** 按宿主运行时 + adUnitId 复用官方单例广告组件，避免重复创建并兼容单测切换全局对象 */
  private readonly adCacheByRuntime = new WeakMap<MiniGameRuntime, Map<string, MiniGameAd>>();

  public setHooks(hooks: { onBeforeShow?: () => void; onAfterClose?: () => void }): void {
    this.hooks = hooks;
  }

  public getPlatformName(): string {
    const g = globalThis as unknown as { tap?: MiniGameRuntime; wx?: MiniGameRuntime };
    return g.tap || g.wx ? 'taptap-minigame' : 'web-mock';
  }

  /** 解析指定场景实际使用的广告位 ID（宽屏横屏容器自动匹配横屏位 1065044，竖屏默认 1065042） */
  public getAdUnitId(scene: AdScene, overrideAdUnitId?: string): string {
    const baseId = overrideAdUnitId ?? AD_UNIT_MAP[scene];
    if (
      !overrideAdUnitId &&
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

  /** 检查指定场景的广告位是否已配置为真实 ID（非 REPLACE_WITH_* 占位串） */
  public isAdUnitConfigured(scene: AdScene, overrideAdUnitId?: string): boolean {
    return !isPlaceholderAdUnit(this.getAdUnitId(scene, overrideAdUnitId));
  }

  private getOrCreateAd(rt: MiniGameRuntime, adUnitId: string): MiniGameAd | null {
    if (!rt.createRewardedVideoAd) return null;
    let map = this.adCacheByRuntime.get(rt);
    if (!map) {
      map = new Map<string, MiniGameAd>();
      this.adCacheByRuntime.set(rt, map);
    }
    let ad = map.get(adUnitId);
    if (!ad) {
      ad = rt.createRewardedVideoAd({ adUnitId });
      map.set(adUnitId, ad);
    }
    return ad;
  }

  public async showRewardedVideo(scene: AdScene, overrideAdUnitId?: string): Promise<boolean> {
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
        const adUnitId = this.getAdUnitId(scene, overrideAdUnitId);
        if (isPlaceholderAdUnit(adUnitId)) {
          // 占位符安全拦截：防止误传占位串触发 SDK 异常
          ok = false;
        } else {
          const ad = this.getOrCreateAd(rt, adUnitId);
          if (!ad) {
            ok = false;
          } else {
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
              // 按 TapTap 官方推荐：优先直接 show()，若素材未就绪则 load() 后再次 show()
              ad.show()
                .catch(() => ad.load().then(() => ad.show()))
                .catch(() => finish(false));
            });
          }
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
