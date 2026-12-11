# 《猫刃突围》TapTap 小游戏打包与提审发布指南（V1.52）

本项目采用 **纯 TypeScript 内核 (`src/core/`) × 平台适配层 (`src/platform/`，含官方激励视频与跨端云存档) × 静态预烘焙高清图音（dist 约 6.47 MB / H5 ZIP 约 5.66 MB，全量 DEV 实验室 0 字节剥离）** 架构，定位为 **纯 IAA（激励视频变现，无内购）轻度动作肉鸽**，已覆盖 **TapTap 手机 / iPad / PC（Windows）** 多端运行。

- **TapTap 应用元数据**：`dev_id: 518531`（逐梦星空工作室）｜ `app_id: 1118900` ｜ `miniapp_id: tapmck1f0ahtibjnp3`

---

## 一、上线前资质准备
1. **TapTap 开发者账号**：注册并完成实名/主体认证。
2. **版权资质**：办理《软件著作权登记证书》或《电子版权认证证书》（电子版权通常 3~7 个工作日下证）。
3. **无内购说明**：本项目全部英雄、皮肤、天赋与关卡均支持**纯进度免费解锁**，仅提供**玩家主动触发的激励视频广告**，不接入任何现金支付 SDK。

---

## 二、正式激励视频广告位配置（已接入生效）
[`src/platform/AdManager.ts`](../src/platform/AdManager.ts) 已接入《猫刃突围》（`app_id: 1118900`）TapTap 官方分配的正式激励视频广告位：
- **竖屏激励视频位（主包方向 `screen_orientation=1`）**：`1065042`
- **横屏激励视频位（宽屏容器自适应 `screen_orientation=0`）**：`1065044`

采用 TapTap 官方推荐 **单例实例复用（`tap.createRewardedVideoAd({ adUnitId })`）+ `show()` 失败自动 `load() → show()` 重试 + `res.isEnded` 完整观看发奖校验**，9 大主动激励场景与频控策略如下：

| 场景键 (`AdScene`) | 触发位置 | 频控与防骚扰策略 |
| :--- | :--- | :--- |
| `daily_checkin_double` | 每日 7 日循环签到双倍 / 当日补领双倍 | 每日限 1 次（基础奖励可直领，广告将当日星尘翻倍为 `2×`，当日漏点双倍可补领） |
| `shop_refresh` | 星穹军械库免费刷新 | 每波限 1 次 + 普通局总计限 5 次（无尽起步 5 次，每击败 1 位无尽首领补充 +1 次），按钮显示剩余次数 |
| `revive` | 战败瞬间广告满血复活 | 每局严格限 1 次（满血复活 + 2.6s 无敌 + 清退小怪与弹幕；普通通关后「携装续战无尽」重置 1 次无尽独立续命） |
| `double_stardust` | 对局结算双倍星尘 | 每局限 1 次 |
| `blessing_extra` | 精英宝箱三选二全拿 | 每局限 2 次 |
| `unlock_hero` | 大厅英雄提前激活 | 按英雄 1~2 次，永久解锁 |
| `unlock_skin` | 大厅皮肤解锁弹窗 | 常规皮肤 1 次、终局荣誉皮肤（无尽 W50/W80）2 次；纯外观不加数值，且全部支持星尘兑换或实力免费解锁 |
| `hero_trial` | 预留扩展位（当前「未解锁强力英雄免费试玩」为每日 1 次真免广告体验，次日重置） | — |
| `double_gold` | 预留扩展位 | — |

> **上线接入与合规红线**：
> - **首版直接接入激励视频**：本项目采用“零插屏 / 零开屏 / 100% 玩家主动触发激励视频”轻度变现，建议首版直接接入官方 TapADN 激励视频，既便于 TapTap 审核一次验收，也避免错失首发冷启动自然流量。
> - **测试 ID 与防刷量红线**：本地开发或真机测试期间，务必使用 TapTap 开发者工具提供的**测试广告位 ID**，**严禁**用正式 `adUnitId` 自点自刷或引导他人刷广告（避免触发反作弊封禁与结算扣款）。
> - **占位符安全拦截**：本地浏览器调试时，`AdManager` 自动走 Mock；若在 TapTap 真机容器中 `AD_UNIT_MAP` 仍为 `REPLACE_WITH_*` 占位串，`AdManager` 会安全返回 `false` 而不会抛出 SDK 异常。

