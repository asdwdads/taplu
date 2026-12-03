import { hitLevelLabel, type FlowValidation, type GuideStep, type HitStatsRow } from '@liuqinhang/taplu'
import { stepLabel, targetLabel, type BuilderDraft } from './draft'

/**
 * 配置台面板：仅使用原生 DOM，不依赖框架。
 *
 * 三条约束：
 *   1. 所有用户输入经 textContent / value 写入，不拼接 innerHTML，避免粘贴的 JSON 被执行；
 *   2. 面板不保存状态，草稿只存在于 BuilderDraft 中，面板仅负责渲染与转发事件；
 *   3. 预览期间整块收起，否则会覆盖在 driver.js 的遮罩之上。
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
  /** 拖拽排序：把 from 放到 to 的位置 */
  moveTo(from: number, to: number): void
  remove(index: number): void
  undo(): void
  redo(): void
  canUndo(): boolean
  canRedo(): boolean
  setMeta(patch: { key?: string; name?: string; nextFlowKey?: string; nextRoute?: string; nextCarry?: boolean }): void
  /** 保存到宿主：由 createBuilder({ onSave }) 提供实现 */
  save(): Promise<void>
  addCentered(): void
  exportJson(): string
  /** 草稿的播放前检查，用于在保存前把结构问题摆出来 */
  validate(): FlowValidation
  /** 生成可直接粘贴进页面的接入片段（含 CDN 标签与启动代码） */
  snippet(): string
  importJson(text: string): string | null
  /** 锚点健康度统计（来自预览时的命中上报） */
  hits(): HitStatsRow[]
  /** 清空锚点健康度统计 */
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
  ['skip', '单击跳过'],
  ['block', '拦截（仅可点击锚点）'],
]

const ON_MISS: Array<[string, string]> = [
  ['skip', '跳过该步骤'],
  ['center', '居中显示'],
  ['abort', '中止引导流程'],
]

const ADVANCE_EVENTS: Array<[string, string]> = [
  ['click', '点击'],
  ['input', '输入'],
  ['change', '变更'],
  ['navigate', '路由跳转'],
]

