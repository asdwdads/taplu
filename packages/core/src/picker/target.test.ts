import { describe, expect, it } from 'vitest'

import { resolveTarget } from '../resolver'
import { describeTarget, looksGeneratedId, suggestStepId, toStep } from './target'

/**
 * 拾取器的验收口径只有一条：**采出来的候选链，必须能原路找回同一个元素。**
 * 所以每个用例除了断言候选内容，都要用 resolveTarget 回验一次。
 */

const mount = (html: string): void => {
  document.body.innerHTML = html
}

describe('describeTarget：候选链', () => {
  it('带 data-guide 的元素，第一顺位是语义属性', () => {
    mount('<div id="wz-drop" data-guide="upload">点击或拖拽 Excel 到这里</div>')
    const element = document.querySelector('[data-guide="upload"]') as Element

    const target = describeTarget(element)

    expect(target.candidates[0]).toEqual({ kind: 'attr', expr: 'data-guide="upload"', weight: 100 })
    expect(resolveTarget(target).element).toBe(element)
    expect(resolveTarget(target).hitLevel).toBe(0)
  })

  it('没有 data-guide 时退到 id，且回验命中同一个元素', () => {
    mount('<button id="wz-next">下一步</button>')
    const element = document.querySelector('#wz-next') as Element

    const target = describeTarget(element)

    expect(target.candidates[0]).toEqual({ kind: 'id', expr: 'wz-next', weight: 80 })
    expect(resolveTarget(target).element).toBe(element)
  })

  it('表单字段采集 name', () => {
    mount('<input name="username" value="x">')
    const element = document.querySelector('input') as Element

    const kinds = describeTarget(element).candidates.map((item) => item.kind)

    expect(kinds).toContain('name')
    expect(describeTarget(element).candidates.find((item) => item.kind === 'name')?.expr).toBe(
      'username',
    )
  })

  it('短文案可以当候选，长文案不当（避免命中整块容器）', () => {
    mount(
      '<p id="short">保存为草稿</p><p id="long">这是一段特别长的说明文字，用来模拟容器里的成段文案，超过四十个字以后就不该再被当作定位依据，因为这种文字随时会被编辑改掉</p>',
    )
    const short = document.querySelector('#short') as Element
    const long = document.querySelector('#long') as Element

    expect(describeTarget(short).candidates.some((item) => item.kind === 'text')).toBe(true)
    expect(describeTarget(long).candidates.some((item) => item.kind === 'text')).toBe(false)
  })

  it('既没有语义属性也没有文案时，结构路径仍能找回元素', () => {
    mount('<main><section><div><span></span></div></section></main>')
    const element = document.querySelector('span') as Element

    const target = describeTarget(element)

    const last = target.candidates[target.candidates.length - 1]
    expect(last?.kind).toBe('path')
    expect(resolveTarget(target).element).toBe(element)
  })

  it('结构路径遇到稳定 id 就收住，不一路写到 body', () => {
    mount('<div id="panel"><div><button>确认</button></div></div>')
    const element = document.querySelector('#panel button') as Element
    const path = describeTarget(element).candidates.find((item) => item.kind === 'path')

    expect(path?.expr.startsWith('#panel >')).toBe(true)
    expect(resolveTarget({ candidates: [path!] }).element).toBe(element)
  })

  it('自动生成的 id 不进候选链', () => {
    mount('<div id=":r1:">x</div><div id="el-id-2048-7">y</div><div id="step-1234567">z</div>')

    for (const element of Array.from(document.querySelectorAll('div'))) {
      const kinds = describeTarget(element).candidates.map((item) => item.kind)
      expect(kinds).not.toContain('id')
    }
  })

  it('每条候选当前都唯一时才写 match.max = 1', () => {
    mount('<button id="solo" data-guide="solo">唯一</button><button data-guide="dup">重复</button><button data-guide="dup">重复</button>')

    const solo = document.querySelector('#solo') as Element
    const dup = document.querySelector('[data-guide="dup"]') as Element

    expect(describeTarget(solo).match).toEqual({ min: 1, max: 1 })
    // 重名的那两颗：attr 候选能命中，但不唯一，所以不给 max=1 的强约束
    expect(describeTarget(dup).match).toBeUndefined()
  })

  it('expect 里带 tag 与文案，供 resolver 在同名元素里挑选', () => {
    mount('<div id="wrap"><button>下一步</button></div>')
    const element = document.querySelector('button') as Element

    const target = describeTarget(element)

    expect(target.expect).toEqual({ tag: 'button', textIncludes: '下一步' })
    expect(target.snapshot).toContain('<button>')
  })
})

describe('toStep / suggestStepId', () => {
  it('toStep 产出可直接用的步骤骨架', () => {
    mount('<button id="wz-save" data-guide="save-draft">保存为草稿</button>')
    const element = document.querySelector('#wz-save') as Element

    const step = toStep(element)

    expect(step.id).toBe('save-draft')
    expect(step.target?.candidates[0]?.kind).toBe('attr')
    expect(step.placement).toBe('auto')
    expect(step.content).toEqual({ title: '', body: '' })
    expect(resolveTarget(step.target!).element).toBe(element)
  })

  it('patch 可以覆盖文案而不破坏 target', () => {
    mount('<button id="go">下一步</button>')
    const element = document.querySelector('#go') as Element

    const step = toStep(element, { content: { title: '第一步', body: '点这里' }, placement: 'bottom' })

    expect(step.id).toBe('go')
    expect(step.content).toEqual({ title: '第一步', body: '点这里' })
    expect(step.placement).toBe('bottom')
    expect(step.target?.candidates.some((item) => item.kind === 'id')).toBe(true)
  })

  it('suggestStepId 在没有语义属性时退回标签名', () => {
    mount('<span></span>')
    expect(suggestStepId(document.querySelector('span') as Element)).toBe('span')
  })
})

describe('looksGeneratedId', () => {
  it.each([':r1:', 'el-id-2048-7', 'step-1234567', '123', 'react-1'])('识别为自动生成：%s', (id) => {
    expect(looksGeneratedId(id)).toBe(true)
  })

  it.each(['wz-drop', 'wz-next', 'panel', 'drop_zone'])('识别为稳定 id：%s', (id) => {
    expect(looksGeneratedId(id)).toBe(false)
  })
})
