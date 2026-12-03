import { describe, expect, it } from 'vitest'
import { formatIssues, validateFlow } from './validate'
import type { GuideFlow } from './types'

function flow(patch: Record<string, unknown> = {}): GuideFlow {
  return {
    schemaVersion: 1,
    key: 'demo',
    version: 1,
    steps: [
      {
        id: 's1',
        content: { title: '第一步', body: '说明文字' },
        target: { candidates: [{ kind: 'attr', expr: '[data-guide="upload"]', weight: 100 }] },
      },
    ],
    ...patch,
  } as GuideFlow
}

function paths(result: ReturnType<typeof validateFlow>): string[] {
  return [...result.errors, ...result.warnings].map((issue) => issue.path)
}

describe('validateFlow：合法流程', () => {
  it('最小可用流程通过，并原样带回 flow', () => {
    const input = flow()
    const result = validateFlow(input)
    expect(result.ok).toBe(true)
    expect(result.errors).toHaveLength(0)
    expect(result.flow).toBe(input)
  })

  it('居中步骤（无 target）不算问题', () => {
    const result = validateFlow(
      flow({ steps: [{ id: 'intro', content: { title: '欢迎' } }, { id: 's2', content: { title: '二' } }] }),
    )
    expect(result.ok).toBe(true)
    expect(result.warnings).toHaveLength(0)
  })
})

describe('validateFlow：整体结构', () => {
  it('非对象直接判错', () => {
    for (const bad of [null, undefined, 'flow', 42, []]) {
      const result = validateFlow(bad)
      expect(result.ok).toBe(false)
      expect(result.errors[0]?.message).toContain('必须是一个对象')
    }
  })

  it('steps 不是数组', () => {
    const result = validateFlow(flow({ steps: { 0: {} } }))
    expect(result.ok).toBe(false)
    expect(paths(result)).toContain('steps')
  })

  it('steps 为空数组', () => {
    const result = validateFlow(flow({ steps: [] }))
    expect(result.ok).toBe(false)
    expect(result.errors[0]?.message).toContain('不能为空')
  })

  it('缺 key', () => {
    const result = validateFlow(flow({ key: undefined }))
    expect(result.ok).toBe(false)
    expect(paths(result)).toContain('key')
  })

  it('version 不是数字', () => {
    const result = validateFlow(flow({ version: '1' }))
    expect(paths(result)).toContain('version')
  })
})

describe('validateFlow：步骤', () => {
  it('步骤不是对象', () => {
    const result = validateFlow(flow({ steps: ['s1'] }))
    expect(result.ok).toBe(false)
    expect(paths(result)).toContain('steps[0]')
  })

  it('id 重复按错误处理并指出重复位置', () => {
    const result = validateFlow(
      flow({
        steps: [
          { id: 'dup', content: { title: 'a' } },
          { id: 'dup', content: { title: 'b' } },
        ],
      }),
    )
    expect(result.ok).toBe(false)
    const issue = result.errors.find((item) => item.path === 'steps[1].id')
    expect(issue?.message).toContain('steps[0]')
  })

  it('content 写成字符串会被拦下', () => {
    const result = validateFlow(flow({ steps: [{ id: 's1', content: '第一段说明' }] }))
    expect(result.ok).toBe(false)
    expect(paths(result)).toContain('steps[0].content')
  })

  it('blocks 类型非法', () => {
    const result = validateFlow(
      flow({ steps: [{ id: 's1', content: { blocks: [{ type: 'gif', src: 'a.gif' }] } }] }),
    )
    expect(result.ok).toBe(false)
    expect(paths(result)).toContain('steps[0].content.blocks[0].type')
  })

  it('文本区块缺 text', () => {
    const result = validateFlow(flow({ steps: [{ id: 's1', content: { blocks: [{ type: 'text' }] } }] }))
    expect(result.ok).toBe(false)
    expect(paths(result)).toContain('steps[0].content.blocks[0]')
  })
})

describe('validateFlow：锚点', () => {
  it('candidates 为空时给提醒而不是错误', () => {
    const result = validateFlow(flow({ steps: [{ id: 's1', target: { candidates: [] } }] }))
    expect(result.ok).toBe(true)
    expect(paths(result)).toContain('steps[0].target.candidates')
  })

  it('kind 非法直接判错', () => {
    const result = validateFlow(
      flow({ steps: [{ id: 's1', target: { candidates: [{ kind: 'xpath', expr: '//div' }] } }] }),
    )
    expect(result.ok).toBe(false)
    expect(paths(result)).toContain('steps[0].target.candidates[0].kind')
  })

  it('attr 漏方括号、id 带井号都提示', () => {
    const result = validateFlow(
      flow({
        steps: [
          {
            id: 's1',
            target: { candidates: [{ kind: 'attr', expr: 'data-guide="x"' }] },
          },
          {
            id: 's2',
            target: { candidates: [{ kind: 'id', expr: '#upload' }] },
          },
        ],
      }),
    )
    expect(result.ok).toBe(true)
    const messages = result.warnings.map((item) => item.message).join('\n')
    expect(messages).toContain('属性选择器')
    expect(messages).toContain('不要带 #')
  })
})

describe('validateFlow：推进条件', () => {
  it('mode 为 action 却没给 action', () => {
    const result = validateFlow(flow({ steps: [{ id: 's1', advance: { mode: 'action' } }] }))
    expect(result.ok).toBe(false)
    expect(paths(result)).toContain('steps[0].advance.action')
  })

  it('事件名写错', () => {
    const result = validateFlow(
      flow({ steps: [{ id: 's1', advance: { mode: 'action', action: { event: 'clicked' } } }] }),
    )
    expect(result.ok).toBe(false)
    expect(paths(result)).toContain('steps[0].advance.action.event')
  })

  it('mode 非法', () => {
    const result = validateFlow(flow({ steps: [{ id: 's1', advance: { mode: 'manual' } }] }))
    expect(result.ok).toBe(false)
    expect(paths(result)).toContain('steps[0].advance.mode')
  })

  it('allow.clickOutside 非法', () => {
    const result = validateFlow(flow({ steps: [{ id: 's1', allow: { clickOutside: 'close' } }] }))
    expect(result.ok).toBe(false)
    expect(paths(result)).toContain('steps[0].allow.clickOutside')
  })
})

describe('validateFlow：跨页', () => {
  it('route.path 为空', () => {
    const result = validateFlow(flow({ steps: [{ id: 's1', route: { path: '' } }] }))
    expect(result.ok).toBe(false)
    expect(paths(result)).toContain('steps[0].route.path')
  })

  it('每一步都写了 route 时提醒「其他页面不会出现」', () => {
    const result = validateFlow(
      flow({
        steps: [
          { id: 'a', route: { path: '/next/create' }, content: { title: 'a' } },
          { id: 'b', route: { path: '/next/settings' }, content: { title: 'b' } },
        ],
      }),
    )
    expect(result.ok).toBe(true)
    expect(result.warnings.some((item) => item.path === 'steps')).toBe(true)
  })
})

describe('formatIssues', () => {
  it('把错误与提醒排成多行文本', () => {
    const result = validateFlow({ steps: 'bad' })
    const text = formatIssues(result)
    expect(text).toContain('[错误]')
    expect(text.split('\n').length).toBeGreaterThan(0)
  })
})
