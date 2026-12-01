/* 第 2 页的验收脚本：进入页面先读取续播记录，存在则继续上一页的流程。 */
;(function () {
  'use strict'

  var TapLu = window.TapLu
  var logEl = document.getElementById('log')
  var tagState = document.getElementById('tag-state')
  var metaTarget = document.getElementById('meta-target')
  var metaHit = document.getElementById('meta-hit')
  var metaTried = document.getElementById('meta-tried')
  var metaPending = document.getElementById('meta-pending')

  function log(kind, text) {
    var li = document.createElement('li')
    li.className = 'pg-log-item ' + kind
    var time = new Date().toLocaleTimeString('zh-CN', { hour12: false })
    li.innerHTML =
      '<span class="pg-log-time">' + time + '</span><span class="pg-log-kind">' + kind + '</span><span class="pg-log-text"></span>'
    li.querySelector('.pg-log-text').textContent = text
    logEl.appendChild(li)
    logEl.scrollTop = logEl.scrollHeight
  }

  var flow = {
    schemaVersion: 1,
    key: 'demo-publish-b',
    version: 1,
    name: '发布查分查询（第 2 页：设置与发布）',
    steps: [
      {
        id: 'draft',
        target: {
          candidates: [
            /* 此处为有意设计：页面中不存在 data-guide="save-draft"，
               因此会命中第 2 顺位 id，同时演示后备候选的降级效果 */
            { kind: 'attr', expr: 'data-guide="save-draft"', weight: 100 },
            { kind: 'id', expr: 'wz-save', weight: 80 },
            { kind: 'text', expr: '保存为草稿', weight: 60 },
          ],
        },
        placement: 'top',
        content: {
          title: '可随时保存草稿',
          body: '草稿不对外公开，家长端不可见。设置完成后再次发布，已上线版本不会因当前编辑而改变。',
          blocks: [{ type: 'text', text: '本引导承接上一页：页面已切换，讲解保持连续。' }],
        },
        advance: { mode: 'click' },
        allow: { previous: false, close: true, clickOutside: 'skip' },
      },
      {
        id: 'publish',
        target: {
          candidates: [
            { kind: 'attr', expr: 'data-guide="publish"', weight: 100 },
            { kind: 'id', expr: 'wz-publish', weight: 80 },
            { kind: 'text', expr: '发布', weight: 60 },
          ],
        },
        placement: 'top',
        content: {
          title: '确认无误后发布',
          body: '发布后家长才能通过链接查询。修改内容先保存为草稿，再次发布后才对外生效。',
        },
        advance: { mode: 'click' },
        allow: { previous: true, close: true, clickOutside: 'skip' },
      },
    ],
  }

  var store = TapLu.createSessionStore({ flows: [flow] })
  var guide = TapLu.createGuide({
    store: store,
    router: TapLu.createBrowserRouter(),
    renderer: TapLu.driverRenderer({ allowHtml: true }),
    debug: true,
    onMiss: function (report) {
      log('miss', '第 ' + report.stepId + ' 步候选全部未命中（断链）：' + report.triedSelectors.join(' / '))
    },
    onError: function (error) {
      log('error', error.message)
    },
  })

  function paintPending() {
    var pending = guide.pending()
    metaPending.textContent = pending
      ? pending.flowKey + '（等待 ' + pending.route + '）'
      : '无'
  }

  guide.on(function (event) {
    if (event.type === 'step') {
      var resolved = event.resolved
      tagState.textContent = '第 ' + (event.state.stepIndex + 1) + ' / ' + event.state.total + ' 步'
      metaTarget.textContent = resolved.element
        ? resolved.element.tagName.toLowerCase() + (resolved.element.id ? '#' + resolved.element.id : '')
        : '（无锚点 / 居中显示）'
      metaHit.textContent =
        resolved.hitLevel < 0
          ? '断链（全部未命中）'
          : '第 ' + (resolved.hitLevel + 1) + ' 顺位命中' + (resolved.hitLevel === 0 ? '（首选命中）' : '（依靠后备候选）')
      metaTried.textContent = resolved.triedSelectors.length ? resolved.triedSelectors.join(' → ') : '—'
      log('step', '第 ' + (event.state.stepIndex + 1) + ' 步：' + resolved.step.id + '，命中顺位 ' + (resolved.hitLevel + 1))
      return
    }

    if (event.type === 'end') {
      tagState.textContent = '已结束（' + event.reason + '）'
      log('end', '结束原因：' + event.reason)
      paintPending()
      return
    }

    if (event.type === 'miss') {
      log('miss', event.report.stepId)
    }
  })

  document.getElementById('btn-resume').addEventListener('click', function () {
    logEl.innerHTML = ''
    paintPending()
    log('start', '手动续播：存在续播记录时继续播放，否则从头部开始播放 demo-publish-b')
    guide.resume().then(function (ok) {
      if (!ok) {
        log('info', '无可用续播记录（可能已过期，或第 1 页流程尚未完成），改为从头播放本页引导')
        return guide.start('demo-publish-b').then(function (started) {
          paintPending()
          return started
        })
      }
      paintPending()
      return true
    })
  })

  document.getElementById('btn-clear').addEventListener('click', function () {
    TapLu.createContinuationStore().clear()
    paintPending()
    log('info', '续播记录已清空：下次进入本页不会再自动接续')
  })

  /* 进入页面时执行一次：宿主侧只需这一句 resume() */
  log('info', '页面加载完成，路由 = ' + window.location.pathname)
  paintPending()
  guide.resume().then(function (ok) {
    paintPending()
    if (!ok) {
      log('info', '本次没有续播记录（例如直接打开本页），可点击「手动继续」查看本页自身的引导')
    } else {
      log('info', '续播记录命中，继续上一页的流程')
    }
  })

  ;(function selfCheck() {
    var box = document.getElementById('selfcheck')
    var checks = [
      ['全局变量 window.TapLu', typeof TapLu === 'object' && TapLu !== null],
      ['version', typeof TapLu.version === 'string' && TapLu.version.length > 0, TapLu.version],
      ['createSessionStore()', typeof TapLu.createSessionStore === 'function'],
      ['createBrowserRouter()', typeof TapLu.createBrowserRouter === 'function'],
      ['createContinuationStore()', typeof TapLu.createContinuationStore === 'function'],
      ['routeMatches()', typeof TapLu.routeMatches === 'function'],
      ['导出数量', Object.keys(TapLu).length, Object.keys(TapLu).length + ' 个'],
    ]
    box.innerHTML = ''
    checks.forEach(function (item) {
      var row = document.createElement('span')
      row.className = 'pg-check ' + (item[1] ? 'ok' : 'bad')
      row.textContent = (item[1] ? '✓ ' : '✗ ') + item[0] + (item[2] !== undefined ? '：' + item[2] : '')
      box.appendChild(row)
    })
  })()
})()
