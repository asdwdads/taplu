import {
  createGuide,
  createMemoryStore,
  driverRenderer,
  pickElement,
  summarizeHits,
  toStep,
  validateFlow,
  version as coreVersion,
  type GuideFlow,
  type GuideHitReport,
  type GuideInstance,
  type GuideMissReport,
  type GuideStep,
  type GuideStore,
  type HitStatsRow,
} from '@liuqinhang/taplu'
import './builder.css'
import {
  addStep,
  buildSnippet,
  createDraft,
  fromFlow,
  moveStep,
  removeStep,
  setNext,
  toFlow,
  updateStep,
  type BuilderDraft,
} from './draft'
import { createPanel, type PanelCore } from './panel'

/**
 * 配置台：将撰写引导流程从手写 JSON 改为在页面上直接选取。
 *
 * 复用内核的拾取器（`pickElement`）与播放器（`createGuide`），自身只负责
 * 三件事：维护草稿、将草稿渲染为面板、将草稿导出为 `GuideFlow`。
 * 因此配置台不引入第二套解析逻辑：选取生成的步骤与运行时使用同一组候选选择器。
 */
/** 本脚本自身的地址：IIFE 下据此推导同目录的 builder.css，避免样式漏引导致抽屉隐形 */
const SELF_SRC = (() => {
  if (typeof document === 'undefined') return ''
  const current = document.currentScript as HTMLScriptElement | null
  return current?.src ?? ''
})()

/**
 * 样式自愈：宿主只引了 builder.iife.js 却忘了 builder.css 时，抽屉会以无样式状态出现
 * （固定定位、层级、宽度都失效，看起来像“没有出现”）。这里按脚本同目录补一条 link。
 */
function ensureStyles(): void {
  if (typeof document === 'undefined') return
  const linked = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).some(
    (link) => /builder(\.min)?\.css(\?|$)/.test(link.href),
  )
  if (linked) return
  const href = SELF_SRC ? SELF_SRC.replace(/builder(\.min)?\.iife\.js.*$/, 'builder.css') : ''
  if (!href || href === SELF_SRC) {
    console.warn(
      '[TapLu builder] 未检测到 builder.css：抽屉缺少定位与层级样式，可能与页面内容重叠或不可见。' +
        '请引入 @liuqinhang/builder/style.css（IIFE 用同目录的 builder.css）。',
    )
    return
  }
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = href
  link.dataset.tapluBuilder = ''
  document.head.append(link)
}

/**
 * 挂载后确认抽屉真的占位。样式是异步生效的，因此第一次量到 0 不算数：
 * 先后各量一次，第二次仍为 0 才提示，避免把「样式正在加载」误报成故障。
 */
function warnIfInvisible(root: HTMLElement, options: BuilderOptions): void {
  if (typeof window === 'undefined') return
  const measure = (): { width: number; height: number } => {
    const rect = root.getBoundingClientRect()
    return { width: Math.round(rect.width), height: Math.round(rect.height) }
  }
  const report = (size: { width: number; height: number }): void => {
    if (size.width > 0 && size.height > 0) {
      if (options.debug) {
        console.info(
          `[TapLu builder] 配置台已挂载：右侧 ${size.width}×${size.height}，` +
            '按「拾取锚点」后到页面上点元素即可生成步骤。',
        )
      }
      return
    }
    console.warn(
      '[TapLu builder] 抽屉已插入但尺寸为 0：常见原因是未引入 builder.css、挂载点 display:none，' +
        '或父容器 overflow 裁掉了固定定位。请对 document.querySelector(".taplu-builder") 检查计算样式。',
    )
  }
  window.requestAnimationFrame(() => {
    const first = measure()
    if (first.width > 0 && first.height > 0) {
      report(first)
      return
    }
    window.setTimeout(() => report(measure()), 300)
  })
}