---

## 三、TapTap 官方跨设备云存档（V1.52 已实装）
[`src/platform/CloudSaveService.ts`](../src/platform/CloudSaveService.ts) 与 [`src/platform/ProgressStore.ts`](../src/platform/ProgressStore.ts) 已接入 TapTap 小游戏官方云存档双层接口（`tap.getCloudSaveManager()` + `tap.getFileSystemManager()`）：
- **备份范围**：全量 78/78 项 `ProgressSnapshot` 字段（天赋加点、星尘、108 项成就与称号、每日悬赏/宝箱/7日目标/7日循环签到/每日特训、三类图鉴、6 英雄 18 皮肤、12 把武器熟练度、星穹危机 D0–D5、无尽前 10 榜、生涯档案）+ 局内战斗断点（`runCheckpoint`）。
- **防丢档与限流策略**：固定 ASCII 槽位名 `cat_blade_main_v1`；启动先拉取并执行单调并集 + 权威经济合并（保护老号不被新机签到覆盖），65 秒自动上传冷却 + 10 秒手动冷却 + `onHide` 切后台冲刷 + 限流 `400001` 自动排队重试。
- **真机验收步骤**：
  1. 先用主力手机扫测试包二维码进入游戏，打开 **设置 → 存档** 确认云端摘要显示正确的 `英雄/皮肤/天赋/成就/图鉴/星尘`。
  2. 再用同 TapTap 账号登录 iPad 或 PC 扫同一二维码进入游戏，核对自动合并生效；若在 65 秒冷却窗口内刚于设备 A 领取每日宝箱/签到，待冷却完成或手动点击「立即上传云端」后，另一端即可同步一致。

---

## 四、构建、打包与 `taptap-cli` 标准发版流程
```bash
# 1. 类型检查 + 全量核心单元测试（106/106 通过）
npm run typecheck
npm test

# 2. 生产构建 + 0 字节 DEV 资产泄漏门禁校验 + 打包 H5 ZIP
npm run pack:h5
node scripts/check-prod-bundle.mjs
# → releases/cat-blade-brawl-h5.zip（约 5.66 MB，结构：cat-blade-brawl/index.html + assets/* + audio/* + weapons/* + enemies/* + items/*）
```

### `taptap-cli` 发版与真机扫码标准步骤
1. **上传 H5 包**：`taptap-cli upload-h5-package releases/cat-blade-brawl-h5.zip --dev-id 518531 --app-id 1118900 --screen-orientation 1 --idempotency-key <key> --yes --json`
2. **生成真机扫码二维码**：`taptap-cli test-qr-code --dev-id 518531 --app-id 1118900 --data '{"package_id":<h5VersionId>}' --output releases/test-qr-<id>.png --force --json`
3. **CAS 绑定草稿主包位**：使用 `select-package --data "@select.json"`（携带 `expected.h5_version_id`），随后运行 `prepare-review-snapshot` 与 `precheck-review` 确认 `preaudit_passed: true`。
4. **经真机实测与用户明确确认后提审**：`taptap-cli app submit-review --dev-id 518531 --app-id 1118900 --data "@submit-review.json" --idempotency-key <key> --yes --json`，并立刻用 `list-versions --page-all` 回读确认 `status: reviewing`。

### 历史发版台账
| TapTap 版本号 | H5 包 ID | 状态 | 核心交付内容 |
| :--- | :--- | :--- | :--- |
| `V-20261202` | — | 已上线 | 首发测试上线 |
| `V-20261208` | — | 已上线 | V1.50 正式大版本（10 首领 / 5 组双王 / 每日特训重制 / 手机+PC 支持 / 12+ 合规） |
| `V-20261208-1` | `760101` | 已上线 | V1.51 多端布局（iPad 竖横屏 + 胶囊避让）、7 日循环签到、双轨皮肤经济、无尽 W50/W80 荣誉皮肤、手机外放音效校准 |
| `V-20261209` | `761333` | 已上线（可推荐） | V1.52 TapTap 官方跨设备云存档（全量 78 字段 + 局中断点备份 + 桥接与合并深度加固） |
| `V-20261209-1` | `761333` | 未发布草稿 (`1454555`) | 过审后自动生成的下一版编辑草稿（后续可顺手补充官网地址 `https://cat-blade-brawl.gcrdev.top/official/`） |

