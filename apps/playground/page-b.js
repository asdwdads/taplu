/* 第 2 页的验收脚本：上来先看有没有便签，有就接着上一页继续。 */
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
    name: '发布一条查分查询（第 2 页：设置与发布）',
    steps: [
      {
        id: 'draft',
        target: {
          candidates: [
            /* 这一条是故意的：页面里没有 data-guide="save-draft"，
               所以它会从第 2 顺位 id 命中，顺带再演示一次「靠兜底」 */
            { kind: 'attr', expr: 'data-guide="save-draft"', weight: 100 },
            { kind: 'id', expr: 'wz-save', weight: 80 },
            { kind: 'text', expr: '保存为草稿', weight: 60 },
          ],
        },
        placement: 'top',
        content: {
          title: '改到一半可以先存着',
          body: '草稿不对外，家长看不到。等设置齐了再发布，线上那份不会因为你的编辑而变。',
          blocks: [{ type: 'text', text: '这条引导来自上一页——页面换了，话没断。' }],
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
          title: '都齐了就发布',
          body: '发布之后家长才能用链接查。改过的内容会先存成草稿，点「发布修改」才对外生效。',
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
      log('miss', '第 ' + report.stepId + ' 步全部候选落空：' + report.triedSelectors.join(' / '))
    },
    onError: function (error) {
      log('error', error.message)
    },
  })

  function paintPending() {
    var pending = guide.pending()
    metaPending.textContent = pending
      ? pending.flowKey + '（等 ' + pending.route + '）'
      : '没有'
  }

  guide.on(function (event) {
    if (event.type === 'step') {
      var resolved = event.resolved
      tagState.textContent = '第 ' + (event.state.stepIndex + 1) + ' / ' + event.state.total + ' 步'
      metaTarget.textContent = resolved.element
        ? resolved.element.tagName.toLowerCase() + (resolved.element.id ? '#' + resolved.element.id : '')
        : '（无目标 / 居中卡片）'
      metaHit.textContent =
        resolved.hitLevel < 0
          ? '全部落空'
          : '第 ' + (resolved.hitLevel + 1) + ' 顺位命中' + (resolved.hitLevel === 0 ? '（页面健康）' : '（在靠兜底）')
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
    log('start', '手动续播：有便签就接着放，没有就从头放 demo-publish-b')
    guide.resume().then(function (ok) {
      if (!ok) {
        log('info', '没有可用的便签（可能过期或还没做完第 1 页），直接从头放这一页的引导')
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
    log('info', '便签已清掉：下次进这一页不会再自动接上')
  })

  /* 一进页面就试一次：这就是宿主该写的全部代码——一句 resume() */
  log('info', '页面加载完成，路由 = ' + window.location.pathname)
  paintPending()
  guide.resume().then(function (ok) {
    paintPending()
    if (!ok) {
      log('info', '这次没有便签（比如你直接打开了这一页），点「手动继续」看这一页自己的引导')
    } else {
      log('info', '便签命中，接着上一页继续')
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
