/**
 * TapLu 参考后端：仅使用 Node 内置模块，无第三方依赖。
 *
 * 本文件提供三项功能：
 *   1. 按契约第 4 节实现 createHttpStore() 所需的六个端点（流程读取、进度与上报）；
 *   2. 实现 createHttpAdminStore() 所需的四个端点（流程的增删改查与发布状态），
 *      供后台管理页保存、发布、删除引导；
 *   3. 同时将仓库作为静态目录发布，使演示页与接口同源，无需配置 CORS。
 *
 * 流程按「记录」管理：一条记录 = 配置本体 + 草稿/发布状态。
 * 播放端只读 published；后台管理页能看到全部，包括草稿。
 *
 * 该实现不适用于生产环境：进度仅按「请求头 x-taplu-user 或 ?user=」隔离，
 * 管理端点没有鉴权。其用途是说明后端应实现的接口形态，替换为其他框架时
 * 只需实现同一组端点。
 *
 *   node apps/store-server/server.mjs        # 缺省 4180
 *   PORT=4300 node apps/store-server/server.mjs
 */
import { createServer } from 'node:http'
import { readFile, readdir, writeFile, mkdir, stat } from 'node:fs/promises'
import { dirname, extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '../..')
const SEED_DIR = join(HERE, 'flows')
const DATA_DIR = join(HERE, 'data')
const DATA_FILE = join(DATA_DIR, 'store.json')
const API = '/api/guides'
const PORT = Number(process.env.PORT ?? 4180)
const MAX_REPORTS = 500

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
}

/**
 * 全部数据落在一个 JSON 文件里：
 *   records  —— 流程记录，key → { key, flow, status, createdAt, updatedAt }
 *   progress —— 按「用户|流程」存的进度
 *   misses / hits —— 锚点解析失败与命中顺位，供配置台看健康度
 */
const db = { records: {}, progress: {}, misses: [], hits: [] }

/** 首次启动时用 flows/ 目录里的 JSON 作为种子（状态为 published）；已有记录则不覆盖 */
async function seedFlows() {
  if (Object.keys(db.records).length > 0) {
    console.log(`[taplu-api] 已有 ${Object.keys(db.records).length} 条流程记录，跳过种子导入`)
    return
  }
  let names = []
  try {
    names = await readdir(SEED_DIR)
  } catch {
    return
  }
  const now = Date.now()
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    try {
      const flow = JSON.parse(await readFile(join(SEED_DIR, name), 'utf8'))
      if (!flow || typeof flow.key !== 'string') continue
      db.records[flow.key] = { key: flow.key, flow, status: 'published', createdAt: now, updatedAt: now }
    } catch (error) {
      console.warn(`[taplu-api] 跳过 ${name}：${error.message}`)
    }
  }
  if (Object.keys(db.records).length > 0) {
    await persist()
    console.log(`[taplu-api] 种子导入 ${Object.keys(db.records).length} 条流程：${Object.keys(db.records).join(', ')}`)
  }
}

async function loadDb() {
  try {
    const parsed = JSON.parse(await readFile(DATA_FILE, 'utf8'))
    db.records = parsed.records && typeof parsed.records === 'object' ? parsed.records : {}
    db.progress = parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : {}
    db.misses = Array.isArray(parsed.misses) ? parsed.misses : []
    db.hits = Array.isArray(parsed.hits) ? parsed.hits : []
  } catch {
    // 首次运行时尚无此文件，属正常情况
  }
}

let writing = null
function persist() {
  if (writing) return writing
  writing = (async () => {
    try {
      await mkdir(DATA_DIR, { recursive: true })
      await writeFile(DATA_FILE, JSON.stringify(db, null, 2), 'utf8')
    } catch (error) {
      console.warn(`[taplu-api] 写入磁盘失败：${error.message}`)
    } finally {
      writing = null
    }
  })()
  return writing
}

/** 请求方身份：真实项目应替换为会话中的 userId；此处仅读取请求头或查询串 */
function userOf(req, url) {
  const header = req.headers['x-taplu-user']
  const fromQuery = url.searchParams.get('user')
  return String(header || fromQuery || 'demo').slice(0, 64)
}

function json(res, status, body) {
  const payload = body === undefined ? '' : JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    // 允许跨域：本地页面会直接调用参考后端，减少一项配置工作
    'access-control-allow-origin': '*',
  })
  res.end(payload)
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 1_000_000) throw new Error('请求体超过 1MB')
    chunks.push(chunk)
  }
  if (chunks.length === 0) return null
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function keyOf(progress) {
  const user = String(progress?.user ?? 'demo')
  const flowKey = String(progress?.flowKey ?? '')
  return `${user}|${flowKey}`
}