### 官方网站与 TapTap REP 资源置换配置
- **官方网站地址**：`https://cat-blade-brawl.gcrdev.top/official/`（源文件位于 `public/official/`，`scripts/pack-h5.mjs` 自动排除，0 字节进 TapTap H5 游戏包）
- **TapREP 专属监测链接**：`https://tap.cn/mnQXeeKH`（已配置于官网顶栏、首屏主 CTA、底部横幅、移动端悬浮底栏及专属二维码）
- **线上前台显示说明**：未上传版号/小游戏 ICP 备案时，TapTap 大陆区前台会自动为无版号免费小游戏附加 `[测试]` / `(测试)` 合规标识，且浏览器网页版与部分 iOS 公开搜索页不显示直接启动按钮；安卓新版 TapTap App 与 TapTap PC 客户端均可直接启动游玩。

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
> 游戏同时适配**手机竖屏（`390×844`）**、**iPad 竖屏/横屏**、**TapTap PC 竖窗**与**桌面宽屏（`1280×800` / `1440px+`）**，`main.ts` 会根据实时视口自动切换布局并避让小游戏右上角胶囊；`deviceOrientation` 按目标发行方向选择即可。
>
> 若后续迁入 Cocos Creator 3.8+ + `tap-minigame-ts`，`src/core/` 目录下所有代码（战斗引擎、12 武器、5 羁绊、6 英雄 × 18 皮肤、3 章节 10 波、Boss AI、天赋与悬赏）均为 **100% 零 DOM 纯 TypeScript**，可直接整目录拷贝复用。

---

## 四、商店素材建议规格（TapTap 后台提审）
- **应用图标 Icon**：`512 × 512` PNG（主体建议为第一版标志性赛博暗银猫 + 青蓝护目镜 + 赤红披风）
- **横版宣传封面**：`1920 × 1080` JPG/PNG（霓虹夜竹背景 + 挥刀猫侠）
- **实机截图（3~5 张）**：英雄展示大厅、实战 6 武器挥砍/连锁闪电、全舞台星穹军械库、Boss 红圈预警战、精英宝箱三选一金色祝福。

---

## 五、提审前自检清单
- [x] **IP 与版权合规**：所有角色、皮肤、武器、22 首预烘焙程序化配乐均为 100% 原创，仅引入 3 条经核验的 CC0 公共领域超轻音效（`arc_zap_a/b.mp3` + `laser_beam.mp3`，合计 27.5 KB）；已移除原 `mecha_cat_eva` 替换为原创「紫电先锋」，老存档自动迁移
- [x] **敏感文案与视觉过审自查**：全量清理「骨兵 / 黑市 / 死光 / 血月 / 血铸 / 血契 / 鬼武者 / 炎魔狐 / 魔王」等高敏词，受击屏闪改用柔和霓虹品红光晕，零血腥写实元素
- [x] 设置面板内置国家标准**《健康游戏忠告》**、**CADPA 12+ 适龄提示**与**《隐私保护指引》**（[`TapPlatform.ts`](../src/platform/TapPlatform.ts)）
- [x] 支持**高特效 / 省电流畅**画质切换、**60 / 90 / 120 帧上限**切换与音/效独立静音
- [x] 移动端左手浮动虚拟摇杆 + 右手大招多指同按 + 刘海屏安全区适配
- [x] 激励视频加载失败/取消播放/未填真实 ID 时安全降级并弹出友好 Toast 提示，不卡死游戏流程
- [x] **跨设备云存档验收**：手机与 iPad 同 TapTap 账号扫码实测 `tap.getCloudSaveManager()` 互通、设置页云端摘要对账无误、Web 浏览器自动优雅降级为本地存档 + `CBB1:` 存档码
- [x] 零强制插屏广告、零开屏弹窗、零破坏平衡的付费属性
