《猫刃突围》完整数值体系设计 V1

阅读入口：design.html（18部分）
完整候选参数：proposal.json
现有34种效果的59项字段归类：effect-registry.json
12武器定位：weapon-profiles.json
协议草案：contracts.ts
体验目标与分阶段验收：acceptance.json

本目录为项目内的文档归档（docs/numeric-system-v1），尚未实施到正式玩法。
本次归档只新增文档/参考文件并添加阅读入口，未改写正式战斗、真实存档、素材或并行工作流。
来源冻结时间/提交/哈希：source-manifest.json；冻结文件在snapshot/。
编写期间并行工作流修改了敌人攻击动画节拍与文档，见concurrent-changes.json。

重要：这是完整设计提案，不是已经通过整局平衡验收的实现。
15项参考数学用例通过；协议严格类型校验通过；交互算例的数值更新检查通过。
未进行本稿全套参数在最新版游戏内的整局模拟，也未进行真人体验验收。
之前版本的100层实验只能说明当时敌方曲线候选的可达性，不能证明本稿全套规则已经平衡。

复算（先在项目根目录 npm install；从项目根目录执行）：
  node docs/numeric-system-v1/check-reference.cjs
  node docs/numeric-system-v1/build-registry.cjs
  node docs/numeric-system-v1/build-design.cjs
  node docs/numeric-system-v1/verify-package.cjs

以上命令只更新本目录中的参考结果/文档，使用本目录 snapshot 的冻结代码，
不会以此替换 src 的正式实现。snapshot/AGENTS.md 是历史证据，勿作为现行项目规范使用。

reference.cjs 是提案的算术参考。正式落地后应由生产结算模块替代，避免维护两套公式。
damage-heal-budget.html 是会话内的参考示例，不是正式游戏界面或全功能实验室。
