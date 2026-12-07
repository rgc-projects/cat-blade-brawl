import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdManager, MiniGameAd } from '@platform/AdManager';
import { SoundEngine } from '@render/SoundEngine';

type CloseCb = (res?: { isEnded?: boolean }) => void;
type ErrCb = (err: unknown) => void;

interface MockTapGlobal {
  tap?: {
    createRewardedVideoAd?: (opts: { adUnitId: string }) => MiniGameAd;
  };
}

function setTapMock(factory: ((opts: { adUnitId: string }) => MiniGameAd) | undefined): () => void {
  const g = globalThis as unknown as MockTapGlobal;
  const prev = g.tap;
  if (factory) {
    g.tap = { createRewardedVideoAd: factory };
  } else {
    delete g.tap;
  }
  return () => {
    if (prev === undefined) delete g.tap;
    else g.tap = prev;
  };
}

describe('AdManager race-condition hardening & SoundEngine post-ad audio recovery', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('blocks rapid concurrent clicks and exposes loading mask state cleanly', async () => {
    let closeCb: CloseCb | null = null;
    let resolveShow!: () => void;
    let showCalls = 0;

    const restore = setTapMock(() => ({
      load: async () => {},
      show: () =>
        new Promise<void>((res) => {
          showCalls++;
          resolveShow = res;
        }),
      onClose: (cb) => {
        closeCb = cb;
      },
      offClose: (cb) => {
        if (closeCb === cb) closeCb = null;
      },
      onError: () => {},
      offError: () => {},
    }));

    try {
      const ad = new AdManager({ loadShowTimeoutMs: 5000 });
      const loadingHistory: boolean[] = [];
      let beforeCount = 0;
      let afterCount = 0;
      ad.setHooks({
        onLoadingChange: (v) => loadingHistory.push(v),
        onBeforeShow: () => beforeCount++,
        onAfterClose: () => afterCount++,
      });

      // 第 1 次点击进入 loading 状态并打开全屏遮罩
      const p1 = ad.showRewardedVideo('shop_refresh');
      expect(ad.isBusy()).toBe(true);
      expect(ad.getState()).toBe('loading');
      expect(loadingHistory).toEqual([true]);

      // 加载期间疯狂快点第 2 次：被立即拦截且不重复触发钩子/SDK
      const ok2 = await ad.showRewardedVideo('shop_refresh');
      expect(ok2).toBe(false);
      expect(ad.getLastFailureReason()).toBe('busy');
      expect(beforeCount).toBe(1);
      expect(afterCount).toBe(0);

      // 原生播放器弹出：遮罩隐藏，状态切为 showing
      resolveShow();
      await Promise.resolve();
      await Promise.resolve();
      expect(ad.getState()).toBe('showing');
      expect(loadingHistory).toEqual([true, false]);

      // 播放完成关闭：发奖并 100% 释放锁与恢复音频
      (closeCb as CloseCb | null)?.({ isEnded: true });
      const ok1 = await p1;
      expect(ok1).toBe(true);
      expect(showCalls).toBe(1);
      expect(ad.isBusy()).toBe(false);
      expect(ad.getState()).toBe('idle');
      expect(afterCount).toBe(1);
    } finally {
      restore();
    }
  });

  it('ignores initial cold-show onError and succeeds via load() -> show() retry', async () => {
    let closeCb: CloseCb | null = null;
    let errCb: ErrCb | null = null;
    let showCalls = 0;
    let loadCalls = 0;

    const restore = setTapMock(() => ({
      load: async () => {
        loadCalls++;
      },
      show: async () => {
        showCalls++;
        if (showCalls === 1) {
          // 模拟 TapTap/微信 SDK 常见竞态：首次冷拉 show() 失败前先触发 onError(1004)
          errCb?.({ errCode: 1004 });
          throw new Error('ad not ready');
        }
        queueMicrotask(() => closeCb?.({ isEnded: true }));
      },
      onClose: (cb) => {
        closeCb = cb;
      },
      offClose: (cb) => {
        if (closeCb === cb) closeCb = null;
      },
      onError: (cb) => {
        errCb = cb;
      },
      offError: (cb) => {
        if (errCb === cb) errCb = null;
      },
    }));

    try {
      const ad = new AdManager({ loadShowTimeoutMs: 5000 });
      const ok = await ad.showRewardedVideo('shop_refresh');
      expect(ok).toBe(true);
      expect(loadCalls).toBe(1);
      expect(showCalls).toBe(2);
      expect(ad.isBusy()).toBe(false);
      expect(closeCb).toBeNull();
      expect(errCb).toBeNull();
    } finally {
      restore();
    }
  });

  it('aborts hung load/show via timeout watchdog, restores audio, and suppresses late ghost show()', async () => {
    vi.useFakeTimers();
    let resolveLoad!: () => void;
    let showCalls = 0;
    let afterCount = 0;
    const loadingHistory: boolean[] = [];

    const restore = setTapMock(() => ({
      load: () =>
        new Promise<void>((res) => {
          resolveLoad = res;
        }),
      show: async () => {
        showCalls++;
        if (showCalls === 1) throw new Error('need load');
      },
      onClose: () => {},
      offClose: () => {},
      onError: () => {},
      offError: () => {},
    }));

    try {
      const ad = new AdManager({ loadShowTimeoutMs: 3000 });
      ad.setHooks({
        onLoadingChange: (v) => loadingHistory.push(v),
        onAfterClose: () => afterCount++,
      });

      const p = ad.showRewardedVideo('shop_refresh');
      // 推进微任务，进入 load() 挂起阶段
      await vi.advanceTimersByTimeAsync(10);
      expect(ad.isBusy()).toBe(true);

      // 超过 3s 加载超时：自动熔断解锁、隐藏遮罩、恢复音频
      await vi.advanceTimersByTimeAsync(3100);
      const ok = await p;
      expect(ok).toBe(false);
      expect(ad.getLastFailureReason()).toBe('timeout');
      expect(ad.isBusy()).toBe(false);
      expect(afterCount).toBe(1);
      expect(loadingHistory[loadingHistory.length - 1]).toBe(false);

      // 即使之后旧的 load() 延迟 resolve，也绝不能再拉起幽灵广告 show()
      resolveLoad();
      await Promise.resolve();
      await Promise.resolve();
      expect(showCalls).toBe(1);
    } finally {
      restore();
    }
  });

  it('recovers from dropped onClose via handleAppResume grace timer so audio never deadlocks', async () => {
    vi.useFakeTimers();
    let afterCount = 0;

    const restore = setTapMock(() => ({
      load: async () => {},
      show: async () => {
        // 原生广告弹出成功，但极端机型丢弃了 onClose 回调
      },
      onClose: () => {},
      offClose: () => {},
      onError: () => {},
      offError: () => {},
    }));

    try {
      const ad = new AdManager({
        loadShowTimeoutMs: 5000,
        showingSafetyTimeoutMs: 60_000,
        resumeGraceTimeoutMs: 1200,
      });
      ad.setHooks({
        onAfterClose: () => afterCount++,
      });

      const p = ad.showRewardedVideo('blessing_extra');
      await vi.advanceTimersByTimeAsync(10);
      expect(ad.getState()).toBe('showing');

      // 宿主触发 onShow 回到前台
      ad.handleAppResume();
      // 宽限期内尚未强制结束，留给正常 onClose 到达
      await vi.advanceTimersByTimeAsync(600);
      expect(ad.isBusy()).toBe(true);

      // 宽限期满仍无 onClose，自动自愈释放锁与静音
      await vi.advanceTimersByTimeAsync(700);
      const ok = await p;
      expect(ok).toBe(false);
      expect(ad.getLastFailureReason()).toBe('timeout');
      expect(ad.isBusy()).toBe(false);
      expect(afterCount).toBe(1);
    } finally {
      restore();
    }
  });

  it('enforces post-close anti-spam cooldown when minIntervalMs is configured', async () => {
    vi.useFakeTimers();
    let closeCb: CloseCb | null = null;

    const restore = setTapMock(() => ({
      load: async () => {},
      show: async () => {
        queueMicrotask(() => closeCb?.({ isEnded: true }));
      },
      onClose: (cb) => {
        closeCb = cb;
      },
      offClose: () => {},
      onError: () => {},
      offError: () => {},
    }));

    try {
      const ad = new AdManager({ minIntervalMs: 500 });
      expect(await ad.showRewardedVideo('shop_refresh')).toBe(true);
      // 关闭后 0ms 内误连点：冷却拦截
      expect(await ad.showRewardedVideo('shop_refresh')).toBe(false);
      expect(ad.getLastFailureReason()).toBe('cooldown');

      // 过冷却期后正常可点
      vi.advanceTimersByTime(550);
      expect(await ad.showRewardedVideo('shop_refresh')).toBe(true);
    } finally {
      restore();
    }
  });

  it('resumes interrupted/suspended AudioContext on setAdMuted(false) and heals stale bgMuted on gesture', async () => {
    const sound = new SoundEngine();
    let resumeCalls = 0;
    const fakeParam = {
      value: 1,
      cancelScheduledValues: () => {},
      setTargetAtTime: () => {},
    };
    const fakeCtx = {
      state: 'interrupted' as string,
      currentTime: 0,
      resume: vi.fn(async () => {
        resumeCalls++;
        fakeCtx.state = 'running';
      }),
      suspend: vi.fn(async () => {
        fakeCtx.state = 'suspended';
      }),
    };

    const sAny = sound as unknown as {
      ctx: unknown;
      masterGain: unknown;
      sfxGain: unknown;
      bgmGain: unknown;
    };
    sAny.ctx = fakeCtx;
    sAny.masterGain = { gain: { ...fakeParam } };
    sAny.sfxGain = { gain: { ...fakeParam } };
    sAny.bgmGain = { gain: { ...fakeParam } };

    // 广告弹出静音 -> 广告关闭恢复：即使 iOS/WebView 处于 interrupted 也能自动 resume 并恢复总线增益
    sound.setAdMuted(true);
    expect(sound.getAudioDebugState().adMuted).toBe(true);
    expect(sound.getAudioDebugState().targetSfxBusGain).toBe(0);

    sound.setAdMuted(false);
    await Promise.resolve();
    expect(sound.getAudioDebugState().adMuted).toBe(false);
    expect(resumeCalls).toBe(1);
    expect(fakeCtx.state).toBe('running');
    expect(sound.getAudioDebugState().targetSfxBusGain).toBeGreaterThan(0);

    // 若原生层漏发 onAudioInterruptionEnd 导致 bgMuted 卡死，前台手势 recoverAudioOnGesture 也能自愈
    sound.setBackgroundMuted(true);
    fakeCtx.state = 'suspended';
    expect(sound.getAudioDebugState().bgMuted).toBe(true);

    sound.recoverAudioOnGesture();
    await Promise.resolve();
    expect(sound.getAudioDebugState().bgMuted).toBe(false);
    expect(resumeCalls).toBe(2);
    expect(fakeCtx.state).toBe('running');
    expect(sound.getAudioDebugState().targetSfxBusGain).toBeGreaterThan(0);
  });
});
