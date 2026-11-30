import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const pkg = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string }

/**
 * 三产物 + 一份 CSS：
 *   dist/taplu.mjs       ESM    → Vite / Rollup / 现代打包器
 *   dist/taplu.cjs       CJS    → Node 里 require（测试、SSR 兜底）
 *   dist/taplu.iife.js   IIFE   → <script src> 直用，挂全局 `TapLu`
 *   dist/taplu.css       → 主题变量与基础样式（渲染层样式由 renderer 自带）
 *
 * 双形态是硬承诺，所以 IIFE 不是“顺手产出的一个额外文件”，
 * 而是每次 build 都要被 scripts/verify-iife.mjs 检查的对象。
 */
export default defineConfig({
  define: {
    __TAPLU_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    target: 'es2019',
    sourcemap: true,
    minify: 'esbuild',
    lib: {
      entry: 'src/index.ts',
      name: 'TapLu',
      formats: ['es', 'cjs', 'iife'],
      fileName: (format) =>
        format === 'es' ? 'taplu.mjs' : format === 'cjs' ? 'taplu.cjs' : 'taplu.iife.js',
      cssFileName: 'taplu',
    },
    rollupOptions: {
      // 内核零运行时依赖：这里不做任何 external，
      // 第三方一旦被引入就会出现在产物里，一眼能看出来。
      output: {
        exports: 'named',
      },
    },
  },
})
