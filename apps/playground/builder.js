/* 配置台验收页：把「点元素 -> 填文案 -> 预览 -> 导出」整条链路跑一遍 */
(function () {
  'use strict'

  var logEl = document.getElementById('log')
  function log(message) {
    var time = new Date().toLocaleTimeString('zh-CN', { hour12: false })
    logEl.textContent += '\n[' + time + '] ' + message
    logEl.scrollTop = logEl.scrollHeight
  }

  var builder = window.TapLuBuilder.createBuilder({
    name: '演示：发布一条查询',
    key: 'demo-publish',
  })
  window.builder = builder

  builder.on('pick', function (payload) {
    var step = payload && payload.target && payload.target.candidates[0]
    log('拾取到第 ' + ((payload && payload.index) + 1) + ' 步目标：' + (step ? step.kind + ':' + step.expr : '居中卡片'))
  })

  builder.on('preview', function (flow) {
    log('开始预览：' + flow.name + '（' + flow.steps.length + ' 步）')
  })

  builder.on('change', function (flow) {
    var tip = document.getElementById('draft-tip')
    if (tip) tip.textContent = '草稿：' + flow.steps.length + ' 步 · key=' + flow.key
  })

  // 页面上的两个按钮只是靶子，点它们不换页
  document.getElementById('wz-drop').addEventListener('click', function () {
    log('（页面事件）点了上传区')
  })
  document.getElementById('wz-next').addEventListener('click', function () {
    log('（页面事件）点了「下一步：设置查询」')
  })
  document.getElementById('wz-save').addEventListener('click', function () {
    log('（页面事件）点了「保存为草稿」')
  })

  log('配置台已就绪，右侧面板可以直接用')
})()
