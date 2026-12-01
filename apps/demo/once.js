/* 「只教一次」示例：localStore 记录进度 + startOnce 的完整用法（浏览器直接加载的脚本，通过 <script> 引入；TapLu 由全局变量提供） */
/* global TapLu */
(function () {
  var flow = {
    schemaVersion: 1,
    key: 'demo-once',
    version: 1,
    name: '首次发布查询的三个要点',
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
          title: '第一步：上传名单',
          body: '第一行作为表头，一列对应一个查询条件。上传完成后系统会先显示解析结果供核对。'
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
          title: '第二步：保存草稿',
          body: '编辑过程中可随时保存草稿，草稿不会显示在家长端。'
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
          title: '第三步：进入设置查询',
          body: '这一步需点击按钮后才会前进。设置页中的修改同样写入草稿，发布后才生效。'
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
      ? '<span class="tag on">已看过，不再自动弹出</span>'
      : '<span class="tag">未看过' + (pending ? '（存在跨页续播记录）' : '') + '</span>'
    el('s-status').textContent = progress ? progress.status + '（第 ' + (progress.stepIndex + 1) + ' 步）' : '没有记录'
    el('s-at').textContent = at ? at.toLocaleString('zh-CN') : '—'
    el('s-hits').textContent = store.hits.length + ' 条命中 / ' + store.misses.length + ' 条断链'
  }

  guide.on('step', function (state, resolved) {
    el('hint').textContent = '第 ' + (resolved.step ? state.index + 1 : state.index + 1) + ' 步：' + (resolved.step.content && resolved.step.content.title ? resolved.step.content.title : resolved.step.id)
  })
  guide.on('end', function (payload) {
    el('hint').textContent = '引导已结束（' + payload.reason + '），下方记录已写入 localStorage。'
    render()
  })

  el('btn-replay').addEventListener('click', function () {
    void guide.start(flow.key).then(render)
  })
  el('btn-reset').addEventListener('click', function () {
    store.reset(flow.key)
    el('hint').textContent = '记录已清空。刷新页面后将按首次访问处理，自动播放一次引导。'
    render()
  })
  el('next').addEventListener('click', function () {
    el('hint').textContent = '（示例按钮被点击：真实系统中此处会跳转到设置页）'
  })

  render()
  // 关键一行：仅在未看过时播放。已看过时返回 false，不渲染任何内容。
  void guide.startOnce(flow.key).then(render)
})()
