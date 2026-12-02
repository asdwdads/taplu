import { defineConfig } from 'vite'

/**
 * 配置台的 IIFE 产物单独构建：**把内核一起打进来**。
 *
 * 原因：IIFE 只能通过全局变量拿到外部依赖，模板是
 * `(function (exports, TapLu) {...})(this.TapLuBuilder = {}, TapLu)`。
 * 页面若把 builder.iife.js 写在 taplu.iife.js 之前，加载阶段就抛错或拿到 undefined，
 * 表现为「配置台什么都不出现」，而错误位置与配置台本身无关，极难自查。
 *
 * 自包含之后 IIFE 只需要一个 <script> 就能用；代价是体积约翻倍，
 * 换来的是没有顺序依赖、没有「两份内核」的判定负担。
 * ESM / CJS 仍由 vite.config.ts 构建，把内核标成 external，由宿主打包器去重。
 */
export default defineConfig({
  root: 'packages/builder',
  build: {
    target: 'es2019',
    sourcemap: true,
    minify: 'esbuild',
    emptyOutDir: false,
    lib: {
      entry: 'src/index.ts',
      name: 'TapLuBuilder',
      formats: ['iife'],
      fileName: () => 'builder.iife.js',
      cssFileName: 'builder',
    },
    rollupOptions: {
      output: {
        exports: 'named',
      },
    },
  },
})
