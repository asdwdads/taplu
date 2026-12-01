/**
 * TapLu 参考后端 —— 只用 Node 内置模块，零依赖。
 *
 * 它做两件事：
 *   1. 按契约第 4 节提供 createHttpStore() 需要的六个端点（flow 配置 + 进度 + 上报）；
 *   2. 顺便把仓库当静态目录发出来，于是演示页与接口同源，不用配 CORS、不用起第二个进程。
 *
 * 生产环境别直接用它：进度按「请求头 x-taplu-user 或 ?user=」隔离，没有鉴权。
 * 它的用途是让人看清楚「后端该长什么样」，换成自己的框架只要实现同一组端点。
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
const FLOW_DIR = join(HERE, 'flows')
const DATA_DIR = join(HERE, 'data')
const DATA_FILE = join(DATA_DIR, 'store.json')
const API = '/api/guides'
const PORT = Number(process.env.PORT ?? 4180)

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

/** flow 配置：启动时读进内存；改文件就重启（参考实现不必做热加载） */
const flows = new Map()

/** 进度与上报：按用户分开存，落盘成一个 JSON，重启不丢 */
let db = { progress: {}, misses: [], hits: [] }
const MAX_REPORTS = 500

async function loadFlows() {
  let entries = []
  try {
    entries = await readdir(FLOW_DIR)
  } catch {
    return
  }
  for (const name of entries) {
    if (!name.endsWith('.json')) continue
    try {
      const flow = JSON.parse(await readFile(join(FLOW_DIR, name), 'utf8'))
      if (flow && typeof flow.key === 'string') flows.set(flow.key, flow)
    } catch (error) {
      console.warn(`[taplu-api] 跳过 ${name}：${error.message}`)
    }
  }
  console.log(`[taplu-api] 载入 ${flows.size} 条引导：${[...flows.keys()].join(', ') || '（无）'}`)
}

async function loadDb() {
  try {
    const parsed = JSON.parse(await readFile(DATA_FILE, 'utf8'))
    db = {
      progress: parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : {},
      misses: Array.isArray(parsed.misses) ? parsed.misses : [],
      hits: Array.isArray(parsed.hits) ? parsed.hits : [],
    }
  } catch {
    // 第一次跑没有这个文件，正常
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
      console.warn(`[taplu-api] 落盘失败：${error.message}`)
    } finally {
      writing = null
    }
  })()
  return writing
}

/** 谁在看：真实项目换成会话里的 userId；这里只认请求头或查询串 */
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
    // 允许跨域：参考后端常被本地页面直接调用，少一个配置障碍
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

async function handleApi(req, res, url) {
  const user = userOf(req, url)
  const rest = url.pathname.slice(API.length).replace(/^\/+/, '')
  const parts = rest.split('/').filter(Boolean)

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS',
      'access-control-allow-headers': 'content-type,x-taplu-user',
      'access-control-max-age': '600',
    })
    res.end()
    return
  }

  // GET /flows  →  { flows: [...] }（?page= 只做过滤演示，参考实现返回全部）
  if (req.method === 'GET' && parts[0] === 'flows' && parts.length === 1) {
    const page = url.searchParams.get('page')
    const list = [...flows.values()].filter((flow) => !page || !flow.meta?.page || flow.meta.page === page)
    return json(res, 200, { flows: list })
  }

  // GET /flows/{key}  →  GuideFlow | null（没有就回 200 null：契约允许，浏览器控制台也干净）
  if (req.method === 'GET' && parts[0] === 'flows' && parts.length === 2) {
    return json(res, 200, flows.get(decodeURIComponent(parts[1])) ?? null)
  }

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

  // DELETE /progress/{key}  →  204（演示页的「清记录」用它）
  if (req.method === 'DELETE' && parts[0] === 'progress' && parts.length === 2) {
    delete db.progress[`${user}|${decodeURIComponent(parts[1])}`]
    await persist()
    res.writeHead(204, { 'access-control-allow-origin': '*' })
    res.end()
    return
  }

  // GET /_debug  →  这个用户当前的全部记录（演示页直接渲染它）
  if (req.method === 'GET' && parts[0] === '_debug') {
    const progress = Object.entries(db.progress)
      .filter(([key]) => key.startsWith(`${user}|`))
      .map(([, value]) => value)
    return json(res, 200, {
      user,
      progress,
      misses: db.misses.filter((item) => item.user === user),
      hits: db.hits.filter((item) => item.user === user),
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

await loadFlows()
await loadDb()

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
  console.log(`[taplu-api]   演示页：http://127.0.0.1:${PORT}/apps/demo/server.html`)
})
