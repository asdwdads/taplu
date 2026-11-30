#!/usr/bin/env node
/**
 * 双形态是硬承诺，这个脚本就是那句承诺的验尸官。
 *
 * 只检查三件事，但每件都必须真过：
 *   1. 四种产物都在，且不是空壳
 *   2. IIFE 产物在纯净上下文里能执行，并且真的挂了全局 TapLu
 *   3. 产物里没有 import / require —— 依赖只有 driver.js，且已被打进产物
 */
import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'

const DIST = resolve(process.argv[2] || 'packages/core/dist')
const failures = []
const oks = []

function sizeOf(file) {
  try {
    return statSync(resolve(DIST, file)).size
  } catch {
    return -1
  }
}

for (const file of ['taplu.mjs', 'taplu.cjs', 'taplu.iife.js', 'taplu.css']) {
  const size = sizeOf(file)
  if (size < 0) failures.push(`缺少产物：${file}`)
  else if (size < 50) failures.push(`产物过小（${size}B），疑似空壳：${file}`)
  else oks.push(`${file}  ${(size / 1024).toFixed(1)} KB`)
}

const iifePath = resolve(DIST, 'taplu.iife.js')
let iife = ''
try {
  iife = readFileSync(iifePath, 'utf8')
} catch {
  /* 上面已经记过缺失 */
}

if (iife) {
  // 纯净上下文：只有 window 与 console，没有 document。
  // 加载期一旦碰 document 就会在这里炸——那本身就是个 bug（引导不该在 import 时摸 DOM）。
  const sandbox = { window: {}, console, globalThis: {} }
  sandbox.window = sandbox
  try {
    vm.runInNewContext(iife, sandbox, { timeout: 5000 })
    const g = sandbox.TapLu || sandbox.window?.TapLu
    if (!g) failures.push('IIFE 执行后没有挂上全局 TapLu')
    else if (typeof g.version !== 'string' || !g.version) failures.push('全局 TapLu.version 不是非空字符串')
    else if (typeof g.createGuide !== 'function') failures.push('全局 TapLu.createGuide 不是一个函数')
    else oks.push(`全局 TapLu 可用 · version=${g.version}`)
  } catch (e) {
    failures.push(`IIFE 在纯净上下文执行失败：${e.message}`)
  }

  if (/\bimport\s*[({'"]/.test(iife) || /\brequire\s*\(/.test(iife)) {
    failures.push('IIFE 产物里出现 import/require —— 所有依赖必须打进来')
  }
}

for (const file of ['taplu.mjs', 'taplu.cjs']) {
  const p = resolve(DIST, file)
  let code = ''
  try {
    code = readFileSync(p, 'utf8')
  } catch {
    continue
  }
  if (file === 'taplu.mjs' && /(^|\n)\s*import\s+[^'"]*from\s*['"]/.test(code)) {
    failures.push('ESM 产物里还有 import 语句，说明有依赖没被打进来')
  }
}

// 声明文件不该把测试文件也发出去（types 是给别人看的契约，不是内部测试）
const hasTestTypes = sizeOf('resolver.test.d.ts') >= 0
if (hasTestTypes) failures.push('dist 里混进了 *.test.d.ts，检查 packages/core/tsconfig.build.json 的 exclude')

console.log('\nTapLu 产物校验')
console.log('─'.repeat(50))
for (const line of oks) console.log('  ✓ ' + line)
for (const line of failures) console.log('  ✗ ' + line)
console.log('─'.repeat(50))

if (failures.length) {
  console.error(`\n${failures.length} 项未通过。`)
  process.exit(1)
}
console.log('\n全部通过：ESM / CJS / IIFE 三形态可用，依赖已全部打进产物。')
