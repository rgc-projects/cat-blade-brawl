# AGENTS.md — 《猫刃突围》AI 协作与工程规范（V1.52）

## 1. 项目定位与架构红线
- **项目名称**：《猫刃突围》（`cat-blade-brawl`）
- **设计理念**：主角同源实时多关节悬浮骨骼（6 英雄 / 10 大首领 / 5 组生态双王 / 9 大独立精英战将）× 统一赛博矢量高清资产（武器/妖灵/模组 PNG）× 预烘焙 2K 满帧特效 × TapTap 官方跨设备云存档的 6 武器肉鸽动作割草游戏，兼顾 **TapTap 小游戏（手机 / iPad / PC）** 与 **桌面/移动 Web 浏览器**。
- **线上部署与 GitHub 操作**：
  - GitHub 主分支：`rgc-projects/cat-blade-brawl` (`main`) → Cloudflare Workers 自动部署至 `cat-blade-brawl.gcrdev.top`
  - **所有 `rgc-projects` 组织的 GitHub 操作（`git push` / `gh` 命令）默认通过 WSL 中的 `gh` 与 WSL `git` 执行**（见上一级 `E:\AI\google\AGENTS.md`）。
  - TapTap H5 包：运行 `npm run pack:h5` 生成 `releases/cat-blade-brawl-h5.zip`（**未获用户明确确认前，不执行远程上传或 `submit-review`**）

| 目录 | 职责 | 边界红线 |
| :--- | :--- | :--- |
| `src/core/` | 纯 TS 核心内核（`GameEngine`、武器/道具/敌人目录、章节与无尽曲线、英雄、元成长、IK 与物理链） | ❌ **严禁**引用 `window` / `document` / Canvas / Web Audio API |
| `src/render/` | Canvas2D 骨骼与特效渲染器（`RigRenderer.ts`）、4 大首领实时悬浮骨骼（`bossRig.ts`）、5 大独立精英战将骨骼（`eliteRig.ts`）、场地道具与主角 Buff 光环渲染器（`arenaProps.ts`）、12 妖灵高清贴图（`enemySprites.ts`）、高清武器贴图（`weaponSprites.ts`）、动静分离后景附魔（`weaponFx.ts`）、插件化视觉策略（`visualProfile.ts`）、持续激光光束 DSP 引擎（`laserBeam.ts`）与音频引擎（`SoundEngine.ts`） | 仅读取 `GameEngine` 状态渲染，不修改战斗数值；所有路线 B 特效须兼容 `classic_v1` 对照 |
| `src/dev/` | **纯开发期**实机特效图书馆（`DevVfxLab.ts`）、实时音效对比引擎（`DevAudioProfiles.ts` + `src/dev/audio/`）、数值平衡实验室（`DevBalanceLab.ts`）、无头与连续成长模拟器（`BalanceSimulator.ts`）与实验包（`packs/`） | ❌ **严禁**被业务代码静态 import；必须仅由 `src/main.ts` 的 `if (import.meta.env.DEV)` 动态加载，且每次构建须通过 `node scripts/check-prod-bundle.mjs`（0 字节剥离） |
| `src/platform/` | 存档管理（`ProgressStore.ts`）、TapTap 官方跨设备云存档（`CloudSaveService.ts`）、激励广告封装（`AdManager.ts`）、TapTap/合规适配（`TapPlatform.ts`） | 唯一允许接触 `globalThis.tap` / `globalThis.wx` / `localStorage` |
| `src/main.ts` & `src/styles.css` | UI 渲染（品牌开屏、大厅/暂停分类设置与云存档状态卡、7 日循环签到与独立皮肤解锁弹窗、多维分类图鉴、军械库、终局战报、手机/iPad/PC 全尺寸自适应布局与场地 Buff 微横幅）、输入处理（键鼠 + 虚拟摇杆）、帧率锁循环与响应式适配 | 保持轻 DOM，战斗期高频更新走脏检查缓存；严禁暴露工程术语或写死「零内购」承诺 |
| `tests/` | Vitest 单元测试（共 **106 项**：`engine.test.ts` 81 + `laserBeam.test.ts` 7 + `cloudSave.test.ts` 6 + `adManager.test.ts` 6 + `checkinAndSkins.test.ts` 3 + `tapPlatform.test.ts` 3） | 任何核心机制、数值公式、场地道具、持续激光、签到/皮肤经济、云存档全量合并与断点往返、广告位防并发、渲染 DPR 与合规文案修改均需补充断言并全部通过 |

