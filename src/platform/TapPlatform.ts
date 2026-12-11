/**
 * 《猫刃突围》平台适配薄壳（基于 `@rgc/game-kit` 编译期虚拟模块 `virtual:rgc-sdk`）
 * - 构建 `--target taptap` 时由 Vite 编译期静态绑定 TapTap 适配器（0 字节 Web/WeChat/Capacitor 残留）
 * - 构建 `--target web` 时自动切换 Web 适配器（0 字节 TapTap 残留）
 * - 完整保留 iPad/Retina 安全区防脏数据熔断、PC 竖窗键鼠识别、45ms 震动节流与合规文案导出
 */

import { sdk } from 'virtual:rgc-sdk';
import { HEALTH_GAME_NOTICE, type HapticLevel } from '@rgc/game-kit/sdk';

export type { HapticLevel };
export { HEALTH_GAME_NOTICE };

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
  public isMiniGameEnv(): boolean {
    if (sdk.platform.id === 'taptap' || sdk.platform.id === 'wechat') {
      const g = globalThis as unknown as { tap?: unknown; wx?: unknown };
      if (g.tap || g.wx) return true;
    }
    if (typeof navigator !== 'undefined') {
      return /TapTap|MicroMessenger|MiniGame/i.test(navigator.userAgent ?? '');
    }
    return false;
  }

  public isTouchDevice(): boolean {
    return sdk.platform.isTouchDevice();
  }

  public getSafeInsets(): SafeInsets {
    const { top, right, bottom, left, capsuleRight, capsuleTop, capsuleBottom } =
      sdk.platform.getSafeInsets();
    return { top, right, bottom, left, capsuleRight, capsuleTop, capsuleBottom };
  }

  /** 绑定宿主原生前后台切换生命周期 */
  public bindMiniLifecycle(handlers: { onHide?: () => void; onShow?: () => void }): void {
    sdk.platform.bindLifecycle({
      onPause: handlers.onHide,
      onResume: handlers.onShow,
    });
  }

  public async login(): Promise<PlatformUser> {
    const identity = await sdk.player.login();
    return {
      id: identity.id,
      nickname: identity.nickname,
      platform: identity.provider === 'taptap' ? 'taptap-minigame' : 'web-local',
    };
  }

  public vibrate(level: HapticLevel = 'light'): void {
    sdk.platform.vibrate(level);
  }

  public submitEndlessScore(wave: number, kills: number): void {
    void sdk.leaderboard.submit('endless_best_wave', wave);
    void sdk.leaderboard.submit('endless_best_kills', kills);
  }
}

export const tapPlatform = new TapPlatformAdapter();
