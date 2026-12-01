import type { GuideFlow, GuideLink, GuideStep } from 'taplu'

/**
 * 配置台的「草稿」——只做纯数据变换，不碰 DOM。
 *
 * 单独拆出来是为了可测：面板怎么画是易变的，草稿能不能正确编排出
 * 一份能跑的 GuideFlow 是稳定的契约，先把它锁死。
 */
export interface BuilderDraft {
  key: string
  name: string
  version: number
  steps: GuideStep[]
  /**
   * 下一页：走完这份 flow 之后要不要把用户接着带到另一页继续教。
   * 只放一条链路 —— 多分支需要条件表达式，等真有需求再扩，先别把面板做成编程界面。
   */
  next?: GuideLink
}

export interface DraftInit {
  key?: string
  name?: string
  version?: number
  next?: GuideLink
}

export interface NextPatch {
  flowKey?: string
  route?: string
  carryState?: boolean
}

const DEFAULT_KEY = 'draft-flow'
const DEFAULT_NAME = '未命名引导'
/** 与契约中的 schemaVersion 对齐：只加字段，不改语义。 */
const FLOW_SCHEMA_VERSION = 1 as const

export function createDraft(init: DraftInit = {}): BuilderDraft {
  return {
    key: init.key ?? DEFAULT_KEY,
    name: init.name ?? DEFAULT_NAME,
    version: init.version ?? 1,
    steps: [],
    next: init.next,
  }
}

/**
 * 改「下一页」的设置。
 *
 * `flowKey` 留空 = 到此结束（导出时整条 `next` 不写）；`route` 留空 = 就在本页接着放，
 * 这也是内核支持的写法，别让用户为此编一个假路由。
 */
export function setNext(draft: BuilderDraft, patch: NextPatch): void {
  const current = draft.next
  const link: GuideLink = {
    flowKey: (patch.flowKey ?? current?.flowKey ?? '').trim(),
    route: normalizeRoute(patch.route ?? current?.route ?? ''),
  }
  const carryState = patch.carryState ?? current?.carryState ?? false
  if (carryState) link.carryState = true
  if (!link.flowKey) {
    delete draft.next
    return
  }
  draft.next = link
}

/** 用户可能连路径都手滑：只收拾掉多余空白，不去猜他想指哪一页。 */
function normalizeRoute(route: string): string | undefined {
  const trimmed = route.trim()
  return trimmed || undefined
}

/** 深拷贝一条步骤：面板与预览共用同一份数据时，任何一侧都不该改到另一侧。 */
export function cloneStep(step: GuideStep): GuideStep {
  return JSON.parse(JSON.stringify(step)) as GuideStep
}

/** 补全缺省值，保证导出的 JSON 至少能被内核直接跑起来。 */
export function normalizeStep(step: GuideStep, index: number): GuideStep {
  const next = cloneStep(step)
  next.id = next.id || `step-${index + 1}`
  const title = next.content?.title?.trim()
  next.content = {
    ...(next.content ?? {}),
    title: title || `第 ${index + 1} 步`,
  }
  return next
}

/** 同一份草稿里 id 必须唯一，否则预览时 progress / 断链上报会认错步骤。 */
export function ensureUniqueId(draft: BuilderDraft, id: string): string {
  const used = new Set(draft.steps.map((step) => step.id))
  if (!used.has(id)) return id
  let n = 2
  while (used.has(`${id}-${n}`)) n += 1
  return `${id}-${n}`
}

/** 追加（或插入）一条步骤，返回它最终落在的下标。 */
export function addStep(draft: BuilderDraft, step: GuideStep, at?: number): number {
  const id = ensureUniqueId(draft, step.id || `step-${draft.steps.length + 1}`)
  const next: GuideStep = { ...cloneStep(step), id }
  const index = Math.max(0, Math.min(at ?? draft.steps.length, draft.steps.length))
  draft.steps.splice(index, 0, next)
  return index
}

/**
 * 改一步。`content` / `highlight` / `allow` / `advance` 这四个对象字段做一层合并——
 * 面板每次只提交自己改的那个键，若整块替换，先填标题再填正文就会把标题冲掉。
 */
export function updateStep(draft: BuilderDraft, index: number, patch: Partial<GuideStep>): void {
  const current = draft.steps[index]
  if (!current) return
  const next: GuideStep = { ...current, ...patch }
  if (patch.content) next.content = { ...current.content, ...patch.content }
  if (patch.highlight) next.highlight = { ...current.highlight, ...patch.highlight }
  if (patch.allow) next.allow = { ...current.allow, ...patch.allow }
  if (patch.advance) next.advance = { ...current.advance, ...patch.advance }
  draft.steps[index] = next
}

export function removeStep(draft: BuilderDraft, index: number): number {
  if (index < 0 || index >= draft.steps.length) return Math.max(0, draft.steps.length - 1)
  draft.steps.splice(index, 1)
  return Math.min(index, draft.steps.length - 1)
}

export function moveStep(draft: BuilderDraft, from: number, to: number): number {
  if (from < 0 || from >= draft.steps.length) return from
  const target = Math.max(0, Math.min(to, draft.steps.length - 1))
  if (target === from) return from
  const [moved] = draft.steps.splice(from, 1)
  if (!moved) return from
  draft.steps.splice(target, 0, moved)
  return target
}

function safeKey(key: string): string {
  const trimmed = key.trim().replace(/\s+/g, '-')
  return trimmed || DEFAULT_KEY
}

/** 导出成内核可直接 `startFlow()` 的一份 flow。 */
export function toFlow(draft: BuilderDraft): GuideFlow {
  const flow: GuideFlow = {
    schemaVersion: FLOW_SCHEMA_VERSION,
    key: safeKey(draft.key),
    version: draft.version,
    name: draft.name.trim() || DEFAULT_NAME,
    steps: draft.steps.map(normalizeStep),
  }
  const link = draft.next
  if (link && link.flowKey) {
    const item: GuideLink = link.carryState
      ? { flowKey: link.flowKey, carryState: true }
      : { flowKey: link.flowKey }
    if (link.route) item.route = link.route
    flow.next = [item]
  }
  return flow
}

/** 把一份已有 flow 读回草稿（导入、二次编辑用）。 */
export function fromFlow(flow: GuideFlow): BuilderDraft {
  return {
    key: flow.key,
    name: flow.name ?? DEFAULT_NAME,
    version: flow.version ?? 1,
    steps: (flow.steps ?? []).map((step, index) => normalizeStep(step, index)),
    next: flow.next?.[0] ? { ...flow.next[0] } : undefined,
  }
}

/** 列表里显示的标题：文案没填时退化成「第 N 步」。 */
export function stepLabel(step: GuideStep, index: number): string {
  return step.content?.title?.trim() || `第 ${index + 1} 步`
}

/** 列表里显示的目标摘要：没有目标就是居中卡片。 */
export function targetLabel(step: GuideStep): string {
  const first = step.target?.candidates?.[0]
  if (!first) return '无目标（居中卡片）'
  const expr = first.expr.length > 34 ? `${first.expr.slice(0, 34)}…` : first.expr
  return `${first.kind}:${expr}`
}