---

## 2. 性能与跨端兼容红线（血泪经验）
1. **Canvas2D 像素预算与帧率控制**：
   - 画布渲染清晰度统一受 `HIGH_QUALITY_MAX_PIXELS = 2_100_000`（`computeBudgetDpr()`）约束，省电模式固定 `1×`，避免桌面横屏高分屏占满 Canvas2D 带宽。
   - 主循环使用相位精确的 `60 / 90 / 120 FPS` 帧率锁（默认 `120`，持久化于 `ProgressStore.targetFps`），防止 165Hz+ 显示器无上限空跑导致浏览器合成器过载。
2. **移动端 WebView 半屏自愈**：
   - `RigRenderer.render()` **每一帧**必须强制 `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`，并监听 `contextrestored` 事件重设矩阵，防止微信/移动端 WebView GPU 上下文重置后画面退化为半屏。
3. **高频特效必须离屏预烘焙或合批（V1.27 视觉与性能双铁律）**：
   - 激光束、光晕球、冲击波环、EMP 爆裂双贴图（`256×256`）、三大元素共鸣贴图（`256×256`）、5 大英雄持续奥义领域底图（`320×320 / 256×256`）、散弹火舌、伤害数字全部使用离屏预烘焙贴图/位图图集（严禁在高频渲染循环里使用 `shadowBlur`、逐帧 `createRadialGradient`、运行时 `setLineDash` 或单爆炸 30+ 次 `arc` 循环）。
   - **禁止用低分辨率（如 `64×64`）光栅贴图替代细锐武器符文环**：近景 2× 缩放会发糊发厚，近景武器光环保持轻量锐利矢量，大范围爆炸/领域/元素反应使用 `256×256` / `320×320` 预烘焙贴图。
   - **禁止“带刺毛刺”造型**：闪电链必须使用**首尾闭合分流再汇聚的液态等离子子弧**，爆炸波环禁止使用低段数锯齿折线和外插菱形刺。
   - 闪电链必须按样式合批绘制；敌人渲染须先做视口裁剪（viewport culling），且怪物元素状态特效必须压在红色攻击预警线与血条下方。
   - **V1.28 全画风统一与首领/精英骨骼铁律**：
     - 全资产（妖灵、武器、道具、祝福、天赋、技能图标）严格统一为主角同源的「饱满中明度实体填充 + 锐利 `#0f172a` 细描边」，禁止中心发黑发空或厚重高斯糊雾外晕；
     - 神阶 T4 / 超限武器附魔遵循「轮廓优先（Silhouette-First）」，星象环与羽翼严格置于武器后景，禁止前景光带遮挡武器本体；
     - 4 大关底首领（`bossRig.ts`）与 5 大独立小 Boss 精英战将（`eliteRig.ts`）均走实时多关节悬浮骨骼与 3 阶段自然动作，最终 Boss 零号机械猫神坚持「静核动环」原则（躯干与双轨道炮臂笔直对称微浮，由六翼光翼/胸核/神环承载高能动态）；
     - 首领与精英入场/击败动画必须**不阻塞**伤害、击杀结算或首帧技能触发，严禁精英死亡设置 `hitstopTimer` 冻结后续单步仿真。
