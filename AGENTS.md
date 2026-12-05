# AGENTS.md — 《猫刃突围》AI 协作与工程规范（V1.28）

## 1. 项目定位与架构红线
- **项目名称**：《猫刃突围》（`cat-blade-brawl`）
- **设计理念**：主角同源实时多关节悬浮骨骼（6 英雄 / 4 大关底首领 / 5 大独立精英战将）× 统一赛博矢量高清资产（武器/妖灵/模组 PNG）× 预烘焙 2K 满帧特效的 6 武器肉鸽动作割草游戏，兼顾 **TapTap H5 小游戏** 与 **桌面/移动 Web 浏览器**。
- **线上部署与 GitHub 操作**：
  - GitHub 主分支：`rgc-projects/cat-blade-brawl` (`main`) → Cloudflare Workers 自动部署至 `cat-blade-brawl.gcrdev.top`
  - **所有 `rgc-projects` 组织的 GitHub 操作（`git push` / `gh` 命令）默认通过 WSL 中的 `gh` 与 WSL `git` 执行**（见上一级 `E:\AI\google\AGENTS.md`）。
  - TapTap H5 包：运行 `npm run pack:h5` 生成 `releases/cat-blade-brawl-h5.zip`（**未获用户明确确认前，不执行远程上传或 `submit-review`**）

| 目录 | 职责 | 边界红线 |
| :--- | :--- | :--- |
| `src/core/` | 纯 TS 核心内核（`GameEngine`、武器/道具/敌人目录、章节与无尽曲线、英雄、元成长、IK 与物理链） | ❌ **严禁**引用 `window` / `document` / Canvas / Web Audio API |
| `src/render/` | Canvas2D 骨骼与特效渲染器（`RigRenderer.ts`）、4 大首领实时悬浮骨骼（`bossRig.ts`）、5 大独立精英战将骨骼（`eliteRig.ts`）、12 妖灵高清贴图（`enemySprites.ts`）、高清武器贴图（`weaponSprites.ts`）、动静分离后景附魔（`weaponFx.ts`）、插件化视觉策略（`visualProfile.ts`）与音频引擎（`SoundEngine.ts`） | 仅读取 `GameEngine` 状态渲染，不修改战斗数值；所有路线 B 特效须兼容 `classic_v1` 对照 |
| `src/dev/` | **纯开发期**实机特效图书馆（`DevVfxLab.ts`）与实验包（`packs/`） | ❌ **严禁**被业务代码静态 import；必须仅由 `src/main.ts` 的 `if (import.meta.env.DEV)` 动态加载，且每次构建须通过 `node scripts/check-prod-bundle.mjs`（0 字节剥离） |
| `src/platform/` | 存档管理（`ProgressStore.ts`）、激励广告封装（`AdManager.ts`）、TapTap/合规适配（`TapPlatform.ts`） | 唯一允许接触 `globalThis.tap` / `globalThis.wx` / `localStorage` |
| `src/main.ts` & `src/styles.css` | UI 渲染、输入处理（键鼠 + 虚拟摇杆）、帧率锁循环、弹窗与响应式适配 | 保持轻 DOM，战斗期高频更新必须走脏检查缓存 |
| `tests/` | Vitest 单元测试（`tests/engine.test.ts`，59 项） | 任何核心机制、数值公式、渲染 DPR 逻辑、音频烘焙与合规文案修改均需补充断言并全部通过 |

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
4. **UI 与 CSS 避坑**：
   - 战斗 HUD 禁止使用 `backdrop-filter: blur`。
   - 移动端 `position: fixed` 弹窗（如武器详情浮层）**绝不能**挂载在带有 `clip-path` 的祖先容器（如 `.rack-box`）内部，必须挂载到 `.shop-shell` / `.lobby-shell` 根层，否则会被裁切。
5. **移动端音频唤醒、静态 MP3 烘焙与 Boss 转阶段无缝衔接铁律（血泪经验）**：
   - `SoundEngine.ts` 监听 `pointerdown / touchstart / touchend / click / keydown` 与 `WeixinJSBridgeReady`，确保微信与 iOS/Android 浏览器首次交互即自动恢复 `AudioContext`。
   - **严禁在 `WaveShaperNode` 使用偶数长度饱和曲线**：偶数长度曲线在静音输入 `x = 0` 时会插值出非零直流偏置，在 `OfflineAudioContext` 预排上百音符且发声前 `GainNode.gain` 默认为 `1.0` 时会叠加出 `-0.25~-0.49` 直流斜坡，压死压限器并造成每轮循环接缝爆音断层。必须保持 **奇数长度对称曲线（`257` 点且 `curve[128] === 0`）+ 发声前显式 `gain.setValueAtTime(0, 0)` + 离线母带 `20Hz` 高通 DC-Blocker**。
   - **静态 MP3 必须做数学严格周期延拓**：凡改动 `SoundEngine.ts` 编曲/音色，须运行 `node scripts/bake-bgm-mp3.mjs` 重新烘焙全部 20 首 192kbps MP3（第 3 遍稳态段 + 20ms 升余弦融合 + 按 `loopFrames` 精确延拓 0.25s 缓冲窗），并用 `ffmpeg` 核验 `DC ≈ 0.000`、`wrapJump < 0.01`。
   - **原子化切曲与拍点对齐转阶段**：业务层统一调用 `sound.setMusicState(theme, mode, phase)`，严禁分步触发 `setMusicTheme / setBossPhase / setMusicMode` 造成中间态误切；同主题 Boss 转阶段走下一四分音符拍点对齐 + 同小节同拍位置交叉淡化；大厅待机音色禁止高 Q 滤波器直接灌入硬饱和削波（避免低中频“bo bo”失真）；战斗中途开精英宝箱保持当前战斗曲不断流。

