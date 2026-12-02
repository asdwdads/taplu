import { describe, expect, it } from 'vitest'
import type { GuideStep } from '@liuqinhang/taplu'
import {
  addStep,
  buildSnippet,
  createDraft,
  ensureUniqueId,
  fromFlow,
  moveStep,
  normalizeStep,
  removeStep,
  setNext,
  stepLabel,
  targetLabel,
  toFlow,
  updateStep,
} from './draft'

const step = (id: string, title: string): GuideStep => ({
  id,
  content: { title },
})

describe('草稿编排', () => {
  it('追加步骤并按顺序落位', () => {
    const draft = createDraft()
    addStep(draft, step('a', '第一步'))
    const index = addStep(draft, step('b', '第二步'))
    expect(index).toBe(1)
    expect(draft.steps.map((s) => s.id)).toEqual(['a', 'b'])
  })

  it('插入到指定位置', () => {
    const draft = createDraft()
    addStep(draft, step('a', 'A'))
    addStep(draft, step('c', 'C'))
    addStep(draft, step('b', 'B'), 1)
    expect(draft.steps.map((s) => s.id)).toEqual(['a', 'b', 'c'])
  })

  it('id 撞车时自动加后缀', () => {
    const draft = createDraft()
    addStep(draft, step('same', 'X'))
    const index = addStep(draft, step('same', 'Y'))
    expect(draft.steps[index]?.id).toBe('same-2')
    expect(ensureUniqueId(draft, 'same')).toBe('same-3')
  })

  it('更新只影响目标步骤，且是浅合并', () => {
    const draft = createDraft()
    addStep(draft, step('a', 'A'))
    updateStep(draft, 0, { placement: 'right' })
    expect(draft.steps[0]?.placement).toBe('right')
    expect(draft.steps[0]?.content?.title).toBe('A')
  })

  it('上移与下移，越界不炸', () => {
    const draft = createDraft()
    ;['a', 'b', 'c'].forEach((id) => addStep(draft, step(id, id)))
    expect(moveStep(draft, 2, 0)).toBe(0)
    expect(draft.steps.map((s) => s.id)).toEqual(['c', 'a', 'b'])
    expect(moveStep(draft, 0, -5)).toBe(0)
    expect(moveStep(draft, 99, 1)).toBe(99)
  })

  it('删除后返回新的选中下标', () => {
    const draft = createDraft()
    ;['a', 'b', 'c'].forEach((id) => addStep(draft, step(id, id)))
    expect(removeStep(draft, 1)).toBe(1)
    expect(draft.steps.map((s) => s.id)).toEqual(['a', 'c'])
    expect(removeStep(draft, 1)).toBe(0)
    expect(removeStep(draft, 5)).toBe(0)
  })
})

describe('与 GuideFlow 互转', () => {
  it('补全标题与 id，导出的键做安全化处理', () => {
    const draft = createDraft({ name: '发布引导', key: 'publish normal' })
    addStep(draft, { id: '', content: { title: '  ' } })
    const flow = toFlow(draft)
    expect(flow.schemaVersion).toBe(1)
    expect(flow.key).toBe('publish-normal')
    expect(flow.name).toBe('发布引导')
    expect(flow.steps[0]?.id).toBe('step-1')
    expect(flow.steps[0]?.content?.title).toBe('第 1 步')
  })

  it('空名称与空 key 回落到缺省值', () => {
    const draft = createDraft({ name: '   ', key: '  ' })
    const flow = toFlow(draft)
    expect(flow.name).toBe('未命名流程')
    expect(flow.key).toBe('draft-flow')
    expect(flow.steps).toEqual([])
  })

  it('导出的是快照：改草稿不影响已导出的 flow', () => {
    const draft = createDraft()
    addStep(draft, step('a', 'A'))
    const flow = toFlow(draft)
    updateStep(draft, 0, { content: { title: '改了' } })
    expect(flow.steps[0]?.content?.title).toBe('A')
  })

  it('flow 读回草稿后可再次导出，内容一致', () => {
    const draft = createDraft({ name: '往返', key: 'roundtrip' })
    addStep(draft, {
      id: 'a',
      content: { title: '标题', body: '正文' },
      placement: 'bottom',
      allow: { skip: false },
    })
    const flow = toFlow(draft)
    const back = fromFlow(flow)
    expect(toFlow(back)).toEqual(flow)
  })

  it('normalizeStep 不改原对象', () => {
    const source: GuideStep = { id: '', content: { title: '' } }
    const next = normalizeStep(source, 0)
    expect(source.id).toBe('')
    expect(next.id).toBe('step-1')
  })
})

