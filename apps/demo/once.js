/* 「只教一次」——localStore 记账 + startOnce 的完整例子（浏览器裸脚本，走 <script>；TapLu 来自全局） */
/* global TapLu */
(function () {
  var flow = {
    schemaVersion: 1,
    key: 'demo-once',
    version: 1,
    name: '第一次发查询要知道的三件事',
    start: { trigger: 'first-visit', once: true },
    steps: [
      {
        id: 'upload',
        target: {
          candidates: [
            { kind: 'attr', expr: 'data-guide="upload"', weight: 100 },
            { kind: 'id', expr: 'upload', weight: 80 }
          ]
        },
        placement: 'bottom',
        content: {
          title: '第一步：把名单传上来',
          body: '第一行当表头，一列一个查询条件。传完系统会先给你看一眼解析结果。'
        },
        allow: { clickOutside: 'skip' }
      },
      {
        id: 'draft',
        target: {
          candidates: [
            { kind: 'id', expr: 'draft', weight: 80 },
            { kind: 'text', expr: '保存为草稿', weight: 60 }
          ]
        },
        placement: 'top',
        content: {
          title: '第二步：随时存草稿',
          body: '改到一半可以先存着，草稿不会出现在家长那边。'
        }
      },
      {
        id: 'next',
        target: {
          candidates: [
            { kind: 'attr', expr: 'data-guide="next"', weight: 100 },
            { kind: 'id', expr: 'next', weight: 80 }
          ]
        },
        placement: 'top',
        content: {
          title: '第三步：下一步去设置查询',
          body: '这一步得你自己点——点了才说明你找到了。设置页里改的也是草稿，发布后才生效。'
        },
        advance: {
          mode: 'action',
          action: { event: 'click', timeoutMs: 12000, onTimeout: 'hint' }
        },
        allow: { clickOutside: 'block' }
      }
    ]
  }

  var store = TapLu.createLocalStore({ flows: [flow] })
  var guide = TapLu.createGuide({
    store: store,
    renderer: TapLu.driverRenderer(),
    debug: true
  })

  var el = function (id) {
    return document.getElementById(id)
  }

  function render() {
    var pending = guide.pending()
    var progress = store.getProgress(flow.key)
    var seen = progress && (progress.status === 'done' || progress.status === 'skipped')
    var at = progress ? new Date(progress.updatedAt) : null

    el('s-seen').innerHTML = seen
      ? '<span class="tag on">看过，不会再自动弹</span>'
      : '<span class="tag">没看过' + (pending ? '（但有跨页便签）' : '') + '</span>'
    el('s-status').textContent = progress ? progress.status + '（第 ' + (progress.stepIndex + 1) + ' 步）' : '没有记录'
    el('s-at').textContent = at ? at.toLocaleString('zh-CN') : '—'
    el('s-hits').textContent = store.hits.length + ' 条命中 / ' + store.misses.length + ' 条落空'
  }

  guide.on('step', function (state, resolved) {
    el('hint').textContent = '第 ' + (resolved.step ? state.index + 1 : state.index + 1) + ' 步：' + (resolved.step.content && resolved.step.content.title ? resolved.step.content.title : resolved.step.id)
  })
  guide.on('end', function (payload) {
    el('hint').textContent = '引导结束了（' + payload.reason + '），下面这行记录已经写进 localStorage。'
    render()
  })

  el('btn-replay').addEventListener('click', function () {
    void guide.start(flow.key).then(render)
  })
  el('btn-reset').addEventListener('click', function () {
    store.reset(flow.key)
    el('hint').textContent = '记录清掉了。刷新页面，它就会像第一次进来一样自动教你一遍。'
    render()
  })
  el('next').addEventListener('click', function () {
    el('hint').textContent = '（靶子被点了：真实系统这里会跳到设置页）'
  })

  render()
  // 关键一行：没看过才教。看过就返回 false，一个像素都不画。
  void guide.startOnce(flow.key).then(render)
})()
