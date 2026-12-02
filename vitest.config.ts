import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['packages/*/src/**/*.test.ts'],
    reporters: ['default'],
    coverage: {
      provider: 'v8',
      // 只统计三个包的源码；样例页、脚本与构建产物不计入
      include: ['packages/*/src/**/*.ts'],
      // 只靠浏览器或真实网络才能覆盖的模块剔除：它们由 playwright 验收记录覆盖（见 docs/）
      exclude: [
        'packages/*/src/**/*.test.ts',
        'packages/*/src/**/*.d.ts',
        'packages/*/src/index.ts',
        'packages/*/src/types.ts',
        'packages/core/src/env.d.ts',
        'packages/core/src/renderer/driver.ts',
        'packages/core/src/picker/pick.ts',
        'packages/core/src/store/http.ts',
        'packages/builder/src/panel.ts',
      ],
      reporter: ['text-summary', 'text'],
      // 阈值略低于当前实测值：低于它说明新增代码没有配套测试，需要补测或显式降低
      thresholds: {
        // 实测基线（2026-12-02）：statements/lines 83.59、branches 80.11、functions 83.64
        // 阈值压在基线下方约 1.5 点：新增代码没有配套测试就会掉下来，正常改动不会误报
        statements: 82,
        branches: 79,
        functions: 82,
        lines: 82,
      },
    },
  },
})
