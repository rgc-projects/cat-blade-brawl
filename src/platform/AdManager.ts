/**
 * TapTap 小游戏激励视频统一适配层（正式广告位 · 防连点/防卡死/音频自愈版）
 * - 本地 Web 浏览器调试阶段自动识别无 tap/wx 运行时并走 Mock（仍执行暂停/静音钩子）
 * - TapTap 小游戏真机环境采用官方推荐单例模式（按 runtime + adUnitId 复用实例）：
 *   1. 严格状态机（idle -> loading -> showing -> idle）+ 冷却防抖，杜绝连点重入
 *   2. onLoadingChange 钩子驱动全屏阻塞遮罩，防止加载空窗期误点「进入下一波」等切场景按钮
 *   3. 区分首次冷拉 show() 失败触发的 onError 与真实错误，避免 onError 提前结束 Promise 导致后台残留重试
 *   4. 加载超时熔断（默认 9s）+ 播放期兜底超时 + onShow 前台回切自愈，彻底消除广告卡死导致的永久静音锁死
 *   5. 提前预加载 preload() 与关闭后静默补拉，缩短点击到拉起原生播放器的等待窗口
 * - 已接入《猫刃突围》(app_id=1118900) TapTap 官方正式激励视频广告位：
 *   - 竖屏（screen_orientation=1，主包方向）：1065042
 *   - 横屏（screen_orientation=0，宽屏容器自适应）：1065044
 */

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

export type AdState = 'idle' | 'loading' | 'showing';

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

/**
 * 激励视频广告位 ID 映射表（8 大主动激励场景统一接入 TapTap 官方正式激励视频位）
 * ⚠️ 上线合规红线：真机自测跑通 1~2 次即可，严禁高频自刷点击正式广告！
 */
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

export function isPlaceholderAdUnit(adUnitId: string): boolean {
  return !adUnitId || adUnitId.startsWith('REPLACE_WITH_');
}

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

interface MiniGameRuntime {
  createRewardedVideoAd?(opts: { adUnitId: string; multiton?: boolean }): MiniGameAd;
}

export interface AdHooks {
  /** 加载中状态变化（true 时应展示全屏输入拦截遮罩，禁止切波/买装等操作） */
  onLoadingChange?: (loading: boolean) => void;
  /** 即将进入广告流程（暂停/静音游戏音频） */
  onBeforeShow?: () => void;
  /** 广告关闭、失败或超时结束（保证 100% 调用，恢复游戏音频） */
  onAfterClose?: () => void;
}

export interface AdManagerOptions {
  /** 拉取 + 弹出超时毫秒（默认 9000ms，超时强制熔断解锁） */
  loadShowTimeoutMs?: number;
  /** 播放期安全看门狗超时毫秒（默认 180000ms，防止原生层丢弃 onClose 导致永久静音） */
  showingSafetyTimeoutMs?: number;
  /** 切回前台 (onShow) 后若仍未收到 onClose 的宽限期（默认 2500ms） */
  resumeGraceTimeoutMs?: number;
  /** 关闭/失败后的防连点冷却间隔（默认 0ms 便于单测，全局单例启用 450ms） */
  minIntervalMs?: number;
  /** 关闭后延迟静默预加载下一条广告的等待时间（默认 600ms，<=0 禁用） */
  postClosePreloadDelayMs?: number;
}

export class AdManager {
  private state: AdState = 'idle';
  private lastFinishAtMs = 0;
  private lastFailureReason: AdFailureReason = 'none';
  private hooks: AdHooks = {};
  private readonly loadShowTimeoutMs: number;
  private readonly showingSafetyTimeoutMs: number;
  private readonly resumeGraceTimeoutMs: number;
  private readonly minIntervalMs: number;
  private readonly postClosePreloadDelayMs: number;
  /** 当前挂起广告的“前台回切兜底”触发器（当原生层漏发 onClose 时用于自愈） */
  private activeResumeRecover: (() => void) | null = null;
  private postClosePreloadTimer: ReturnType<typeof setTimeout> | null = null;
  /** 按宿主运行时 + adUnitId 复用官方单例广告组件，避免重复创建并兼容单测切换全局对象 */
  private readonly adCacheByRuntime = new WeakMap<MiniGameRuntime, Map<string, MiniGameAd>>();
  private readonly preloadingUnits = new WeakMap<MiniGameRuntime, Set<string>>();