export interface BuilderOptions {
  /** 面板挂载到哪个元素内，缺省挂载到 body（固定右侧抽屉） */
  mount?: Element | string | null
  /**
   * 面板形态。`side`（默认）是贴满右侧的抽屉；`floating` 是右下角浮动卡片，
   * 遮挡面积更小，适合「在真实页面上以用户视角配置」的场景。
   *
   * 两种形态都是 `position: fixed` 覆盖层，不参与宿主布局、不引起重排，
   * 区别只在尺寸与位置；收起后都只剩一个「踏路」把手。
   */
  layout?: 'side' | 'floating'
  /**
   * 同源 iframe：拾取与预览均在 iframe 文档内进行。
   * 预览需要向 iframe 注入播放器（driver.js 只在其所在的 document 内绘制），
   * 注入脚本地址见 `playerUrl`。
   */
  frame?: HTMLIFrameElement | null
  /**
   * iframe 预览需注入的 `taplu.iife.js` 地址。缺省从宿主页面的 `<script src>` 中识别。
   */
  playerUrl?: string
  /**
   * 配套的 `taplu.css`（遮罩与气泡样式）。缺省由 `playerUrl` 推导。
   */
  playerCssUrl?: string
  /** 草稿持久化的键，传 null 关闭持久化；缺省 `taplu:builder:draft` */
  storageKey?: string | null
  /**
   * 当前配置所在的页面路径（如 `/next/settings`）。
   *
   * 一条引导可以跨多页：在这里填上，拾取出来的步骤就会记下 `route`，
   * 播放时按「这一步属于哪一页」决定在哪一页展示。留空则不写 route，
   * 步骤跟随流程起始页。
   */
  pagePath?: string
  name?: string
  key?: string
  /** 初始草稿（导入一份已有 flow） */
  flow?: GuideFlow | null
  /** 导出回调：收到最终 JSON，可自行保存到服务端 */
  onExport?: (flow: GuideFlow) => void
  /**
   * 保存回调：面板顶部「保存」按钮触发，收到的是当前草稿导出的完整流程。
   *
   * 宿主在这里把流程写到自己的服务端（例如 `createHttpAdminStore().saveRecord()`），
   * 也可以只收集到内存。省略时按钮会提示改用「导出 JSON」。
   */
  onSave?: (flow: GuideFlow) => void | Promise<void>
  /** 在控制台输出挂载结果，排查“看不到抽屉”时打开 */
  debug?: boolean
}

export type BuilderEvent = 'change' | 'export' | 'save' | 'pick' | 'preview' | 'error'

export interface BuilderInstance {
  open(): void
  close(): void
  toggle(): void
  destroy(): void
  getFlow(): GuideFlow
  setFlow(flow: GuideFlow): void
  /** 触发保存（与面板的「保存」按钮同一条路径） */
  save(): Promise<void>
  /** 进入拾取模式；传入 replaceIndex 时替换该步骤的锚点 */
  pick(replaceIndex?: number): Promise<boolean>
  preview(): Promise<void>
  stop(): void
  /** 锚点健康度统计：预览期间记录的命中顺位，稳定性最差的在前 */
  hits(): HitStatsRow[]
  clearHits(): void
  on(event: BuilderEvent, handler: (payload?: unknown) => void): () => void
}

const DEFAULT_STORAGE_KEY = 'taplu:builder:draft'
/** 命中上报保留上限，避免写满 localStorage */
const MAX_HIT_REPORTS = 400

interface StoredDraft {
  draft: BuilderDraft
  selected: number
}

function resolveMount(mount: BuilderOptions['mount']): Element {
  if (typeof mount === 'string') {
    const found = document.querySelector(mount)
    if (!found) throw new Error(`TapLu builder: 未找到挂载点 ${mount}`)
    return found
  }
  if (mount) return mount
  return document.body
}

function readHits(key: string | null): HitReport[] {
  if (!key) return []
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as HitReport[]) : []
  } catch {
    return []
  }
}

function readStorage(key: string | null): StoredDraft | null {
  if (!key) return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredDraft
    if (!parsed || typeof parsed !== 'object' || !parsed.draft) return null
    return parsed
  } catch {
    return null
  }
}

type HitReport = GuideHitReport | GuideMissReport

/** 注入到 iframe 的 TapLu 最小接口 */
interface PlayerApi {
  createGuide: typeof createGuide
  driverRenderer: typeof driverRenderer
}

