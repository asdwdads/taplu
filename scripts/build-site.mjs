// 生成静态官网：把演示页与三个包的产物收进 site/，全部改成相对路径，
// 使其可直接放在 GitHub Pages 的项目子路径下（如 https://<user>.github.io/taplu/）。
// 用法：node scripts/build-site.mjs

import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'site')

/** 站点路径 → 仓库内路径。站点根放官网首页，其余演示页按目录平铺。 */
const PAGES = {
  'index.html': 'apps/demo/index.html',
  'docs.html': 'apps/demo/docs.html',
  'api.html': 'apps/demo/api.html',
  'builder.html': 'apps/demo/builder.html',
  'admin.html': 'apps/demo/admin.html',
  'builder-frame.html': 'apps/demo/builder-frame.html',
  'frame-target.html': 'apps/demo/frame-target.html',
  'once.html': 'apps/demo/once.html',
  'exit.html': 'apps/demo/exit.html',
  'exit.js': 'apps/demo/exit.js',
  'exit.css': 'apps/demo/exit.css',
  'demo.css': 'apps/demo/demo.css',
  'docs.css': 'apps/demo/docs.css',
  'tour/create.html': 'apps/demo/tour/create.html',
  'tour/settings.html': 'apps/demo/tour/settings.html',
  'tour/tour.js': 'apps/demo/tour/tour.js',
  'tour/tour.css': 'apps/demo/tour/tour.css',
  'tour/flows/create.json': 'apps/demo/tour/flows/create.json',
  'tour/flows/settings.json': 'apps/demo/tour/flows/settings.json',
  'tour/assets/upload.svg': 'apps/demo/tour/assets/upload.svg',
  'demo-vue/index.html': 'apps/demo-vue/index.html',
  'demo-vue/app.js': 'apps/demo-vue/app.js',
  'demo-vue/vue-demo.css': 'apps/demo-vue/vue-demo.css',
  'demo-react/index.html': 'apps/demo-react/index.html',
  'demo-react/app.js': 'apps/demo-react/app.js',
  'demo-react/react-demo.css': 'apps/demo-react/react-demo.css'
}

/** 站点路径 → 仓库内产物 */
const ASSETS = {
  'pkg/core/taplu.css': 'packages/core/dist/taplu.css',
  'pkg/core/taplu.iife.js': 'packages/core/dist/taplu.iife.js',
  'pkg/core/taplu.mjs': 'packages/core/dist/taplu.mjs',
  'pkg/core/taplu.cjs': 'packages/core/dist/taplu.cjs',
  'pkg/builder/builder.css': 'packages/builder/dist/builder.css',
  'pkg/builder/builder.iife.js': 'packages/builder/dist/builder.iife.js',
  'pkg/builder/builder.mjs': 'packages/builder/dist/builder.mjs',
  'pkg/vue/vue.mjs': 'packages/vue/dist/vue.mjs',
  'vendor/vue.esm-browser.prod.js': 'node_modules/vue/dist/vue.esm-browser.prod.js',
  'vendor/react.production.min.js': 'node_modules/react/umd/react.production.min.js',
  'vendor/react-dom.production.min.js': 'node_modules/react-dom/umd/react-dom.production.min.js'
}

/** 品牌资产：官网提供一份可直接下载的标记与站点图标（原始 SVG + 常用尺寸 PNG） */
const BRAND = [
  'favicon.svg',
  'favicon.ico',
  'logo-mark.svg',
  'logo-mark-plain.svg',
  'logo-mark-dark.svg',
  'logo-mark-mono.svg',
  'logo-lockup.svg',
  'spec.html',
  'brand-spec-1202.png',
  'og-image.png',
  'icon-16.png',
  'icon-24.png',
  'icon-32.png',
  'icon-48.png',
  'icon-64.png',
  'icon-128.png',
  'icon-180.png',
  'icon-512.png'
]

/** 任意形式的包内产物引用 → 站点相对路径（按目标文件深度补 ../） */
// 同时覆盖 `../packages/core/dist/`、`/packages/core/dist/` 与裸 `packages/core/dist/` 三种写法
const PACKAGE_REF = /(?:\/|\.\.\/)*packages\/(core|builder|vue)\/dist\//g
const NODE_REF = {
  '/node_modules/vue/dist/vue.esm-browser.prod.js': 'vendor/vue.esm-browser.prod.js',
  '/node_modules/react/umd/react.production.min.js': 'vendor/react.production.min.js',
  '/node_modules/react-dom/umd/react-dom.production.min.js': 'vendor/react-dom.production.min.js'
}

function depthOf(sitePath) {
  return sitePath.split('/').length - 1
}

function rewrite(text, sitePath) {
  const prefix = '../'.repeat(depthOf(sitePath))
  let next = text.replace(PACKAGE_REF, (_m, pkg) => `${prefix}pkg/${pkg}/`)
  for (const [from, to] of Object.entries(NODE_REF)) next = next.split(from).join(prefix + to)
  return next
}

async function main() {
  await rm(OUT, { recursive: true, force: true })
  await mkdir(OUT, { recursive: true })

  let rewritten = 0
  for (const [to, from] of Object.entries(PAGES)) {
    const src = path.join(ROOT, from)
    if (!existsSync(src)) throw new Error(`缺少文件：${src}`)
    const text = await readFile(src, 'utf8')
    const next = rewrite(text, to)
    if (next !== text) rewritten += 1
    const dest = path.join(OUT, to)
    await mkdir(path.dirname(dest), { recursive: true })
    await writeFile(dest, next, 'utf8')
  }

  for (const [to, from] of Object.entries(ASSETS)) {
    const src = path.join(ROOT, from)
    if (!existsSync(src)) throw new Error(`缺少产物：${src}（先执行构建）`)
    const dest = path.join(OUT, to)
    await mkdir(path.dirname(dest), { recursive: true })
    await cp(src, dest)
  }

  await mkdir(path.join(OUT, 'docs'), { recursive: true })
  await cp(path.join(ROOT, 'docs', 'llms.txt'), path.join(OUT, 'llms.txt'))

  await mkdir(path.join(OUT, 'brand'), { recursive: true })
  for (const name of BRAND) {
    const from = path.join(ROOT, 'brand', name)
    if (!existsSync(from)) continue
    await cp(from, path.join(OUT, 'brand', name))
  }
  await writeFile(path.join(OUT, '.nojekyll'), '')
  await writeFile(path.join(OUT, '404.html'), '<!doctype html><meta charset="utf-8"><title>页面不存在</title>' +
    '<p>该地址不存在，回到 <a href="./">首页</a>。</p>\n', 'utf8')

  // 静态站点没有参考后端，把「服务端记录」入口改到文档里的对应小节
  const landing = path.join(OUT, 'index.html')
  const t = await readFile(landing, 'utf8')
  await writeFile(landing, t.replace(/href="\.\/server\.html"/g, 'href="./docs.html#store"'), 'utf8')

  const files = await readdir(OUT, { recursive: true })
  console.log(`site/ 生成完成：${files.length} 个条目，改写引用的文件 ${rewritten} 个`)
}

main().catch((e) => {
  console.error(e.message ?? e)
  process.exit(1)
})
