# 《猫刃突围》TapTap 小游戏打包与提审发布指南（V1.25）

本项目采用 **纯 TypeScript 内核 (`src/core/`) × 平台适配层 (`src/platform/`) × 零外部图音包体（H5 ZIP 约 124 KB，JS+CSS gzip 约 126 KB）** 架构，定位为 **纯 IAA（激励视频变现，无内购）轻度动作肉鸽**，免游戏版号即可按 TapTap 小游戏合规流程上架。

---

## 一、上线前资质准备
1. **TapTap 开发者账号**：注册并完成实名/主体认证。
2. **版权资质**：办理《软件著作权登记证书》或《电子版权认证证书》（电子版权通常 3~7 个工作日下证）。
3. **无内购说明**：本项目全部英雄、皮肤、天赋与关卡均支持**纯进度免费解锁**，仅提供**玩家主动触发的激励视频广告**，不接入任何现金支付 SDK。

---

## 二、正式激励视频广告位配置
在 TapTap 开发者后台创建激励视频广告位后，打开 [`src/platform/AdManager.ts`](../src/platform/AdManager.ts)，替换 `AD_UNIT_MAP` 中的 8 个占位 ID（可共用 1~3 个广告位 ID，也可拆分归因）：

| 场景键 (`AdScene`) | 触发位置 | 频控与防骚扰策略 |
| :--- | :--- | :--- |
| `shop_refresh` | 黑市军械库免费刷新 | 每波限 1 次 + 普通局总计限 5 次（无尽起步 5 次，每击败 1 位无尽首领补充 +1 次），按钮显示剩余次数 |
| `revive` | 战败瞬间广告满血复活 | 每局严格限 1 次（满血复活 + 2.6s 无敌 + 清退小怪与弹幕；普通通关后「携装续战无尽」重置 1 次无尽独立续命） |
| `double_stardust` | 对局结算双倍星尘 | 每局限 1 次 |
| `blessing_extra` | 精英宝箱三选二全拿 | 每局限 2 次 |
| `unlock_hero` | 大厅英雄提前激活 | 按英雄 1~2 次，永久解锁 |
| `unlock_skin` | 大厅皮肤提前解锁 | 按皮肤 1~2 次，纯外观不加数值 |
| `hero_trial` | 未解锁强力英雄试玩 | 每日限 2 次（自然日自动重置） |
| `double_gold` | 预留扩展位 | — |

> 本地浏览器调试时，`AdManager` 自动识别无 `tap/wx` 运行时并走 Mock；在 TapTap 小游戏真机环境中会自动调用 `tap.createRewardedVideoAd` 并在播广告期间通过钩子静音 BGM 与音效。

---

## 三、构建与打包步骤
```bash
# 1. 类型检查 + 全量核心单元测试
npm run typecheck
npm test

# 2. 生产构建（输出至 dist/，JS+CSS gzip 合计约 126 KB）
npm run build

# 3. 打包 TapTap H5 上传包（内部会先执行 build）
npm run pack:h5
# → releases/cat-blade-brawl-h5.zip（约 124 KB，结构：cat-blade-brawl/index.html + cat-blade-brawl/assets/*）
```

### TapTap 小游戏 `game.json` 参考配置（仅迁移到原生小游戏框架时需要，H5 ZIP 上传无需此文件）
```json
{
  "deviceOrientation": "portrait",
  "showStatusBar": false,
  "networkTimeout": {
    "request": 10000
  }
}
```
> 游戏同时适配**手机竖屏（主验证分辨率 `390×844`）**与**横屏/桌面（`1280×800`）**，`main.ts` 会根据视口自动切换 `is-portrait / is-landscape` 布局；`deviceOrientation` 按目标发行方向选择即可。
>
> 若后续迁入 Cocos Creator 3.8+ + `tap-minigame-ts`，`src/core/` 目录下所有代码（战斗引擎、12 武器、5 羁绊、6 英雄 × 18 皮肤、3 章节 10 波、Boss AI、天赋与悬赏）均为 **100% 零 DOM 纯 TypeScript**，可直接整目录拷贝复用。

---

## 四、商店素材建议规格（TapTap 后台提审）
- **应用图标 Icon**：`512 × 512` PNG（主体建议为第一版标志性赛博暗银猫 + 青蓝护目镜 + 赤红披风）
- **横版宣传封面**：`1920 × 1080` JPG/PNG（霓虹夜竹背景 + 挥刀猫侠）
- **实机截图（3~5 张）**：英雄展示大厅、实战 6 武器挥砍/连锁闪电、全舞台黑市军械库、Boss 红圈预警战、精英宝箱三选一金色祝福。

---

## 五、提审前自检清单
- [x] 设置面板内置国家标准**《健康游戏忠告》**文案（[`TapPlatform.ts`](../src/platform/TapPlatform.ts)）
- [x] 支持**高特效 / 省电流畅**画质切换、**60 / 90 / 120 帧上限**切换与音/效独立静音
- [x] 移动端左手浮动虚拟摇杆 + 右手大招多指同按 + 刘海屏安全区适配
- [x] 激励视频加载失败/取消播放时弹出友好 Toast 提示，不卡死游戏流程
- [x] 零强制插屏广告、零开屏弹窗、零破坏平衡的付费属性
