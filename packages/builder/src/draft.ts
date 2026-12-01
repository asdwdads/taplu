import type { GuideFlow, GuideStep } from 'taplu'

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
}

export interface DraftInit {
  key?: string
  name?: string
  version?: number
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
  }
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
  return {
    schemaVersion: FLOW_SCHEMA_VERSION,
    key: safeKey(draft.key),
    version: draft.version,
    name: draft.name.trim() || DEFAULT_NAME,
    steps: draft.steps.map(normalizeStep),
  }
}

/** 把一份已有 flow 读回草稿（导入、二次编辑用）。 */
export function fromFlow(flow: GuideFlow): BuilderDraft {
  return {
    key: flow.key,
    name: flow.name ?? DEFAULT_NAME,
    version: flow.version ?? 1,
    steps: (flow.steps ?? []).map((step, index) => normalizeStep(step, index)),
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
