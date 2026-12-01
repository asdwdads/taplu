import { describe, expect, it } from 'vitest'
import { createApp, defineComponent, h, nextTick } from 'vue'
import { createMemoryStore, type GuideFlow, type GuideRenderer, type ResolvedStep } from '@liuqinhang/taplu'
import { disposeGuide, getGuide, useGuide } from './useGuide'

function makeFlow(key: string, titles: string[]): GuideFlow {
  return {
    schemaVersion: 1,
    key,
    version: 1,
    steps: titles.map((title, index) => ({
      id: `s${index + 1}`,
      content: { title },
    })),
  }
}

/** 不碰 driver.js 与 DOM 的假播放层，只记录被叫了几次 */
function makeRenderer() {
  const shown: string[] = []
  const renderer: GuideRenderer = {
    mount() {},
    show(resolved: ResolvedStep) {
      shown.push(resolved.step.id)
    },
    hide() {},
    destroy() {},
  }
  return { renderer, shown }
}

function mountHook(options: Parameters<typeof useGuide>[0], api?: (value: ReturnType<typeof useGuide>) => void) {
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp(
    defineComponent({
      setup() {
        const guide = useGuide(options)
        api?.(guide)
        return () => h('div', 'host')
      },
    }),
  )
  app.mount(host)
  return {
    unmount() {
      app.unmount()
      host.remove()
    },
  }
}

describe('useGuide', () => {
  it('挂载后能启动引导，state 与 step 跟着事件更新', async () => {
    disposeGuide('t1')
    const { renderer, shown } = makeRenderer()
    const store = createMemoryStore({ flows: [makeFlow('vue-a', ['第一步', '第二步'])] })
    let captured: ReturnType<typeof useGuide> | null = null

    const app = mountHook({ id: 't1', store, renderer }, (value) => {
      captured = value
    })

    expect(captured!.active.value).toBe(false)
    captured!.start('vue-a')
    await nextTick()
    await Promise.resolve()

    expect(captured!.active.value).toBe(true)
    expect(captured!.total.value).toBe(2)
    expect(captured!.index.value).toBe(0)
    expect(captured!.step.value?.content?.title).toBe('第一步')
    expect(shown).toEqual(['s1'])

    captured!.next()
    await nextTick()
    await Promise.resolve()

    expect(captured!.index.value).toBe(1)
    expect(captured!.step.value?.content?.title).toBe('第二步')
    expect(captured!.canPrev.value).toBe(true)

    app.unmount()
    disposeGuide('t1')
  })

  it('同一个 id 拿到的是同一个实例，卸载只摘监听不销毁', async () => {
    disposeGuide('t2')
    const { renderer, shown } = makeRenderer()
    const store = createMemoryStore({ flows: [makeFlow('vue-b', ['一', '二'])] })
    let first: ReturnType<typeof useGuide> | null = null

    const app = mountHook({ id: 't2', store, renderer }, (value) => {
      first = value
    })
    first!.start('vue-b')
    await nextTick()
    await Promise.resolve()
    expect(shown).toEqual(['s1'])
    app.unmount()

    // 组件没了，实例还在：外部继续推进不会报错，也不会再更新已卸载组件的 ref
    const still = getGuide({ id: 't2' })
    expect(still).not.toBeNull()
    expect(still).toBe(first!.guide)
    still!.next()
    await nextTick()
    expect(shown).toEqual(['s1', 's2'])
    expect(first!.index.value).toBe(0) // 监听已摘掉，ref 不再变

    // 重新挂载：拿到的还是同一实例，且能读到它当前的真实状态
    let second: ReturnType<typeof useGuide> | null = null
    const app2 = mountHook({ id: 't2', store, renderer }, (value) => {
      second = value
    })
    expect(second!.guide).toBe(first!.guide)
    await nextTick()
    expect(second!.index.value).toBe(1)

    app2.unmount()
    disposeGuide('t2')
  })

  it('disposeGuide 之后会新建实例', async () => {
    disposeGuide('t3')
    const { renderer } = makeRenderer()
    const store = createMemoryStore({ flows: [makeFlow('vue-c', ['一'])] })

    const app = mountHook({ id: 't3', store, renderer })
    const first = getGuide({ id: 't3' })
    app.unmount()
    disposeGuide('t3')
    const second = getGuide({ id: 't3' })
    expect(second).not.toBeNull()
    expect(second).not.toBe(first)
    disposeGuide('t3')
  })
})
