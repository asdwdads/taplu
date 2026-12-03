import { describe, expect, it, vi } from 'vitest'

import { createPanel, type PanelCore } from './panel'
import { createDraft } from './draft'
import type { FlowValidation } from '@liuqinhang/taplu'

function result(patch: Partial<FlowValidation> = {}): FlowValidation {
  return { ok: true, errors: [], warnings: [], ...patch }
}

function makeCore(validation: FlowValidation = result()): PanelCore {
  return {
    draft: createDraft(),
    selected: 0,
    pick: vi.fn(),
    preview: vi.fn(),
    stop: vi.fn(),
    clear: vi.fn(),
    select: vi.fn(),
    update: vi.fn(),
    move: vi.fn(),
    moveTo: vi.fn(),
    remove: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    canUndo: () => false,
    canRedo: () => false,
    setMeta: vi.fn(),
    save: vi.fn(async () => undefined),
    addCentered: vi.fn(),
    exportJson: () => '{}',
    validate: () => validation,
    snippet: () => '',
    importJson: () => null,
    hits: () => [],
    clearHits: vi.fn(),
    notify: vi.fn(),
  }
}

function pick(root: HTMLElement, selector: string): HTMLElement {
  const element = root.querySelector(selector)
  if (!element) throw new Error(`未找到 ${selector}`)
  return element as HTMLElement
}

describe('配置台的保存前检查', () => {
  it('没有问题时不占位置', () => {
    const panel = createPanel(makeCore())
    panel.refresh()
    expect(pick(panel.root, '.tb-issues').hidden).toBe(true)
    panel.destroy()
  })

  it('有错误时显示红色区域，并说明有几处播不出来', () => {
    const panel = createPanel(
      makeCore(
        result({
          ok: false,
          errors: [
            { path: 'steps[0].content', message: 'content 必须是对象', level: 'error' },
            { path: 'steps[1].advance.action', message: 'mode 是 action 时必须提供 action', level: 'error' },
          ],
          warnings: [{ path: 'version', message: '缺少 version', level: 'warning' }],
        }),
      ),
    )
    panel.refresh()

    const box = pick(panel.root, '.tb-issues')
    expect(box.hidden).toBe(false)
    expect(box.classList.contains('has-error')).toBe(true)
    expect(pick(panel.root, '.tb-issues-head').textContent).toContain('2 处会播不出来')
    expect(pick(panel.root, '.tb-issues-head').textContent).toContain('1 条提醒')
    expect(panel.root.querySelectorAll('.tb-issue').length).toBe(3)
    expect(pick(panel.root, '.tb-issue-path').textContent).toBe('steps[0].content')
    panel.destroy()
  })

  it('只有提醒时不标红', () => {
    const panel = createPanel(
      makeCore(result({ warnings: [{ path: 'version', message: '缺少 version', level: 'warning' }] })),
    )
    panel.refresh()

    const box = pick(panel.root, '.tb-issues')
    expect(box.hidden).toBe(false)
    expect(box.classList.contains('has-error')).toBe(false)
    expect(panel.root.textContent).toContain('1 条提醒')
    panel.destroy()
  })

  it('超过四条时折叠成「还有 N 条」', () => {
    const many = Array.from({ length: 6 }, (_, index) => ({
      path: `steps[${index}].id`,
      message: '缺少 id',
      level: 'error' as const,
    }))
    const panel = createPanel(makeCore(result({ ok: false, errors: many })))
    panel.refresh()

    expect(panel.root.querySelectorAll('.tb-issue').length).toBe(5) // 4 条 + 折叠行
    expect(panel.root.textContent).toContain('还有 2 条')
    panel.destroy()
  })
})
