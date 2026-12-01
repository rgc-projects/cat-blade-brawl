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
