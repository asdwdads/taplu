/* global TapLu */
/**
 * 退出方式演示：走完 / 关闭按钮 / ESC / 跳过，四种结束各自写入什么状态。
 */
;(function () {
  var FLOW_KEY = 'demo-exit'

  var flow = {
    schemaVersion: 1,
    key: FLOW_KEY,
    version: 1,
    name: '退出方式演示',
    start: { trigger: 'first-visit', once: true },
    steps: [
      {
        id: 'upload',
        target: {
          candidates: [
            { kind: 'attr', expr: 'data-guide="upload"', weight: 100 },
            { kind: 'id', expr: 'upload', weight: 80 },
          ],
          expect: { tag: 'div' },
        },
        placement: 'bottom',
        content: {
          title: '第一步：上传名单',
          body: '关闭按钮、ESC、页面上的「跳过这条」，三种退出方式都会记为「已看过」。',
        },
        allow: { skip: true, skipBtnText: '跳过这条' },
      },
      {
        id: 'settings',
        target: {
          candidates: [
            { kind: 'attr', expr: 'data-guide="settings"', weight: 100 },
            { kind: 'id', expr: 'settings', weight: 80 },
          ],
        },
        placement: 'top',
        content: {
          title: '第二步：设置查询条件',
          body: '这一步没有开启 allow.skip，所以气泡里不会出现跳过按钮。',
        },
      },
      {
        id: 'publish',
        target: {
          candidates: [
            { kind: 'attr', expr: 'data-guide="publish"', weight: 100 },
            { kind: 'id', expr: 'publish', weight: 80 },
          ],
        },
        placement: 'top',
        content: { title: '第三步：发布', body: '走完这一步，状态记为 done。' },
      },
    ],
  }

  var store = TapLu.createLocalStore({ flows: [flow] })
  var guide = TapLu.createGuide({ store: store, renderer: TapLu.driverRenderer() })

  var elActive = document.getElementById('st-active')
  var elStep = document.getElementById('st-step')
  var elStatus = document.getElementById('st-status')
  var elLog = document.getElementById('log')

  function line(text) {
    elLog.textContent += text + '\n'
    elLog.scrollTop = elLog.scrollHeight
  }

  function render(state) {
    elActive.textContent = state.active ? '是' : '否'
    elStep.textContent = state.active ? (state.step && state.step.content ? state.step.content.title : state.stepIndex + 1) : '—'
    var progress = store.getProgress(FLOW_KEY)
    elStatus.textContent = progress ? progress.status : '没有记录'
  }

  guide.on('change', render)
  guide.on('step', function (state, resolved) {
    render(state)
    line('step  ' + resolved.step.id + '（第 ' + (state.stepIndex + 1) + ' / ' + state.total + ' 步）')
  })
  guide.on('end', function (payload) {
    line('end   ' + payload.reason)
    render(guide.state())
  })

  document.getElementById('btn-start').addEventListener('click', function () {
    line('手动重新展示')
    guide.start(FLOW_KEY)
  })
  document.getElementById('btn-reset').addEventListener('click', function () {
    guide.resetProgress(FLOW_KEY)
    line('已清掉记录，刷新页面会重新展示')
    render(guide.state())
  })

  line('进入页面，调用 startOnce()')
  void guide.startOnce(FLOW_KEY).then(function (shown) {
    line(shown ? '展示引导' : '本设备已看过，不再展示')
    render(guide.state())
  })
})()
