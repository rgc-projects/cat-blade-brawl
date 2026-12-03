# 程序化 2D 骨骼动画与打击感设计文档

本项目借鉴《土豆兄弟（Brotato）》《挺进地牢（Enter the Gungeon）》《元气骑士》的 2D 动作表现架构，完全由数学公式与状态机实时驱动角色与武器动作。

## 1. 2-Bone IK 椭圆脚步循环（`src/core/ik.ts` + `src/render/RigRenderer.ts`）
- 角色双脚以相位差 $\pi$ 沿椭圆轨迹运动：
  - 水平步幅：$\Delta x = \sin(\text{walkPhase}) \cdot \text{strideX}$
  - 垂直抬腿：$\Delta y = -\max(0, \cos(\text{walkPhase})) \cdot \text{liftY}$
- 给定髋关节与目标脚掌坐标，通过余弦定理 `solveTwoBoneIK` 实时算出膝盖关节坐标，绘制清晰的大腿→膝盖→小腿→靴子。
- 当 $\sin(\text{walkPhase})$ 过零点（蹬地瞬间）自动生成步尘粒子，形成极强的“脚踏实地感”。

## 2. 物理惯性围巾链（`PhysicsChain`，5 质点 / 4 段）
- 围巾由 5 个定长约束质点（4 段，段长 8.5px，见 `GameEngine.scarf`）构成，锚点绑定于主角颈后，节点受反方向移动速度与正弦微风驱动并保持段长约束。急停、转弯、瞬步斩时产生自然的惯性甩尾（Follow-Through）。

## 3. 近战武器 3 阶段状态机与多边形 Smear 刀光
- **Anticipation（85ms）**：`easeInQuad` 向挥砍反方向拉回蓄力（长枪则向后缩回）。
- **Strike（85ms）**：`easeOutExpo` 极速甩出，逐帧记录刀角到 `angleHistory`，渲染层用内外半径连成封闭扇形多边形刀光残影 + 纯白锋利刃边。
- **Recovery（160ms）**：平滑回正至瞄准角并自动反转 `swingDir`，实现行云流水的正反手连斩。

## 4. 远程武器弹簧阻尼后坐力（Spring-Damper）
- 开火瞬间向瞄准反方向注入冲量 `recoilVel` 并点亮 `muzzleFlashTimer` 枪口星芒；每帧按胡克定律 $F = -k \cdot x - d \cdot v$ 弹性回弹，赋予弩箭、雷铳和法杖真实的重量与后坐手感。
