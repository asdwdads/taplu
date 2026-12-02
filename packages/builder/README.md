# @liuqinhang/builder

TapLu 的可视化配置台：挂在**被引导的页面上**，点一下元素就把该元素采成一步，填好文案后当场预览，最后导出 JSON。

它不重新实现播放内核，只做三件事：采集锚点、编辑步骤、调用内核预览。

两种接入方式的差别：

- **IIFE**：`builder.iife.js` 已把内核打进来，页面只需这一个脚本，不必考虑脚本顺序；漏引 `builder.css` 时会按脚本同目录自动补一条样式。
- **npm**：`@liuqinhang/taplu` 作为外部依赖，由宿主打包器解析到同一份内核，避免出现两套 driver.js；样式需显式 `import '@liuqinhang/builder/style.css'`。

## 通过 CDN 挂到任意页面

```html
<link rel="stylesheet" href="https://unpkg.com/@liuqinhang/builder@0.1.0-dev.10/dist/builder.css">
<script src="https://unpkg.com/@liuqinhang/builder@0.1.0-dev.10/dist/builder.iife.js"></script>
<script>
  TapLuBuilder.createBuilder({ name: '发布一条查询', key: 'publish-query' });
</script>
```

页面右侧会出现配置台抽屉：点「拾取元素」，再点页面上任意元素，即生成一步。
点击顺序即步骤顺序；草稿自动存在浏览器本机，刷新不丢。

抽屉没出现时按顺序核对三件事：`TapLuBuilder.createBuilder()` 是否真的执行过；页面上是否只剩
`document.querySelector('.taplu-builder')` 返回 null（脚本没加载或调用抛错）；调用时加 `debug: true`
看控制台的挂载尺寸（宽度为 0 通常是样式没进来或挂载点被隐藏）。

## npm

```bash
npm i @liuqinhang/builder @liuqinhang/taplu
```

```js
import { createBuilder } from '@liuqinhang/builder'
import '@liuqinhang/builder/style.css'

const builder = createBuilder({ name: '发布一条查询', key: 'publish-query' })
builder.on('export', (flow) => console.log(flow))
```

## 以代码方式加步骤

不点界面也能加，适合把配置能力嵌进自己的后台：

```js
const builder = createBuilder({ key: 'publish-query' })

await builder.pick()      // 进入拾取模式，用户在页面上点一下即返回并新增一步
builder.preview()         // 用当前草稿跑一遍
const flow = builder.getFlow()   // 导出可直接交给 createGuide 的 flow
```

## 产物

| 文件 | 用途 |
| --- | --- |
| `dist/builder.mjs` / `dist/builder.cjs` | 打包器入口 |
| `dist/builder.iife.js` | `<script>` 直引，全局变量 `TapLuBuilder` |
| `dist/builder.css` | 抽屉样式 |
| `dist/index.d.ts` | 类型 |

## 许可

Apache-2.0。项目主页见 [github.com/xuehuianjiao/taplu](https://github.com/xuehuianjiao/taplu)。
