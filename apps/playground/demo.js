/* 验收台脚本：仅使用 window.TapLu 全局对象，不导入其他模块。 */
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

  /* 用于验证 content.blocks 支持图片的示例图（data URI，不访问网络） */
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
    name: '发布查分查询（第 1 页：上传名单）',
    theme: { primary: '#2563eb' },
    meta: { activityId: 'demo-2026-11' },
    /* 本流程走完后，下一页继续播放 demo-publish-b：跨页续播的写法 */
    next: [{ flowKey: 'demo-publish-b', route: '/apps/playground/page-b.html', carryState: true }],
    steps: [
      {
        id: 'welcome',
        placement: 'center',
        content: {
          title: '引导概览',
          body: '本引导演示「发布一条查询」的完整流程，分为两页：本页上传名单，下一页设置并发布。点击遮罩可跳过当前步骤，右上角关闭按钮可随时结束引导。',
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
          title: '第一步：上传名单',
          body: '第一行必须为表头，TapLu 使用表头作为查询条件。可选择文件或直接拖拽上传。',
          blocks: [
            { type: 'image', src: sampleImage, alt: '表头示意' },
            { type: 'text', text: '单个文件最多 2 万行，超出时请拆分为两个活动。' },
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
          title: '点击该按钮继续',
          body: '未点击该按钮时引导不会前进（8 秒后提示一次，再等待 8 秒方可跳过）。点击后会跳转到第 2 页，引导将在该页自动接续。',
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
      log('miss', '第 ' + report.stepId + ' 步候选全部未命中（断链），已尝试：' + report.triedSelectors.join(' / '))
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
      var pending = guide.pending()
      if (pending) {
        log('info', '已保存续播记录：' + pending.flowKey + ' → 到达 ' + pending.route + ' 后播放（携带状态 ' + JSON.stringify(pending.carry ?? null) + '）')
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
    log('info', '进度已重置，下次进入将按首次访问处理')
  })

  /* 该按钮既是引导锚点，也会真实跳转：跳转到第 2 页后由该页接续引导 */
  document.getElementById('wz-next').addEventListener('click', function () {
    log('info', '0.15 秒后跳转到第 2 页（设置与发布）')
    setTimeout(function () {
      window.location.href = './page-b.html'
    }, 150)
  })

  /* 模拟页面改版：移除语义属性，观察候选选择器的降级行为 */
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

  /* ── 拾取器：点击元素 → 候选选择器 → 可运行的 flow ─────────── */
  var PICK_COUNT = 3
  var pickState = document.getElementById('pick-state')
  var pickList = document.getElementById('pick-list')
  var pickJson = document.getElementById('pick-json')
  var btnPick = document.getElementById('btn-pick')
  var btnPickRun = document.getElementById('btn-pick-run')
  var btnPickClear = document.getElementById('btn-pick-clear')

  var picked = []
  var pickedFlow = null
  var pickedGuide = null

  function describeEl(element) {
    var tag = element.tagName.toLowerCase()
    if (element.id) return tag + '#' + element.id
    var key = element.getAttribute('data-guide')
    if (key) return tag + '[data-guide="' + key + '"]'
    var text = (element.textContent || '').replace(/\s+/g, ' ').trim()
    return text && text.length <= 20 ? tag + '「' + text + '」' : tag
  }

  function renderPicked() {
    pickList.innerHTML = ''
    picked.forEach(function (entry, index) {
      var li = document.createElement('li')
      li.className = 'pg-pick-item'

      var head = document.createElement('b')
      head.textContent = '第 ' + (index + 1) + ' 步'
      li.appendChild(head)

      var name = document.createElement('span')
      name.textContent = describeEl(entry.element)
      li.appendChild(name)

      entry.step.target.candidates.forEach(function (candidate) {
        var chip = document.createElement('code')
        chip.textContent = candidate.kind + ':' + candidate.expr + ' · ' + (candidate.weight || 0)
        li.appendChild(chip)
      })

      var check = document.createElement('span')
      var resolved = TapLu.resolveTarget(entry.step.target)
      check.textContent =
        resolved.element === entry.element
          ? '校验通过：第 ' + (resolved.hitLevel + 1) + ' 顺位命中'
          : '校验失败'
      li.appendChild(check)

      pickList.appendChild(li)
    })

    pickedFlow =
      picked.length === 0
        ? null
        : {
            schemaVersion: 1,
            key: 'picked-demo',
            version: 1,
            name: '拾取器生成的引导',
            steps: picked.map(function (entry) {
              return entry.step
            }),
          }

    pickJson.textContent = pickedFlow ? JSON.stringify(pickedFlow, null, 2) : '（暂无拾取结果）'
    btnPickRun.disabled = picked.length === 0
    pickState.textContent = picked.length === 0 ? '未开始' : '已拾取 ' + picked.length + ' 个'
  }

  function pickOnce(index) {
    return TapLu.pickElement({
      hint: '请点击第 ' + (index + 1) + ' 个需要讲解的元素（按 Esc 结束）',
    }).then(function (result) {
      if (!result) return false
      var step = TapLu.toStep(result.element, {
        id: 'picked-' + (index + 1),
        content: {
          title: '第 ' + (index + 1) + ' 步：' + describeEl(result.element),
          body: '该锚点由拾取器采集，包含 ' + result.target.candidates.length + ' 条候选选择器。',
        },
        placement: index === 0 ? 'right' : 'auto',
      })
      picked.push({ element: result.element, step: step })
      renderPicked()
      log('pick', '已采集 ' + describeEl(result.element) + '，候选选择器 ' + result.target.candidates.length + ' 条')
      return true
    })
  }

  function pickSequence(count) {
    var index = 0
    function loop() {
      if (index >= count) return Promise.resolve()
      return pickOnce(index).then(function (kept) {
        if (!kept) {
          log('info', '提前结束拾取（Esc），已采集 ' + picked.length + ' 个')
          return undefined
        }
        index += 1
        return loop()
      })
    }
    return loop()
  }

  btnPick.addEventListener('click', function () {
    if (pickedGuide) {
      pickedGuide.destroy()
      pickedGuide = null
    }
    guide.stop()
    picked = []
    renderPicked()
    btnPick.disabled = true
    pickState.textContent = '拾取中…'
    log('info', '已进入拾取模式，最多采集 ' + PICK_COUNT + ' 个元素')
    pickSequence(PICK_COUNT)
      .then(function () {
        btnPick.disabled = false
        if (!pickedFlow) pickState.textContent = '未开始'
        else log('info', 'JSON 已生成，可点击「运行这份 JSON」')
      })
      .catch(function (error) {
        btnPick.disabled = false
        pickState.textContent = '异常'
        log('error', error.message)
      })
  })

  btnPickRun.addEventListener('click', function () {
    if (!pickedFlow) return
    if (pickedGuide) pickedGuide.destroy()
    pickedGuide = TapLu.createGuide({
      store: TapLu.createMemoryStore(),
      renderer: TapLu.driverRenderer(),
      debug: true,
      onMiss: function (report) {
        log('miss', '拾取流程第 ' + report.stepId + ' 步候选全部未命中')
      },
      onError: function (error) {
        log('error', error.message)
      },
    })
    pickedGuide.on(function (event) {
      if (event.type === 'step') {
        var resolved = event.resolved
        tagState.textContent = '拾取流程 ' + (event.state.stepIndex + 1) + ' / ' + event.state.total + ' 步'
        metaTarget.textContent = resolved.element
          ? resolved.element.tagName.toLowerCase() + (resolved.element.id ? '#' + resolved.element.id : '')
          : '（无锚点 / 居中显示）'
        metaHit.textContent =
          resolved.hitLevel < 0
            ? '断链（全部未命中）'
            : '第 ' + (resolved.hitLevel + 1) + ' 顺位命中'
        metaTried.textContent = resolved.triedSelectors.length ? resolved.triedSelectors.join(' → ') : '—'
      }
      if (event.type === 'end') {
        tagState.textContent = '拾取流程结束（' + event.reason + '）'
      }
    })
    log('start', '运行拾取器生成的 JSON（' + pickedFlow.steps.length + ' 步）')
    pickedGuide.startFlow(pickedFlow)
  })

  btnPickClear.addEventListener('click', function () {
    if (pickedGuide) {
      pickedGuide.destroy()
      pickedGuide = null
    }
    picked = []
    renderPicked()
    pickState.textContent = '未开始'
    log('info', '拾取结果已清空')
  })

  renderPicked()

  /* 自检面板：检查是否加载成功、加载的版本、样式变量是否生效 */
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
      ['pickElement()', typeof TapLu.pickElement === 'function'],
      ['toStep()', typeof TapLu.toStep === 'function'],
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
