import { hitLevelLabel, type GuideStep, type HitStatsRow } from 'taplu'
import { stepLabel, targetLabel, type BuilderDraft } from './draft'

/**
 * 配置台的面板：纯 DOM，没有框架。
 *
 * 三条自我约束：
 *   1. 所有用户输入走 textContent / value，不拼 innerHTML —— 贴进来的 JSON 不能变成脚本；
 *   2. 面板自己不留状态，草稿只在 BuilderDraft 里，面板只负责「画」和「把事件转成调用」；
 *   3. 预览时整块收起来，否则它会盖在 driver.js 的遮罩之上。
 */
export interface PanelCore {
  readonly draft: BuilderDraft
  readonly selected: number
  pick(replaceIndex?: number): void
  preview(): void
  stop(): void
  clear(): void
  select(index: number): void
  update(index: number, patch: Partial<GuideStep>): void
  move(index: number, delta: number): void
  remove(index: number): void
  setMeta(patch: { key?: string; name?: string; nextFlowKey?: string; nextRoute?: string; nextCarry?: boolean }): void
  addCentered(): void
  exportJson(): string
  importJson(text: string): string | null
  /** 锚点健康度排行（来自预览时的命中上报） */
  hits(): HitStatsRow[]
  /** 清掉排行榜历史 */
  clearHits(): void
  notify(message: string, kind?: 'info' | 'error'): void
}

export interface Panel {
  readonly root: HTMLElement
  refresh(): void
  setPreviewing(on: boolean): void
  notice(message: string, kind?: 'info' | 'error'): void
  destroy(): void
}

const PLACEMENTS: Array<[string, string]> = [
  ['', '自动'],
  ['top', '上方'],
  ['right', '右侧'],
  ['bottom', '下方'],
  ['left', '左侧'],
]

const OUTSIDE: Array<[string, string]> = [
  ['ignore', '忽略（不响应）'],
  ['skip', '点一下跳过'],
  ['block', '拦下来（必须点目标）'],
]

const ON_MISS: Array<[string, string]> = [
  ['skip', '跳过这一步'],
  ['center', '居中照常显示'],
  ['abort', '中止整条引导'],
]

const ADVANCE_EVENTS: Array<[string, string]> = [
  ['click', '点击'],
  ['input', '输入'],
  ['change', '变更'],
  ['navigate', '路由跳转'],
]

const TIMEOUT_ACTIONS: Array<[string, string]> = [
  ['skip', '跳过'],
  ['hint', '提示后再等一轮'],
  ['abort', '中止'],
]

function mk<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function fieldRow(label: string, control: HTMLElement, hint?: string): HTMLElement {
  const row = mk('label', 'tb-row')
  row.append(mk('span', 'tb-row-label', label), control)
  if (hint) row.append(mk('span', 'tb-row-hint', hint))
  return row
}

function selectOf(
  options: Array<[string, string]>,
  value: string,
  onChange: (value: string) => void,
): HTMLSelectElement {
  const select = mk('select', 'tb-input')
  for (const [val, label] of options) {
    const option = mk('option', undefined, label)
    option.value = val
    select.append(option)
  }
  select.value = value
  select.addEventListener('change', () => onChange(select.value))
  return select
}

