/* 服务端记录示例：createHttpStore() 的完整用法（浏览器直接加载的脚本，TapLu 由全局变量提供） */
/* global TapLu */
(function () {
  var API = '/api/guides'
  var USER = 'demo-1201'          // 真实项目中替换为登录用户的 id，由后端从会话中读取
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
      el('rows').innerHTML = '<tr><td colspan="4">该账号暂无记录</td></tr>'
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

  var API_HINT =
    '接口不可用：本页需通过参考后端的同源地址访问。' +
    '执行 node apps/store-server/server.mjs，然后打开 http://127.0.0.1:4180/apps/demo/server.html'

  function refresh() {
    return fetch(API + '/_debug', { headers: { 'x-taplu-user': USER } })
      .then(function (res) {
        if (!res.ok) {
          el('dump').textContent = API_HINT
          return { progress: [], hits: [], misses: [] }
        }
        return res.json()
      })
      .then(render)
      .catch(function () {
        el('rows').innerHTML = '<tr><td colspan="4">接口不可用</td></tr>'
        el('dump').textContent = API_HINT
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
    setTimeout(refresh, 300)      // 留出时间，等待 saveProgress 写入服务端
  })

  // 进入页面时先读取服务端记录，决定是否播放：status 为 done 时不播放
  store.getProgress(FLOW_KEY).then(function (progress) {
    if (!progress || (progress.status !== 'done' && progress.status !== 'skipped')) {
      void guide.start(FLOW_KEY)
    }
  })
  refresh()
})()