/**
 * 获取 iframe 内的 TapLu：已存在则复用，否则注入。
 *
 * 注入的原因：driver.js 只在**其自身所在的 document** 内绘制遮罩与气泡，
 * 宿主中创建的实例无法绘制到 iframe 内。因此 iframe 预览必须在 iframe 的
 * realm 中执行代码，这也是同源 iframe 获得完整支持的前提。
 */
async function ensurePlayer(
  frame: HTMLIFrameElement,
  url?: string,
  cssUrl?: string,
): Promise<PlayerApi> {
  const win = frame.contentWindow as (Window & { TapLu?: PlayerApi }) | null
  const doc = frame.contentDocument
  if (!win || !doc) throw new Error('无法获取 iframe 文档：跨域或尚未加载完成')
  if (win.TapLu && typeof win.TapLu.createGuide === 'function') return win.TapLu

  const src = url ?? guessPlayerUrl()
  if (!src) throw new Error('未找到 taplu.iife.js 地址，请为 createBuilder 传入 playerUrl')

  // 样式需一并注入：缺少 driver.css 时气泡层级不足，会被遮罩覆盖
  const cssHref = cssUrl ?? deriveCssUrl(src)
  if (cssHref) {
    const link = doc.createElement('link')
    link.rel = 'stylesheet'
    link.href = new URL(cssHref, document.baseURI).href
    doc.head.append(link)
  }

  const absolute = new URL(src, document.baseURI).href
  await new Promise<void>((resolve, reject) => {
    const el = doc.createElement('script')
    el.src = absolute
    el.onload = () => resolve()
    el.onerror = () => reject(new Error(`脚本注入失败：${absolute}`))
    doc.head.append(el)
  })

  if (!win.TapLu || typeof win.TapLu.createGuide !== 'function') {
    throw new Error('脚本注入后 iframe 内仍无 TapLu，可能被 CSP 阻止')
  }
  return win.TapLu
}

/** `taplu.iife.js` → `taplu.css`：同一产物目录内的样式，命名固定 */
function deriveCssUrl(playerUrl: string): string | null {
  if (/taplu(\.min)?\.iife\.js(\?.*)?$/.test(playerUrl)) return playerUrl.replace(/taplu(\.min)?\.iife\.js(\?.*)?$/, 'taplu.css')
  return null
}

/** 从宿主页面已有的 `<script>` 中识别播放器地址 */
function guessPlayerUrl(): string | null {
  const tags = document.querySelectorAll<HTMLScriptElement>('script[src]')
  for (const tag of tags) {
    const src = tag.getAttribute('src') ?? ''
    if (/taplu(\.min)?\.iife\.js$/.test(src)) return src
  }
  return null
}

