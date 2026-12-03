/**
 * 演示页的引导启动器。
 *
 * 本文件只负责启动，不包含任何引导逻辑：读取一份 JSON、
 * 创建播放器实例、按配置自动播放。真实项目的接入代码与此类似。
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
  fab.appendChild(document.createTextNode(flowKey && flowKey.indexOf('2') > -1 ? '重放本页' : '重放引导'))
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
      // 无痕模式下 sessionStorage 可能不可写，此时按不自动播放处理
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

        guide.on('step', function () {
          // 引导进行中先收起重播按钮：手机上它会和气泡的「下一步」叠在一起
          document.body.classList.add('guiding')
        })

        guide.on('end', function (result) {
          document.body.classList.remove('guiding')
          document.body.setAttribute('data-guide-state', result.reason)
        })

        // 先读取上一页留下的续播记录：存在则继续播放，否则按配置决定是否自动播放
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
        console.warn('[demo] 引导启动失败：', error)
      })
  }

  fab.addEventListener('click', function () {
    if (!guide) return
    guide.stop()
    guide.start(flowKey)
  })

  boot()
})()
