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

interface TapMiniRuntime {
  login?(opts: { success?: (res: { code?: string }) => void; fail?: () => void }): void;
  setUserCloudStorage?(opts: {
    KVDataList: Array<{ key: string; value: string }>;
    success?: () => void;
    fail?: () => void;
  }): void;
  getSystemInfoSync?(): { platform?: string; pixelRatio?: number; screenWidth?: number; screenHeight?: number };
  showToast?(opts: { title: string; icon?: string; duration?: number }): void;
}

export const HEALTH_GAME_NOTICE =
  '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。';

export const AGE_RATING_TITLE = '适龄提示（CADPA 12+）';
export const AGE_RATING_CONTENT = [
  '1. 本游戏为科幻国风轻度动作冒险类游戏，画面采用卡通矢量风格，不含写实暴力、恐怖或不良诱导内容，适用于年满 12 周岁及以上的用户，建议未成年人在家长监护下体验。',
  '2. 本游戏采用纯免费游玩 + 玩家主动触发激励视频模式，无任何充值内购系统、无随机抽奖付费项目，不会产生现金消费。',
  '3. 本游戏配合平台实名认证与防沉迷体系运行，倡导合理安排娱乐时间，切勿沉迷游戏。',
];

export const PRIVACY_POLICY_TITLE = '《猫刃突围》隐私政策概要';
export const PRIVACY_POLICY_CONTENT = [
  '1. 最小必要原则：本游戏仅在设备本地（或经您授权的平台云存档）保存游戏进度、天赋等级、图鉴与音量设置，不采集通讯录、相册、麦克风、地理位置或剪贴板等任何敏感设备权限。',
  '2. 第三方广告 SDK 说明：当您主动点击激励视频按钮时，游戏会调用所在小游戏平台官方广告组件以完成奖励发放，除平台必要校验信息外不向第三方共享个人数据。',
  '3. 数据控制权：您可随时在「游戏设置 → 重置存档」中一键彻底清空所有本地游戏记录。',
];

export class TapPlatformAdapter {
  private getRuntime(): TapMiniRuntime | null {
    const g = globalThis as unknown as { tap?: TapMiniRuntime; wx?: TapMiniRuntime };
    return g.tap ?? g.wx ?? null;
  }

  public isMiniGameEnv(): boolean {
    return this.getRuntime() !== null;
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
