import type { GuideFlow } from './types'

/**
 * 流程校验：在播放之前把「写错的 JSON」找出来。
 *
 * 存在的理由：引导写错时最糟的结果不是报错，而是**安静地什么都不发生**——
 * 选择器拼错就整步跳过，事件名拼错就永远等不到，步骤 id 重复就悄悄覆盖。
 * 手写 JSON、或让模型按文档生成 JSON 时，这类错误出现概率远高于运行时异常。
 *
 * 设计原则：
 * 1. 纯函数，不碰 DOM，不读写存储，可在浏览器、Node、CI 里跑；
 * 2. 只报告，不修改入参——校验结果由调用方决定怎么用；
 * 3. error 表示「这一步一定播不出来或整条流程播不了」，warning 表示「能播，但多半不是作者想要的样子」。
 */

export type FlowIssueLevel = 'error' | 'warning'

export interface FlowIssue {
  /** 出问题的位置，形如 steps[2].target.candidates[0].kind */
  path: string
  /** 中文说明，直接可以展示给作者 */
  message: string
  level: FlowIssueLevel
}

export interface FlowValidation {
  ok: boolean
  /** 阻断性问题：整条流程无法正常播完 */
  errors: FlowIssue[]
  /** 非阻断问题：能跑，但结果可能不是作者想要的 */
  warnings: FlowIssue[]
  /** 校验通过时原样返回入参（不做任何转换，方便写成 if (r.ok) use(r.flow)） */
  flow?: GuideFlow
}

const STEP_ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/
const FLOW_KEY_RE = /^[A-Za-z0-9_.:-]{1,64}$/

const PLACEMENTS = ['top', 'right', 'bottom', 'left', 'auto']
const SELECTOR_KINDS = ['attr', 'id', 'name', 'text', 'path', 'css']
const ACTION_EVENTS = ['click', 'input', 'change', 'navigate']
const ADVANCE_MODES = ['click', 'action', 'auto']
const ON_MISS = ['skip', 'center', 'abort']
const ON_TIMEOUT = ['skip', 'abort', 'hint']
const CLICK_OUTSIDE = ['ignore', 'skip', 'block']
const ROUTE_MATCH = ['exact', 'prefix']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

/**
 * 校验一条引导流程。
 *
 * @example
 * const result = validateFlow(json)
 * if (!result.ok) console.warn(result.errors) // 每条都带 path，能直接定位
 */
