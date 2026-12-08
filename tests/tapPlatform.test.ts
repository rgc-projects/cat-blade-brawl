import { afterEach, describe, expect, it } from 'vitest';
import { TapPlatformAdapter } from '../src/platform/TapPlatform';

const g = globalThis as unknown as {
  tap?: Record<string, unknown>;
  window?: Record<string, unknown>;
};

const origTap = g.tap;
const origWindow = g.window;

afterEach(() => {
  if (origTap === undefined) delete g.tap;
  else g.tap = origTap;
  if (origWindow === undefined) delete g.window;
  else g.window = origWindow;
});

describe('TapPlatformAdapter.getSafeInsets iPad/MiniGame regression guard', () => {
  it('rejects corrupted iPad safeArea.right that would crush layout into left strip', () => {
    g.window = { innerWidth: 820, innerHeight: 1180 };
    g.tap = {
      getWindowInfo: () => ({
        windowWidth: 820,
        windowHeight: 1180,
        statusBarHeight: 24,
        safeArea: { left: 0, right: 140, top: 24, bottom: 1160, width: 140, height: 1136 },
      }),
      getMenuButtonBoundingClientRect: () => ({
        left: 720,
        right: 804,
        top: 24,
        bottom: 56,
        width: 84,
        height: 32,
      }),
    };

    const adapter = new TapPlatformAdapter();
    const insets = adapter.getSafeInsets();
    expect(insets.left).toBe(0);
    expect(insets.right).toBe(0);
    expect(insets.top).toBe(24);
    expect(insets.capsuleRight).toBeLessThanOrEqual(128);
    expect(insets.capsuleBottom).toBeLessThanOrEqual(112);
  });

  it('normalizes 2x Retina physical pixels back into CSS logical px and clamps portrait sides to 0', () => {
    g.window = { innerWidth: 820, innerHeight: 1180 };
    g.tap = {
      getWindowInfo: () => ({
        windowWidth: 1640,
        windowHeight: 2360,
        statusBarHeight: 48,
        safeArea: { left: 0, right: 1640, top: 48, bottom: 2320, width: 1640, height: 2272 },
      }),
      getMenuButtonBoundingClientRect: () => ({
        left: 1440,
        right: 1612,
        top: 48,
        bottom: 112,
        width: 172,
        height: 64,
      }),
    };

    const adapter = new TapPlatformAdapter();
    const insets = adapter.getSafeInsets();
    expect(insets.left).toBe(0);
    expect(insets.right).toBe(0);
    expect(insets.top).toBe(24);
    expect(insets.bottom).toBe(20);
    expect(insets.capsuleRight).toBe(108);
    expect(insets.capsuleBottom).toBe(66);
  });

  it('preserves valid landscape notch insets within physical clamp bounds', () => {
    g.window = { innerWidth: 844, innerHeight: 390 };
    g.tap = {
      getWindowInfo: () => ({
        windowWidth: 844,
        windowHeight: 390,
        safeArea: { left: 47, right: 797, top: 0, bottom: 369, width: 750, height: 369 },
      }),
    };

    const adapter = new TapPlatformAdapter();
    const insets = adapter.getSafeInsets();
    expect(insets.left).toBe(47);
    expect(insets.right).toBe(47);
    expect(insets.bottom).toBe(21);
  });
});