describe('列表文案', () => {
  it('没标题时退化成第 N 步', () => {
    expect(stepLabel({ id: 'a', content: { title: '  ' } }, 2)).toBe('第 3 步')
    expect(stepLabel({ id: 'a', content: { title: '上传表格' } }, 0)).toBe('上传表格')
  })

  it('目标摘要取第一条候选，长表达式截断', () => {
    expect(targetLabel({ id: 'a' })).toBe('无锚点（居中步骤）')
    expect(
      targetLabel({
        id: 'a',
        target: { candidates: [{ kind: 'attr', expr: 'data-guide="upload"' }] },
      }),
    ).toBe('attr:data-guide="upload"')
    const long = 'x'.repeat(60)
    expect(
      targetLabel({ id: 'a', target: { candidates: [{ kind: 'css', expr: long }] } }),
    ).toBe(`css:${long.slice(0, 34)}…`)
  })
})

describe('updateStep 的合并语义', () => {
  it('只改正文不会把标题冲掉（面板逐字输入的场景）', () => {
    const draft = createDraft({ name: 'g' })
    addStep(draft, { id: 'a', content: { title: '第一步' } })
    updateStep(draft, 0, { content: { body: '说明' } })
    expect(draft.steps[0]?.content).toEqual({ title: '第一步', body: '说明' })
    updateStep(draft, 0, { content: { title: '第二步' } })
    expect(draft.steps[0]?.content).toEqual({ title: '第二步', body: '说明' })
  })

  it('allow / highlight / advance 也是一层合并', () => {
    const draft = createDraft({ name: 'g' })
    addStep(draft, {
      id: 'a',
      advance: { mode: 'action', action: { event: 'click' } },
      allow: { skip: false },
    })
    updateStep(draft, 0, { advance: { mode: 'auto' } })
    updateStep(draft, 0, { allow: { previous: false } })
    expect(draft.steps[0]?.advance).toEqual({ mode: 'auto', action: { event: 'click' } })
    expect(draft.steps[0]?.allow).toEqual({ skip: false, previous: false })
  })

  it('顶层字段直接替换，不会残留旧值', () => {
    const draft = createDraft({ name: 'g' })
    addStep(draft, { id: 'a', placement: 'bottom', content: { title: 't' } })
    updateStep(draft, 0, { placement: 'top' })
    expect(draft.steps[0]?.placement).toBe('top')
  })
})

describe('跨页 next', () => {
  const withNext = (patch: Parameters<typeof setNext>[1]) => {
    const draft = createDraft({ name: 'g' })
    setNext(draft, patch)
    return draft
  }

  it('只填 flow key：导出成一条没有路由的链接（本页接着放）', () => {
    const draft = withNext({ flowKey: 'part-2' })
    expect(toFlow(draft).next).toEqual([{ flowKey: 'part-2' }])
  })

  it('填了路径就带上路径', () => {
    const draft = withNext({ flowKey: 'part-2', route: '/next/settings.html' })
    expect(toFlow(draft).next).toEqual([{ flowKey: 'part-2', route: '/next/settings.html' }])
  })

  it('勾了 carryState 才写这个字段', () => {
    const draft = withNext({ flowKey: 'part-2', carryState: true })
    expect(toFlow(draft).next).toEqual([{ flowKey: 'part-2', carryState: true }])
  })

  it('flow key 清空后整条 next 消失，不留空壳', () => {
    const draft = withNext({ flowKey: 'part-2', route: '/x.html' })
    setNext(draft, { flowKey: '   ' })
    expect(draft.next).toBeUndefined()
    expect(toFlow(draft).next).toBeUndefined()
  })

  it('从 flow 读回来再导出，next 不丢不变', () => {
    const flow = {
      schemaVersion: 1 as const,
      key: 'a',
      version: 1,
      steps: [{ id: 's1', content: { title: 't' } }],
      next: [{ flowKey: 'b', route: '/b.html', carryState: true }],
    }
    expect(toFlow(fromFlow(flow)).next).toEqual(flow.next)
  })
})

describe('buildSnippet', () => {
  const seeded = createDraft({ key: 'demo-key', name: '演示流程' })
  addStep(seeded, { id: 's1', content: { title: '第一步' } })
  addStep(seeded, { id: 's2', content: { title: '第二步' } })
  const flow = toFlow(seeded)

  it('输出带版本号的 CDN 标签与启动代码', () => {
    const snippet = buildSnippet(flow, '9.9.9')
    expect(snippet).toContain('https://unpkg.com/@liuqinhang/taplu@9.9.9/dist/taplu.css')
    expect(snippet).toContain('https://unpkg.com/@liuqinhang/taplu@9.9.9/dist/taplu.iife.js')
    expect(snippet).toContain('TapLu.createGuide({')
    expect(snippet).toContain('TapLu.createLocalStore({ flows: [flow] })')
    expect(snippet).toContain('guide.startOnce(flow.key)')
  })

  it('内联的 JSON 能解析回原来的流程', () => {
    const snippet = buildSnippet(flow, '9.9.9')
    const start = snippet.indexOf('const flow = ') + 'const flow = '.length
    const marker = snippet.indexOf('  const guide = ')
    const stop = snippet.lastIndexOf(';', marker)
    expect(JSON.parse(snippet.slice(start, stop))).toEqual(flow)
  })
})
