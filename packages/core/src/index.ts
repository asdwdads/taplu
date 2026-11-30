import './theme.css'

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
