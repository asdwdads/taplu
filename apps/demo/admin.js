/* 引导管理页（参考实现）：列表 + 保存 + 发布 + 删除，全部走 createHttpAdminStore */
/* global TapLu, TapLuBuilder */

const admin = TapLu.createHttpAdminStore({ baseUrl: '/api/guides' })

const els = {
  rows: document.getElementById('rows'),
  table: document.getElementById('table'),
  empty: document.getElementById('empty'),
  notice: document.getElementById('notice'),
  newBtn: document.getElementById('btn-new'),
  reloadBtn: document.getElementById('btn-reload'),
}

let records = []
let builder = null

function say(message, kind) {
  els.notice.textContent = message
  els.notice.style.color = kind === 'error' ? '#c0392b' : '#6b7280'
}

function formatTime(value) {
  try {
    return new Date(value).toLocaleString('zh-CN', { hour12: false })
  } catch {
    return '—'
  }
}

function statusText(status) {
  return status === 'published' ? '已发布' : '草稿'
}

function ensureBuilder() {
  if (builder) return builder
  // 配置台是常驻右侧抽屉：给主内容留出位置，否则表格右侧的操作按钮会被盖住
  document.getElementById('main')?.classList.add('has-panel')
  builder = TapLuBuilder.createBuilder({
    name: '未命名引导',
    key: 'new-guide',
    onSave: async (flow) => {
      const previous = records.find((item) => item.key === flow.key)
      const now = Date.now()
      const saved = await admin.saveRecord({
        key: flow.key,
        flow,
        status: previous ? previous.status : 'draft',
        createdAt: previous ? previous.createdAt : now,
        updatedAt: now,
      })
      if (!saved) throw new Error('服务端没有接受这次保存，请检查接口是否在线')
      await load()
      say(previous ? `已保存「${flow.name || flow.key}」，状态仍是${statusText(saved.status)}` : `已创建「${flow.name || flow.key}」，当前为草稿`)
    },
  })
  return builder
}

function openEditor(flow) {
  const instance = ensureBuilder()
  instance.setFlow(flow)
  instance.open()
}

function render() {
  els.rows.textContent = ''
  const hasRecords = records.length > 0
  els.table.hidden = !hasRecords
  els.empty.hidden = hasRecords
  if (!hasRecords) return

  for (const record of records) {
    const row = document.createElement('tr')

    const keyCell = document.createElement('td')
    const keyText = document.createElement('span')
    keyText.className = 'adm-key'
    keyText.textContent = record.key
    keyCell.append(keyText)

    const nameCell = document.createElement('td')
    nameCell.textContent = record.flow?.name || '—'

    const stepCell = document.createElement('td')
    stepCell.textContent = String(record.flow?.steps?.length ?? 0)

    const statusCell = document.createElement('td')
    const badge = document.createElement('span')
    badge.className = `adm-status ${record.status}`
    badge.textContent = statusText(record.status)
    statusCell.append(badge)

    const timeCell = document.createElement('td')
    timeCell.textContent = formatTime(record.updatedAt)

    const opsCell = document.createElement('td')
    const ops = document.createElement('div')
    ops.className = 'adm-ops'

    const edit = document.createElement('button')
    edit.type = 'button'
    edit.textContent = '编辑'
    edit.addEventListener('click', () => openEditor(record.flow))
    ops.append(edit)

    const toggle = document.createElement('button')
    toggle.type = 'button'
    toggle.textContent = record.status === 'published' ? '转草稿' : '发布'
    toggle.addEventListener('click', async () => {
      const next = record.status === 'published' ? 'draft' : 'published'
      const updated = await admin.setStatus(record.key, next)
      if (!updated) {
        say('切换状态失败，请检查接口是否在线', 'error')
        return
      }
      await load()
      say(next === 'published' ? `「${record.key}」已发布，播放端现在读得到` : `「${record.key}」已转为草稿，播放端仍读上一次发布的版本`)
    })
    ops.append(toggle)

    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'danger'
    remove.textContent = '删除'
    remove.addEventListener('click', async () => {
      if (!window.confirm(`删除「${record.key}」？该操作不可撤销。`)) return
      const ok = await admin.deleteRecord(record.key)
      if (!ok) {
        say('删除失败，请检查接口是否在线', 'error')
        return
      }
      await load()
      say(`已删除「${record.key}」`)
    })
    ops.append(remove)

    opsCell.append(ops)
    row.append(keyCell, nameCell, stepCell, statusCell, timeCell, opsCell)
    els.rows.append(row)
  }
}

async function load() {
  records = await admin.listRecords()
  render()
}

els.newBtn.addEventListener('click', () => {
  const key = `guide-${Date.now().toString(36)}`
  openEditor({
    schemaVersion: 1,
    key,
    version: 1,
    name: '未命名引导',
    steps: [],
  })
  say(`新建：在右侧面板里拾取锚点、填文案，然后点「保存」；保存后是草稿，发布后才上线`)
})

els.reloadBtn.addEventListener('click', () => {
  void load().then(() => say('已刷新'))
})

void load().then(() => say(`已载入 ${records.length} 条引导`))