4. **UI 与 CSS 避坑（桌面 + 手机竖/横屏多机型红线）**：
   - 战斗 HUD 禁止使用 `backdrop-filter: blur`；移动端 `position: fixed` 弹窗绝不能挂载在带有 `clip-path` 的祖先容器内部，必须挂载到 `.shop-shell` / `.lobby-shell` 根层。
   - 竖屏专属规则严禁写成 `@media (max-width: 720px), (orientation: portrait)`（会误伤 `667×375` 横屏手机），须使用 `@media (orientation: portrait), (max-width: 560px)`；横屏双栏与网格一律使用 `minmax(0, 1fr)` 防最小内容宽度顶出屏右；小游戏右上角胶囊避让仅限 `html.has-capsule` 生效。
   - 所有弹窗（设置 / 暂停 / 共鸣速查）与横屏商店右侧栏必须采用「头尾常驻固定 + 中间内容区内部滚动（`100dvh` 限高）」，保证 `进入下一波` / `继续突围` / `关闭` 按钮在 `375px` 高度横屏下始终可见；设置行按钮统一 `flex-shrink: 0; white-space: nowrap` 防竖排断字。
   - **大厅三模式零跳动、iPad/PC 多端适配与胶囊避让红线（V1.45 – V1.51）**：
     - 手机竖屏大厅「主线章节 / ∞ 无尽突围 / ⚡ 每日特训」三模式必须共用统一固定高度的 `.crisis-selector-bar`（`54px`）防止切图/切模式上下跳动；场地道具与祭坛（`arenaProps.ts`）严禁使用 `setLineDash` 或 `shadowBlur`，统一采用分段弧光环 + `#0f172a` 描边 + 自定义矢量微标。
     - iPad 竖屏/横屏与 TapTap PC 竖窗须严格按实时视口宽/高比切换布局，并在全屏背景层与右上角按钮区统一避让小游戏胶囊（`getMenuButtonBoundingClientRect` / `html.has-capsule`），防止设置键与系统胶囊重叠；`1440px+` 宽屏顶栏隐藏 `.topbar-best-wave` 防止设置键被挤出裁切。
     - 大厅底部出战栏（`.launch-dock`）保持**单行最多 2 个对称 CTA 按钮**，皮肤的「星尘兑换 / 广告解锁」双轨操作收拢进独立解锁预览弹窗，严禁把 3 个按钮强行堆叠进底栏；商店武器与天赋/模组卡片徽章图标统一采用居中安全留白画框，禁止图标顶边溢出。