export function validateFlow(input: unknown): FlowValidation {
  const errors: FlowIssue[] = []
  const warnings: FlowIssue[] = []

  const error = (path: string, message: string): void => {
    errors.push({ path, message, level: 'error' })
  }
  const warn = (path: string, message: string): void => {
    warnings.push({ path, message, level: 'warning' })
  }

  if (!isRecord(input)) {
    error('', '引导流程必须是一个对象，收到的是 ' + describeType(input))
    return { ok: false, errors, warnings }
  }

  if (!isNonEmptyString(input.key)) {
    error('key', '缺少 key：流程的唯一标识，播放时用它去找流程')
  } else if (!FLOW_KEY_RE.test(input.key)) {
    warn('key', `key 建议只使用字母、数字与 _ . : -（当前为 ${input.key}）`)
  }

  if (input.version === undefined) {
    warn('version', '缺少 version：改动步骤内容后，建议把 version 加一，用户会重新看到更新后的引导')
  } else if (typeof input.version !== 'number' || !Number.isFinite(input.version)) {
    error('version', 'version 必须是数字')
  }

  if (input.schemaVersion !== undefined && input.schemaVersion !== 1) {
    warn('schemaVersion', `当前内核只认 schemaVersion 1，收到 ${String(input.schemaVersion)}`)
  }

  const rawSteps = input.steps
  if (!Array.isArray(rawSteps)) {
    error('steps', 'steps 必须是数组')
    return { ok: false, errors, warnings }
  }
  if (rawSteps.length === 0) {
    error('steps', 'steps 不能为空：至少需要一个步骤')
    return { ok: false, errors, warnings }
  }

  const seenIds = new Map<string, number>()

  rawSteps.forEach((rawStep, index) => {
    const at = `steps[${index}]`
    if (!isRecord(rawStep)) {
      error(at, '步骤必须是对象，收到的是 ' + describeType(rawStep))
      return
    }

    // id：重复会让后一步在前一步的位置被跳过，很难排查，按错误处理
    if (!isNonEmptyString(rawStep.id)) {
      error(`${at}.id`, '缺少 id：步骤需要一个稳定的编号（英文、数字与 _ . : - 组成）')
    } else if (!STEP_ID_RE.test(rawStep.id)) {
      warn(`${at}.id`, `id 建议只使用字母、数字与 _ . : -（当前为 ${rawStep.id}）`)
    } else if (seenIds.has(rawStep.id)) {
      error(`${at}.id`, `id「${rawStep.id}」与 steps[${seenIds.get(rawStep.id)}] 重复：重复的 id 会被静默覆盖`)
    } else {
      seenIds.set(rawStep.id, index)
    }

    // content
    const content = rawStep.content
    if (typeof content === 'string') {
      error(`${at}.content`, 'content 必须是对象 { title, body }，不能直接写字符串（气泡会是空的）')
    } else if (content !== undefined) {
      if (!isRecord(content)) {
        error(`${at}.content`, 'content 必须是对象')
      } else {
        if (content.title !== undefined && typeof content.title !== 'string') {
          error(`${at}.content.title`, 'title 必须是字符串')
        }
        if (content.body !== undefined && typeof content.body !== 'string') {
          error(`${at}.content.body`, 'body 必须是字符串')
        }
        if (content.blocks !== undefined) {
          if (!Array.isArray(content.blocks)) {
            error(`${at}.content.blocks`, 'blocks 必须是数组')
          } else {
            content.blocks.forEach((block, bi) => {
              const bat = `${at}.content.blocks[${bi}]`
              if (!isRecord(block)) {
                error(bat, '区块必须是对象')
                return
              }
              const type = block.type
              if (type !== 'text' && type !== 'image' && type !== 'video' && type !== 'html') {
                error(`${bat}.type`, `区块类型只能是 text / image / video / html，收到 ${String(type)}`)
              }
              const src = block.src ?? block.text
              if (!isNonEmptyString(src)) {
                error(`${bat}`, type === 'text' ? '文本区块缺少 text' : '缺少 src（图片、视频地址）')
              }
            })
          }
        }
      }
    }

    // target：缺省表示居中步骤，是合法的
    const target = rawStep.target
    if (target !== undefined) {
      if (!isRecord(target)) {
        error(`${at}.target`, 'target 必须是对象')
      } else {
        const candidates = target.candidates
        if (!Array.isArray(candidates) || candidates.length === 0) {
          warn(`${at}.target.candidates`, '候选选择器为空：这一步会当作居中步骤展示（如果本意是指向页面元素，这里要补候选）')
        } else {
          candidates.forEach((candidate, ci) => {
            const cat = `${at}.target.candidates[${ci}]`
            if (!isRecord(candidate)) {
              error(cat, '候选选择器必须是对象')
              return
            }
            const kind = candidate.kind
            if (typeof kind !== 'string' || !SELECTOR_KINDS.includes(kind)) {
              error(`${cat}.kind`, `kind 只能是 ${SELECTOR_KINDS.join(' / ')}，收到 ${String(kind)}`)
            }
            if (!isNonEmptyString(candidate.expr)) {
              error(`${cat}.expr`, 'expr 不能为空')
            } else if (kind === 'attr' && !candidate.expr.startsWith('[')) {
              warn(`${cat}.expr`, 'kind 是 attr 时，expr 要写成属性选择器，例如 [data-guide="upload"]（漏掉方括号会当成标签名查找）')
            } else if (kind === 'id' && candidate.expr.startsWith('#')) {
              warn(`${cat}.expr`, 'kind 是 id 时，expr 只写 id 本身（不要带 #）')
            } else if (kind === 'css' && /^\[?data-guide=/.test(candidate.expr)) {
              warn(`${cat}.expr`, 'kind 是 css 时按整条选择器查；如果只是属性匹配，建议改用 kind: attr')
            }
            if (candidate.weight !== undefined && typeof candidate.weight !== 'number') {
              error(`${cat}.weight`, 'weight 必须是数字')
            }
          })
        }

        const expect = target.expect
        if (expect !== undefined) {
          if (!isRecord(expect)) {
            error(`${at}.target.expect`, 'expect 必须是对象')
          } else {
            if (expect.tag !== undefined && typeof expect.tag !== 'string') {
              error(`${at}.target.expect.tag`, 'tag 必须是字符串，例如 "button"')
            }
            if (expect.textIncludes !== undefined && typeof expect.textIncludes !== 'string') {
              error(`${at}.target.expect.textIncludes`, 'textIncludes 必须是字符串')
            }
          }
        }

        const match = target.match
        if (match !== undefined) {
          if (!isRecord(match)) {
            error(`${at}.target.match`, 'match 必须是对象')
          } else {
            if (match.min !== undefined && typeof match.min !== 'number') {
              error(`${at}.target.match.min`, 'min 必须是数字')
            }
            if (match.max !== undefined && typeof match.max !== 'number') {
              error(`${at}.target.match.max`, 'max 必须是数字')
            }
          }
        }
      }
    }

    // placement
    if (rawStep.placement !== undefined) {
      if (typeof rawStep.placement !== 'string' || !PLACEMENTS.includes(rawStep.placement)) {
        warn(`${at}.placement`, `placement 只能是 ${PLACEMENTS.join(' / ')}，收到 ${String(rawStep.placement)}（会回退为自动）`)
      }
    }

    // advance
    const advance = rawStep.advance
    if (advance !== undefined) {
      if (!isRecord(advance)) {
        error(`${at}.advance`, 'advance 必须是对象')
      } else {
        const mode = advance.mode
        if (mode !== undefined && (typeof mode !== 'string' || !ADVANCE_MODES.includes(mode))) {
          error(`${at}.advance.mode`, `mode 只能是 ${ADVANCE_MODES.join(' / ')}，收到 ${String(mode)}`)
        }
        if (advance.autoDelayMs !== undefined && typeof advance.autoDelayMs !== 'number') {
          error(`${at}.advance.autoDelayMs`, 'autoDelayMs 必须是数字（毫秒）')
        }
        const action = advance.action
        if (mode === 'action') {
          if (!isRecord(action)) {
            error(`${at}.advance.action`, 'mode 是 action 时必须提供 action，否则这一步永远等不到推进')
          } else {
            const event = action.event
            if (typeof event !== 'string' || !ACTION_EVENTS.includes(event)) {
              error(`${at}.advance.action.event`, `event 只能是 ${ACTION_EVENTS.join(' / ')}，收到 ${String(event)}`)
            }
            if (action.target !== undefined && typeof action.target !== 'string') {
              error(`${at}.advance.action.target`, 'target 必须是字符串（@self 或一条 css 选择器）')
            }
            if (action.timeoutMs !== undefined && typeof action.timeoutMs !== 'number') {
              error(`${at}.advance.action.timeoutMs`, 'timeoutMs 必须是数字（毫秒）')
            }
            if (action.onTimeout !== undefined && (typeof action.onTimeout !== 'string' || !ON_TIMEOUT.includes(action.onTimeout))) {
              warn(`${at}.advance.action.onTimeout`, `onTimeout 只能是 ${ON_TIMEOUT.join(' / ')}，收到 ${String(action.onTimeout)}`)
            }
          }
        } else if (isRecord(action)) {
          warn(`${at}.advance.action`, 'mode 不是 action 时 action 不会生效')
        }
      }
    }

    // allow
    const allow = rawStep.allow
    if (allow !== undefined) {
      if (!isRecord(allow)) {
        error(`${at}.allow`, 'allow 必须是对象')
      } else {
        for (const field of ['skip', 'previous', 'close', 'keyboard'] as const) {
          if (allow[field] !== undefined && typeof allow[field] !== 'boolean') {
            error(`${at}.allow.${field}`, `${field} 必须是 true 或 false`)
          }
        }
        if (allow.clickOutside !== undefined && (typeof allow.clickOutside !== 'string' || !CLICK_OUTSIDE.includes(allow.clickOutside))) {
          error(`${at}.allow.clickOutside`, `clickOutside 只能是 ${CLICK_OUTSIDE.join(' / ')}，收到 ${String(allow.clickOutside)}`)
        }
      }
    }

    // onMiss
    if (rawStep.onMiss !== undefined && (typeof rawStep.onMiss !== 'string' || !ON_MISS.includes(rawStep.onMiss))) {
      warn(`${at}.onMiss`, `onMiss 只能是 ${ON_MISS.join(' / ')}，收到 ${String(rawStep.onMiss)}`)
    }

    // route
    const route = rawStep.route
    if (route !== undefined) {
      if (!isRecord(route)) {
        error(`${at}.route`, 'route 必须是对象')
      } else {
        if (!isNonEmptyString(route.path)) {
          error(`${at}.route.path`, 'route.path 不能为空；不想限定页面就不要写 route')
        }
        if (route.match !== undefined && (typeof route.match !== 'string' || !ROUTE_MATCH.includes(route.match))) {
          warn(`${at}.route.match`, `match 只能是 ${ROUTE_MATCH.join(' / ')}，收到 ${String(route.match)}`)
        }
      }
    }
  })

  // 全部步骤都挂在别的页面：多半是 route 写错了（本页一条都播不到）
  const routes = rawSteps
    .filter(isRecord)
    .map((step) => (isRecord(step.route) && typeof step.route.path === 'string' ? step.route.path : null))
  if (routes.length > 0 && routes.every((path) => path !== null)) {
    warn('steps', '每一步都写了 route：在别的页面打开时整条引导都不会出现，请确认这是预期行为')
  }

  const ok = errors.length === 0
  return ok ? { ok, errors, warnings, flow: input as unknown as GuideFlow } : { ok, errors, warnings }
}

function describeType(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value
}

/**
 * 把校验结果格式化成多行文本，方便直接打印或在配置台里展示。
 */
export function formatIssues(result: FlowValidation): string {
  const lines: string[] = []
  for (const issue of result.errors) lines.push(`[错误] ${issue.path || '(根)'}：${issue.message}`)
  for (const issue of result.warnings) lines.push(`[提醒] ${issue.path || '(根)'}：${issue.message}`)
  return lines.join('\n')
}
