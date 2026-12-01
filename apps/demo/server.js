/* 服务端记录 —— createHttpStore() 的完整例子（浏览器裸脚本，TapLu 来自全局） */
/* global TapLu */
(function () {
  var API = '/api/guides'
  var USER = 'demo-1201'          // 真实项目里换成登录用户的 id，由后端从会话取
  var FLOW_KEY = 'server-publish'

  var store = TapLu.createHttpStore({
    baseUrl: API,
    headers: { 'x-taplu-user': USER }
  })

  var guide = TapLu.createGuide({
    store: store,
    renderer: TapLu.driverRenderer(),
    debug: true
  })

  var el = function (id) {
    return document.getElementById(id)
  }

  function fmt(ts) {
    return ts ? new Date(ts).toLocaleString('zh-CN') : '—'
  }

  function render(debug) {
    var rows = debug && debug.progress ? debug.progress : []
    if (!rows.length) {
      el('rows').innerHTML = '<tr><td colspan="4">这个账号还没有任何记录</td></tr>'
    } else {
      el('rows').innerHTML = rows
        .map(function (item) {
          return (
            '<tr><td>' + item.flowKey + '</td>' +
            '<td>' + item.status + '</td>' +
            '<td>' + (item.stepIndex + 1) + '</td>' +
            '<td>' + fmt(item.updatedAt) + '</td></tr>'
          )
        })
        .join('')
    }
    el('dump').textContent = JSON.stringify(
      { progress: rows, hits: debug ? debug.hits.length : 0, misses: debug ? debug.misses.length : 0 },
      null,
      2
    )
  }

  function refresh() {
    return fetch(API + '/_debug', { headers: { 'x-taplu-user': USER } })
      .then(function (res) {
        return res.ok ? res.json() : { progress: [], hits: [], misses: [] }
      })
      .then(render)
      .catch(function (error) {
        el('rows').innerHTML = '<tr><td colspan="4">读取失败：' + error.message + '</td></tr>'
      })
  }

  el('btn-start').addEventListener('click', function () {
    void guide.start(FLOW_KEY).then(refresh)
  })
  el('btn-reset').addEventListener('click', function () {
    fetch(API + '/progress/' + encodeURIComponent(FLOW_KEY), {
      method: 'DELETE',
      headers: { 'x-taplu-user': USER }
    }).then(refresh)
  })
  el('btn-refresh').addEventListener('click', refresh)

  guide.on('end', function () {
    setTimeout(refresh, 300)      // 给 saveProgress 一点时间落到服务端
  })

  // 进页面先按服务端记录决定教不教：status 为 done 就不打扰
  store.getProgress(FLOW_KEY).then(function (progress) {
    if (!progress || (progress.status !== 'done' && progress.status !== 'skipped')) {
      void guide.start(FLOW_KEY)
    }
  })
  refresh()
})()
