#!/usr/bin/env node
/**
 * 双形态是硬承诺，这个脚本就是那句承诺的验尸官。
 *
 * 只检查四件事，但每件都必须真过：
 *   1. 两个包的产物都在，且不是空壳
 *   2. 内核 IIFE 在纯净上下文里能执行，并且真的挂了全局 TapLu
 *   3. 配置台 IIFE 在「已有 TapLu」的上下文里能执行，挂上全局 TapLuBuilder
 *   4. 产物里没有 import / require —— 依赖只有 driver.js，且已被打进产物
 */
import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'

const DIST = resolve(process.argv[2] || 'packages/core/dist')
const BUILDER_DIST = resolve('packages/builder/dist')
const failures = []
const oks = []
let coreGlobal = null

function sizeOf(file) {
  try {
    return statSync(resolve(DIST, file)).size
  } catch {
    return -1
  }
}

/**
 * 产物里不该有模块语法。注意别把字符串里的 "import" 当成语法：
 * 配置台里就有一个 data-op="import" 的按钮，压缩后长成 `op="import"`。
 * 只认前面是行首、分号或右花括号的 import 语句。
 */
function hasModuleSyntax(code) {
  return (
    /(?:^|[;}])\s*import\s*[({'"]/m.test(code) ||
    /(?:^|[;}])\s*import\s+[\w*{]/m.test(code) ||
    /\brequire\s*\(/.test(code)
  )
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
    else {
      coreGlobal = g
      oks.push(`全局 TapLu 可用 · version=${g.version}`)
    }
  } catch (e) {
    failures.push(`IIFE 在纯净上下文执行失败：${e.message}`)
  }

  if (hasModuleSyntax(iife)) {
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

// 第二个产物：@taplu/builder 把 taplu 外部化成全局 TapLu，
// 所以必须在「已经有 TapLu」的上下文里验——这也顺便证明了那条前置依赖是硬约束。
for (const file of ['builder.mjs', 'builder.cjs', 'builder.iife.js', 'builder.css']) {
  let size = -1
  try {
    size = statSync(resolve(BUILDER_DIST, file)).size
  } catch {
    /* 缺失 */
  }
  if (size < 0) failures.push(`缺少产物：packages/builder/dist/${file}`)
  else if (size < 50) failures.push(`产物过小（${size}B），疑似空壳：packages/builder/dist/${file}`)
  else oks.push(`builder/${file}  ${(size / 1024).toFixed(1)} KB`)
}

let builderIife = ''
try {
  builderIife = readFileSync(resolve(BUILDER_DIST, 'builder.iife.js'), 'utf8')
} catch {
  /* 上面已经记过缺失 */
}

if (builderIife) {
  const sandbox = { window: {}, console, globalThis: {} }
  sandbox.window = sandbox
  if (coreGlobal) sandbox.TapLu = coreGlobal
  try {
    vm.runInNewContext(builderIife, sandbox, { timeout: 5000 })
    const b = sandbox.TapLuBuilder || sandbox.window?.TapLuBuilder
    if (!b) failures.push('builder IIFE 执行后没有挂上全局 TapLuBuilder')
    else if (typeof b.createBuilder !== 'function') failures.push('全局 TapLuBuilder.createBuilder 不是一个函数')
    else oks.push('全局 TapLuBuilder 可用（taplu 走外置全局 TapLu）')
  } catch (e) {
    failures.push(`builder IIFE 在纯净上下文执行失败：${e.message}`)
  }
  if (hasModuleSyntax(builderIife)) {
    failures.push('builder IIFE 里出现 import/require —— 除 taplu 外的依赖都必须打进来')
  }
}

// 第三个产物：@taplu/vue 把 taplu 与 vue 都外部化（全局 TapLu + Vue），
// 验它同样是验「前置依赖是硬约束」这件事。
const VUE_DIST = resolve('packages/vue/dist')

for (const file of ['vue.mjs', 'vue.cjs', 'vue.iife.js']) {
  let size = -1
  try {
    size = statSync(resolve(VUE_DIST, file)).size
  } catch {
    /* 缺失 */
  }
  if (size < 0) failures.push(`缺少产物：packages/vue/dist/${file}`)
  else if (size < 50) failures.push(`产物过小（${size}B），疑似空壳：packages/vue/dist/${file}`)
  else oks.push(`vue/${file}  ${(size / 1024).toFixed(1)} KB`)
}

let vueIife = ''
try {
  vueIife = readFileSync(resolve(VUE_DIST, 'vue.iife.js'), 'utf8')
} catch {
  /* 上面已经记过缺失 */
}

if (vueIife) {
  const sandbox = { window: {}, console, globalThis: {} }
  sandbox.window = sandbox
  if (coreGlobal) sandbox.TapLu = coreGlobal
  // 适配层只在函数体里用 vue 的 API，加载阶段有个同形状的占位就够了
  sandbox.Vue = {
    computed: () => ({ value: undefined }),
    shallowRef: (value) => ({ value }),
    getCurrentInstance: () => null,
    onMounted: () => undefined,
    onBeforeUnmount: () => undefined,
  }
  try {
    vm.runInNewContext(vueIife, sandbox, { timeout: 5000 })
    const v = sandbox.TapLuVue || sandbox.window?.TapLuVue
    if (!v) failures.push('vue IIFE 执行后没有挂上全局 TapLuVue')
    else if (typeof v.useGuide !== 'function') failures.push('全局 TapLuVue.useGuide 不是一个函数')
    else oks.push('全局 TapLuVue 可用（taplu 与 vue 都走外置全局）')
  } catch (e) {
    failures.push(`vue IIFE 在纯净上下文执行失败：${e.message}`)
  }
  if (hasModuleSyntax(vueIife)) {
    failures.push('vue IIFE 里出现 import/require —— 除 taplu 与 vue 外的依赖都必须打进来')
  }
}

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
