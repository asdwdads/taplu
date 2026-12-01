/**
 * 演示页的引导启动器。
 *
 * 刻意写得很薄：它不定义任何引导逻辑，只做三件事——
 * 读一份 JSON、创建 player、按需要自动播。真实的接入也是这么几行。
 */
(function () {
  var conf = window.TAPLU_DEMO || {}
  var flowKey = conf.key
  var flowUrl = conf.flow

  var fab = document.createElement('button')
  fab.type = 'button'
  fab.className = 'demo-fab'
  var dot = document.createElement('span')
  dot.className = 'dot'
  fab.appendChild(dot)
  fab.appendChild(document.createTextNode(flowKey && flowKey.indexOf('2') > -1 ? '重放这一页' : '重放引导'))
  document.body.appendChild(fab)

  var guide = null

  function shouldAutoplay() {
    if (!conf.autoplay) return false
    try {
      if (window.sessionStorage.getItem('taplu:demo:autoplay') === '1') {
        window.sessionStorage.removeItem('taplu:demo:autoplay')
        return true
      }
    } catch {
      // 无痕模式下 sessionStorage 可能不可写：那就当成「不自动播」
    }
    return false
  }

  function boot() {
    fetch(flowUrl, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status)
        return res.json()
      })
      .then(function (flow) {
        guide = window.TapLu.createGuide({
          store: window.TapLu.createSessionStore({ flows: [flow] }),
          renderer: window.TapLu.driverRenderer({ allowHtml: true }),
          router: window.TapLu.createBrowserRouter(),
        })
        window.demoGuide = guide

        guide.on('end', function (result) {
          document.body.setAttribute('data-guide-state', result.reason)
        })

        // 先看有没有上一页留下的便签：有就接着放，没有就看要不要自动播
        return guide.resume().then(function (resumed) {
          if (resumed) {
            document.body.setAttribute('data-guide-state', 'resumed')
            return
          }
          if (shouldAutoplay()) {
            window.setTimeout(function () {
              guide.start(flow.key)
            }, 600)
          }
        })
      })
      .catch(function (error) {
        console.warn('[demo] 引导没起来：', error)
      })
  }

  fab.addEventListener('click', function () {
    if (!guide) return
    guide.stop()
    guide.start(flowKey)
  })

  boot()
})()
