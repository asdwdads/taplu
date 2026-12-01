# 参与 TapLu

TapLu 目前已实现内核、拾取器、配置台、跨页续播与适配层（见 [README](README.md) 的路线图），仍在 0.1.0 之前。当前价值最高的贡献有三类：指出契约中的设计缺陷、在真实项目中试用并回报失效场景、补齐测试与文档。

## 目录

- [提交之前](#提交之前)
- [报告缺陷](#报告缺陷)
- [功能请求](#功能请求)
- [修改代码](#修改代码)
- [提交信息](#提交信息)
- [本地开发](#本地开发)

## 提交之前

- 先检索 [Issues](../../issues)，重复问题会被合并
- 一个 Issue 只描述一个问题
- 能提供最小复现时，不附整段业务代码

## 报告缺陷

使用 [Bug 模板](.github/ISSUE_TEMPLATE/bug_report.yml)，请包含以下信息：

- TapLu 版本、浏览器版本、是否运行在 iframe 或 web-view 中
- 引导 JSON（**只需保留出问题的那一步**，敏感数据请先脱敏）
- 控制台输出。TapLu 内部异常统一通过 `console.warn` 输出，前缀为 `[taplu]`，可直接检索
- 目标元素的外层 HTML（`outerHTML`，同样请脱敏）

## 功能请求

使用 [功能模板](.github/ISSUE_TEMPLATE/feature_request.yml)。请描述**需要解决的问题**，而不是直接指定配置项。同一问题常有多种表现，明确问题后才能比较方案。

以下内容明确不在范围内（见契约文档第 1 节）：checklist、问卷与调研、公告横幅、A/B 实验、用户行为分析看板。TapLu 是引导运行时，不是增长平台。

## 修改代码

1. 先在 Issue 中说明改动范围，避免重复劳动
2. Fork 后从 `main` 拉分支，命名 `feat/xxx`、`fix/xxx`、`docs/xxx`
3. 编码时遵守两条约束：
   - **内核（`packages/core`）不得 import 任何框架**，除 `window` 外不得依赖其他全局对象
   - **内部异常不得冒泡到宿主**，最坏结果为「引导不显示」
4. 补充测试：纯逻辑使用 Vitest，涉及真实 DOM 流程使用 Playwright
5. 涉及行为变更时，同步修改 `docs/01-契约-数据模型与API.md`（契约即文档，不同步视为未完成）
6. 新增中文文案前核对 [docs/00-术语表.md](docs/00-术语表.md)，表中没有的概念先登记
7. PR 说明中写明：改了什么、为什么改、如何验证

PR 合并需要至少一位维护者 Approve，且 CI 通过。

## 提交信息

使用简明的祈使句，中英文均可，同一 PR 内保持一致：

```
feat(resolver): 候选链支持 aria-label 匹配
fix(renderer): 元素在屏幕外时不自动滚动
docs: 补充 iframe 场景的限制说明
```

不强制 Conventional Commits，但应能直接看出改动范围。

## 本地开发

```bash
corepack enable          # 首次：启用 package.json 里声明的 pnpm 版本
pnpm install
pnpm dev                 # 构建 + 起 playground（原生 HTML 页面，验证 IIFE 形态）
pnpm lint                # ESLint
pnpm typecheck           # tsc --noEmit（core / builder / vue 三个包）
pnpm test                # Vitest
pnpm build               # 产出 dist/taplu.mjs · taplu.cjs · taplu.iife.js · taplu.css · *.d.ts
pnpm verify:iife         # 三产物 + 全局 TapLu + 零依赖的自动校验
pnpm test:e2e            # Playwright（首次需 pnpm exec playwright install --with-deps msedge）
pnpm serve:api           # 参考后端（apps/store-server，缺省端口 4180）
```

> **在 Windows 上执行 `corepack enable` 报 `EPERM`**（node 安装于 `C:\Program Files\nodejs`，无写入权限）时，不必提升权限，改用 `corepack pnpm <命令>` 即可，行为一致。
> 全局 npm 损坏（`npm i -g` 报 `MODULE_NOT_FOUND: ./cache/policy.js`）不影响本项目——所有脚本均使用本地 `node_modules/.bin`，`npm run build` 同样可用。

`apps/playground` 不引入任何框架，是「`<script>` 一行接入」这一承诺的验收环境：该页面无法运行时，说明对外承诺已被破坏。

## 行为准则

参与即视为同意遵守 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。
