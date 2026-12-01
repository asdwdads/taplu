# @liuqinhang/vue

TapLu 的 Vue 3 适配层：把引导实例的状态映射成 `ref`，组件卸载时只摘监听、不销毁引导，因此跨路由续播不会被组件生命周期打断。

内核在 `@liuqinhang/taplu`。本包不重新实现任何播放逻辑。

## 安装

```bash
pnpm add @liuqinhang/taplu @liuqinhang/vue
```

`vue` 是 peer 依赖，需宿主自己提供（>= 3.2）。

## 用法

```js
import { createMemoryStore, driverRenderer } from '@liuqinhang/taplu'
import { useGuide } from '@liuqinhang/vue'

const flow = { /* 见 @liuqinhang/taplu 的文档 */ }

export default {
  setup() {
    const { active, index, total, step, start, next, prev, stop } = useGuide({
      id: 'publish-query',
      store: createMemoryStore({ flows: [flow] }),
      renderer: driverRenderer()
    })

    return { active, index, total, step, start, next, prev, stop }
  }
}
```

模板里直接用：

```html
<div v-if="active">
  {{ index + 1 }} / {{ total }} · {{ step?.content?.title }}
  <button @click="prev">上一步</button>
  <button @click="next">下一步</button>
</div>
```

## 三个约定

1. `useGuide` 从不调用 `destroy()`，只解绑事件；同一 `id` 在组件卸载后仍可由 `getGuide(id)` 继续驱动，适合跨页引导。
2. 离开页面时若要彻底结束，显式调用 `stop()`；要连实例一起销毁，用 `disposeGuide(id)`。
3. SSR 环境下 `getGuide()` 返回 `null`，需要客户端挂载后再调用。

## 许可

Apache-2.0。项目主页见 [github.com/xuehuianjiao/taplu](https://github.com/xuehuianjiao/taplu)。