export function createBuilder(options: BuilderOptions = {}): BuilderInstance {
  // 内核缺失时给出可执行的判断：IIFE 看脚本顺序，npm 看依赖是否装齐
  if (typeof createGuide !== 'function') {
    throw new Error(
      'TapLu builder: 未找到播放内核。' +
        'IIFE 场景请先引 taplu.iife.js、再引 builder.iife.js；npm 场景请安装 @liuqinhang/taplu。',
    )
  }
  const storageKey = options.storageKey === undefined ? DEFAULT_STORAGE_KEY : options.storageKey
  const pagePath = (options.pagePath || '').trim()
  const stored = readStorage(storageKey)
  let draft: BuilderDraft
  if (options.flow) draft = fromFlow(options.flow)
  else if (stored) draft = stored.draft
  else draft = createDraft({ name: options.name, key: options.key })

  let selected = stored && stored.draft === draft ? stored.selected : 0
  selected = Math.max(0, Math.min(selected, draft.steps.length - 1))

  const HISTORY_LIMIT = 60
  const past: string[] = []
  const future: string[] = []
  const snapshot = (): string => JSON.stringify(draft)

  /** 变更前记一份快照；撤销栈满了丢最旧的一份 */
  const remember = (): void => {
    past.push(snapshot())
    if (past.length > HISTORY_LIMIT) past.shift()
    future.length = 0
  }

  const applySnapshot = (text: string): void => {
    draft = JSON.parse(text) as BuilderDraft
    selected = Math.max(0, Math.min(selected, draft.steps.length - 1))
    persist()
    panel.refresh()
    emit('change', toFlow(draft))
  }

  const hitsKey = storageKey ? `${storageKey}:hits` : null
  let hitLog: HitReport[] = readHits(hitsKey)

  const rememberHit = (report: HitReport): void => {
    hitLog.push(report)
    if (hitLog.length > MAX_HIT_REPORTS) hitLog.splice(0, hitLog.length - MAX_HIT_REPORTS)
    if (!hitsKey) return
    try {
      window.localStorage.setItem(hitsKey, JSON.stringify(hitLog))
    } catch {
      // 存储失败可忽略：统计仅用于诊断，不影响流程编辑
    }
  }

  const hitRank = (): HitStatsRow[] => summarizeHits(hitLog)

  const wipeHits = (): void => {
    hitLog = []
    if (!hitsKey) return
    try {
      window.localStorage.removeItem(hitsKey)
    } catch {
      // 与 rememberHit 相同：清除失败不影响使用
    }
  }

  let guide: GuideInstance | null = null
  let destroyed = false
  const listeners = new Map<BuilderEvent, Set<(payload?: unknown) => void>>()

  const emit = (event: BuilderEvent, payload?: unknown): void => {
    const set = listeners.get(event)
    if (!set) return
    for (const handler of set) {
      try {
        handler(payload)
      } catch (error) {
        // 监听器抛错不得中断配置台
        console.warn('[TapLu builder] 监听器抛出异常', error)
      }
    }
  }

  const persist = (): void => {
    if (!storageKey) return
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ draft, selected }))
    } catch {
      // 隐私模式或配额已满：忽略，草稿仅保留在当前页面
    }
  }

  const core: PanelCore = {
    get draft() {
      return draft
    },
    get selected() {
      return selected
    },
    pick(replaceIndex?: number) {
      void builder.pick(replaceIndex)
    },
    preview() {
      void builder.preview()
    },
    stop() {
      builder.stop()
    },
    clear() {
      if (draft.steps.length && !window.confirm('清空当前草稿的全部步骤？')) return
      remember()
      draft.steps = []
      selected = 0
      core.notify('已清空')
      changed()
    },
    select(index: number) {
      selected = Math.max(0, Math.min(index, draft.steps.length - 1))
      persist()
      panel.refresh()
    },
    update(index, patch) {
      remember()
      updateStep(draft, index, patch)
      persist()
      emit('change', toFlow(draft))
    },
    move(index, delta) {
      remember()
      selected = moveStep(draft, index, index + delta)
      persist()
      panel.refresh()
      emit('change', toFlow(draft))
    },
    remove(index) {
      remember()
      selected = removeStep(draft, index)
      persist()
      panel.refresh()
      emit('change', toFlow(draft))
      core.notify('已删除该步骤')
    },
    moveTo(from, to) {
      if (from === to) return
      remember()
      selected = moveStep(draft, from, to)
      persist()
      panel.refresh()
      emit('change', toFlow(draft))
    },
    undo() {
      const previous = past.pop()
      if (previous === undefined) return
      future.push(snapshot())
      applySnapshot(previous)
      core.notify('已撤销')
    },
    redo() {
      const next = future.pop()
      if (next === undefined) return
      past.push(snapshot())
      applySnapshot(next)
      core.notify('已重做')
    },
    canUndo() {
      return past.length > 0
    },
    canRedo() {
      return future.length > 0
    },
    setMeta(patch) {
      remember()
      if (patch.key !== undefined) draft.key = patch.key
      if (patch.name !== undefined) draft.name = patch.name
      if (patch.nextFlowKey !== undefined || patch.nextRoute !== undefined || patch.nextCarry !== undefined) {
        setNext(draft, {
          ...(patch.nextFlowKey === undefined ? {} : { flowKey: patch.nextFlowKey }),
          ...(patch.nextRoute === undefined ? {} : { route: patch.nextRoute }),
          ...(patch.nextCarry === undefined ? {} : { carryState: patch.nextCarry }),
        })
        persist()
        panel.refresh()
        emit('change', toFlow(draft))
        return
      }
      persist()
      emit('change', toFlow(draft))
    },
    addCentered() {
      remember()
      const index = addStep(draft, {
        id: '',
        content: { title: '', body: '' },
      })
      selected = index
      persist()
      panel.refresh()
      emit('change', toFlow(draft))
      core.notify('已添加居中步骤，填写文案后即可预览')
    },
    snippet() {
      return buildSnippet(toFlow(draft), coreVersion)
    },
    exportJson() {
      const flow = toFlow(draft)
      return JSON.stringify(flow, null, 2)
    },
    /** 草稿的播放前检查：错误表示「这一步一定播不出来」，提醒表示「能播，但多半不是本意」 */
    validate() {
      return validateFlow(toFlow(draft))
    },
    importJson(text: string) {
      try {
        const flow = JSON.parse(text) as GuideFlow
        if (!flow || typeof flow !== 'object' || !Array.isArray(flow.steps)) {
          return 'JSON 中缺少 steps 数组，不是有效的 GuideFlow'
        }
        // 导入照旧进行（作者可能先导入再修），但把结构问题直接说出来
        const check = validateFlow(flow)
        remember()
        draft = fromFlow(flow)
        selected = 0
        persist()
        panel.refresh()
        emit('change', toFlow(draft))
        if (check.errors.length > 0) {
          const first = check.errors[0] as { path: string; message: string }
          return `已导入，但有 ${check.errors.length} 处问题：${first.path || '(根)'}：${first.message}`
        }
        return null
      } catch (error) {
        return `解析失败：${(error as Error).message}`
      }
    },
    hits() {
      return hitRank()
    },
    clearHits() {
      wipeHits()
    },
    save() {
      return builder.save()
    },
    notify(message: string, kind?: 'info' | 'error') {
      panel.notice(message, kind)
    },
  }

  const panel = createPanel(core, { floating: options.layout === 'floating' })

  const changed = (): void => {
    panel.refresh()
    emit('change', toFlow(draft))
  }

  const stopPreview = (): void => {
    guide?.stop()
    guide = null
    panel.setPreviewing(false)
  }

  /** Ctrl/Cmd+Z 撤销、Ctrl/Cmd+Shift+Z 或 Ctrl+Y 重做；在输入框里不拦截 */
  const onKeydown = (event: KeyboardEvent): void => {
    if (!event.ctrlKey && !event.metaKey) return
    const target = event.target as HTMLElement | null
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
    const key = event.key.toLowerCase()
    if (key === 'z' && !event.shiftKey) {
      event.preventDefault()
      core.undo()
    } else if ((key === 'z' && event.shiftKey) || key === 'y') {
      event.preventDefault()
      core.redo()
    }
  }
  document.addEventListener('keydown', onKeydown)

  const builder: BuilderInstance = {
    open() {
      panel.root.classList.remove('is-collapsed')
      panel.root.hidden = false
    },
    close() {
      panel.root.hidden = true
    },
    toggle() {
      panel.root.hidden = !panel.root.hidden
    },

    destroy() {
      document.removeEventListener('keydown', onKeydown)
      if (destroyed) return
      destroyed = true
      stopPreview()
      listeners.clear()
      panel.destroy()
    },

    getFlow() {
      return toFlow(draft)
    },

    setFlow(flow) {
      draft = fromFlow(flow)
      selected = 0
      persist()
      changed()
    },
    async save() {
      const flow = toFlow(draft)
      if (!options.onSave) {
        panel.notice('未配置保存回调：可用「导出 JSON」自行保存', 'error')
        emit('export', flow)
        return
      }
      // 保存前跑一次检查：草稿允许有问题（作者可能分几次写完），但必须让问题当场可见
      const check = validateFlow(flow)
      const problems = check.errors.length
      const hints = check.warnings.length
      try {
        await options.onSave(flow)
        if (problems > 0) {
          panel.notice(`已保存，但有 ${problems} 处会播不出来的问题，见上方「保存前检查」`, 'error')
        } else if (hints > 0) {
          panel.notice(`已保存（${hints} 条提醒）`)
        } else {
          panel.notice('已保存')
        }
        emit('save', flow)
      } catch (error) {
        panel.notice(`保存失败：${(error as Error).message}`, 'error')
        emit('error', error as Error)
      }
    },

    async pick(replaceIndex?: number): Promise<boolean> {
      const before = snapshot()
      const doc = options.frame?.contentDocument ?? document
      const hint = replaceIndex === undefined
        ? '点击要高亮的锚点元素；按住 Alt 精确选择；Esc 取消'
        : `点击新的锚点位置，替换第 ${replaceIndex + 1} 步；Esc 取消`
      let picked
      try {
        picked = await pickElement({ doc, hint })
      } catch (error) {
        core.notify(`拾取失败：${(error as Error).message}`, 'error')
        emit('error', error)
        return false
      }
      if (!picked) {
        core.notify('已取消拾取')
        return false
      }

      const keepHistory = (): void => {
        past.push(before)
        if (past.length > HISTORY_LIMIT) past.shift()
        future.length = 0
      }

      if (replaceIndex !== undefined) {
        keepHistory()
        updateStep(draft, replaceIndex, { target: picked.target })
        selected = replaceIndex
        core.notify(`第 ${replaceIndex + 1} 步的锚点已更新`)
        changed()
        emit('pick', { index: replaceIndex, target: picked.target })
        return true
      }

      keepHistory()
      const patch: Partial<GuideStep> = draft.steps.length === 0 ? { placement: 'right' } : {}
      // 跨页流程：给这一步记下「它属于哪一页」，播放端才能算出这条流程覆盖了哪些页面。
      if (pagePath) {
        patch.route = { path: pagePath, match: 'exact' }
      }
      const step = toStep(picked.element, patch)
      const index = addStep(draft, step)
      selected = index
      core.notify(`已添加第 ${index + 1} 步，填写文案后即可预览`)
      changed()
      emit('pick', { index, target: picked.target })
      return true
    },

    async preview(): Promise<void> {
      if (draft.steps.length === 0) {
        core.notify('暂无步骤，请先拾取锚点', 'error')
        return
      }
      stopPreview()
      const flow = toFlow(draft)
      const memory = createMemoryStore({ flows: [flow] })
      // 包一层用于记录：命中顺位与未命中写入统计，预览结束后可在面板中查看
      const store: GuideStore = {
        loadFlow: (key) => memory.loadFlow(key),
        getProgress: (key) => memory.getProgress(key),
        saveProgress: (progress) => memory.saveProgress(progress),
        reportMiss: (report) => {
          memory.reportMiss(report)
          rememberHit(report)
        },
        reportHit: (report) => {
          memory.reportHit(report)
          rememberHit(report)
        },
      }
      const frame = options.frame
      if (frame) {
        let player: PlayerApi
        try {
          player = await ensurePlayer(frame, options.playerUrl, options.playerCssUrl)
        } catch (error) {
          core.notify(`iframe 预览启动失败：${(error as Error).message}`, 'error')
          emit('error', error)
          return
        }
        guide = player.createGuide({
          store,
          renderer: player.driverRenderer(),
          debug: true,
          root: frame.contentDocument ?? undefined,
        })
      } else {
        guide = createGuide({ store, renderer: driverRenderer(), debug: true })
      }
      guide.on('end', () => {
        panel.setPreviewing(false)
        emit('preview', { flow, reason: 'end' })
      })
      panel.setPreviewing(true)
      emit('preview', flow)
      guide.start(flow.key)
    },

    stop() {
      stopPreview()
      core.notify('已停止预览')
    },

    hits(): HitStatsRow[] {
      return hitRank()
    },

    clearHits() {
      wipeHits()
    },

    on(event, handler) {
      const set = listeners.get(event) ?? new Set()
      set.add(handler)
      listeners.set(event, set)
      return () => set.delete(handler)
    },
  }

  ensureStyles()
  const parent = resolveMount(options.mount)
  parent.append(panel.root)
  panel.refresh()
  warnIfInvisible(panel.root, options)

  return builder
}

export type { BuilderDraft } from './draft'
export { toFlow, fromFlow, createDraft } from './draft'
