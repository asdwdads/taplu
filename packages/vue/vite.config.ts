import { defineConfig } from 'vite'

// 三种产物：ESM（打包器）/ CJS（Node 工具链）/ IIFE（`<script>` 直接用，全局 TapLuVue）。
// taplu 与 vue 一律外置：宿主要用同一份内核实例，vue 更不能打第二份进来。
export default defineConfig({
  build: {
    target: 'es2019',
    sourcemap: true,
    minify: 'esbuild',
    lib: {
      entry: 'src/index.ts',
      name: 'TapLuVue',
      formats: ['es', 'cjs', 'iife'],
      fileName: (format) => {
        if (format === 'es') return 'vue.mjs'
        if (format === 'cjs') return 'vue.cjs'
        return 'vue.iife.js'
      },
    },
    rollupOptions: {
      external: ['@liuqinhang/taplu', 'vue'],
      output: {
        globals: { '@liuqinhang/taplu': 'TapLu', vue: 'Vue' },
      },
    },
  },
})
