import { defineConfig } from 'vite'

/**
 * 配置台同样出三产物，但把 `taplu` 标成 external：
 *   - ESM / CJS：宿主项目里由打包器解析到同一个 taplu 实例，不会出现两份内核；
 *   - IIFE：外部化为全局 `TapLu`，所以页面里必须先引 taplu.iife.js。
 * 这样做的代价是 IIFE 多一条前置依赖，换来的是「永远不会因为两份 driver.js 打架」。
 */
export default defineConfig({
  build: {
    target: 'es2019',
    sourcemap: true,
    minify: 'esbuild',
    lib: {
      entry: 'src/index.ts',
      name: 'TapLuBuilder',
      formats: ['es', 'cjs', 'iife'],
      fileName: (format) =>
        format === 'es' ? 'builder.mjs' : format === 'cjs' ? 'builder.cjs' : 'builder.iife.js',
      cssFileName: 'builder',
    },
    rollupOptions: {
      external: ['@liuqinhang/taplu'],
      output: {
        exports: 'named',
        globals: { '@liuqinhang/taplu': 'TapLu' },
      },
    },
  },
})
