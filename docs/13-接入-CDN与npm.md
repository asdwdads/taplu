# 接入方式 · CDN 与 npm

> 2026-12-01。包已发布到 npm 公共仓库，名称为 `@liuqinhang/taplu`；
> 未加作用域的 `taplu` 被 npm 以「与 tap / tape / table / tmpl 过于相似」为由拒绝，因此统一带作用域。

## 一、当前可用版本

| 项目 | 值 |
| --- | --- |
| 包名 | `@liuqinhang/taplu` |
| 版本 | `0.1.3` |
| 标签 | `latest` 指向 `0.1.3` |
| 许可 | Apache-2.0 |
| 产物 | `dist/taplu.iife.js`（全局变量 `TapLu`）、`dist/taplu.mjs`、`dist/taplu.cjs`、`dist/taplu.css`、`dist/index.d.ts` |

`0.1.3` 是当前版本。相对 `0.1.2` 只修了一处：一条流程跨多页时，没写 `route` 的步骤（例如开头那句居中开场）原来在每个页面都被当成「本页步骤」，进入新页面时进度又从 1/N 开始；现在改成继承相邻步骤所在的页面，并且每渲染一步就记一次续播便签，进入新页时接着走。0.1.2 的内容见下面那张历史表。

### 0.1.3 发布核对（2026-12-04）

| 项目 | 结果 |
| --- | --- |
| 三包 `latest` / `next` | 均指向 `0.1.3` |
| unpkg `taplu.iife.js` | 200，沙箱里 `TapLu.version === '0.1.3'`、`validateFlow` 可用、导出 34 项，97100 字节 |
| unpkg `taplu.css` / `builder.iife.js` / `vue.iife.js` | 200，10429 / 111017 / 1601 字节 |
| 新 CDN 片段的 `integrity` | 与 unpkg 实际文件逐字节校验一致 |

### 0.1.2 发布核对（2026-12-03）

| 项目 | 结果 |
| --- | --- |
| 三包 `latest` / `next` | 均指向 `0.1.2` |
| unpkg `taplu.iife.js` | 200，运行时 `TapLu.version === '0.1.2'`，`validateFlow` 可用，导出 34 项 |
| unpkg `taplu.css` / `builder.iife.js` / `vue.iife.js` | 200（10429 / 111017 / 1601 字节） |
| 下方 CDN 片段的 `integrity` | 与 unpkg 实际文件逐字节校验一致 |
| 文档站 | `https://asdwdads.github.io/taplu/`、`api.html`、`docs.html`、`builder.html` 均 200 |

发布时三条经验：npm 对 `publish` 返回 `202 Accepted` 时不代表失败，版本在约一分钟后才可从 registry 读到，立刻 `404` 属正常；账号开启发布强制 2FA 时，token 必须勾选「Bypass two-factor authentication」；unpkg 的索引比 registry 慢，`Package version not found` 通常等 2–10 分钟自行消失。

## 二、CDN 引入（HTML 模板直接用）

```html
<link rel="stylesheet" href="https://unpkg.com/@liuqinhang/taplu@0.1.2/dist/taplu.css"
      integrity="sha384-DXApXm/Lxl0YZcPcoTqX9Vdal6ju/qBTyhNsrea9wN3WOZOSPivZ6QAp/uyaY7Fn" crossorigin="anonymous">
<script src="https://unpkg.com/@liuqinhang/taplu@0.1.2/dist/taplu.iife.js"
        integrity="sha384-Ia/RSY1z1jyiNoY7DU4Jv2vvCVQP0QhkrJQGEpHqnjH0MWDXlcNg8eUMu+X67uCK" crossorigin="anonymous"></script>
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

固定版本号是刻意的：`@0.1.2` 之后的 CDN 内容不会随之变化，配合 `integrity` 校验可避免上游更新导致页面行为漂移。升级时同时改版本号与 `integrity`。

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

配置台与 Vue 适配层同样已发布，版本号与内核保持一致：

| 包 | 版本 | 用途 |
| --- | --- | --- |
| `@liuqinhang/taplu` | 0.1.2 | 播放内核 |
| `@liuqinhang/builder` | 0.1.2 | 可视化配置台（点元素生成步骤） |
| `@liuqinhang/vue` | 0.1.2 | Vue 3 适配层 |

## 四、两个接入时容易踩的点

1. **`start()` 必须传流程 key**。不传时只有「已加载过流程」或「存在跨页续播便签」才会启动，否则什么也不发生；
   若没有提供 `onError`，这次失败连日志都没有。接入时给 `createGuide` 传 `onError`，排查成本会低很多。
2. **`style.css` 不能省**。遮罩与气泡的定位依赖该文件；只引脚本时气泡会被遮罩盖住、点不到按钮。

## 五、验证接入是否成功

在浏览器控制台执行：

```js
TapLu.version                 // 应输出 0.1.2
typeof TapLu.createGuide      // 'function'
```

页面级验证见 `apps/demo/`（本地演示站）与本文档同目录的验收记录 `docs/07-验收-M5门面.md`。
CDN 路径的实测截图见 `docs/assets/cdn-smoke-1201-1845.png`：该页的脚本与样式全部来自 unpkg，两步引导可正常走完并以 `done` 结束。

## 六、怎么加步骤：三种方式，都不需要手写选择器

运行时只认 `GuideFlow` 这份 JSON。JSON 从哪来，有三种办法。

### 方式一：把配置台挂到页面上（零代码）

在被引导的页面里加三个标签，右侧会出现抽屉：「拾取锚点」→ 点页面上任意元素 → 填标题与正文。
点元素的先后顺序就是步骤顺序，草稿自动存在浏览器本机，刷新不丢；填完点「导出 JSON」拿走。

```html
<link rel="stylesheet" href="https://unpkg.com/@liuqinhang/builder@0.1.2/dist/builder.css">
<script src="https://unpkg.com/@liuqinhang/builder@0.1.2/dist/builder.iife.js"></script>
<script>
  TapLuBuilder.createBuilder({ name: '发布一条查询', key: 'publish-query' });
</script>
```

`builder.iife.js` 已自带内核，因此这里**不需要**再引 `taplu.iife.js`，也不存在脚本顺序问题。
若页面本身还要跑引导，再单独引 `taplu.iife.js` 与 `taplu.css`，两者互不影响。

实测截图见 `docs/assets/cdn-builder-1201-1900.png`：脚本与样式全部来自 unpkg，点两次元素即得两步，导出的 JSON 里每步带完整候选链。

### 方式二：在自己的后台里用代码调用

适合把配置能力嵌进管理后台（例如运营给某个活动录一条引导）：

```js
import { createBuilder } from '@liuqinhang/builder'

const builder = createBuilder({ key: 'publish-query' })
await builder.pick()          // 进入拾取模式，用户点一下即新增一步
builder.preview()             // 用当前草稿预览
const flow = builder.getFlow() // 交给后端保存，或直接 createGuide
```

### 方式三：手写或由后端生成 JSON

依赖最小，适合「引导内容由后端下发」的场景：后端返回 flow 数组，前端 `createMemoryStore({ flows })` 或自定义 store 即可，见第 二 节的示例。

### 三种方式的关系

配置台只负责**产出 JSON**，不改变运行时的取数方式。若希望「在配置台里改完，用户端立刻生效」，把 flow 存到自己的接口，运行时改用 `createHttpStore({ baseUrl })`；
`apps/store-server/` 里有一个可直接跑的参考后端，端点与字段见 `docs/01-契约-数据模型与API.md` 第 4 节。
