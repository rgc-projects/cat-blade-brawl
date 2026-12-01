# AGENTS.md — 《猫刃突围》AI 协作与程序化骨骼工程规范

## 1. 项目定位
- **项目名称**：《猫刃突围》（`cat-blade-brawl`）
- **设计理念**：借鉴《土豆兄弟 Brotato》《挺进地牢》《元气骑士》的程序化骨骼与武器表现架构，**完全零外部生图依赖**，用纯代码打造极度灵动的 2-Bone IK 脚步循环、4 节物理惯性围巾、环身 6 把可视化手持武器（3 阶段挥砍刀光 Smear & 弹簧阻尼射击后坐力）以及全骨骼敌人动作。
- **目标平台**：TapTap 小游戏（纯 IAA 激励视频免版号起步；`src/core/` 与 `src/platform/` 零 DOM 依赖，可直接迁入 Cocos Creator 3.8+）。

## 2. 目录与依赖边界
| 目录 | 职责 | 边界红线 |
| :--- | :--- | :--- |
| `src/core/` | 纯 TS 核心内核（IK 求解器、物理围巾链、武器 3 阶段状态机、敌人 AI、商店与合成） | ❌ 严禁引用 `window` / `document` / Canvas / 音频 API |
| `src/render/` | 纯代码 2D 骨骼渲染器（`RigRenderer.ts`）与 Web Audio 合成器（`SoundEngine.ts`） | 仅读取 `GameEngine` 状态渲染，不修改战斗数值 |
| `src/platform/` | TapTap 激励视频广告适配层（`AdManager.ts`） | 唯一允许接触 `globalThis.tap` / `globalThis.wx` |
| `tests/` | Vitest 单元测试 | 任何核心逻辑或 IK 算法修改必须补充测试并全部通过 |

## 3. 动画与手感红线
- **禁止静态纸片化**：新增任何角色或敌人，必须拥有独立部位动作（2-Bone IK 脚步、双节折翼、四足步态或武器挥砍/蓄力状态机）。
- **近战挥砍必须三阶段**：`anticipation`（蓄力后拉）→ `strike`（爆发挥砍 + `angleHistory` 多边形 Smear 刀光）→ `recovery`（弹性回正与正反手交替）。
- **远程开火必须有物理反馈**：必须施加弹簧阻尼后坐力冲量（`recoilVel`）与枪口/杖尖星芒闪光（`muzzleFlashTimer`）。

## 4. 常用命令
```bash
npm install
npm run typecheck   # TypeScript 严格模式校验
npm test            # Vitest 单元测试
npm run dev         # 启动本地预览 (http://localhost:5175)
npm run build       # 生产构建校验
```
