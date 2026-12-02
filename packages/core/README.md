# taplu

**TapLu（踏路）· 库的部署成本，平台的能力边界。**

一份 JSON 加一个 `<script>`，即可在任意网页上播放交互式引导：高亮锚点、遮罩其余区域、气泡说明，并可按要求等待用户完成指定操作后再前进。不提供 SaaS 服务，不依赖浏览器扩展，不需要单独部署服务。

```html
<link rel="stylesheet" href="https://unpkg.com/@liuqinhang/taplu/dist/taplu.css" />
<script src="https://unpkg.com/@liuqinhang/taplu/dist/taplu.iife.js"></script>
<script>
  const flow = {
    schemaVersion: 1,
    key: 'publish',
    version: 1,
    steps: [
      {
        id: 'upload',
        target: { candidates: [{ kind: 'attr', expr: 'data-guide="upload"', weight: 100 }] },
        placement: 'bottom',
        content: { title: '上传名单', body: '支持 .xlsx 与 .csv，第一行为表头。' },
      },
      { id: 'done', content: { title: '完成' }, placement: 'center' },
    ],
  }

  const guide = TapLu.createGuide({
    store: TapLu.createMemoryStore({ flows: [flow] }),
    renderer: TapLu.driverRenderer(),
  })
  guide.start('publish')
</script>
```

npm 接入：

```bash
npm install @liuqinhang/taplu
```

```js
import { createGuide, createMemoryStore, driverRenderer } from '@liuqinhang/taplu'
import 'taplu/style.css'
```

## 能力

| 能力 | 说明 |
|---|---|
| 锚点自愈 | 每个锚点写一组候选选择器（attr / id / name / text / path / css），逐级降级并在命中后上报顺位 |
| 高亮与遮罩 | 遮罩挖空、内边距与圆角可配，支持滚动到可见区域 |
| 气泡内容 | 标题与正文，附加文字 / 图片 / 视频 / 富文本块，位置可自动或固定 |
| 要求完成操作 | 监听 click / input / change / navigate，超时后可跳过、中止或提醒一次 |
| 打破点外部 | 忽略 / 跳过 / 阻止三档；配合「隐藏关闭按钮 + 不允许跳过」即为只能点下一步 |
| 跨页续播 | 流程之间用 `flowKey` 串联，`sessionStorage` 便签 30 分钟内有效，消费一次 |
| 步骤级分支 | `step.next` 按宿主上下文（`role`、`plan` 等）跳步或交接另一条流程，条件为受限表达式，不执行脚本 |
| 只教一次 | `createLocalStore()` + `guide.startOnce()`；`flow.version` 变更即作废旧记录 |
| 元素点选 | `pickElement()` 在页面内点选元素，自动采集候选链并回验 |
| 锚点健康度 | `summarizeHits()` 汇总命中顺位，把「首选已失效、只靠兜底」的步骤排到前面 |
| iframe | 同源 iframe 内可配置与预览（向 iframe 文档注入播放器） |

## 存储与接入形态

- 内存 / 会话 / 本地 / 服务端四种存储适配器，也支持自行实现 `GuideStore`
- 产物：ESM、CJS、IIFE 三形态；IIFE 暴露全局 `TapLu`
- 渲染层由 driver.js 承担（MIT、零依赖），封装在 `GuideRenderer` 接口之后，可替换

## 状态

`0.1.0`：核心能力已实现并有验收记录，配置数据结构冻结在 `schemaVersion: 1`；`1.x` 之前仅新增字段。

## 许可

Apache-2.0
