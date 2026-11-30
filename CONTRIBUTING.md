# 参与 TapLu

先说清楚：**这个项目目前还在设计阶段**，代码还没开始写。所以现在最有价值的贡献是「挑毛病」——看契约文档，指出哪里设计得不对、哪里在你的场景里会崩。

## 目录

- [提之前先看一眼](#提之前先看一眼)
- [报 Bug](#报-bug)
- [提需求](#提需求)
- [改代码](#改代码)
- [提交信息](#提交信息)
- [本地开发](#本地开发)

## 提之前先看一眼

- 先搜 [Issues](../../issues)，重复的会被合并
- 一个 Issue 只讲一件事
- 能贴最小复现的，就别贴一整段业务代码

## 报 Bug

用 [Bug 模板](.github/ISSUE_TEMPLATE/bug_report.yml)，尽量带上：

- TapLu 版本、浏览器版本、是否在 iframe / web-view 里
- 引导 JSON（**可以只留出问题的那一步**，敏感数据请先打码）
- 控制台输出。TapLu 内部异常一律 `console.warn`，前缀是 `[taplu]`，方便你 grep
- 页面上目标元素的外层 HTML（`outerHTML`，同样请打码）

## 提需求

用 [功能模板](.github/ISSUE_TEMPLATE/feature_request.yml)，请写**你想解决的问题**，而不是「给我加个配置项」。很多需求其实是同一个问题的不同表现，知道问题才能一起找最优解。

明确不在范围内（见契约文档第 1 节）：checklist、问卷/调研、公告横幅、A/B 实验、用户行为分析看板。TapLu 是引导运行时，不是增长平台。

## 改代码

1. 先在 Issue 里说一句你要改什么，避免两个人写同一份
2. Fork → 从 `main` 拉分支，命名 `feat/xxx`、`fix/xxx`、`docs/xxx`
3. 写代码时守两条铁律：
   - **内核（`packages/core`）不许 import 任何框架**，也不许碰 `window` 之外的全局
   - **任何内部异常不得冒泡到宿主**，最坏结果是「引导不出现」
4. 补测试：纯逻辑用 Vitest，涉及真实 DOM 流程用 Playwright
5. 涉及行为变更的，同步改 `docs/01-契约-数据模型与API.md`（契约就是文档，不同步等于没做）
6. PR 描述里写清楚：改了什么、为什么、怎么验证的

PR 合并需要至少一位维护者 Approve，CI 绿灯。

## 提交信息

用简单直白的祈使句，中文英文都可以，但同一个 PR 里保持一致：

```
feat(resolver): 候选链支持 aria-label 匹配
fix(renderer): 元素在屏幕外时不自动滚动
docs: 补充 iframe 场景的限制说明
```

不强制 Conventional Commits，但请让人一眼看完知道你动了哪块。

## 本地开发

```bash
corepack enable          # 首次：启用 package.json 里声明的 pnpm 版本
pnpm install
pnpm dev                 # 构建 + 起 playground（原生 HTML 页面，验证 IIFE 形态）
pnpm lint                # ESLint
pnpm typecheck           # tsc --noEmit
pnpm test                # Vitest
pnpm build               # 产出 dist/taplu.mjs · taplu.cjs · taplu.iife.js · taplu.css · *.d.ts
pnpm verify:iife         # 三产物 + 全局 TapLu + 零依赖的自动校验
pnpm test:e2e            # Playwright（首次需 pnpm exec playwright install --with-deps msedge）
```

> **Windows 上 `corepack enable` 报 `EPERM`**（node 装在 `C:\Program Files\nodejs`，没写权限）时不要用管理员权限硬来，直接 `corepack pnpm <命令>` 即可，行为一样。
> 全局 npm 坏掉（`npm i -g` 报 `MODULE_NOT_FOUND: ./cache/policy.js`）也不影响本项目——所有脚本都用本地 `node_modules/.bin`，`npm run build` 同样能跑。

`apps/playground` 不引入任何框架，是「`<script>` 一行接入」这个承诺的验收现场——如果它跑不起来，说明对外承诺已经坏了。

## 行为准则

参与即视为同意遵守 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。
