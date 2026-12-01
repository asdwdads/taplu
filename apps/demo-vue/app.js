import { createApp, defineComponent, h, ref } from 'vue'
import { createMemoryStore, driverRenderer } from 'taplu'
import { getGuide, useGuide } from '@taplu/vue'

/**
 * 一条两页不变的引导：三个步骤都指向本页的元素。
 * 关键不在 flow 长什么样，而在下面面板这个组件随时可以被卸载——
 * 引导实例活在 hook 外面，卸载只摘监听。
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
      content: { title: '第一步：把名单传上来', body: '支持 xls / xlsx / csv，第一行当表头。' },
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
      content: { title: '第二步：去设置查询条件', body: '这一步必须你自己点，引导才会往下走。' },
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
      content: { title: '第三步：发布', body: '发布之后家长扫码就能查。' },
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
                notice.value = '这次是从 hook 外面推进的'
              },
            },
            '从组件外推进',
          ),
        ]),
        h('p', { class: 'notice', 'data-k': 'notice' }, notice.value),
        h('p', { class: 'hint' }, '把这块面板卸掉，引导不会停——实例在 registry 里，不在组件里。'),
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
            h('p', { class: 'sub' }, '同一个实例：组件可以卸载，引导继续；换路由也不会断。'),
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
