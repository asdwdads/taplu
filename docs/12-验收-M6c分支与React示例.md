# M6c 验收：步骤级分支与 React 18 示例

## 1. 这一轮要证明的事

1. 一条流程内部可以按宿主提供的上下文走不同路径，不必为每种状态复制一条流程。
2. 条件表达式不执行宿主脚本：解析失败按不命中处理，引导不中断。
3. 分支能把流程交给另一条流程（跨页或同页），与既有续播规则同一套语义，不产生第二套状态。
4. 互跳的分支不会让页面卡死，运行时存在确定上限。
5. React 项目不装适配层也能用：订阅 `change` 事件即可驱动界面，实例置于组件之外，跨页续播不受影响。

## 2. 改动

| 文件 | 改动 |
|---|---|
| `packages/core/src/types.ts` | 新增 `GuideBranch`；`GuideStep` 增加 `next?: GuideBranch[]`；`GuideInstanceOptions` 增加 `context` |
| `packages/core/src/branch.ts` | 新增：`evaluateCondition()` / `matchBranch()`，手写 tokenizer 与递归下降，受限表达式子集 |
| `packages/core/src/controller.ts` | `next()` 先求分支：命中 `stepId` 跳步、命中 `flowKey` 结束并交接到下一条流程；`setContext()` / `getContext()`；一次运行 500 次步骤切换上限 |
| `packages/core/src/index.ts` | 导出 `evaluateCondition` / `matchBranch` 与 `BranchContext` 类型 |
| `packages/core/src/branch.test.ts` | 新增 12 个用例：字符串、数字、布尔、逻辑与括号、嵌套路径、`undefined`、宽松比较、五类写错表达式、分支顺序与兜底 |
| `packages/core/src/controller.branch.test.ts` | 新增 7 个用例：条件命中跳步、未命中顺序前进、`setContext` 生效、分支交接另一条流程、无去向即结束、目标步骤不存在、互跳触发上限 |
| `apps/demo-react/{index.html,app.js,react-demo.css}` | 新增 React 18 示例：`useEffect` 订阅事件约 15 行，演示教师与管理员两条分支汇合到最后一步 |
| `apps/demo/index.html` | footer 增加 React 18 示例入口 |
| `docs/01-契约-数据模型与API.md` | 3.3 增加 `next`；新增 3.5.1 分支规则；5.1 增加 `context`；5.2 增加两个方法；第 12 节增加 5 条决策 |
| `README.md` | 状态段、示例入口、新增「按条件走不同分支」小节、能力表一行、路线图 M6c 勾选 |

## 3. 怎么验

```bash
node node_modules/vitest/vitest.mjs run --passWithNoTests   # 128 个用例
node node_modules/eslint/bin/eslint.js .                    # 0 error 0 warning
node scripts/dev-server.mjs                                 # http://127.0.0.1:4173/apps/demo-react/
```

React 示例加载的是 UMD 产物与未打包的 IIFE，不需要构建工具：`react.production.min.js` → `react-dom.production.min.js` → `taplu.iife.js` → `app.js`。

## 4. 验收结果

| 项 | 结果 |
|---|---|
| 条件表达式（字符串 / 数字 / 布尔 / 逻辑 / 括号 / 嵌套路径） | 全部通过 |
| 表达式写错（未闭合字符串、缺右值、括号未闭合、多余内容、空串） | 返回 `false`，不抛异常 |
| 分支顺序与兜底 | 第一个命中的分支生效；无 `when` 的项作为兜底 |
| 条件命中跳步 | `plan === 'pro'` 时从第 1 步跳到第 3 步（`advanced`） |
| 条件未命中 | 按顺序进入第 2 步（`basic`） |
| `setContext()` | 切换上下文后，回退再前进走到另一条分支 |
| 分支交给另一条流程 | 本流程进度记 `done`，本页接着播放 `branch-flow-b` |
| 两种去向都不写 | 当前流程立即结束（`active === false`） |
| 互跳分支 | 第 500 次切换后按 `error` 结束，`onError` 被调用 |
| 浏览器：教师分支 | 第 3 步标题「教师分支」→ 第 4 步「最后一步：发布」→ 点按钮结束，气泡归零 |
| 浏览器：管理员分支 | 第 3 步标题「管理员分支」→ 同上收尾；面板上下文显示 `role = admin` |
| `pageerror` / `console error` | 无 |
| 单元测试 | 128 / 128 |
| lint / tsc / verify-iife | 0 error 0 warning；三包 tsc 通过；14 项产物校验通过 |

产物体积：`taplu.iife.js` 78.9 KB（gzip 27.73 KB，含分支求值器）、`builder.iife.js` 19.0 KB（gzip 7.67 KB）、`vue.mjs` 2.2 KB。

截图：`docs/assets/m6c-react-branch-1201.png`（管理员分支第 4 步）、`docs/assets/m6c-react-panel-1201.png`（面板与事件日志）、`docs/assets/m6c-react-before-1201.png`（未播放时的初始页）。

## 5. 三个值得记的点

1. **条件求值器必须是纯函数且可穷举**。手写 tokenizer 与递归下降约 150 行，换来的是「任何输入都不抛异常」：一条写错的条件在最坏情况下只是不命中，不会让整条引导消失。
2. **分支与跨页交接共用一套语义**。命中 `flowKey` 时没有另写交接逻辑，而是把分支转成 `next: [GuideLink]` 交给已有的 `handoff()`，因此「本页继续 / 写便签 / 30 分钟窗口 / 消费一次」这些规则自动一致。
3. **上限要写在运行时**。互跳分支是穷举表达式的必然风险；`MAX_VISITS = 500` 让最坏情况变成一次 `error` 事件，而不是页面卡死。

## 6. 已知限制

- 条件只覆盖比较与逻辑运算，没有 `includes`、正则、算术等；确有需要时在宿主侧先算好布尔值放进上下文。
- 分支目前只能往前或跳到任意步骤 id，没有「回到上一步」的语义联动；`prev()` 仍按顺序回退，不按分支回溯。
- React 侧不提供官方适配层；示例中的自定义 hook 约 15 行，属于有意为之的最小形态。
- 配置台尚未提供分支编辑界面（面板只编辑一条跨页去向），分支需手写 JSON 或先导出再改。

## 7. 下一步

| 方向 | 内容 |
|---|---|
| M6d | 配置台的分支编辑：在步骤上添加条件行、下拉选择目标步骤 |
| M7c | `localStore` 支持按用户区分（多账号同设备） |
| 文档 | 把分支示例补进 `apps/demo/docs.html` 的「JSON 结构」一节 |