/** 播放端可见的流程：只有 published */
function publishedFlows() {
  return Object.values(db.records)
    .filter((record) => record && record.status === 'published' && record.flow)
    .map((record) => record.flow)
}

function saveRecord(key, flow, statusFallback) {
  const now = Date.now()
  const previous = db.records[key]
  const record = {
    key,
    flow,
    status: previous?.status ?? statusFallback,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
  }
  db.records[key] = record
  return record
}

async function handleApi(req, res, url) {
  const user = userOf(req, url)
  const rest = url.pathname.slice(API.length).replace(/^\/+/, '')
  const parts = rest.split('/').filter(Boolean)

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
      'access-control-allow-headers': 'content-type,x-taplu-user',
      'access-control-max-age': '600',
    })
    res.end()
    return
  }

  /* ── 播放端：只读已发布的流程 ─────────────────────────── */

  // GET /flows  →  { flows: [...] }（?page= 与流程 meta.page 比对）
  if (req.method === 'GET' && parts[0] === 'flows' && parts.length === 1) {
    const page = url.searchParams.get('page')
    const list = publishedFlows().filter((flow) => !page || !flow.meta?.page || flow.meta.page === page)
    return json(res, 200, { flows: list })
  }

  // GET /flows/{key}  →  GuideFlow | null（草稿或不存在都返回 null，播放端行为一致）
  if (req.method === 'GET' && parts[0] === 'flows' && parts.length === 2) {
    const record = db.records[decodeURIComponent(parts[1])]
    return json(res, 200, record && record.status === 'published' ? record.flow : null)
  }

  /* ── 管理端：流程记录的增删改查与发布状态 ─────────────── */

  // GET /admin/flows  →  { records: [...] }（含草稿）
  if (req.method === 'GET' && parts[0] === 'admin' && parts[1] === 'flows' && parts.length === 2) {
    const records = Object.values(db.records).sort((a, b) => b.updatedAt - a.updatedAt)
    return json(res, 200, { records })
  }

  // PUT /admin/flows/{key}  →  记录；body `{ flow, status? }`
  if (req.method === 'PUT' && parts[0] === 'admin' && parts[1] === 'flows' && parts.length === 3) {
    const key = decodeURIComponent(parts[2])
    let body
    try {
      body = await readBody(req)
    } catch (error) {
      return json(res, 400, { error: 'bad_body', message: error.message })
    }
    const flow = body?.flow
    if (!flow || typeof flow !== 'object' || !Array.isArray(flow.steps)) {
      return json(res, 400, { error: 'flow_required', message: '请求体需要包含完整的流程对象' })
    }
    if (flow.key !== key) {
      return json(res, 400, { error: 'key_mismatch', message: `流程 key（${flow.key}）与地址中的 key（${key}）不一致` })
    }
    // 乐观并发：调用方带了 expectedUpdatedAt，就要求与库里的版本一致。
    // 不一致返回 409 并把当前那一版带回去，由界面决定覆盖还是重新载入。
    const expected = body?.expectedUpdatedAt
    if (typeof expected === 'number' && Number.isFinite(expected)) {
      const existing = db.records[key]
      if (existing && existing.updatedAt !== expected) {
        return json(res, 409, { error: 'conflict', current: existing, message: '这条引导在你编辑期间被改过' })
      }
    }
    const wanted = body.status === 'published' || body.status === 'draft' ? body.status : 'draft'
    const record = saveRecord(key, flow, wanted)
    if (body.status === 'published' || body.status === 'draft') record.status = body.status
    await persist()
    return json(res, 200, record)
  }

  // DELETE /admin/flows/{key}  →  { ok: true }
  if (req.method === 'DELETE' && parts[0] === 'admin' && parts[1] === 'flows' && parts.length === 3) {
    const key = decodeURIComponent(parts[2])
    const existed = Boolean(db.records[key])
    delete db.records[key]
    if (existed) await persist()
    return json(res, 200, { ok: existed })
  }

  // POST /admin/flows/{key}/status  →  记录；body `{ status: 'draft' | 'published' }`
  if (req.method === 'POST' && parts[0] === 'admin' && parts[1] === 'flows' && parts[3] === 'status') {
    const key = decodeURIComponent(parts[2])
    const record = db.records[key]
    if (!record) return json(res, 404, { error: 'not_found', key })
    let body
    try {
      body = await readBody(req)
    } catch (error) {
      return json(res, 400, { error: 'bad_body', message: error.message })
    }
    if (body?.status !== 'draft' && body?.status !== 'published') {
      return json(res, 400, { error: 'bad_status', message: "status 只能是 'draft' 或 'published'" })
    }
    record.status = body.status
    record.updatedAt = Date.now()
    await persist()
    return json(res, 200, record)
  }

  /* ── 进度与上报 ───────────────────────────────────────── */

  // GET /progress/{key}  →  GuideProgress | null
  if (req.method === 'GET' && parts[0] === 'progress' && parts.length === 2) {
    return json(res, 200, db.progress[`${user}|${decodeURIComponent(parts[1])}`] ?? null)
  }

  // POST /progress | /miss | /hit  →  204
  if (req.method === 'POST' && (parts[0] === 'progress' || parts[0] === 'miss' || parts[0] === 'hit')) {
    let body
    try {
      body = await readBody(req)
    } catch (error) {
      return json(res, 400, { error: 'bad_body', message: error.message })
    }
    if (!body || typeof body !== 'object') return json(res, 400, { error: 'bad_body' })

    if (parts[0] === 'progress') {
      if (typeof body.flowKey !== 'string') return json(res, 400, { error: 'flowKey_required' })
      db.progress[keyOf({ ...body, user })] = { ...body, user, updatedAt: body.updatedAt ?? Date.now() }
    } else if (parts[0] === 'miss') {
      db.misses.push({ ...body, user, at: body.at ?? Date.now() })
      if (db.misses.length > MAX_REPORTS) db.misses.splice(0, db.misses.length - MAX_REPORTS)
    } else {
      db.hits.push({ ...body, user, at: body.at ?? Date.now() })
      if (db.hits.length > MAX_REPORTS) db.hits.splice(0, db.hits.length - MAX_REPORTS)
    }
    await persist()
    res.writeHead(204, { 'access-control-allow-origin': '*' })
    res.end()
    return
  }

  // DELETE /progress/{key}  →  204（演示页的「清空服务端记录」调用此端点）
  if (req.method === 'DELETE' && parts[0] === 'progress' && parts.length === 2) {
    delete db.progress[`${user}|${decodeURIComponent(parts[1])}`]
    await persist()
    res.writeHead(204, { 'access-control-allow-origin': '*' })
    res.end()
    return
  }

  // GET /_debug  →  当前用户的记录与流程概览（演示页直接渲染）
  if (req.method === 'GET' && parts[0] === '_debug') {
    const progress = Object.entries(db.progress)
      .filter(([key]) => key.startsWith(`${user}|`))
      .map(([, value]) => value)
    return json(res, 200, {
      user,
      progress,
      misses: db.misses.filter((item) => item.user === user),
      hits: db.hits.filter((item) => item.user === user),
      flows: Object.values(db.records).map((record) => ({
        key: record.key,
        status: record.status,
        steps: record.flow?.steps?.length ?? 0,
        updatedAt: record.updatedAt,
      })),
    })
  }

  return json(res, 404, { error: 'not_found', path: url.pathname })
}