  constructor(options: AdManagerOptions = {}) {
    this.loadShowTimeoutMs = options.loadShowTimeoutMs ?? 9000;
    this.showingSafetyTimeoutMs = options.showingSafetyTimeoutMs ?? 180_000;
    this.resumeGraceTimeoutMs = options.resumeGraceTimeoutMs ?? 2500;
    this.minIntervalMs = options.minIntervalMs ?? 0;
    this.postClosePreloadDelayMs = options.postClosePreloadDelayMs ?? 0;
  }

  public setHooks(hooks: AdHooks): void {
    this.hooks = hooks;
  }

  public getState(): AdState {
    return this.state;
  }

  public isBusy(): boolean {
    return this.state !== 'idle';
  }

  public getLastFailureReason(): AdFailureReason {
    return this.lastFailureReason;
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

  /**
   * 静默预加载激励视频素材（缩短玩家点击按钮后的等待空窗）
   * - 仅在真实小游戏宿主且非忙碌态执行，绝不抛出未捕获异常
   */
  public preload(scene: AdScene = 'shop_refresh', overrideAdUnitId?: string): void {
    if (this.state !== 'idle') return;
    const g = globalThis as unknown as { tap?: MiniGameRuntime; wx?: MiniGameRuntime };
    const rt = g.tap ?? g.wx;
    if (!rt?.createRewardedVideoAd) return;
    const adUnitId = this.getAdUnitId(scene, overrideAdUnitId);
    if (isPlaceholderAdUnit(adUnitId)) return;

    let set = this.preloadingUnits.get(rt);
    if (!set) {
      set = new Set<string>();
      this.preloadingUnits.set(rt, set);
    }
    if (set.has(adUnitId)) return;

    const ad = this.getOrCreateAd(rt, adUnitId);
    if (!ad) return;
    set.add(adUnitId);
    const noopErr = () => {
      // 吞掉预加载阶段的静默错误，避免污染后续正式播放监听
    };
    ad.onError(noopErr);
    void Promise.resolve(ad.load())
      .catch(() => {})
      .finally(() => {
        ad.offError?.(noopErr);
        set?.delete(adUnitId);
      });
  }

  /**
   * 当小游戏触发 onShow / visibilitychange(visible) 切回前台时调用：
   * 若激励视频处于 showing 状态但原生层因系统返回/异常中断未回调 onClose，
   * 在宽限期（默认 2.5s）后自动释放锁并恢复音频，避免永久无声死锁。
   */
  public handleAppResume(): void {
    if (this.state === 'showing') {
      this.activeResumeRecover?.();
    }
  }

  private schedulePostClosePreload(scene: AdScene, overrideAdUnitId?: string): void {
    if (this.postClosePreloadDelayMs <= 0) return;
    if (this.postClosePreloadTimer !== null) {
      clearTimeout(this.postClosePreloadTimer);
      this.postClosePreloadTimer = null;
    }
    this.postClosePreloadTimer = setTimeout(() => {
      this.postClosePreloadTimer = null;
      this.preload(scene, overrideAdUnitId);
    }, this.postClosePreloadDelayMs);
  }

  private setLoadingVisible(visible: boolean): void {
    try {
      this.hooks.onLoadingChange?.(visible);
    } catch {
      // ignore UI hook error
    }
  }

  public async showRewardedVideo(scene: AdScene, overrideAdUnitId?: string): Promise<boolean> {
    if (this.state !== 'idle') {
      this.lastFailureReason = 'busy';
      return false;
    }
    const now = Date.now();
    if (this.minIntervalMs > 0 && this.lastFinishAtMs > 0 && now - this.lastFinishAtMs < this.minIntervalMs) {
      this.lastFailureReason = 'cooldown';
      return false;
    }

    if (this.postClosePreloadTimer !== null) {
      clearTimeout(this.postClosePreloadTimer);
      this.postClosePreloadTimer = null;
    }

    this.state = 'loading';
    this.lastFailureReason = 'none';
    this.setLoadingVisible(true);
    try {
      this.hooks.onBeforeShow?.();
    } catch {
      // ignore hook error
    }

    let ok = false;
    let shouldSchedulePreload = false;
    try {
      const g = globalThis as unknown as { tap?: MiniGameRuntime; wx?: MiniGameRuntime };
      const rt = g.tap ?? g.wx;
      if (!rt?.createRewardedVideoAd) {
        ok = true; // Web 本地调试 Mock
      } else {
        const adUnitId = this.getAdUnitId(scene, overrideAdUnitId);
        if (isPlaceholderAdUnit(adUnitId)) {
          // 占位符安全拦截：防止误传占位串触发 SDK 异常
          this.lastFailureReason = 'not_configured';
          ok = false;
        } else {
          const ad = this.getOrCreateAd(rt, adUnitId);
          if (!ad) {
            this.lastFailureReason = 'error';
            ok = false;
          } else {
            shouldSchedulePreload = true;
            ok = await this.playRealAd(ad);
          }
        }
      }
    } catch {
      this.lastFailureReason = 'error';
      ok = false;
    } finally {
      this.activeResumeRecover = null;
      this.state = 'idle';
      this.lastFinishAtMs = Date.now();
      this.setLoadingVisible(false);
      try {
        this.hooks.onAfterClose?.();
      } catch {
        // ignore hook error
      }
      if (shouldSchedulePreload) {
        this.schedulePostClosePreload(scene, overrideAdUnitId);
      }
    }
    return ok;
  }

  private playRealAd(ad: MiniGameAd): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      let done = false;
      let phase: 'initial_show' | 'reloading' | 'retry_show' | 'playing' = 'initial_show';
      let loadTimer: ReturnType<typeof setTimeout> | null = null;
      let showingTimer: ReturnType<typeof setTimeout> | null = null;
      let resumeGraceTimer: ReturnType<typeof setTimeout> | null = null;

      const clearAllTimers = () => {
        if (loadTimer !== null) {
          clearTimeout(loadTimer);
          loadTimer = null;
        }
        if (showingTimer !== null) {
          clearTimeout(showingTimer);
          showingTimer = null;
        }
        if (resumeGraceTimer !== null) {
          clearTimeout(resumeGraceTimer);
          resumeGraceTimer = null;
        }
      };

      const finish = (rewarded: boolean, reason: AdFailureReason) => {
        if (done) return;
        done = true;
        clearAllTimers();
        this.activeResumeRecover = null;
        ad.offClose?.(onClose);
        ad.offError?.(onError);
        this.lastFailureReason = rewarded ? 'none' : reason;
        resolve(rewarded);
      };

      const onClose = (res?: { isEnded?: boolean }) => {
        const ended = Boolean(res?.isEnded);
        finish(ended, ended ? 'none' : 'incomplete');
      };

      const onError = () => {
        // TapTap / 微信 SDK 在首次冷拉 show() 失败前通常会先派发一次 onError(1004/未就绪)，
        // 此时不应提前中断，交由 catch -> load() -> show() 重试流程处理
        if (phase === 'initial_show') return;
        finish(false, 'error');
      };

      ad.onClose(onClose);
      ad.onError(onError);

      // 看门狗 1：拉取/弹出超时熔断（避免弱网或宿主异常导致遮罩与静音永久卡死）
      loadTimer = setTimeout(() => {
        finish(false, 'timeout');
      }, this.loadShowTimeoutMs);

      const enterPlayingState = () => {
        if (done) return;
        phase = 'playing';
        if (loadTimer !== null) {
          clearTimeout(loadTimer);
          loadTimer = null;
        }
        this.state = 'showing';
        // 原生全屏视频已弹出，移除加载遮罩
        this.setLoadingVisible(false);

        // 看门狗 2：播放期安全上限，防止极端机型原生层丢失 onClose 回调
        showingTimer = setTimeout(() => {
          finish(false, 'timeout');
        }, this.showingSafetyTimeoutMs);

        // 看门狗 3：切回前台后若迟迟未收到 onClose（如系统返回键/异常中止），宽限后自愈
        this.activeResumeRecover = () => {
          if (done || resumeGraceTimer !== null) return;
          resumeGraceTimer = setTimeout(() => {
            finish(false, 'timeout');
          }, this.resumeGraceTimeoutMs);
        };
      };

      // 按 TapTap 官方推荐：在用户点击同步调用栈内直接发起 show()，若素材未就绪则 load() 后再次 show()
      let initialShowPromise: Promise<void>;
      try {
        initialShowPromise = Promise.resolve(ad.show());
      } catch (err) {
        initialShowPromise = Promise.reject(err);
      }
      initialShowPromise
        .then(
          () => enterPlayingState(),
          () => {
            if (done) return;
            phase = 'reloading';
            let loadPromise: Promise<void>;
            try {
              loadPromise = Promise.resolve(ad.load());
            } catch (err) {
              loadPromise = Promise.reject(err);
            }
            return loadPromise
              .then(() => {
                if (done) return;
                phase = 'retry_show';
                return ad.show();
              })
              .then(() => enterPlayingState());
          },
        )
        .catch(() => {
          finish(false, 'error');
        });
    });
  }
}

export const adManager = new AdManager({
  minIntervalMs: 450,
  postClosePreloadDelayMs: 600,
});