5. **移动端音频唤醒、静态 MP3 烘焙与 Boss 转阶段无缝衔接铁律（血泪经验）**：
   - `SoundEngine.ts` 监听 `pointerdown / touchstart / touchend / click / keydown` 与 `WeixinJSBridgeReady`，确保微信与 iOS/Android 浏览器首次交互即自动恢复 `AudioContext`。
   - **严禁在 `WaveShaperNode` 使用偶数长度饱和曲线**：偶数长度曲线在静音输入 `x = 0` 时会插值出非零直流偏置，在 `OfflineAudioContext` 预排上百音符且发声前 `GainNode.gain` 默认为 `1.0` 时会叠加出 `-0.25~-0.49` 直流斜坡，压死压限器并造成每轮循环接缝爆音断层。必须保持 **奇数长度对称曲线（`257` 点且 `curve[128] === 0`）+ 发声前显式 `gain.setValueAtTime(0, 0)` + 离线母带 `20Hz` 高通 DC-Blocker**。
   - **静态 MP3 必须做数学严格周期延拓**：凡改动 `SoundEngine.ts` 编曲/音色，须运行 `node scripts/bake-bgm-mp3.mjs` 重新烘焙全部 22 首 192kbps MP3（含 2 首无尽高燃战曲；第 3 遍稳态段 + 20ms 升余弦融合 + 按 `loopFrames` 精确延拓 0.25s 缓冲窗），并用 `ffmpeg` 核验 `DC ≈ 0.000`、`wrapJump < 0.01`。
   - **视觉克制与紫金光效红线（V1.30–V1.31）**：
     - 影皇「影界绝狱」深紫旋涡上严禁用 `source-over` 盖黄/金光晕（会互补发灰发棕），须保持「纯黑事件视界 → 完整 360° 帝王金光子环 → `0.90r` 钟形 `lighter` 暖金中域 → ~30% 深暗紫外圈」的分区层次；
     - 霰弹枪弹丸保持紧凑金属弹丸比例（`36×10`），Boss 线性/激光预警采用柔边羽化警戒带 + 中心细锐引导线，禁止密集条纹墙。
   - **原子化切曲与拍点对齐转阶段**：业务层统一调用 `sound.setMusicState(theme, mode, phase)`，严禁分步触发 `setMusicTheme / setBossPhase / setMusicMode` 造成中间态误切；同主题 Boss 转阶段走下一四分音符拍点对齐 + 同小节同拍位置交叉淡化；大厅待机音色禁止高 Q 滤波器直接灌入硬饱和削波（避免低中频“bo bo”失真）；战斗中途开精英宝箱保持当前战斗曲不断流。
   - **V1.44 持续激光声道与实录音频红线**：
     - `src/main.ts` 主循环同步持续激光时必须受 `isDevLabActive` 保护，防止 Dev 实验室打开期间主循环每帧误调 `sound.syncContinuousLaser(false)` 掐断实验室激光声道；
     - 持续激光循环 MP3 播放必须用 `pad = Math.min(0.055, buf.duration * 0.08)` 跳过 LAME 编码器首尾静默帧（`loopStart = pad`, `loopEnd = buf.duration - pad`, `start(now, pad)`）；纯数学持续激光（`laserBeam.ts`）须保证载波与调制器均对齐整周期且 `channel[0] === 0`，并通过 `tests/laserBeam.test.ts` 稳幅与接缝单测；
     - 正式包 `public/audio/sfx/` 仅存放已定稿超轻量 CC0 音频（当前 `arc_zap_a/b.mp3` + `laser_beam.mp3` 合计 ~28 KB）；所有实验音库（`src/dev/audio/cc0/` 与 `src/dev/audio/stylized/`）均属 DEV ONLY，必须由 `scripts/check-prod-bundle.mjs` 校验 0 字节泄漏。
     - **手机微型扬声器合成红线（V1.51 血泪经验）**：严禁对主战技能/斩击使用低频扫频 `sawtooth`（如 `180→36Hz` 低通锯齿波）叠加下扫带通噪声——在桌面耳机听着浑厚，但在手机外放上极易共振成刺耳“放屁声”；英雄斩击类大招应沿用经过真机验证的厚重经典斩击骨架（如 `star_cat` 挥斩结构）叠加克制双斩回响，且调音修改须严控影响范围、严禁顺手改坏未经用户点名的其他角色/Boss 音效。

---

## 3. 玩法与数值平衡红线（V1.29 – V1.32）
1. **伤害公式保持干净「两桶模型」与后期防断层 / 防溢出**：
   - 统一为 `(武器基伤 + 星核铸体软上限生命转化) × 阶数 × 线性超限(1 + 0.15×lv) × 熟练度 × 全局增伤桶 × 暴击倍率`，禁止叠加无衰减的 Boss 百分比扣血。
   - **「星核铸体」软上限（V1.32）**：`600 HP` 以上按 `0.40×` 折算，单武器额外基伤封顶 **`1.5× 原武器基伤`**（最终基伤至多 `2.5×`），收窄有/无星核 Boss 战耗时断层。
   - **后期溢出转化与常态移速收敛（V1.31 – V1.32）**：暴击率溢出 `100%` 部分按 `65%` 转化为暴击伤害（最高 `3.0×`）；护甲溢出 `54`（75% 减伤上限）每点提供 `+0.35%` 对精英/首领增伤（封顶 `+25%`）；常态移速 `≤450 px/s` 满额、`>450` 保留 `25%` 收益并封顶 **`550 px/s`**（短时技能加速 `1.35×` 单独乘算保留）。
