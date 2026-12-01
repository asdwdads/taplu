import type { GuideRouter } from '../types'

/**
 * 一个够用的默认路由：`pathname + search`，监听 `popstate` / `hashchange`。
 *
 * 我们刻意不解析 URL 的语义（不拆参数、不判权限）——路由是宿主的业务，
 * 内核只想知道「现在在哪一页」，好判断该不该续上一条引导。
 */
export function createBrowserRouter(): GuideRouter {
  const read = (): string => {
    if (typeof window === 'undefined' || !window.location) return ''
    return `${window.location.pathname}${window.location.search}`
  }

  return {
    getRoute: read,
    onChange(handler: (route: string) => void): () => void {
      if (typeof window === 'undefined') return () => {}
      const fire = (): void => handler(read())
      window.addEventListener('popstate', fire)
      window.addEventListener('hashchange', fire)
      return () => {
        window.removeEventListener('popstate', fire)
        window.removeEventListener('hashchange', fire)
      }
    },
  }
}

/**
 * 固定路由：给测试和「一条引导永远只在一页」的场景用。
 */
export function createStaticRouter(route: string): GuideRouter {
  const handlers = new Set<(route: string) => void>()
  return {
    getRoute: () => route,
    onChange(handler) {
      handlers.add(handler)
      return () => handlers.delete(handler)
    },
  }
}
