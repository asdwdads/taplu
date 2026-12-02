import { defineConfig } from 'vite'

/**
 * 配置台的 ESM / CJS 产物：把内核标成 external，由宿主打包器解析到同一个 taplu 实例，
 * 避免出现两份内核与两套 driver.js。
 *
 * IIFE 产物不走这里，见 vite.iife.config.ts —— 那份把内核一起打进来，
 * 使「一个 <script> 就能用」成立，不依赖脚本顺序。
 */
export default defineConfig({
  build: {
    target: 'es2019',
    sourcemap: true,
    minify: 'esbuild',
    lib: {
      entry: 'src/index.ts',
      name: 'TapLuBuilder',
      formats: ['es', 'cjs'],
      fileName: (format) => (format === 'es' ? 'builder.mjs' : 'builder.cjs'),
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
