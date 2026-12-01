/* 验收台脚本：只用 window.TapLu，不 import 任何东西。 */
;(function () {
  'use strict'

  var TapLu = window.TapLu
  var logEl = document.getElementById('log')
  var tagState = document.getElementById('tag-state')
  var metaTarget = document.getElementById('meta-target')
  var metaHit = document.getElementById('meta-hit')
  var metaTried = document.getElementById('meta-tried')

  function log(kind, text) {
    var li = document.createElement('li')
    li.className = 'pg-log-item ' + kind
    var time = new Date().toLocaleTimeString('zh-CN', { hour12: false })
    li.innerHTML = '<span class="pg-log-time">' + time + '</span><span class="pg-log-kind">' + kind + '</span><span class="pg-log-text"></span>'
    li.querySelector('.pg-log-text').textContent = text
    logEl.appendChild(li)
    logEl.scrollTop = logEl.scrollHeight
  }

  /* 一张示意图，证明 content.blocks 能放图片（data URI，不联网） */
  var sampleImage =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120">' +
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#2563eb"/><stop offset="1" stop-color="#0ea5e9"/></linearGradient></defs>' +
        '<rect width="320" height="120" fill="url(#g)"/>' +
        '<text x="18" y="52" fill="#fff" font-size="16" font-family="sans-serif">第一行是表头</text>' +
        '<text x="18" y="80" fill="#dbeafe" font-size="13" font-family="sans-serif">姓名 / 班级 / 总分</text>' +
      '</svg>',
    )

  var flow = {
    schemaVersion: 1,
    key: 'demo-publish-a',
    version: 1,
    name: '发布一条查分查询（第 1 页：上传）',
    theme: { primary: '#2563eb' },
    meta: { activityId: 'demo-2026-11' },
    /* 这一条走完，下一页接着放 demo-publish-b —— 这就是跨页续播的写法 */
    next: [{ flowKey: 'demo-publish-b', route: '/apps/playground/page-b.html', carryState: true }],
    steps: [
      {
        id: 'welcome',
        placement: 'center',
        content: {
          title: '先认识这条线',
          body: '这条引导会带你走一遍「发布一条查询」，分两页：这页上传名单，下一页设置和发布。点遮罩可以跳过当前这步，右上角的关闭随时能结束。',
        },
        allow: { previous: false, close: true, clickOutside: 'skip' },
      },
      {
        id: 'upload',
        target: {
          candidates: [
            { kind: 'attr', expr: 'data-guide="upload"', weight: 100 },
            { kind: 'id', expr: 'wz-drop', weight: 80 },
            { kind: 'text', expr: '点击或拖拽 Excel 到这里', weight: 60 },
            { kind: 'css', expr: '.pg-drop', weight: 30 },
          ],
          expect: { textIncludes: 'Excel' },
          snapshot: '<div id="wz-drop" data-guide="upload">',
        },
        placement: 'right',
        content: {
          title: '第一步：把名单传上来',
          body: '第一行必须是表头，TapLu 会拿表头当查询条件。拖拽或点击都行。',
          blocks: [
            { type: 'image', src: sampleImage, alt: '表头示意' },
            { type: 'text', text: '最多 2 万行，超过就先拆成两个活动。' },
          ],
        },
        advance: { mode: 'click' },
        allow: { previous: true, close: true, clickOutside: 'block' },
      },
      {
        id: 'next',
        target: {
          candidates: [
            { kind: 'attr', expr: 'data-guide="next"', weight: 100 },
            { kind: 'id', expr: 'wz-next', weight: 80 },
            { kind: 'text', expr: '下一步：设置查询', weight: 60 },
          ],
          snapshot: '<button id="wz-next" data-guide="next">',
        },
        placement: 'top',
        content: {
          title: '这一步得你自己点',
          body: '这个按钮不点，引导不会往前走（8 秒后提醒你一次，再等 8 秒才允许跳过）。点了之后它会跳到第 2 页，引导在那里自动接上。',
        },
        advance: {
          mode: 'action',
          action: { event: 'click', timeoutMs: 8000, onTimeout: 'hint' },
        },
        allow: { previous: false, close: true, clickOutside: 'block' },
      },
    ],
  }

  var store = TapLu.createSessionStore({ flows: [flow] })
  var router = TapLu.createBrowserRouter()

  var guide = TapLu.createGuide({
    store: store,
    router: router,
    renderer: TapLu.driverRenderer({ allowHtml: true }),
    debug: true,
    onMiss: function (report) {
      log('miss', '第 ' + report.stepId + ' 步全部候选落空，尝试过：' + report.triedSelectors.join(' / '))
    },
    onError: function (error) {
      log('error', error.message)
    },
  })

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
      var pending = guide.pending()
      if (pending) {
        log('info', '留了续播便签：' + pending.flowKey + ' → 等到 ' + pending.route + ' 再放（带过去 ' + JSON.stringify(pending.carry ?? null) + '）')
      }
      return
    }

    if (event.type === 'miss') {
      log('miss', event.report.stepId)
    }
  })

  document.getElementById('btn-start').addEventListener('click', function () {
    logEl.innerHTML = ''
    log('start', '开始引导 demo-publish-a')
    guide.start('demo-publish-a')
  })

  document.getElementById('btn-reset').addEventListener('click', function () {
    guide.resetProgress('demo-publish-a')
    tagState.textContent = '未开始'
    log('info', '进度已重置，下次可当作首次进入')
  })

  /* 这个按钮既是被引导的目标，也真的会跳走——跳到第 2 页，引导在那里接上 */
  document.getElementById('wz-next').addEventListener('click', function () {
    log('info', '0.15 秒后跳到第 2 页（设置与发布）')
    setTimeout(function () {
      window.location.href = './page-b.html'
    }, 150)
  })

  /* 模拟一次「页面改版」：把语义属性摘掉，看候选链怎么降级 */
  document.getElementById('chk-break').addEventListener('change', function (event) {
    var broken = event.target.checked
    var nodes = document.querySelectorAll('[data-guide]')
    for (var i = 0; i < nodes.length; i += 1) {
      if (broken) {
        nodes[i].setAttribute('data-guide-backup', nodes[i].getAttribute('data-guide'))
        nodes[i].removeAttribute('data-guide')
      } else if (nodes[i].hasAttribute('data-guide-backup')) {
        nodes[i].setAttribute('data-guide', nodes[i].getAttribute('data-guide-backup'))
        nodes[i].removeAttribute('data-guide-backup')
      }
    }
    log('info', broken ? '已删除所有 data-guide（模拟改版）' : '已还原 data-guide')
  })

  /* 自检面板：装上了没有、装的哪一版、样式变量有没有生效 */
  ;(function selfCheck() {
    var box = document.getElementById('selfcheck')
    var style = getComputedStyle(document.documentElement)
    var checks = [
      ['全局变量 window.TapLu', typeof TapLu === 'object' && TapLu !== null],
      ['version', typeof TapLu.version === 'string' && TapLu.version.length > 0, TapLu.version],
      ['info()', typeof TapLu.info === 'function', TapLu.info ? TapLu.info().name : ''],
      ['createGuide()', typeof TapLu.createGuide === 'function'],
      ['driverRenderer()', typeof TapLu.driverRenderer === 'function'],
      ['主题变量生效', style.getPropertyValue('--taplu-primary').trim().length > 0, style.getPropertyValue('--taplu-primary').trim()],
      ['导出数量', Object.keys(TapLu).length, Object.keys(TapLu).length + ' 个'],
    ]
    box.innerHTML = ''
    checks.forEach(function (item) {
      var row = document.createElement('span')
      row.className = 'pg-check ' + (item[1] ? 'ok' : 'bad')
      row.textContent = (item[1] ? '✓ ' : '✗ ') + item[0] + (item[2] ? '：' + item[2] : '')
      box.appendChild(row)
    })
  })()
})()