export function createPanel(core: PanelCore): Panel {
  const root = mk('aside', 'taplu-builder')
  root.setAttribute('data-taplu-builder', '')

  const head = mk('header', 'tb-head')
  const title = mk('div', 'tb-title')
  title.append(mk('strong', undefined, '踏路 · 配置台'), mk('span', 'tb-ver', '0.1'))
  const closeBtn = mk('button', 'tb-icon', '收起')
  closeBtn.type = 'button'
  closeBtn.addEventListener('click', () => root.classList.add('is-collapsed'))
  head.append(title, closeBtn)

  const reopen = mk('button', 'tb-reopen', '踏路')
  reopen.type = 'button'
  reopen.addEventListener('click', () => root.classList.remove('is-collapsed'))

  const meta = mk('div', 'tb-meta')
  const nameInput = mk('input', 'tb-input')
  nameInput.placeholder = '引导名称'
  nameInput.addEventListener('input', () => core.setMeta({ name: nameInput.value }))
  const keyInput = mk('input', 'tb-input')
  keyInput.placeholder = 'flow key'
  keyInput.addEventListener('input', () => core.setMeta({ key: keyInput.value }))
  const nextFlowInput = mk('input', 'tb-input')
  nextFlowInput.placeholder = '下一页的 flow key'
  nextFlowInput.addEventListener('input', () => core.setMeta({ nextFlowKey: nextFlowInput.value }))
  const nextRouteInput = mk('input', 'tb-input')
  nextRouteInput.placeholder = '例如 /next/settings.html'
  nextRouteInput.addEventListener('input', () => core.setMeta({ nextRoute: nextRouteInput.value }))
  const nextCarry = mk('input')
  nextCarry.type = 'checkbox'
  nextCarry.addEventListener('change', () => core.setMeta({ nextCarry: nextCarry.checked }))
  const nextBox = mk('div', 'tb-next')
  const nextHead = mk('label', 'tb-check')
  nextHead.append(nextCarry, mk('span', undefined, '带上本页状态（carryState）'))
  nextBox.append(
    mk('span', 'tb-next-title', '走完之后接着教下一页'),
    fieldRow('下一页 flow key', nextFlowInput, '留空＝到此结束'),
    fieldRow('下一页路径', nextRouteInput, '留空＝就在本页接着放'),
    nextHead,
  )
  meta.append(
    fieldRow('引导名称', nameInput),
    fieldRow('flow key', keyInput, '同一页面有两条引导时用来区分'),
    nextBox,
  )

  const actions = mk('div', 'tb-actions')
  const mkAction = (label: string, op: string, primary = false): HTMLButtonElement => {
    const btn = mk('button', primary ? 'tb-btn primary' : 'tb-btn', label)
    btn.type = 'button'
    btn.dataset.op = op
    return btn
  }
  actions.append(
    mkAction('拾取元素', 'pick', true),
    mkAction('居中卡片', 'add-centered'),
    mkAction('预览', 'preview'),
    mkAction('停止', 'stop'),
    mkAction('清空', 'clear'),
    mkAction('健康度', 'toggle-hits'),
  )

  const notice = mk('p', 'tb-notice')
  notice.hidden = true

  const list = mk('ol', 'tb-list')
  const form = mk('div', 'tb-form')

  const jsonBox = mk('details', 'tb-json')
  jsonBox.append(mk('summary', undefined, '导出的 JSON'))
  const jsonPre = mk('pre', 'tb-json-body')
  const jsonActions = mk('div', 'tb-json-actions')
  const copyBtn = mk('button', 'tb-btn', '复制')
  copyBtn.type = 'button'
  copyBtn.dataset.op = 'copy'
  const importBtn = mk('button', 'tb-btn', '粘贴导入')
  importBtn.type = 'button'
  importBtn.dataset.op = 'import'
  jsonActions.append(copyBtn, importBtn)
  jsonBox.append(jsonPre, jsonActions)

  const hitsBox = mk('details', 'tb-hits')
  hitsBox.append(mk('summary', undefined, '锚点健康度'))
  const hitsHint = mk(
    'p',
    'tb-hits-hint',
    '预览时每步都会记「第几顺位命中」。首选失效却靠兜底撑住的步骤会排在上面——页面看不出来，这份排行看得出来。',
  )
  const hitsBody = mk('div', 'tb-hits-body')
  const hitsActions = mk('div', 'tb-json-actions')
  const clearHitsBtn = mk('button', 'tb-btn', '清掉排行')
  clearHitsBtn.type = 'button'
  clearHitsBtn.dataset.op = 'clear-hits'
  hitsActions.append(clearHitsBtn)
  hitsBox.append(hitsHint, hitsBody, hitsActions)

  root.append(reopen, head, meta, actions, notice, list, form, hitsBox, jsonBox)

  let formIndex = -1

  const renderList = (): void => {
    list.textContent = ''
    if (core.draft.steps.length === 0) {
      const empty = mk('li', 'tb-empty', '还没有步骤。点「拾取元素」从页面上选，或「居中卡片」加一个纯文字步骤。')
      list.append(empty)
    }
    core.draft.steps.forEach((step, index) => {
      const item = mk('li', index === core.selected ? 'tb-item on' : 'tb-item')
      item.dataset.index = String(index)

      const main = mk('button', 'tb-item-main')
      main.type = 'button'
      main.dataset.op = 'select'
      main.dataset.index = String(index)
      main.append(
        mk('span', 'tb-item-no', String(index + 1)),
        mk('span', 'tb-item-title', stepLabel(step, index)),
        mk('span', 'tb-item-target', targetLabel(step)),
      )

      const ops = mk('div', 'tb-item-ops')
      const op = (label: string, act: string, disabled = false): HTMLButtonElement => {
        const btn = mk('button', 'tb-icon', label)
        btn.type = 'button'
        btn.dataset.op = act
        btn.dataset.index = String(index)
        btn.disabled = disabled
        return btn
      }
      ops.append(op('↑', 'up', index === 0), op('↓', 'down', index === core.draft.steps.length - 1), op('✕', 'remove'))

      item.append(main, ops)
      list.append(item)
    })

    const link = core.draft.next
    if (link?.flowKey) {
      const where = link.route ? `到 ${link.route}` : '在本页'
      list.append(mk('li', 'tb-next-hint', `走完这几步 → ${where}接着放「${link.flowKey}」`))
    }
  }

  const renderForm = (): void => {
    form.textContent = ''
    const step = core.draft.steps[core.selected]
    if (!step) {
      form.append(mk('div', 'tb-empty', '选中左侧一条步骤即可编辑文案与推进方式。'))
      formIndex = -1
      return
    }
    formIndex = core.selected
    const index = core.selected

    const titleInput = mk('input', 'tb-input')
    titleInput.value = step.content?.title ?? ''
    titleInput.placeholder = '一句话说清这一步要做什么'
    titleInput.addEventListener('input', () => {
      core.update(index, { content: { title: titleInput.value } })
      touch()
    })

    const bodyArea = mk('textarea', 'tb-input tb-textarea')
    bodyArea.rows = 3
    bodyArea.value = step.content?.body ?? ''
    bodyArea.placeholder = '补充说明（可留空）'
    bodyArea.addEventListener('input', () => {
      core.update(index, { content: { body: bodyArea.value } })
      touch()
    })

    const placement = selectOf(PLACEMENTS, step.placement ?? '', (value) => {
      core.update(index, { placement: (value || undefined) as GuideStep['placement'] })
      touch()
    })

    const targetRow = mk('div', 'tb-target')
    targetRow.append(
      mk('span', 'tb-target-text', targetLabel(step)),
      mk('span', 'tb-target-meta', step.target ? `候选 ${step.target.candidates.length} 条` : '无候选'),
    )
    const repick = mk('button', 'tb-btn', '重新拾取')
    repick.type = 'button'
    repick.addEventListener('click', () => core.pick(index))
    targetRow.append(repick)

    const actionWrap = mk('div', 'tb-action-box')
    const actionCheck = mk('input')
    actionCheck.type = 'checkbox'
    actionCheck.checked = step.advance?.mode === 'action'
    const actionHead = mk('label', 'tb-check')
    actionHead.append(actionCheck, mk('span', undefined, '必须真操作后才进入下一步'))

    const eventSelect = selectOf(
      ADVANCE_EVENTS,
      step.advance?.action?.event ?? 'click',
      (value) => {
        core.update(index, {
          advance: {
            mode: 'action',
            action: {
              event: value as 'click' | 'input' | 'change' | 'navigate',
              timeoutMs: step.advance?.action?.timeoutMs ?? 20000,
              onTimeout: step.advance?.action?.onTimeout ?? 'skip',
            },
          },
        })
        touch()
      },
    )
    const timeoutInput = mk('input', 'tb-input')
    timeoutInput.type = 'number'
    timeoutInput.min = '1000'
    timeoutInput.step = '1000'
    timeoutInput.value = String(step.advance?.action?.timeoutMs ?? 20000)
    timeoutInput.addEventListener('change', () => {
      core.update(index, {
        advance: {
          mode: 'action',
          action: {
            event: (step.advance?.action?.event ?? 'click') as 'click' | 'input' | 'change' | 'navigate',
            timeoutMs: Math.max(1000, Number(timeoutInput.value) || 20000),
            onTimeout: step.advance?.action?.onTimeout ?? 'skip',
          },
        },
      })
      touch()
    })
    const timeoutSelect = selectOf(TIMEOUT_ACTIONS, step.advance?.action?.onTimeout ?? 'skip', (value) => {
      core.update(index, {
        advance: {
          mode: 'action',
          action: {
            event: (step.advance?.action?.event ?? 'click') as 'click' | 'input' | 'change' | 'navigate',
            timeoutMs: step.advance?.action?.timeoutMs ?? 20000,
            onTimeout: value as 'skip' | 'hint' | 'abort',
          },
        },
      })
      touch()
    })

    actionCheck.addEventListener('change', () => {
      if (actionCheck.checked) {
        const keep = step.advance?.action
        core.update(index, {
          advance: {
            mode: 'action',
            action: keep ?? { event: 'click', timeoutMs: 20000, onTimeout: 'skip' },
          },
        })
      } else {
        core.update(index, { advance: { mode: 'click' } })
      }
      renderForm()
      touch()
    })

    actionWrap.append(
      actionHead,
      fieldRow('监听事件', eventSelect, '「路由跳转」适合点完会换页的按钮'),
      fieldRow('超时（毫秒）', timeoutInput),
      fieldRow('超时后', timeoutSelect),
    )

    const allowBox = mk('div', 'tb-allow')
    const mkCheck = (
      label: string,
      checked: boolean,
      onChange: (value: boolean) => void,
    ): HTMLLabelElement => {
      const wrap = mk('label', 'tb-check')
      const input = mk('input')
      input.type = 'checkbox'
      input.checked = checked
      input.addEventListener('change', () => onChange(input.checked))
      wrap.append(input, mk('span', undefined, label))
      return wrap
    }
    allowBox.append(
      mkCheck('允许跳过', step.allow?.skip !== false, (value) => {
        core.update(index, { allow: { skip: value } })
        touch()
      }),
      mkCheck('显示上一步', step.allow?.previous !== false, (value) => {
        core.update(index, { allow: { previous: value } })
        touch()
      }),
      mkCheck('允许关闭', step.allow?.close !== false, (value) => {
        core.update(index, { allow: { close: value } })
        touch()
      }),
    )

    const outside = selectOf(OUTSIDE, step.allow?.clickOutside ?? 'ignore', (value) => {
      core.update(index, {
        allow: { clickOutside: value as 'ignore' | 'skip' | 'block' },
      })
      touch()
    })

    const onMiss = selectOf(ON_MISS, step.onMiss ?? 'skip', (value) => {
      core.update(index, { onMiss: value as 'skip' | 'center' | 'abort' })
      touch()
    })

    form.append(
      mk('div', 'tb-form-title', `第 ${index + 1} 步`),
      fieldRow('标题', titleInput),
      fieldRow('正文', bodyArea),
      fieldRow('气泡位置', placement),
      targetRow,
      actionWrap,
      mk('div', 'tb-form-title', '允许的操作'),
      allowBox,
      fieldRow('点击其它区域', outside, '「拦下来」= 只能点高亮区域才能前进'),
      fieldRow('目标找不到时', onMiss),
    )
  }

  const renderJson = (): void => {
    jsonPre.textContent = core.exportJson()
  }

  const renderMeta = (): void => {
    if (document.activeElement !== nameInput) nameInput.value = core.draft.name
    if (document.activeElement !== keyInput) keyInput.value = core.draft.key
    const link = core.draft.next
    if (document.activeElement !== nextFlowInput) nextFlowInput.value = link?.flowKey ?? ''
    if (document.activeElement !== nextRouteInput) nextRouteInput.value = link?.route ?? ''
    nextCarry.checked = link?.carryState === true
  }

  const touch = (): void => {
    renderList()
    renderJson()
  }

  // 命中上报里只有 stepId，得翻回草稿拿「作者看到的那个名字」；
  // 没填标题的步骤用「第 N 步」兜底，作者在列表里看到的就是这个。
  const stepTitleOf = (stepId: string): string => {
    const index = core.draft.steps.findIndex((step) => step.id === stepId)
    if (index < 0) return stepId
    return stepLabel(core.draft.steps[index] as GuideStep, index)
  }

  const renderHits = (): void => {
    hitsBody.textContent = ''
    const rows = core.hits()
    if (rows.length === 0) {
      hitsBody.append(mk('p', 'tb-empty', '还没有采样。点「预览」走一遍，回来这里看哪几步正在靠兜底。'))
      return
    }
    for (const row of rows) {
      const risky = row.missed > 0 || row.degraded > 0
      const item = mk('div', risky ? 'tb-hit risky' : 'tb-hit')
      const head = mk('div', 'tb-hit-head')
      head.append(
        mk('strong', undefined, stepTitleOf(row.stepId)),
        mk('span', 'tb-hit-level', hitLevelLabel(row.worstLevel)),
      )
      const detail = `${row.samples} 次 · 首选 ${row.fresh} · 兜底 ${row.degraded} · 落空 ${row.missed}`
      item.append(head, mk('span', 'tb-hit-detail', detail))
      hitsBody.append(item)
    }
  }

  const refresh = (): void => {
    renderMeta()
    renderList()
    if (formIndex !== core.selected || form.childElementCount === 0) renderForm()
    renderHits()
    renderJson()
  }

  const onNotice = (message: string, kind: 'info' | 'error'): void => {
    notice.textContent = message
    notice.hidden = !message
    notice.classList.toggle('is-error', kind === 'error')
    if (message) {
      window.setTimeout(() => {
        if (notice.textContent === message) notice.hidden = true
      }, 3200)
    }
  }

  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null
    const opEl = target?.closest<HTMLElement>('[data-op]')
    if (!opEl) return
    const op = opEl.dataset.op
    const index = opEl.dataset.index ? Number(opEl.dataset.index) : -1

    switch (op) {
      case 'pick':
        core.pick()
        return
      case 'add-centered':
        core.addCentered()
        return
      case 'preview':
        core.preview()
        return
      case 'stop':
        core.stop()
        return
      case 'clear':
        core.clear()
        return
      case 'toggle-hits':
        hitsBox.open = !hitsBox.open
        if (hitsBox.open) renderHits()
        return
      case 'clear-hits':
        core.clearHits()
        renderHits()
        return
      case 'select':
        core.select(index)
        return
      case 'up':
        core.move(index, -1)
        return
      case 'down':
        core.move(index, 1)
        return
      case 'remove':
        core.remove(index)
        return
      case 'copy': {
        const text = core.exportJson()
        void navigator.clipboard?.writeText(text).then(
          () => core.notify('JSON 已复制到剪贴板'),
          () => core.notify('复制失败，请手动选中 JSON 复制', 'error'),
        )
        return
      }
      case 'import': {
        const text = window.prompt('把导出的 JSON 粘进来（会覆盖当前草稿）')
        if (text === null) return
        const error = core.importJson(text)
        if (error) core.notify(error, 'error')
        else core.notify('已导入')
        return
      }
      default:
        return
    }
  })

  renderMeta()
  renderHits()
  renderJson()

  return {
    root,
    refresh,
    setPreviewing(on: boolean): void {
      root.classList.toggle('is-previewing', on)
    },
    notice: onNotice,
    destroy(): void {
      root.remove()
    },
  }
}
