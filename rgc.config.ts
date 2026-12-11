import { defineRgcConfig } from '@rgc/game-kit/config';

const CAT_BLADE_FORBIDDEN_TOKENS = [
  'sword_slash',
  'scythe_reap',
  'plasma_explosion',
  'katana_slash',
  'arc_crackle_a',
  'cc0_slash',
  'cc0_arc_a',
];

export default defineRgcConfig({
  gameId: 'cat-blade-brawl',
  displayName: '猫刃突围',
  defaultTarget: 'taptap',
  orientation: 'portrait',
  targets: {
    taptap: {
      shell: 'web',
      platform: 'taptap',
      cloud: 'taptap-cloud',
      appId: '1118900',
      orientation: 'portrait',
      ads: {
        rewardedDefault: '1065042',
        rewardedLandscape: '1065044',
      },
      cloudOptions: {
        taptap: {
          archiveName: 'cat_blade_main_v1',
          autoUploadCooldownMs: 65_000,
        },
      },
      defaultRemoteConfig: { adsEnabled: true },
      gate: {
        maxBundleMB: 7.5,
        requireRelativeBase: true,
        excludeDirs: ['official'],
        zipFileName: 'cat-blade-brawl-h5.zip',
        extraForbiddenTokens: CAT_BLADE_FORBIDDEN_TOKENS,
      },
    },
    web: {
      shell: 'web',
      platform: 'web',
      cloud: 'local',
      orientation: 'landscape',
      defaultRemoteConfig: { adsEnabled: true },
      gate: {
        maxBundleMB: 8.5,
        requireRelativeBase: true,
        extraForbiddenTokens: CAT_BLADE_FORBIDDEN_TOKENS,
      },
    },
    android: {
      shell: 'web',
      platform: 'capacitor',
      cloud: 'local',
      appId: 'com.rgc.catbladebrawl',
      orientation: 'portrait',
      defaultRemoteConfig: { adsEnabled: true },
      gate: {
        maxBundleMB: 8.5,
        requireRelativeBase: true,
        extraForbiddenTokens: CAT_BLADE_FORBIDDEN_TOKENS,
      },
    },
    taptapHybrid: {
      shell: 'web',
      platform: 'taptap',
      cloud: {
        save: 'taptap-cloud',
        remoteConfig: 'custom-http',
        telemetry: 'custom-http',
        leaderboard: 'taptap-cloud',
      },
      appId: '1118900',
      orientation: 'portrait',
      ads: {
        rewardedDefault: '1065042',
        rewardedLandscape: '1065044',
      },
      cloudOptions: {
        taptap: { archiveName: 'cat_blade_main_v1', autoUploadCooldownMs: 65_000 },
        custom: { endpoint: '' },
      },
      defaultRemoteConfig: { adsEnabled: true },
      gate: {
        maxBundleMB: 7.5,
        requireRelativeBase: true,
        excludeDirs: ['official'],
        zipFileName: 'cat-blade-brawl-h5.zip',
        extraForbiddenTokens: CAT_BLADE_FORBIDDEN_TOKENS,
      },
    },
  },
});
