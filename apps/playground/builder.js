/* 配置台验收页：完整演练「点元素 → 填写文案 → 预览 → 导出」流程 */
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
    log('已拾取第 ' + ((payload && payload.index) + 1) + ' 步目标：' + (step ? step.kind + ':' + step.expr : '居中显示'))
  })

  builder.on('preview', function (flow) {
    log('开始预览：' + flow.name + '（' + flow.steps.length + ' 步）')
  })

  builder.on('change', function (flow) {
    var tip = document.getElementById('draft-tip')
    if (tip) tip.textContent = '草稿：' + flow.steps.length + ' 步 · key=' + flow.key
  })

  // 页面按钮仅用于演示，点击后不会跳转
  document.getElementById('wz-drop').addEventListener('click', function () {
    log('（页面事件）点击上传区')
  })
  document.getElementById('wz-next').addEventListener('click', function () {
    log('（页面事件）点击「下一步：设置查询」')
  })
  document.getElementById('wz-save').addEventListener('click', function () {
    log('（页面事件）点击「保存为草稿」')
  })

  log('配置台已就绪，右侧面板可直接使用')
})()
