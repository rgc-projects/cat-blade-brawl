/**
 * TapTap 小游戏（tap-minigame-ts / wx-compatible）统一平台适配层
 * - 本地浏览器调试自动降级为 Web Mock 模式
 * - 正式提审时自动对接 TapTap 登录、排行榜上报、云存档与系统信息
 */

export interface PlatformUser {
  id: string;
  nickname: string;
  platform: 'taptap-minigame' | 'web-local';
}

export interface SafeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
  capsuleRight: number;
  capsuleTop: number;
  capsuleBottom: number;
}

interface MiniRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

interface MiniWindowInfo {
  platform?: string;
  pixelRatio?: number;
  screenWidth?: number;
  screenHeight?: number;
  windowWidth?: number;
  windowHeight?: number;
  statusBarHeight?: number;
  safeArea?: MiniRect;
}

interface TapMiniRuntime {
  login?(opts: { success?: (res: { code?: string }) => void; fail?: () => void }): void;
  setUserCloudStorage?(opts: {
    KVDataList: Array<{ key: string; value: string }>;
    success?: () => void;
    fail?: () => void;
  }): void;
  getWindowInfo?(): MiniWindowInfo;
  getSystemInfoSync?(): MiniWindowInfo;
  getMenuButtonBoundingClientRect?(): MiniRect;
  onHide?(cb: () => void): void;
  onShow?(cb: () => void): void;
  showToast?(opts: { title: string; icon?: string; duration?: number }): void;
  vibrateShort?(opts: { type?: 'light' | 'medium' | 'heavy'; success?: () => void; fail?: () => void }): void;
}

export type HapticLevel = 'light' | 'medium' | 'heavy';

export const HEALTH_GAME_NOTICE =
  '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。';

export const AGE_RATING_TITLE = '适龄提示（CADPA 12+）';
export const AGE_RATING_CONTENT = [
  '1. 本游戏为科幻国风轻度动作冒险类游戏，画面采用卡通风格，不含写实暴力、恐怖或不良诱导内容，适用于年满 12 周岁及以上的用户，建议未成年人在家长监护下体验。',
  '2. 本游戏支持免费游玩，包含由玩家主动触发的可选激励视频互动；若后续开放增值内容，将严格遵循国家网络游戏管理规范及未成年人保护政策。',
  '3. 本游戏配合平台实名认证与防沉迷体系运行，倡导合理安排娱乐时间，切勿沉迷游戏。',
];

export const PRIVACY_POLICY_TITLE = '《猫刃突围》隐私政策概要';
export const PRIVACY_POLICY_CONTENT = [
  '1. 最小必要原则：本游戏仅在设备本地（或经您授权的平台云存档）保存游戏进度、天赋等级、图鉴与音量设置，不采集通讯录、相册、麦克风、地理位置或剪贴板等任何敏感设备权限。',
  '2. 第三方广告 SDK 说明：当您主动点击激励视频按钮时，游戏会调用所在小游戏平台官方广告组件以完成奖励发放，除平台必要校验信息外不向第三方共享个人数据。',
  '3. 数据控制权：您可随时在「游戏设置 → 存档与关于 → 重置本地进度」中一键彻底清空所有本地游戏记录。',
];

export class TapPlatformAdapter {
  private getRuntime(): TapMiniRuntime | null {
    const g = globalThis as unknown as { tap?: TapMiniRuntime; wx?: TapMiniRuntime };
    return g.tap ?? g.wx ?? null;
  }

  public isMiniGameEnv(): boolean {
    if (this.getRuntime() !== null) return true;
    if (typeof navigator !== 'undefined') {
      return /TapTap|MicroMessenger|MiniGame/i.test(navigator.userAgent ?? '');
    }
    return false;
  }

  public isTouchDevice(): boolean {
    if (this.isMiniGameEnv()) return true;
    if (typeof window === 'undefined') return false;
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const touchPoints = typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0;
    return coarse || touchPoints;
  }