const TIMEOUT_ACTIONS: Array<[string, string]> = [
  ['skip', '跳过'],
  ['hint', '提示后再等待一轮'],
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

export function createPanel(core: PanelCore, options: { floating?: boolean } = {}): Panel {
  const root = mk('aside', 'taplu-builder')
  root.setAttribute('data-taplu-builder', '')
  if (options.floating) root.classList.add('is-floating')

  const head = mk('header', 'tb-head')
  const title = mk('div', 'tb-title')
  title.append(mk('strong', undefined, '踏路 · 配置台'), mk('span', 'tb-ver', '0.1'))
  const logOccluded = (): void => {
    try {
      const where = options.floating ? '右下角「踏路」圆钮' : '右侧「踏路」把手'
      console.info(`[TapLu builder] 配置台已收起，点${where}可重新打开`)
    } catch {
      /* 忽略：日志能力缺失不影响收起 */
    }
  }

  // 收起后的重开入口必须挂在抽屉之外：抽屉整体被 translateX(100%) 移出屏幕，
  // 挂在里面会跟着移出去，用户就再也找不到入口。
  const handle = mk('button', 'taplu-builder-handle', '踏路')
  handle.type = 'button'
  handle.setAttribute('aria-label', '打开配置台')
  if (options.floating) handle.classList.add('is-floating')
  const setCollapsed = (on: boolean): void => {
    root.classList.toggle('is-collapsed', on)
    handle.classList.toggle('is-on', on)
    handle.setAttribute('aria-expanded', on ? 'false' : 'true')
    if (on && !handle.isConnected) document.body.append(handle)
    if (on) logOccluded()
  }
  handle.addEventListener('click', () => setCollapsed(false))

  const closeBtn = mk('button', 'tb-icon', '收起')
  closeBtn.type = 'button'
  closeBtn.addEventListener('click', () => setCollapsed(true))
  head.append(title, closeBtn)

  const meta = mk('div', 'tb-meta')
  const nameInput = mk('input', 'tb-input')
  nameInput.placeholder = '流程名称'
  nameInput.addEventListener('input', () => core.setMeta({ name: nameInput.value }))
  const keyInput = mk('input', 'tb-input')
  keyInput.placeholder = 'flow key'
  keyInput.addEventListener('input', () => core.setMeta({ key: keyInput.value }))
  const nextFlowInput = mk('input', 'tb-input')
  nextFlowInput.placeholder = '下一页的流程 key'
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
    mk('span', 'tb-next-title', '流程结束后继续下一页'),
    fieldRow('下一页流程 key', nextFlowInput, '留空表示到此结束'),
    fieldRow('下一页路径', nextRouteInput, '留空表示在本页继续'),
    nextHead,
  )
  meta.append(
    fieldRow('流程名称', nameInput),
    fieldRow('flow key', keyInput, '同一页面存在多条流程时据此区分'),
    nextBox,
  )

  // 保存前检查：错误＝这一步一定播不出来，提醒＝能播但多半不是本意。
  // 常驻在名称区下方，作者改一处就能看见它减少，不必等到保存失败。
  const issues = mk('div', 'tb-issues')
  issues.hidden = true
  const issuesHead = mk('div', 'tb-issues-head')
  const issuesBody = mk('ul', 'tb-issues-list')
  issues.append(issuesHead, issuesBody)

  const actions = mk('div', 'tb-actions')
  const mkAction = (label: string, op: string, primary = false): HTMLButtonElement => {
    const btn = mk('button', primary ? 'tb-btn primary' : 'tb-btn', label)
    btn.type = 'button'
    btn.dataset.op = op
    return btn
  }
  const undoBtn = mkAction('撤销', 'undo')
  const redoBtn = mkAction('重做', 'redo')
  undoBtn.disabled = true
  redoBtn.disabled = true

  actions.append(
    mkAction('保存', 'save', true),
    mkAction('拾取锚点', 'pick', true),
    mkAction('居中步骤', 'add-centered'),
    mkAction('预览', 'preview'),
    mkAction('停止', 'stop'),
    undoBtn,
    redoBtn,
    mkAction('清空', 'clear'),
    mkAction('锚点健康度', 'toggle-hits'),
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
  const snippetBtn = mk('button', 'tb-btn primary', '复制接入代码')
  snippetBtn.type = 'button'
  snippetBtn.dataset.op = 'copy-snippet'
  jsonActions.append(copyBtn, importBtn, snippetBtn)
  jsonBox.append(jsonPre, jsonActions)

  const hitsBox = mk('details', 'tb-hits')
  hitsBox.append(mk('summary', undefined, '锚点健康度'))
  const hitsHint = mk(
    'p',
    'tb-hits-hint',
    '预览时记录每一步的命中顺位。首选候选未命中、改由后续候选命中的步骤排在前列。页面表现无差异，此处可见。',
  )
  const hitsBody = mk('div', 'tb-hits-body')
  const hitsActions = mk('div', 'tb-json-actions')
  const clearHitsBtn = mk('button', 'tb-btn', '清空统计')
  clearHitsBtn.type = 'button'
  clearHitsBtn.dataset.op = 'clear-hits'
  hitsActions.append(clearHitsBtn)
  hitsBox.append(hitsHint, hitsBody, hitsActions)

  root.append(head, meta, issues, actions, notice, list, form, hitsBox, jsonBox)

  let formIndex = -1

  const renderList = (): void => {
    list.textContent = ''
    if (core.draft.steps.length === 0) {
      const empty = mk('li', 'tb-empty', '暂无步骤。使用「拾取锚点」从页面选取，或使用「居中步骤」添加纯文字步骤。')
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

      item.draggable = true
      item.dataset.dragIndex = String(index)
      item.append(main, ops)
      list.append(item)
    })

    undoBtn.disabled = !core.canUndo()
    redoBtn.disabled = !core.canRedo()

    const link = core.draft.next
    if (link?.flowKey) {
      const where = link.route ? `前往 ${link.route}` : '在本页'
      list.append(mk('li', 'tb-next-hint', `结束后${where}继续「${link.flowKey}」`))
    }
  }

  const renderForm = (): void => {
    form.textContent = ''
    const step = core.draft.steps[core.selected]
    if (!step) {
      form.append(mk('div', 'tb-empty', '选中左侧步骤后可编辑文案与推进方式。'))
      formIndex = -1
      return
    }
    formIndex = core.selected
    const index = core.selected

    const titleInput = mk('input', 'tb-input')
    titleInput.value = step.content?.title ?? ''
    titleInput.placeholder = '用一句话说明该步骤的操作'
    titleInput.addEventListener('input', () => {
      core.update(index, { content: { title: titleInput.value } })
      touch()
    })

    const bodyArea = mk('textarea', 'tb-input tb-textarea')
    bodyArea.rows = 3
    bodyArea.value = step.content?.body ?? ''
    bodyArea.placeholder = '补充说明，可留空'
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
      mk('span', 'tb-target-meta', step.target ? `候选选择器 ${step.target.candidates.length} 条` : '无候选选择器'),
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
    actionHead.append(actionCheck, mk('span', undefined, '仅在用户操作后进入下一步'))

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
      fieldRow('监听事件', eventSelect, '「路由跳转」适用于点击后切换页面的按钮'),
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
      fieldRow('点击其它区域', outside, '「拦截」表示仅可点击高亮区域推进'),
      fieldRow('锚点未命中时', onMiss),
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
    renderIssues()
    renderJson()
  }

  // 命中上报仅包含 stepId，需回到草稿中查找列表里的显示名称；
  // 未填写标题的步骤显示为「第 N 步」，与列表一致。
  const stepTitleOf = (stepId: string): string => {
    const index = core.draft.steps.findIndex((step) => step.id === stepId)
    if (index < 0) return stepId
    return stepLabel(core.draft.steps[index] as GuideStep, index)
  }

  const renderHits = (): void => {
    hitsBody.textContent = ''
    const rows = core.hits()
    if (rows.length === 0) {
      hitsBody.append(mk('p', 'tb-empty', '暂无采样数据，先执行一次预览。'))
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
      const detail = `${row.samples} 次 · 首选命中 ${row.fresh} · 降级 ${row.degraded} · 未命中 ${row.missed}`
      item.append(head, mk('span', 'tb-hit-detail', detail))
      hitsBody.append(item)
    }
  }

  const renderIssues = (): void => {
    const result = core.validate()
    const errors = result.errors
    const warnings = result.warnings
    issuesBody.textContent = ''
    const total = errors.length + warnings.length
    if (total === 0) {
      issues.hidden = true
      return
    }
    issues.hidden = false
    issues.classList.toggle('has-error', errors.length > 0)
    issuesHead.textContent = errors.length > 0
      ? `保存前检查：${errors.length} 处会播不出来${warnings.length > 0 ? `，另有 ${warnings.length} 条提醒` : ''}`
      : `保存前检查：${warnings.length} 条提醒`
    // 只列前 4 条：面板窄，问题再多也不该把整页顶下去
    for (const issue of [...errors, ...warnings].slice(0, 4)) {
      const item = mk('li', 'tb-issue')
      item.append(
        mk('code', 'tb-issue-path', issue.path || '(根)'),
        mk('span', 'tb-issue-text', issue.message),
      )
      issuesBody.append(item)
    }
    if (total > 4) issuesBody.append(mk('li', 'tb-issue tb-issue-more', `还有 ${total - 4} 条，导出 JSON 后用 validateFlow() 查看全部`))
  }

  const refresh = (): void => {
    renderMeta()
    renderIssues()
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

  /** 复制到剪贴板；非安全上下文里 Clipboard API 不可用，退回提示手动复制。 */
  const copyText = (text: string, done: string, failed: string) => {
    void navigator.clipboard?.writeText(text).then(
      () => core.notify(done),
      () => core.notify(failed, 'error'),
    )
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
      case 'undo':
        core.undo()
        return
      case 'redo':
        core.redo()
        return
      case 'save': {
        const btn = opEl as HTMLButtonElement
        btn.disabled = true
        void core.save().finally(() => {
          btn.disabled = false
        })
        return
      }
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
      case 'copy':
        copyText(core.exportJson(), 'JSON 已复制到剪贴板', '复制失败，请手动选中 JSON 复制')
        return
      case 'copy-snippet':
        copyText(core.snippet(), '接入代码已复制：粘贴进页面即可运行', '复制失败，请展开 JSON 手动复制')
        return
      case 'import': {
        const text = window.prompt('粘贴导出的 JSON（将覆盖当前草稿）')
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

  // 拖拽排序：整行可拖，拖到另一行上时互换位置
  let dragFrom = -1
  list.addEventListener('dragstart', (event) => {
    const item = (event.target as HTMLElement | null)?.closest<HTMLElement>('.tb-item')
    if (!item) return
    dragFrom = Number(item.dataset.dragIndex ?? '-1')
    item.classList.add('is-dragging')
    event.dataTransfer?.setData('text/plain', String(dragFrom))
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
  })
  list.addEventListener('dragover', (event) => {
    const item = (event.target as HTMLElement | null)?.closest<HTMLElement>('.tb-item')
    if (!item) return
    event.preventDefault()
    list.querySelectorAll('.tb-item.is-drop').forEach((el) => el.classList.remove('is-drop'))
    item.classList.add('is-drop')
  })
  list.addEventListener('dragleave', (event) => {
    const item = (event.target as HTMLElement | null)?.closest<HTMLElement>('.tb-item')
    item?.classList.remove('is-drop')
  })
  list.addEventListener('drop', (event) => {
    const item = (event.target as HTMLElement | null)?.closest<HTMLElement>('.tb-item')
    if (!item) return
    event.preventDefault()
    item.classList.remove('is-drop')
    const to = Number(item.dataset.dragIndex ?? '-1')
    if (dragFrom >= 0 && to >= 0 && dragFrom !== to) core.moveTo(dragFrom, to)
    dragFrom = -1
  })
  list.addEventListener('dragend', () => {
    dragFrom = -1
    list.querySelectorAll('.tb-item.is-dragging, .tb-item.is-drop').forEach((el) => {
      el.classList.remove('is-dragging', 'is-drop')
    })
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
      handle.remove()
      root.remove()
    },
  }
}
