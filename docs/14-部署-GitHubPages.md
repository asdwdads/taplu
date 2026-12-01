# 部署：官网、文档与示例上线

线上地址：<https://asdwdads.github.io/taplu/>

## 站点由什么组成

演示页与文档页本身在仓库里（`apps/demo/`），三包产物在 `packages/*/dist/`。`scripts/build-site.mjs` 把它们收进 `site/`：

- 把 `apps/demo/index.html` 放到站点根（官网首页），`docs.html`、`builder.html`、`builder-frame.html`、`frame-target.html`、`once.html` 平铺在根目录
- `tour/`、`demo-vue/`、`demo-react/` 保持一层目录
- 三包产物进 `pkg/core/`、`pkg/builder/`、`pkg/vue/`；`vue` 的 ESM 构建与 `react` / `react-dom` 的 UMD 进 `vendor/`
- 所有 `/packages/...`、`../packages/...`、`/node_modules/...` 引用按目标文件深度改写成相对路径，因此站点可以挂在任意子路径（当前是 `/taplu/`）
- 复制 `docs/llms.txt` 到站点根，生成 `.nojekyll` 与 `404.html`；首页指向参考后端的链接改到 `docs.html#store`（静态站没有后端）

`site/` 是构建产物，不入库（`.gitignore` 已忽略）。

## 发布流程

`.github/workflows/pages.yml`：推送 `main` → 安装依赖 → 构建三包 → `node scripts/build-site.mjs` → 上传 `site/` 作为 Pages 产物 → 部署。

首次启用时的两个限制：

- 分支来源的 Pages 只接受根目录或 `/docs`，因此没有用「分支 + 目录」方式，改用 Actions 上传产物（`POST /repos/{owner}/{repo}/pages` 时传 `build_type: workflow`）。
- 仓库设置里的 Pages 来源必须是 GitHub Actions，否则工作流跑完也不会更新站点。

## 校验清单

| 检查项 | 方式 |
| --- | --- |
| 页面可访问 | `curl -o /dev/null -w '%{http_code}'` 逐个打首页、`docs.html`、`builder.html`、`tour/create.html`、`demo-vue/`、`demo-react/`、`llms.txt` |
| 无 4xx 资源与脚本错误 | Playwright 打开上述页面，收集 `pageerror` 与 `response.status >= 400` |
| 跨页续播在子路径下可用 | 首页点「查看引导示例」→ 走完第一页 → 第二页自动弹出且 `body[data-guide-state]` 为 `resumed` |
| CDN 可用 | 用 `https://unpkg.com/@liuqinhang/taplu/dist/taplu.iife.js`（解析到 `latest`）组装最小页面，断言 `TapLu.version` 与气泡出现 |

## 子路径带来的一个坑

演示流程原先写的是 `route: "/apps/demo/tour/settings.html"`（本地开发路径），部署到 `/taplu/tour/settings.html` 后精确匹配失败，第二页不再自动续播，而且没有任何报错——只有 `sessionStorage` 里的便签还留着。

处理：内核的 `routeMatches()` 增加「首星后缀匹配」，演示流程改写成 `route: "*tour/settings.html"`，本地与线上同时命中。契约 3.5 与该规则的决策记录已同步。

## 给 AI 的入口

- `llms.txt`（<https://asdwdads.github.io/taplu/llms.txt>）：定位、何时该用与不该用、最小接入、包与文档链接、关键概念
- README 的「线上入口」表：官网、文档、示例、配置台、`llms.txt`、源码
- 三包 `package.json` 的 `repository` / `homepage` / `bugs` 指向 <https://github.com/asdwdads/taplu> 与线上站点
