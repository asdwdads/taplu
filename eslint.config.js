import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**', '**/.vite/**', 'site/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['packages/**/*.ts'],
    languageOptions: {
      globals: { ...globals.browser },
    },
    rules: {
      // 内核要保持可移植：先把最容易偷偷破功的两条按住
      'no-restricted-globals': [
        'error',
        { name: 'location', message: '内核不解析 URL，路由由宿主注入 router' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.object.name='document'][callee.property.name='write']",
          message: '禁止 document.write：会毁掉宿主的 DOM 解析流程',
        },
      ],
    },
  },
  {
    // 参考后端是 Node 侧的 ESM（含 process / Buffer / URL 这些 Node 全局）
    files: ['apps/store-server/**/*.mjs'],
    languageOptions: {
      globals: { ...globals.node },
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
  },
  {
    files: ['scripts/**/*.mjs', '**/*.config.{js,ts,mjs}'],
    languageOptions: {
      globals: { ...globals.node },
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
  },
  {
    // 验收台是浏览器里跑的裸脚本（走 <script>，不是模块），要给它浏览器全局
    files: ['apps/**/*.js'],
    ignores: ['apps/demo-vue/**'],
    languageOptions: {
      globals: { ...globals.browser },
      ecmaVersion: 'latest',
      sourceType: 'script',
    },
  },
  {
    // Vue 示例走 importmap 的 ESM：它真的是模块，只是没经过打包
    files: ['apps/demo-vue/**/*.js'],
    languageOptions: {
      globals: { ...globals.browser },
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
  },
)