function notFound(res) {
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
  res.end('404')
}

async function serveStatic(req, res, url) {
  const raw = decodeURIComponent(url.pathname)
  const relative = raw === '/' ? '/apps/demo/index.html' : raw
  const target = normalize(join(ROOT, relative))
  if (target !== ROOT && !target.startsWith(ROOT + sep)) return notFound(res)
  let info
  try {
    info = await stat(target)
  } catch {
    return notFound(res)
  }
  if (!info.isFile()) return notFound(res)
  const body = await readFile(target)
  res.writeHead(200, {
    'content-type': MIME[extname(target).toLowerCase()] ?? 'application/octet-stream',
    'cache-control': 'no-store',
  })
  res.end(body)
}

await loadDb()
await seedFlows()

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
  if (url.pathname === API || url.pathname.startsWith(`${API}/`)) {
    handleApi(req, res, url).catch((error) => json(res, 500, { error: 'internal', message: error.message }))
    return
  }
  serveStatic(req, res, url).catch((error) => {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
    res.end(`500 ${error.message}`)
  })
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[taplu-api] 参考后端已启动：http://127.0.0.1:${PORT}`)
  console.log(`[taplu-api]   createHttpStore({ baseUrl: '${API}' })`)
  console.log(`[taplu-api]   createHttpAdminStore({ baseUrl: '${API}' })`)
  console.log(`[taplu-api]   演示页：http://127.0.0.1:${PORT}/apps/demo/server.html`)
})
