import './theme.css'

import { createGuide } from './controller'
import { driverRenderer } from './renderer/driver'

declare const __TAPLU_VERSION__: string

/** 包名标识，同时是 IIFE 产物的浏览器全局变量名。 */
export const NAME = 'TapLu'

/** 构建时由 vite `define` 注入，值来自 packages/core/package.json 的 version。 */
export const version: string = __TAPLU_VERSION__

export interface TapLuInfo {
  name: string
  version: string
}

/** 给宿主做「装上了没有、装的哪一版」的自检用。 */
export function info(): TapLuInfo {
  return { name: NAME, version }
}

/* 运行时三件套：状态机 / 渲染层 / 存储 */
export { createGuide } from './controller'
export type { GuideInstance } from './controller'
export { driverRenderer } from './renderer/driver'
export type { DriverRendererOptions } from './renderer/driver'
export { createMemoryStore } from './store/memory'
export type { MemoryStore, MemoryStoreOptions } from './store/memory'
export { createSessionStore } from './store/session'
export type { SessionStore, SessionStoreOptions, StorageLike } from './store/session'
export { createLocalStore } from './store/local'
export type { LocalStore, LocalStoreOptions } from './store/local'
export { createHttpStore } from './store/http'
export type { HttpStore, HttpStoreOptions } from './store/http'

/* 跨页：路由注入 + 续播便签 */
export { createBrowserRouter, createStaticRouter } from './router/browser'
export { createContinuationStore, routeMatches } from './continuation'
export type { ContinuationOptions } from './continuation'

/* 拾取器：页面上点一下元素 -> 一条候选链 / 一个步骤骨架 */
export { pickElement, isPicking, resolvePickTarget } from './picker/pick'
export type { PickModeOptions, ResolvePickTargetOptions } from './picker/pick'
export { describeTarget, toStep, suggestStepId, looksGeneratedId } from './picker/target'
export type { PickOptions, PickedElement } from './picker/target'

/* 自愈解析：想自己写渲染层或做断链诊断的人会直接用这些 */
export { resolveTarget, waitForTarget, matchesExpect, isVisible } from './resolver'
export type { ResolveOptions, ResolveResult, WaitOptions } from './resolver'

/* 锚点健康度：把每次「第几顺位命中」攒成排行，找出正在烂的步骤 */
export { summarizeHits, hitLevelLabel } from './stats'
export type { HitStatsRow, SummarizeHitsOptions } from './stats'

export type * from './types'

/** 默认实例工厂的简写，等价于 `createGuide({ renderer: driverRenderer() })` */
export function createFromRenderer(
  options: Parameters<typeof createGuide>[0] = {},
): ReturnType<typeof createGuide> {
  return createGuide({ ...options, renderer: options.renderer ?? driverRenderer() })
}

export { createMemoryStore as memoryStore } from './store/memory'
export { driverRenderer as renderer } from './renderer/driver'
