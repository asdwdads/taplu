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

server.listen(PORT, HOST, () => {
  console.log(`TapLu playground → http://${HOST}:${PORT}/apps/playground/`)
})
