import './taplu.css'

import { createGuide as createGuideBase } from './controller'
import type { GuideInstanceOptions } from './types'
import { driverRenderer } from './renderer/driver'

declare const __TAPLU_VERSION__: string

/** 包名标识，同时作为 IIFE 产物的浏览器全局变量名。 */
export const NAME = 'TapLu'

/** 由 vite `define` 在构建时注入，值取自 packages/core/package.json 的 version。 */
export const version: string = __TAPLU_VERSION__

export interface TapLuInfo {
  name: string
  version: string
}

/** 供宿主自检使用：返回包名与版本号。 */
export function info(): TapLuInfo {
  return { name: NAME, version }
}

/* 运行时三部分：状态机 / 渲染层 / 存储 */
/**
 * 创建引导实例。
 *
 * 不传 `renderer` 时默认使用内置的 driver.js 渲染器（高亮、遮罩、气泡）；
 * 传 `renderer: null` 可得纯逻辑实例（只跑状态机与存储，不绘制任何界面）。
 */
export function createGuide(options: GuideInstanceOptions = {}): ReturnType<typeof createGuideBase> {
  return createGuideBase({ renderer: driverRenderer(), ...options })
}
export type { GuideInstance } from './controller'
export { driverRenderer } from './renderer/driver'
export type { DriverRendererOptions } from './renderer/driver'
export { createMemoryStore } from './store/memory'
export type { MemoryStore, MemoryStoreOptions } from './store/memory'
export { createSessionStore } from './store/session'
export type { SessionStore, SessionStoreOptions, StorageLike } from './store/session'
export { createLocalStore } from './store/local'
export type { LocalStore, LocalStoreOptions } from './store/local'
export { createHttpStore, createHttpAdminStore } from './store/http'
export type { HttpAdminStore, HttpStore, HttpStoreOptions } from './store/http'

/* 跨页：路由注入与续播便签 */
export { createBrowserRouter, createStaticRouter } from './router/browser'
export { createContinuationStore, routeMatches } from './continuation'
export type { ContinuationOptions } from './continuation'

/* 拾取器：在页面上选取元素，生成候选选择器或步骤骨架 */
export { pickElement, isPicking, resolvePickTarget } from './picker/pick'
export type { PickModeOptions, ResolvePickTargetOptions } from './picker/pick'
export { describeTarget, toStep, suggestStepId, looksGeneratedId } from './picker/target'
export type { PickOptions, PickedElement } from './picker/target'

/* 流程校验：播放前检查手写或模型生成的 JSON，避免「安静地什么都不发生」 */
export { validateFlow, formatIssues } from './validate'
export type { FlowIssue, FlowIssueLevel, FlowValidation } from './validate'

/* 候选选择器解析：自定义渲染层或进行断链诊断时直接使用 */
export { resolveTarget, waitForTarget, matchesExpect, isVisible } from './resolver'
export type { ResolveOptions, ResolveResult, WaitOptions } from './resolver'

/* 锚点健康度：按命中顺位汇总，找出稳定性下降的步骤 */
export { summarizeHits, hitLevelLabel } from './stats'
export type { HitStatsRow, SummarizeHitsOptions } from './stats'

/* 步骤级分支：按宿主提供的上下文求值，决定去向 */
export { evaluateCondition, matchBranch } from './branch'
export type { BranchContext } from './branch'

export type * from './types'

/** 默认实例工厂的简写，等价于 `createGuide({ renderer: driverRenderer() })` */
export function createFromRenderer(
  options: Parameters<typeof createGuide>[0] = {},
): ReturnType<typeof createGuide> {
  return createGuide({ ...options, renderer: options.renderer ?? driverRenderer() })
}

export { createMemoryStore as memoryStore } from './store/memory'
export { driverRenderer as renderer } from './renderer/driver'