---

## 3. 玩法与数值平衡红线
1. **伤害公式保持干净「两桶模型」**：
   - 统一为 `(武器基伤 + 星核铸体生命转化) × 阶数/线性超限 × 全局增伤桶 × 2.0×暴击`，禁止再随意堆叠多个互相连乘的独立乘区，禁止无衰减的 Boss 百分比扣血。
2. **超神阶（超限锻造）限定无尽专属 & 换装解耦**：
   - 满 4 阶超限锻造（`+8%` 武器基伤/级，攻速上限 `+25%`，暴击上限 `+20%`）**严格限定无尽模式专属**，且仅 `offer.isOverclock` 超限核心卡触发超限；常规 T1~T4 武器卡只负责装备空槽或 T1→T4 合成，禁止吞掉玩家购入的第二把独立 T4 武器。
   - 动态星穹军械库槽位编排器（借鉴《土豆兄弟》前期保武器 → 中后期倾斜词条）：W1~W2 保底 2 武器 + 65% 余槽武器、W3~W5 保底 1 武器 + 48%、W6+ 保底 1 武器 + 35%；满 6 神装后普通保底「1 换装 + 2 模组（余槽 20% 换装/80% 模组）」，无尽保底「1 公平超限 + 2 模组（余槽 55% 换装/45% 模组）」；未锁定卡按 Fisher-Yates 随机洗牌、锁定卡保原位、同轮模组互不重复。
3. **护甲减伤与无尽伤害防双重叠乘**：
   - 护甲统一采用百分比减伤 `min(75%, armor / (armor + 18))`（禁止回退为后期失效的纯减法 `raw - armor`）。
   - 无尽敌方基础伤害斜率在 W10 封顶 `1.54×`，后续成长由 `getEndlessScaling().dmgMult` 单轨驱动，禁止与线性波次系数二次连乘。
4. **经济防印钞 & 精英/副官安全红线**：
   - `splitter` 分裂子体必须标记 `isSummonedMinion = true`（不掉金币）；狂潮波靠高密度怪海发财，单怪金币面值必须打折（`0.52× / 0.55×`）。
   - 多精英波（2/3 只）必须词缀互斥且全场至多 1 只 `storm_caller`，每波星辰宝箱掉落上限 2 个；Boss 阶段副官禁用旋转激光词缀（仅限 `vanguard / berserk`），击破给予明确回血/减 CD/破防正反馈。
   - 无尽圣遗物均带 `maxStacks` 硬上限（叠满自动移出抽池）；精英宝箱在拿满 9 个常规祝福后继续回归常规池，仅在无尽模式下保留 15% 稀有概率混入 1 张未满上限的无尽圣遗物。
5. **英雄大招与 UI 红线**：
   - 脱手部署型法阵（如影皇 `shadow_singularity`）设 `blocksCooldown: false` 释放即进 CD，上限 4 座 FIFO 引爆终结斩，且严禁技能自身暴击/击杀自刷冷却（`source !== 'skill'` / `!e.killedBySkill`）。
   - 持续大招生效期大招按钮仅展示外圈金色进度环，隐藏中间数字倒计时，避免与冷却 CD 混淆。
6. **浏览器 QA 规范**：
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
4. **跨设备迁移与 TapTap 提审合规**：
   - 保持设置面板「导出 / 导入存档码（`CBB1:<fnv1a>:<base64>`）」向后兼容，任何修改存档结构的改动均需确保 `exportSaveCode → importSaveCode` 单测通过。
   - 严禁引入未授权第三方 IP 元素与过审高敏词（骷髅/血腥/黑市/死光/魔王等）；调试激励视频严禁使用正式 `adUnitId` 自刷点击。

---

## 5. 常用命令
```bash
npm install
npm run typecheck   # TypeScript 严格模式校验
npm test            # Vitest 单元测试
npm run dev         # 启动本地预览 (http://localhost:5175)
npm run build       # 生产构建校验
npm run pack:h5     # 打包 TapTap H5 ZIP (releases/cat-blade-brawl-h5.zip)
```