  /**
   * 计算刘海屏/挖孔/底部黑条与微信/TapTap 右上角系统胶囊按钮的避让边距（px）
   */
  public getSafeInsets(): SafeInsets {
    const zero: SafeInsets = {
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      capsuleRight: 0,
      capsuleTop: 0,
      capsuleBottom: 0,
    };
    const rt = this.getRuntime();
    if (!rt) return zero;
    try {
      const info = rt.getWindowInfo?.() ?? rt.getSystemInfoSync?.();
      const winW = info?.windowWidth ?? info?.screenWidth ?? 0;
      const winH = info?.windowHeight ?? info?.screenHeight ?? 0;
      const sa = info?.safeArea;
      const top = sa ? Math.max(0, sa.top) : Math.max(0, info?.statusBarHeight ?? 0);
      const bottom = sa && winH > 0 ? Math.max(0, winH - sa.bottom) : 0;
      const left = sa ? Math.max(0, sa.left) : 0;
      const right = sa && winW > 0 ? Math.max(0, winW - sa.right) : 0;

      let capsuleRight = right;
      let capsuleTop = top;
      let capsuleBottom = top;
      const cap = rt.getMenuButtonBoundingClientRect?.();
      if (cap && winW > 0 && cap.width > 0) {
        capsuleRight = Math.max(right, Math.round(winW - cap.left + 8));
        capsuleTop = Math.max(top, Math.round(cap.top));
        capsuleBottom = Math.max(top + 44, Math.round(cap.bottom + 8));
      }
      return { top, right, bottom, left, capsuleRight, capsuleTop, capsuleBottom };
    } catch {
      return zero;
    }
  }

  /** 绑定小游戏原生前后台切换生命周期（wx.onHide / tap.onHide） */
  public bindMiniLifecycle(handlers: { onHide?: () => void; onShow?: () => void }): void {
    const rt = this.getRuntime();
    if (!rt) return;
    if (handlers.onHide && rt.onHide) rt.onHide(handlers.onHide);
    if (handlers.onShow && rt.onShow) rt.onShow(handlers.onShow);
  }

  public async login(): Promise<PlatformUser> {
    const rt = this.getRuntime();
    if (!rt?.login) {
      return { id: 'local_player', nickname: '本地测试玩家', platform: 'web-local' };
    }
    return new Promise((resolve) => {
      rt.login?.({
        success: (res) =>
          resolve({
            id: res.code ?? 'taptap_user',
            nickname: 'TapTap 玩家',
            platform: 'taptap-minigame',
          }),
        fail: () => resolve({ id: 'guest', nickname: '访客玩家', platform: 'taptap-minigame' }),
      });
    });
  }

  private lastVibrateMs = 0;

  /**
   * 移动端轻触觉震动反馈（优先调用小游戏原生 tap/wx.vibrateShort，Web 手机端降级 navigator.vibrate，桌面端静默无感）
   * 内置 45ms 节流保护，避免高频率事件反复拉起震动马达耗电或发闷
   */
  public vibrate(level: HapticLevel = 'light'): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastVibrateMs < 45) return;
    this.lastVibrateMs = now;
    const rt = this.getRuntime();
    if (rt?.vibrateShort) {
      try {
        rt.vibrateShort({ type: level });
        return;
      } catch {
        // fallback below
      }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && this.isTouchDevice()) {
      try {
        const ms = level === 'heavy' ? 28 : level === 'medium' ? 16 : 9;
        navigator.vibrate(ms);
      } catch {
        // ignore unsupported browser restrictions
      }
    }
  }

  public submitEndlessScore(wave: number, kills: number): void {
    const rt = this.getRuntime();
    if (!rt?.setUserCloudStorage) return;
    try {
      rt.setUserCloudStorage({
        KVDataList: [
          { key: 'endless_best_wave', value: String(wave) },
          { key: 'endless_best_kills', value: String(kills) },
        ],
      });
    } catch {
      // ignore non-critical cloud storage failures
    }
  }
}

export const tapPlatform = new TapPlatformAdapter();
