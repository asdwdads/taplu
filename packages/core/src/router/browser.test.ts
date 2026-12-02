import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createBrowserRouter, createStaticRouter } from './browser'

describe('createStaticRouter', () => {
  it('始终返回构造时给定的路由', () => {
    const router = createStaticRouter('/a/b?x=1')
    expect(router.getRoute()).toBe('/a/b?x=1')
    expect(router.getRoute()).toBe('/a/b?x=1')
  })

  it('onChange 返回可调用的退订函数', () => {
    const router = createStaticRouter('/a')
    const off = router.onChange(() => {})
    expect(typeof off).toBe('function')
    expect(() => off()).not.toThrow()
  })
})

describe('createBrowserRouter', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/x/y')
  })

  it('读取 pathname 与查询串', () => {
    window.history.replaceState(null, '', '/next/settings?id=7')
    const router = createBrowserRouter()
    expect(router.getRoute()).toBe('/next/settings?id=7')
  })

  it('popstate 触发监听，并带上当前路由', () => {
    const router = createBrowserRouter()
    const seen = vi.fn()
    const off = router.onChange(seen)

    window.history.pushState(null, '', '/next/published')
    window.dispatchEvent(new PopStateEvent('popstate'))

    expect(seen).toHaveBeenCalledTimes(1)
    expect(seen).toHaveBeenCalledWith('/next/published')
    off()
  })

  it('hashchange 也触发监听', () => {
    const router = createBrowserRouter()
    const seen = vi.fn()
    const off = router.onChange(seen)

    window.dispatchEvent(new HashChangeEvent('hashchange'))

    expect(seen).toHaveBeenCalledTimes(1)
    expect(seen).toHaveBeenCalledWith('/x/y')
    off()
  })

  it('退订之后不再回调', () => {
    const router = createBrowserRouter()
    const seen = vi.fn()
    const off = router.onChange(seen)
    off()

    window.dispatchEvent(new PopStateEvent('popstate'))
    window.dispatchEvent(new HashChangeEvent('hashchange'))

    expect(seen).not.toHaveBeenCalled()
  })
})