2. **超神阶（超限锻造）限定无尽专属 & 换装解耦**：
   - 满 4 阶超限锻造（V1.31 调优为 **`+15%` 武器基伤/级**，攻速上限 `+25%`，暴击上限 `+20%`）**严格限定无尽模式专属**，且仅 `offer.isOverclock` 超限核心卡触发超限；常规 T1~T4 武器卡只负责装备空槽或 T1→T4 合成，禁止吞掉玩家购入的第二把独立 T4 武器。
   - 动态星穹军械库槽位编排器（借鉴《土豆兄弟》前期保武器 → 中后期倾斜词条）：W1~W2 保底 2 武器 + 65% 余槽武器、W3~W5 保底 1 武器 + 48%、W6+ 保底 1 武器 + 35%；满 6 神装后普通保底「1 换装 + 2 模组（余槽 20% 换装/80% 模组）」，无尽保底「1 公平超限 + 2 模组（余槽 55% 换装/45% 模组）」；未锁定卡按 Fisher-Yates 随机洗牌、锁定卡保原位、同轮模组互不重复；无尽商店通胀采用平滑线性递增。
3. **护甲减伤、无尽平滑曲线、狂契加算与护盾塔红线（V1.29 / V1.32）**：
   - 护甲统一采用纯粹百分比减伤 `min(75%, armor / (armor + 18))`（禁止回退为纯减法 `raw - armor`）。
   - 无尽 W31+ 采用锚定 W30 按角色分轨的平滑幂函数曲线（普通 `r^1.85` / 精英 `r^1.94` / Boss `r^1.85` 且 W31~50 平滑过渡至原曲线 `85%` / 伤害 `r^1.50`），W1~30 规则不变；「无尽狂契」承伤改为每层 **`+10%` 加算**（三层合计 `+30%`）；零号机械猫神护盾塔存续减伤调优为 **`40%`**（塔血 `0.025/0.02×BossHP`）。
   - **防后期挂机与无伤站桩**：常规重复祝福第 3 层起平滑递减（保底 `28%`），祝福三选一卡面通过 `getNextBlessingPreview()` 动态显示本次实得收益与递减徽标；暴击吸血受 ICD 与每波硬上限约束；「相位护盾」改为每波恢复 `+1` 层（破盾无敌 `0.45s`）；W31+ 过波自动回血降至 `22%` 且防站桩定点红圈缩短至 `2.8s`。
   - **DoT 击杀结算红线（V1.32）**：`updateEnemies` 灼烧 DoT 扣血归零后必须当帧立即先摘除再触发 `handleEnemyKilled()`，并在 `step()` 与 `completeWave()` 清场前统一调用 `flushDeadEnemies()`，杜绝同帧过波清场跳过 Boss/精英击杀计数、掉落、演出与遥测。
4. **经济防印钞 & 精英/副官安全红线**：
   - `splitter` 分裂子体必须标记 `isSummonedMinion = true`（不掉金币）；狂潮波靠高密度怪海发财，单怪金币面值必须打折（`0.52× / 0.55×`）。
   - 多精英波（2/3 只）必须词缀互斥且全场至多 1 只 `storm_caller`，每波星辰宝箱掉落上限 2 个（第 3 只精英赏金回血须记入治疗遥测账本）；Boss 阶段副官禁用旋转激光词缀（仅限 `vanguard / berserk`），且 Boss 转场采用真实锁血门控（零假伤、零无敌白打）。
   - 无尽圣遗物均带 `maxStacks` 硬上限（叠满自动移出抽池）；精英宝箱在拿满 9 个常规祝福后继续回归常规池，仅在无尽模式下保留 15% 稀有概率混入 1 张未满上限的无尽圣遗物。
