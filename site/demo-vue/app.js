import { createApp, defineComponent, h, ref } from 'vue'
import { createMemoryStore, driverRenderer } from '@liuqinhang/taplu'
import { getGuide, useGuide } from '@liuqinhang/vue'

/**
 * 一条在单页内完成的引导：三个步骤都指向本页元素。
 * 重点不在于 flow 的结构，而在于下方控制面板随时可能被卸载：
 * 引导实例保存在 hook 之外，卸载组件只会移除监听。
 */
const flow = {
  schemaVersion: 1,
  key: 'vue-demo',
  version: 1,
  name: 'Vue 示例：发布一条查询',
  steps: [
    {
      id: 'upload',
      target: {
        candidates: [
          { kind: 'attr', expr: 'data-guide="upload"', weight: 100 },
          { kind: 'id', expr: 'upload', weight: 80 },
        ],
      },
      content: { title: '第一步：上传名单', body: '支持 xls / xlsx / csv，第一行作为表头。' },
      placement: 'bottom',
    },
    {
      id: 'next',
      target: {
        candidates: [
          { kind: 'attr', expr: 'data-guide="next"', weight: 100 },
          { kind: 'text', expr: '下一步：设置查询', weight: 60 },
        ],
      },
      content: { title: '第二步：设置查询条件', body: '需点击该按钮后，引导才会进入下一步。' },
      placement: 'top',
      advance: { mode: 'action', action: { event: 'click', timeoutMs: 12000, onTimeout: 'hint' } },
    },
    {
      id: 'publish',
      target: {
        candidates: [
          { kind: 'attr', expr: 'data-guide="publish"', weight: 100 },
          { kind: 'css', expr: '.demand .primary', weight: 20 },
        ],
      },
      content: { title: '第三步：发布', body: '发布后家长扫码即可查询成绩。' },
      placement: 'top',
    },
  ],
}

const store = createMemoryStore({ flows: [flow] })
const renderer = driverRenderer()

/** 控制面板：它自己用 useGuide，但引导实例不属于它 */
const Panel = defineComponent({
  name: 'Panel',
  setup() {
    const guide = useGuide({ id: 'vue-demo', store, renderer })
    const notice = ref('')

    return () =>
      h('div', { class: 'panel' }, [
        h('h2', '引导状态（来自 useGuide 的 ref）'),
        h('dl', { class: 'kv' }, [
          h('dt', 'active'),
          h('dd', { 'data-k': 'active' }, String(guide.active.value)),
          h('dt', '进度'),
          h(
            'dd',
            { 'data-k': 'progress' },
            guide.active.value ? `${guide.index.value + 1} / ${guide.total.value}` : '—',
          ),
          h('dt', '当前步骤'),
          h('dd', { 'data-k': 'title' }, guide.step.value?.content?.title ?? '—'),
        ]),
        h('div', { class: 'row' }, [
          h('button', { class: 'btn primary', 'data-op': 'start', onClick: () => guide.start('vue-demo') }, '开始引导'),
          h('button', { class: 'btn', 'data-op': 'prev', onClick: () => guide.prev() }, '上一步'),
          h('button', { class: 'btn', 'data-op': 'next', onClick: () => guide.next() }, '下一步'),
          h('button', { class: 'btn', 'data-op': 'stop', onClick: () => guide.stop() }, '结束'),
          h(
            'button',
            {
              class: 'btn',
              'data-op': 'next-global',
              onClick: () => {
                const instance = getGuide({ id: 'vue-demo' })
                instance?.next()
                notice.value = '本次从 hook 外部推进'
              },
            },
            '从组件外推进',
          ),
        ]),
        h('p', { class: 'notice', 'data-k': 'notice' }, notice.value),
        h('p', { class: 'hint' }, '卸载该面板后引导不会中止：实例保存在 registry 中，不在组件内。'),
      ])
  },
})

const App = defineComponent({
  name: 'App',
  setup() {
    const showPanel = ref(true)

    return () =>
      h('div', { class: 'page' }, [
        h('header', { class: 'head' }, [
          h('div', [
            h('h1', 'TapLu × Vue 3'),
            h('p', { class: 'sub' }, '共用一个实例：组件卸载后引导继续运行，切换路由也不会中断。'),
          ]),
          h(
            'button',
            {
              class: 'btn',
              'data-op': 'toggle-panel',
              onClick: () => {
                showPanel.value = !showPanel.value
              },
            },
            showPanel.value ? '卸载面板' : '挂回面板',
          ),
        ]),
        h('main', { class: 'demand' }, [
          h('h2', '新建查分活动'),
          h('ol', { class: 'steps' }, [
            h('li', { class: 'on' }, '1 上传名单'),
            h('li', {}, '2 设置查询'),
            h('li', {}, '3 发布分享'),
          ]),
          h('div', { class: 'drop', id: 'upload', 'data-guide': 'upload' }, [
            h('strong', '点击选择文件，或把表格拖到这里'),
            h('span', '支持 xls / xlsx / csv，单个文件 10MB 以内'),
          ]),
          h('div', { class: 'row' }, [
            h('button', { class: 'btn' }, '保存为草稿'),
            h('button', { class: 'btn primary', id: 'next', 'data-guide': 'next' }, '下一步：设置查询'),
            h('button', { class: 'btn', id: 'publish', 'data-guide': 'publish' }, '发布'),
          ]),
        ]),
        showPanel.value ? h(Panel) : h('p', { class: 'notice', 'data-k': 'panel-gone' }, '面板已卸载'),
      ])
  },
})

createApp(App).mount('#app')
