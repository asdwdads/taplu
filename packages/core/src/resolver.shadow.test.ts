import { describe, expect, it } from 'vitest'

import { resolveTarget } from './resolver'
import type { GuideTarget } from './types'

function shadowHost(html: string): { host: HTMLElement; shadow: ShadowRoot } {
  const host = document.createElement('div')
  document.body.append(host)
  const shadow = host.attachShadow({ mode: 'open' })
  shadow.innerHTML = html
  return { host, shadow }
}

const target = (expr: string): GuideTarget => ({
  candidates: [{ kind: 'attr', expr, weight: 100 }],
})

describe('锚点住在 shadow root 里', () => {
  it('常规查询穿不过去，但仍能找到', () => {
    const { shadow } = shadowHost('<button id="go">继续</button>')
    // 前提：document 层确实查不到（这正是要越过的那堵墙）
    expect(document.querySelector('[data-guide="go"]')).toBeNull()

    shadow.innerHTML = '<button id="go" data-guide="go">继续</button>'
    const result = resolveTarget(target('data-guide="go"'))
    expect(result.element?.id).toBe('go')
    expect(result.hitLevel).toBe(0)
  })

  it('嵌套多层的 shadow root 也能找到', () => {
    const outer = document.createElement('div')
    document.body.append(outer)
    const outerShadow = outer.attachShadow({ mode: 'open' })
    outerShadow.innerHTML = '<div id="inner-host"></div>'
    const innerHost = outerShadow.querySelector('#inner-host') as HTMLElement
    const innerShadow = innerHost.attachShadow({ mode: 'open' })
    innerShadow.innerHTML = '<span data-guide="deep">很深</span>'

    const result = resolveTarget(target('data-guide="deep"'))
    expect(result.element?.tagName).toBe('SPAN')
  })

  it('deep: false 时按老规则只在本层查', () => {
    const { shadow } = shadowHost('<button data-guide="quiet">x</button>')
    expect(shadow.querySelector('[data-guide="quiet"]')).not.toBeNull()

    const shallow = resolveTarget(target('data-guide="quiet"'), { deep: false })
    expect(shallow.element).toBeNull()
    expect(shallow.hitLevel).toBe(-1)

    const deep = resolveTarget(target('data-guide="quiet"'))
    expect(deep.element).not.toBeNull()
  })

  it('本层能查到时不去翻 shadow root（保持原有优先级）', () => {
    const { shadow } = shadowHost('<button data-guide="dup">影子里的</button>')
    const light = document.createElement('button')
    light.setAttribute('data-guide', 'dup')
    light.textContent = '轻 DOM 里的'
    document.body.append(light)

    const result = resolveTarget(target('data-guide="dup"'))
    expect(result.element).toBe(light)
    expect(shadow.querySelector('[data-guide="dup"]')).not.toBeNull()
  })
})