5. **数值实验室校准、跨帧率固定步长与连续成长验收红线（V1.31 – V1.32）**：
   - `DevBalanceLab` 须拆清平均 DPS / 近 5 秒 DPS / Boss 单体 DPS；EHP 计入 `damageTakenMult` 与真实章节伤害公式；支持确定性种子（`engine.setRng`）、共享 **`FixedStepAccumulator`（固定 `1/60s` 步长，仅启动/重开时 `reset()`，60/90/120Hz 与慢速播放 0.00% 漂移且绝不卡死在 `t=0`）**、全字段严格校验（`validateSimBuild / sanitizeSimBuild / parseSimBuildJson`）、敌方档案与一键导出 JSON / 复制 Markdown；内置 `runContinuousProgressionSim` 与 `runMultiSeedContinuousSim`（支持 `maxPactStacks: 0/1/3` 分组、托管 AI 优先拆塔及复用正式受击链 `applyControlledPlayerHitForSim` 的失误恢复探针）。
6. **英雄大招、暂停暂存双出口与浏览器 QA 红线**：
   - 脱手部署型法阵（如影皇 `shadow_singularity`）设 `blocksCooldown: false` 释放即进 CD，上限 4 座 FIFO 引爆终结斩，且严禁技能自身暴击/击杀自刷冷却（`source !== 'skill'` / `!e.killedBySkill`）。
   - 持续大招生效期大招按钮仅展示外圈金色进度环，隐藏中间数字倒计时，避免与冷却 CD 混淆。
   - **暂停暂存与防覆盖拦截（V1.32）**：暂停页、军械库、祝福页均提供一键「暂存回大厅」（战斗中途复用开战前断点防 SL），与红框「放弃本局」（展示精确可结算星尘 + 青/红严格分色 + `Esc` 回暂停主页）明确分离；大厅有未完成断点时点击开新局强制弹出「检测到未完成进度」对比拦截窗，确认覆盖前自动结清旧局星尘与熟练度，免费试玩仅确认后才扣次数。
   - 全游戏 UI 禁止写死「零内购」承诺与暴露工程术语（如 `120FPS 引擎`、`192kbps`、`FINAL TELEMETRY`）；大厅设置保持 4 分类、局内暂停设置保持 3 分类、图鉴保持多维胶囊筛选；凡改数值公式须同步核查道具/商店/祝福卡/Toast 描述。
   - 自动化验证时**绝不点击** `#btn-reset-save`（避免清空本地测试存档），并在结束时恢复桌面 `1280×800` 大厅状态。

---

## 4. 存档持久化、版本更新兼容与提审合规红线
1. **严禁擅自更改存储 Key（防止更新丢档）**：
   - 局外永久存档主槽与 A/B 备份槽始终沿用 `cat_blade_brawl_progress_v1` / `cat_blade_brawl_progress_v1_bak`；升级数据结构只递增快照内部 `version` 并在 `ProgressStore.parseSnapshotRaw()` 做防御性默认值合并，**绝不直接改 Key 抛弃老玩家存档**。
2. **重命名或下架内容必须编写静默迁移映射**：
   - 凡涉及英雄、皮肤、武器、章节或天赋 ID 变更，必须在 `ProgressStore.parseSnapshotRaw()` 与 `GameEngine.restoreRunCheckpoint()` 中写入旧 ID → 新 ID 的静默迁移逻辑（如 `mecha_cat_eva → mecha_cat_neon`），并补充对应单测。
3. **局内断点续战与局外永久档严格分离**：
   - 局内断点存放在独立键 `cat_blade_brawl_run_v1`，**严禁在战斗高频帧里同步写盘**，只在离散安全节点（进军械库/买卖刷新锁定/祝福选择/新波开始/复活/续战无尽）落盘，并固化当前货架防 SL；胜利/战败/放弃立即清档。
   - 若未来大版本大幅重构战斗结构导致旧半局不兼容，仅升级 `RunCheckpoint.version` 温和跳过旧断点档，绝不影响局外永久档。
