/* global TapLu, React, ReactDOM */
;(function () {
  const h = React.createElement
  const { useState, useEffect, useCallback, useMemo } = React

  const FLOW_KEY = 'react-demo'

  /** 三条步骤的示例流程：第 2 步按 role 走不同分支，两条分支各自跳到最后一步 */
  function buildFlow() {
    return {
      schemaVersion: 1,
      key: FLOW_KEY,
      version: 1,
      name: 'React 示例：按账号类型走分支',
      steps: [
        {
          id: 'intro',
          placement: 'center',
          allow: { previous: false },
          content: {
            title: '引导按账号类型分支',
            body: '下一步按当前账号类型走不同分支，最终都会汇合到最后一步。',
          },
        },
        {
          id: 'role',
          placement: 'bottom',
          target: {
            candidates: [{ kind: 'id', expr: 'role-switch', weight: 100 }],
            snapshot: '切换账号类型',
          },
          content: {
            title: '第二步：确认账号类型',
            body: '教师与管理员的发布入口不同，引导据此选择分支。',
          },
          next: [
            { when: "role === 'admin'", stepId: 'admin-only' },
            { stepId: 'teacher-only' },
          ],
        },
        {
          id: 'teacher-only',
          placement: 'bottom',
          target: {
            candidates: [{ kind: 'id', expr: 'teacher-tip', weight: 100 }],
            snapshot: '教师提示',
          },
          content: { title: '教师分支', body: '教师发布的查询默认按班级分组。' },
          next: [{ stepId: 'publish' }],
        },
        {
          id: 'admin-only',
          placement: 'bottom',
          target: {
            candidates: [{ kind: 'id', expr: 'admin-tip', weight: 100 }],
            snapshot: '管理员提示',
          },
          content: { title: '管理员分支', body: '管理员可以一次发布到多个班级。' },
          next: [{ stepId: 'publish' }],
        },
        {
          id: 'publish',
          placement: 'top',
          target: {
            candidates: [{ kind: 'id', expr: 'publish', weight: 100 }],
            snapshot: '发布按钮',
          },
          content: { title: '最后一步：发布', body: '点击按钮后引导结束。' },
          advance: {
            mode: 'action',
            action: { event: 'click', timeoutMs: 15000, onTimeout: 'hint' },
          },
        },
      ],
    }
  }

  const flow = buildFlow()
  const store = TapLu.createMemoryStore({ flows: [flow] })
  const guide = TapLu.createGuide({
    store,
    renderer: TapLu.driverRenderer({ allowHtml: true }),
    context: { role: 'teacher' },
  })

  /**
   * React 里不需要官方适配层：把事件映射到 state 即可。
   * 跨页续播要求实例存在组件之外，因此 guide 定义在模块作用域。
   */
  function useGuideState() {
    const [state, setState] = useState(() => guide.state())
    useEffect(() => {
      const offChange = guide.on('change', setState)
      const offEnd = guide.on('end', () => setState(guide.state()))
      return () => {
        offChange()
        offEnd()
      }
    }, [])
    return state
  }

  function App() {
    const state = useGuideState()
    const [role, setRole] = useState('teacher')
    const [log, setLog] = useState([])

    const push = useCallback((line) => {
      setLog((prev) => [`${new Date().toLocaleTimeString('zh-CN')} ${line}`, ...prev].slice(0, 6))
    }, [])

    useEffect(() => {
      const off = guide.on('end', (payload) => push(`结束：${payload.reason}`))
      return off
    }, [push])

    const chooseRole = useCallback(
      (next) => {
        setRole(next)
        guide.setContext({ role: next })
        push(`账号类型切换为 ${next === 'admin' ? '管理员' : '教师'}`)
      },
      [push],
    )

    const start = useCallback(() => {
      void guide.start(FLOW_KEY)
    }, [])

    const summary = useMemo(() => {
      if (!state.active || !state.step) return '未在播放'
      return `第 ${state.stepIndex + 1} / ${state.total} 步 · ${state.step.content?.title ?? state.step.id}`
    }, [state])

    return h(
      'div',
      { className: 'rx-wrap' },
      h(
        'header',
        { className: 'rx-head' },
        h('h1', null, 'TapLu × React 18'),
        h('p', null, '分支引导：账号类型决定第 2 步之后走哪条路。'),
      ),
      h(
        'section',
        { className: 'rx-panel' },
        h('h2', null, '状态面板'),
        h('p', { className: 'rx-state' }, summary),
        h(
          'div',
          { className: 'rx-row' },
          h('button', { type: 'button', onClick: start, className: 'rx-btn' }, '开始引导'),
          h(
            'button',
            { type: 'button', onClick: () => guide.prev(), className: 'rx-btn ghost' },
            '上一步',
          ),
          h(
            'button',
            { type: 'button', onClick: () => guide.next(), className: 'rx-btn ghost' },
            '下一步',
          ),
          h(
            'button',
            { type: 'button', onClick: () => guide.stop(), className: 'rx-btn ghost' },
            '结束',
          ),
        ),
        h(
          'div',
          { className: 'rx-row', id: 'role-switch' },
          h(
            'button',
            {
              type: 'button',
              className: role === 'teacher' ? 'rx-btn' : 'rx-btn ghost',
              onClick: () => chooseRole('teacher'),
            },
            '教师',
          ),
          h(
            'button',
            {
              type: 'button',
              className: role === 'admin' ? 'rx-btn' : 'rx-btn ghost',
              onClick: () => chooseRole('admin'),
            },
            '管理员',
          ),
        ),
        h('p', { className: 'rx-note' }, `当前上下文：role = ${role}`),
      ),
      h(
        'section',
        { className: 'rx-panel' },
        h('h2', null, '被引导的页面'),
        h('p', { id: 'teacher-tip', className: 'rx-tip' }, '教师提示：查询默认按班级分组。'),
        h('p', { id: 'admin-tip', className: 'rx-tip' }, '管理员提示：可一次发布到多个班级。'),
        h(
          'button',
          { type: 'button', id: 'publish', className: 'rx-btn primary' },
          '发布查询',
        ),
      ),
      h(
        'section',
        { className: 'rx-panel' },
        h('h2', null, '事件日志'),
        h(
          'ul',
          { className: 'rx-log' },
          log.length ? log.map((line, i) => h('li', { key: i }, line)) : h('li', null, '暂无'),
        ),
      ),
    )
  }

  ReactDOM.createRoot(document.getElementById('root')).render(h(App))
})()
