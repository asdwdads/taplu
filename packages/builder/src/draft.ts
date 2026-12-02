import type { GuideFlow, GuideLink, GuideStep } from '@liuqinhang/taplu'

/**
 * 配置台草稿：仅执行纯数据变换，不操作 DOM。
 *
 * 独立拆分便于测试：面板的渲染方式可能变化，而草稿能否生成可运行的
 * GuideFlow 属于稳定契约，因此单独覆盖。
 */
export interface BuilderDraft {
  key: string
  name: string
  version: number
  steps: GuideStep[]
  /**
   * 下一页：本流程结束后是否将用户带到另一页面继续引导。
   * 仅支持一条链路；多分支需要条件表达式，暂不实现。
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
const DEFAULT_NAME = '未命名流程'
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
 * 修改「下一页」设置。
 *
 * `flowKey` 留空表示到此结束（导出时不写入 `next`）；`route` 留空表示在本页继续，
 * 该写法由内核支持，无需为此填写占位路径。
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

/** 仅去除路径首尾空白，不推断用户意图。 */
function normalizeRoute(route: string): string | undefined {
  const trimmed = route.trim()
  return trimmed || undefined
}

/** 深拷贝一个步骤：面板与预览共用数据时，任一侧的修改都不应影响另一侧。 */
export function cloneStep(step: GuideStep): GuideStep {
  return JSON.parse(JSON.stringify(step)) as GuideStep
}

/** 补全缺省值，保证导出的 JSON 可被内核直接运行。 */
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

/** 同一份草稿中的 id 必须唯一，否则预览时进度与断链上报会对应到错误的步骤。 */
export function ensureUniqueId(draft: BuilderDraft, id: string): string {
  const used = new Set(draft.steps.map((step) => step.id))
  if (!used.has(id)) return id
  let n = 2
  while (used.has(`${id}-${n}`)) n += 1
  return `${id}-${n}`
}

/** 追加或插入一个步骤，返回其最终下标。 */
export function addStep(draft: BuilderDraft, step: GuideStep, at?: number): number {
  const id = ensureUniqueId(draft, step.id || `step-${draft.steps.length + 1}`)
  const next: GuideStep = { ...cloneStep(step), id }
  const index = Math.max(0, Math.min(at ?? draft.steps.length, draft.steps.length))
  draft.steps.splice(index, 0, next)
  return index
}

/**
 * 修改一个步骤。`content` / `highlight` / `allow` / `advance` 四个对象字段执行一层合并：
 * 面板每次只提交被修改的键，若整块替换，先填写标题再填写正文会覆盖标题。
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

/** 导出为内核可直接 `startFlow()` 的流程对象。 */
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

/** 将已有流程读回草稿，用于导入与二次编辑。 */
export function fromFlow(flow: GuideFlow): BuilderDraft {
  return {
    key: flow.key,
    name: flow.name ?? DEFAULT_NAME,
    version: flow.version ?? 1,
    steps: (flow.steps ?? []).map((step, index) => normalizeStep(step, index)),
    next: flow.next?.[0] ? { ...flow.next[0] } : undefined,
  }
}

/** 列表显示的标题：文案未填写时显示为「第 N 步」。 */
export function stepLabel(step: GuideStep, index: number): string {
  return step.content?.title?.trim() || `第 ${index + 1} 步`
}

/** 列表显示的锚点摘要：无锚点时该步骤居中显示。 */
export function targetLabel(step: GuideStep): string {
  const first = step.target?.candidates?.[0]
  if (!first) return '无锚点（居中步骤）'
  const expr = first.expr.length > 34 ? `${first.expr.slice(0, 34)}…` : first.expr
  return `${first.kind}:${expr}`
}

/**
 * 从流程生成可直接粘贴进页面的接入片段。
 *
 * 用 `createLocalStore` + `startOnce` 作默认组合：这是「第一次进来教一遍」最常见的
 * 用法；要每次都教，把 `startOnce` 换成 `start`；要跨会话或按人记，换成
 * `createHttpStore` 指向自己的接口即可，其余代码不变。
 */
export function buildSnippet(flow: GuideFlow, version: string): string {
  const cdn = `https://unpkg.com/@liuqinhang/taplu@${version}/dist`
  const json = JSON.stringify(flow, null, 2)
    .split('\n')
    .map((line, index) => (index === 0 ? line : `  ${line}`))
    .join('\n')
  return [
    `<!-- TapLu ${version} · 由配置台生成 -->`,
    `<link rel="stylesheet" href="${cdn}/taplu.css">`,
    `<script src="${cdn}/taplu.iife.js"></scr` + 'ipt>',
    '<script>',
    `  const flow = ${json};`,
    '  const guide = TapLu.createGuide({',
    '    store: TapLu.createLocalStore({ flows: [flow] }),',
    '  });',
    '  guide.startOnce(flow.key);',
    '</scr' + 'ipt>',
  ].join('\n')
}