4. **TapTap 官方跨设备云存档与合并红线（V1.52 血泪经验）**：
   - **桥接与响应形态兼容（`CloudSaveService.ts`）**：
     - 存档名严格使用纯 ASCII（`cat_blade_main_v1`），单档严控远低于 10 MB，严格遵循官方 **每分钟至多上传 1 次** 限流（65s 自动上传冷却 + 10s 手动防连点 + 单飞互斥锁 + `400001` 自动重排）。
     - **严禁假设 `invokeTapAsync` 返回的 Promise 一定带结果**：部分 TapTap 小游戏原生桥接会先返回一个 `Promise.resolve(undefined)`，再异步触发 `opts.success(res)`；桥接封装必须忽略 `undefined` 的 Promise 返回值，等待真实回调或带数据的 Promise，否则会误读 `0` 条存档导致假同步。
     - 列表解析须递归兼容 `res.saves / archives / list / archiveList / archive_list / items / records / data` 与驼峰/下划线字段（`archiveUUID / archive_uuid`、`archiveFileId / file_id`）；上传同时携带嵌套 `archiveMetaData` 与平铺字段；下载同时兼容内联 `data` 与沙盒文件 `readFile / readFileSync` 双路径。
     - **严禁在云端列表为 0 条时谎报「本地与云端已一致」**：UI 与诊断信息必须诚实区分「云端 0 条」与「已拉取并核对一致」，并在设置页展示包含 `英雄/皮肤/天赋/成就/图鉴/星尘/断点` 的真实摘要。
   - **全量字段备份与零丢档合并铁律（`ProgressStore.ts`）**：
     - 云端载荷（`format: 'cat_blade_cloud_v1'` + FNV-1a 校验）必须覆盖 **全部 78 项 `ProgressSnapshot` 字段 + 独立存储的局内断点 `runCheckpoint`**；任何新增永久进度字段必须同步补齐 `parseSnapshotRaw()`、`mergeProgressSnapshots()`、`canonicalProgressSignature()` 与 `tests/cloudSave.test.ts` 往返单测。
     - **老存档防覆盖铁律**：当本地或云端任一方为升级前的无时间戳老档（`savedAtMs === 0`）时，禁止单纯按 `savedAtMs > 0` 判定新机权威，必须改为对比「星尘余额 + 天赋累计投入总星尘」的总财富裁决，防止新设备点一次签到冲掉老号的天赋与星尘。
     - **手动导入 `CBB1:` 存档码与保存局中断点**：均须调用 `this.save(false)` 推进 `savedAtMs` 并触发云存档排队上传。
5. **跨设备存档码兜底与 TapTap 提审合规**：
   - 保持设置面板「导出 / 导入存档码（`CBB1:<fnv1a>:<base64>`）」向后兼容，任何修改存档结构的改动均需确保 `exportSaveCode → importSaveCode` 单测通过。
   - 严禁引入未授权第三方 IP 元素与过审高敏词（骷髅/血腥/黑市/死光/魔王等）；调试激励视频严禁使用正式 `adUnitId` 自刷点击。
   - **TapTap CLI 提审铁律**：所有写操作优先带 CAS `expected` 并在写入后回读确认；每次发体验包必须把 `test-qr-code` 生成的 PNG 以可见图片形式展示给用户扫码；**未获用户明确确认前，严禁调用 `submit-review --yes`**；正式提审后必须回读 `list-versions --page-all` 核验 `status: reviewing`。

---

## 5. 常用命令（已接入 `@rgc/game-kit` 多平台底座）
```bash
npm install
npm run doctor        # 校验 rgc.config.ts 中 taptap / web / android / taptapHybrid 渠道与云配置
npm run typecheck     # TypeScript 严格模式校验
npm test              # Vitest 单元测试（106+ 项）
npm run dev           # 启动本地预览 (http://localhost:5175)
npm run build         # TapTap 生产构建 + 0-Dev / 0-跨端泄露门禁
npm run build:web     # Cloudflare Web 生产构建 + 门禁
npm run pack:h5       # 打包 TapTap H5 ZIP (releases/cat-blade-brawl-h5.zip)
npm run check         # 全量门禁：typecheck + vitest + taptap build + web build
```
