#!/usr/bin/env node
/**
 * 零依赖静态服务器，只为 playground 和 e2e 服务。
 * 从仓库根起服务，所以 playground 里 `../../packages/core/dist/...` 这种
 * 「未打包时的相对路径」能直接命中，不需要任何别名或构建配置。
 */
import { createServer } from 'node:http'
import { createReadStream, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const PORT = Number(process.env.PORT || 4173)
const HOST = process.env.HOST || '127.0.0.1'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}

const server = createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`)
  let pathname = decodeURIComponent(url.pathname)
  if (pathname.endsWith('/')) pathname += 'index.html'

  const target = normalize(join(ROOT, pathname))
  // 目录穿越保护：解析后的路径必须仍在 ROOT 里
  if (!target.startsWith(ROOT + sep) && target !== ROOT) {
    res.writeHead(403).end('forbidden')
    return
  }

  let st
  try {
    st = statSync(target)
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('404 ' + pathname)
    return
  }
  if (st.isDirectory()) {
    res.writeHead(301, { location: pathname.replace(/\/?$/, '/') }).end()
    return
  }

  res.writeHead(200, {
    'content-type': MIME[extname(target).toLowerCase()] || 'application/octet-stream',
    'content-length': st.size,
    // 开发期不缓存，改完刷新就能看到
    'cache-control': 'no-store',
  })
  createReadStream(target).pipe(res)
})

const PAGES = [
  ['/apps/playground/', '验收台'],
  ['/apps/playground/builder.html', '配置台（宿主页）'],
  ['/apps/demo/', '演示站与文档'],
  ['/apps/demo-vue/', 'Vue 3 示例'],
]

/** 端口被占就顺延试，最多 10 个；全占才报错退出。 */
function listenAt(port, attempts = 10) {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && attempts > 1) {
      console.log(`${HOST}:${port} 已被占用，换下一个端口`)
      listenAt(port + 1, attempts - 1)
      return
    }
    if (err.code === 'EADDRINUSE') {
      console.error(`${HOST}:${port} 起不来：端口一直被占着。可以先关掉旧的 dev server，或用 PORT=5000 node scripts/dev-server.mjs 指定端口。`)
      process.exit(1)
    }
    throw err
  })
  server.listen(port, HOST, () => {
    console.log(`TapLu 本地服务 → http://${HOST}:${port}/`)
    for (const [path, label] of PAGES) console.log(`  · ${label}：http://${HOST}:${port}${path}`)
  })
}

listenAt(PORT)
