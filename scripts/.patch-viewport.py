import io

# ---------- driver.ts：跟随视口变化重算位置 ----------
p = 'C:/Users/liule/Desktop/MavenProject/taplu/packages/core/src/renderer/driver.ts'
s = io.open(p, encoding='utf-8').read()

anchor = """  /** 引导开始前的焦点，收掉后还回去 */
  let returnFocus: HTMLElement | null = null"""
assert s.count(anchor) == 1
s = s.replace(anchor, anchor + """

  /** 视口监听的挂载点与防抖计时器 */
  let viewportWatch: { win: Window; vv: VisualViewport | null; timer: number | null } | null = null

  /**
   * 重新定位气泡（防抖 150 毫秒）。
   *
   * 手机上软键盘弹出、地址栏收起都会改视口尺寸，而 driver.js 只在自己那套
   * 时机里算位置，不会跟进。这里补一层：视口一变就让渲染层重算，
   * 免得气泡被键盘挡住、或者停在已经滚走的位置。
   */
  function scheduleRefresh(): void {
    const watch = viewportWatch
    if (!watch) return
    if (watch.timer !== null) watch.win.clearTimeout(watch.timer)
    watch.timer = watch.win.setTimeout(() => {
      if (!viewportWatch) return
      viewportWatch.timer = null
      if (instance?.isActive()) {
        try {
          instance.refresh()
        } catch {
          /* 重算失败不影响已经画出来的东西 */
        }
      }
    }, 150)
  }

  function bindViewport(): void {
    if (viewportWatch || typeof window === 'undefined') return
    const vv = typeof window.visualViewport === 'object' ? window.visualViewport : null
    viewportWatch = { win: window, vv, timer: null }
    window.addEventListener('resize', scheduleRefresh)
    vv?.addEventListener('resize', scheduleRefresh)
    vv?.addEventListener('scroll', scheduleRefresh)
  }

  function unbindViewport(): void {
    const watch = viewportWatch
    if (!watch) return
    watch.win.removeEventListener('resize', scheduleRefresh)
    watch.vv?.removeEventListener('resize', scheduleRefresh)
    watch.vv?.removeEventListener('scroll', scheduleRefresh)
    if (watch.timer !== null) watch.win.clearTimeout(watch.timer)
    viewportWatch = null
  }""")

# show() 里绑定
old_show = """      driverInstance.setConfig(config)
      driverInstance.highlight(buildStep(resolved))"""
assert s.count(old_show) == 1
s = s.replace(old_show, """      bindViewport()
      driverInstance.setConfig(config)
      driverInstance.highlight(buildStep(resolved))""")

# destroy() 里解绑
old_destroy = """    destroy(): void {
      disposing = true"""
assert s.count(old_destroy) == 1
s = s.replace(old_destroy, """    destroy(): void {
      unbindViewport()
      disposing = true""")

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('driver.ts ok')

# ---------- renderer.css：遮罩上不要能选中/长按弹出菜单 ----------
p = 'C:/Users/liule/Desktop/MavenProject/taplu/packages/core/src/renderer/renderer.css'
s = io.open(p, encoding='utf-8').read()
addition = '''
/* 遮罩与高亮区不许长按选中、不许长按弹菜单：
   手机上按住遮罩想滚动页面时，很容易误触文字选择与系统菜单 */
.driver-overlay,
.driver-active-element,
.driver-active-element * {
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
}

/* 气泡里的说明文字仍允许选中复制（教程文案常常要照着抄） */
.driver-popover,
.driver-popover * {
  -webkit-touch-callout: default;
}
'''
s = s.rstrip() + '\n' + addition
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('renderer.css ok')
