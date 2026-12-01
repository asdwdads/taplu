# 接入方式 · CDN 与 npm

> 2026-12-01。包已发布到 npm 公共仓库，名称为 `@liuqinhang/taplu`；
> 未加作用域的 `taplu` 被 npm 以「与 tap / tape / table / tmpl 过于相似」为由拒绝，因此统一带作用域。

## 一、当前可用版本

| 项目 | 值 |
| --- | --- |
| 包名 | `@liuqinhang/taplu` |
| 版本 | `0.1.0-dev.3`（预发布） |
| 标签 | `next` 与 `latest` 都指向 `0.1.0-dev.3` |
| 许可 | Apache-2.0 |
| 产物 | `dist/taplu.iife.js`（全局变量 `TapLu`）、`dist/taplu.mjs`、`dist/taplu.cjs`、`dist/taplu.css`、`dist/index.d.ts` |

`0.1.0` 正式版尚未发布。当前 `latest` 指向预发布版本，是为了让 `npm i` 直接拿到可用构建；
发布 `0.1.0` 时会把 `latest` 改回正式版，预发布版本只保留 `next` 标签。

## 二、CDN 引入（HTML 模板直接用）

```html
<link rel="stylesheet" href="https://unpkg.com/@liuqinhang/taplu@0.1.0-dev.3/dist/taplu.css"
      integrity="sha384-auvvBiv1cjL2cU/zyhG+visZYGuE+wpfvLti4gDnatX7vmvSsa8xF38VHkEQukjU" crossorigin="anonymous">
<script src="https://unpkg.com/@liuqinhang/taplu@0.1.0-dev.3/dist/taplu.iife.js"
        integrity="sha384-80A0J0/DEt3TffkeZkdEq0bKEu/b7DTiTPjdoL61LmWzvNhhAsOPGnTN+qAr65EU" crossorigin="anonymous"></script>
```

加载后通过全局变量 `TapLu` 使用：

```js
const flow = {
  schemaVersion: 1, key: 'publish-query', version: 1, name: '发布一条查询',
  steps: [
    {
      id: 'upload',
      target: { candidates: [{ kind: 'attr', expr: 'data-guide="upload"' }] },
      content: { title: '上传名单', body: '把表格拖到这里，表头即查询条件的列名。' },
      placement: 'bottom'
    }
  ]
};

const guide = TapLu.createGuide({
  store: TapLu.createMemoryStore({ flows: [flow] }),
  renderer: TapLu.driverRenderer(),
  onError: (e) => console.warn('[TapLu]', e)
});

guide.start('publish-query');
```

固定版本号是刻意的：`@0.1.0-dev.3` 之后的 CDN 内容不会随之变化，配合 `integrity` 校验可避免上游更新导致页面行为漂移。升级时同时改版本号与 `integrity`。

## 三、npm 引入

```bash
npm i @liuqinhang/taplu
```

```js
import { createGuide, createMemoryStore, driverRenderer } from '@liuqinhang/taplu'
import '@liuqinhang/taplu/style.css'
```

Vue 项目：

```bash
pnpm add @liuqinhang/taplu @liuqinhang/vue
```

```js
import { useGuide } from '@liuqinhang/vue'
```

`@liuqinhang/builder`（配置台）与 `@liuqinhang/vue` 已随仓库构建，但尚未单独发布到 npm。

## 四、两个接入时容易踩的点

1. **`start()` 必须传流程 key**。不传时只有「已加载过流程」或「存在跨页续播便签」才会启动，否则什么也不发生；
   若没有提供 `onError`，这次失败连日志都没有。接入时给 `createGuide` 传 `onError`，排查成本会低很多。
2. **`style.css` 不能省**。遮罩与气泡的定位依赖该文件；只引脚本时气泡会被遮罩盖住、点不到按钮。

## 五、验证接入是否成功

在浏览器控制台执行：

```js
TapLu.version                 // 应输出 0.1.0-dev.3
typeof TapLu.createGuide      // 'function'
```

页面级验证见 `apps/demo/`（本地演示站）与本文档同目录的验收记录 `docs/07-验收-M5门面.md`。
CDN 路径的实测截图见 `docs/assets/cdn-smoke-1201-1845.png`：该页的脚本与样式全部来自 unpkg，两步引导可正常走完并以 `done` 结束。
