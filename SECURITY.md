# 安全策略

## 支持范围

TapLu 目前处于设计阶段（v0.1 未发布）。等第一个版本发布后，这里会列出仍在维护的版本线。

## 报告漏洞

**不要**在公开 Issue 里贴漏洞细节。请用 GitHub 的 [私密漏洞报告](../../security/advisories/new)，或给维护者发私信。

请尽量包含：影响版本、复现步骤、概念验证、可能的后果。

我们会在 **72 小时内**回复收到，并在确认后尽快修复；修复前请不要公开。

## 设计上我们主动防的东西

引导的运行环境是别人的页面，所以下面这些是被当作漏洞对待的：

- **注入**：`content.blocks` 里的 `html` 块默认**关闭**（`allowHtml: false`）才渲染；`image.src` / `video.src` 只放行 `http(s)`、`//`、`/` 开头，挡 `javascript:` 与 `data:text/html`
- **越权读取**：`store` 里只有 `loadFlow` 能看到引导内容；`reportMiss` 上报的 `snapshot` 只存元素结构，不存输入框的值
- **XSS 出口**：所有文案走 `textContent`，不用 `innerHTML`；唯一例外是显式开启的 `html` 块
- **持久化污染**：`localStorage` 的进度记录带 `flow.version`，版本变了旧进度自动失效，避免旧数据把引导卡在一步

如果你发现上面哪一条能被绕过，那就是漏洞，请按上面的流程报。
