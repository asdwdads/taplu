import io, re, sys

base = 'C:/Users/liule/Desktop/MavenProject/taplu/packages/core/src/'

# ---------- types.ts：end 事件增加 interrupted ----------
p = base + 'types.ts'
s = io.open(p, encoding='utf-8').read()
old = "  | { type: 'end'; flowKey: string; reason: 'done' | 'skipped' | 'closed' | 'error' | 'route' }"
new = "  | { type: 'end'; flowKey: string; reason: GuideEndReason }"
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new)

anchor = "export type GuideEvent ="
addition = """/**
 * 引导结束的原因。
 *
 * - `done` 走到最后一步
 * - `skipped` 用户主动跳过
 * - `closed` 用户关掉气泡（按 Esc、点关闭按钮）
 * - `route` 本页的步骤播完，后续步骤在别的页面（已写续播便签）
 * - `error` 出错中断
 * - `interrupted` 被别处的引导抢占（同页另一条，或另一个标签页开始播同一条）
 *
 * 只有 `done`、`skipped`、`closed` 会写成「看过」；`interrupted` 记 `started`，
 * 因为用户并没有看完，下次进页面还应该教。
 */
export type GuideEndReason = 'done' | 'skipped' | 'closed' | 'error' | 'route' | 'interrupted'

"""
assert anchor in s
s = s.replace(anchor, addition + anchor, 1)
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('types.ts ok')

# ---------- controller.ts ----------
p = base + 'controller.ts'
s = io.open(p, encoding='utf-8').read()

# 1) payloads 的 end 也用统一类型
old = """  end: [{ flowKey: string; reason: 'done' | 'skipped' | 'closed' | 'error' }]"""
new = """  end: [{ flowKey: string; reason: GuideEndReason }]"""
assert s.count(old) == 1
s = s.replace(old, new)

# 2) 导入 GuideEndReason
old = "  GuideEventHandler,\n  GuideFlow,"
new = "  GuideEndReason,\n  GuideEventHandler,\n  GuideFlow,"
assert s.count(old) == 1
s = s.replace(old, new)

# 3) 常量
old = "const DEFAULT_WAIT_MS = 3000"
new = """const DEFAULT_WAIT_MS = 3000

/** 本标签页的临时标识，用于区分「自己发的广播」与「别的标签页发的」 */
const TAB_ID = Math.random().toString(36).slice(2) + Date.now().toString(36)
const CHANNEL_NAME = 'taplu:guide'"""
assert s.count(old) == 1
s = s.replace(old, new)

# 4) finish 签名
old = "  function finish(reason: 'done' | 'skipped' | 'closed' | 'error' | 'route'): void {"
new = "  function finish(reason: GuideEndReason): void {"
assert s.count(old) == 1
s = s.replace(old, new)

# 5) haltSelf 参数化 + 用 interrupted
old = """  /** 被同一页面的另一处引导接管：安静收起来，别丢下第二套遮罩 */
  function haltSelf(): void {
    if (!active) return
    log('同一页面已有另一处引导开始播放，本处停止')
    finish('closed')
  }

  /** 开始播放前占住屏幕：先把页面上其它正在播的引导收起来 */
  function claimScreen(): void {
    if (options.exclusive === false) return
    for (const halt of Array.from(liveGuides)) {
      if (halt === haltSelf) continue
      halt()
    }
    liveGuides.add(haltSelf)
  }"""
new = """  /** 被别处的引导接管：安静收起来，别丢下第二套遮罩 */
  function haltSelf(by: string): void {
    if (!active) return
    log(`${by}开始播放引导，本处停止`)
    finish('interrupted')
  }

  /** 开始播放前占住屏幕：先把页面上其它正在播的引导收起来，再通知其它标签页 */
  function claimScreen(): void {
    if (options.exclusive === false) return
    for (const halt of Array.from(liveGuides)) {
      if (halt === haltSelf) continue
      halt()
    }
    liveGuides.add(haltSelf)
    const channel = channelOf()
    if (channel && flow) {
      try {
        channel.postMessage({ type: 'claim', tab: TAB_ID, flowKey: flow.key })
      } catch {
        /* 广播失败不影响本页播放 */
      }
    }
  }

  /**
   * 跨标签页协调用的频道（懒创建）。
   *
   * 浏览器的 BroadcastChannel 只在同源标签页之间通消息；老环境没有这个构造器时
   * 直接返回 null，行为退化成「各标签页互不知情」——这比抛错好。
   */
  function channelOf(): BroadcastChannel | null {
    if (options.crossTab === 'ignore') return null
    if (channel !== null) return channel
    const ctor = (globalThis as { BroadcastChannel?: typeof BroadcastChannel }).BroadcastChannel
    if (typeof ctor !== 'function') return null
    try {
      const created = new ctor(CHANNEL_NAME)
      created.onmessage = (event: MessageEvent) => {
        const data = event.data as { type?: string; tab?: string; flowKey?: string } | null
        if (!data || data.type !== 'claim' || data.tab === TAB_ID) return
        if (!active || !flow || data.flowKey !== flow.key) return
        haltSelf('另一个标签页')
      }
      channel = created
      return created
    } catch {
      return null
    }
  }

  function closeChannel(): void {
    if (!channel) return
    try {
      channel.close()
    } catch {
      /* 已经关过了 */
    }
    channel = null
  }"""
assert s.count(old) == 1
s = s.replace(old, new)

# 6) liveGuides 现在是 Set<(by: string) => void>
old = "const liveGuides = new Set<() => void>()"
new = "const liveGuides = new Set<(by: string) => void>()"
assert s.count(old) == 1
s = s.replace(old, new)

# 7) destroy 关闭频道
old = """    destroy(): void {
      cleanup()
      active = false"""
new = """    destroy(): void {
      cleanup()
      closeChannel()
      active = false"""
assert s.count(old) == 1
s = s.replace(old, new)

# 8) 声明 channel 变量（放在 liveGuides 之后的模块级不行——要 per-instance，放 createGuide 内）
old = """  let unroute: (() => void) | null = null"""
if s.count(old) != 1:
    # 找不到就找别的局部变量声明位置
    m = re.search(r'\n  let flow: GuideFlow \| null = null\n', s)
    assert m, '找不到 flow 声明'
    s = s[:m.end()] + '  let channel: BroadcastChannel | null = null\n' + s[m.end():]
else:
    s = s.replace(old, old + '\n  let channel: BroadcastChannel | null = null')

# 9) 进度映射：interrupted 记 started（现有三元里 else 已是 started，确认顺序把 closed 保留）
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('controller.ts ok')
