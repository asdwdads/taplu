import {
  createGuide,
  createMemoryStore,
  driverRenderer,
  pickElement,
  summarizeHits,
  toStep,
  type GuideFlow,
  type GuideHitReport,
  type GuideInstance,
  type GuideMissReport,
  type GuideStep,
  type GuideStore,
  type HitStatsRow,
} from 'taplu'
import './builder.css'
import {
  addStep,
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
 * 配置台：把「写引导」从手写 JSON 变成「在页面上点两下」。
 *
 * 它复用内核的拾取器（`pickElement`）与播放器（`createGuide`），自己只负责
 * 三件事：维护草稿、把草稿画成面板、把草稿导出成 `GuideFlow`。
 * 因此配置台不引入第二套解析逻辑 —— 点出来的步骤，跑起来就是同一套候选链。
 */
export interface BuilderOptions {
  /** 面板挂到哪个元素里，缺省挂到 body（固定右侧抽屉） */
  mount?: Element | string | null
  /**
   * 同源 iframe：拾取与预览都在 iframe 的文档里进行。
   * 预览需要往 iframe 里注入一份播放器（driver.js 只画自己所在的 document），
   * 注入的脚本地址见 `playerUrl`。
   */
  frame?: HTMLIFrameElement | null
  /**
   * iframe 预览要注入的 `taplu.iife.js` 地址。缺省会去宿主页面的 `<script src>` 里认。
   */
  playerUrl?: string
  /**
   * 配套的 `taplu.css`（遮罩与气泡的样式）。缺省从 `playerUrl` 推出来。
   */
  playerCssUrl?: string
  /** 草稿持久化的键，传 null 关闭持久化；缺省 `taplu:builder:draft` */
  storageKey?: string | null
  name?: string
  key?: string
  /** 初始草稿（导入一份已有 flow） */
  flow?: GuideFlow | null
  /** 导出回调：拿到最终 JSON，可自行存后端 */
  onExport?: (flow: GuideFlow) => void
}

export type BuilderEvent = 'change' | 'export' | 'pick' | 'preview' | 'error'

export interface BuilderInstance {
  open(): void
  close(): void
  toggle(): void
  destroy(): void
  getFlow(): GuideFlow
  setFlow(flow: GuideFlow): void
  /** 进入拾取模式；传 replaceIndex 则是替换某一步的目标 */
  pick(replaceIndex?: number): Promise<boolean>
  preview(): Promise<void>
  stop(): void
  /** 锚点健康度排行：预览时记下的命中顺位，最该修的在前 */
  hits(): HitStatsRow[]
  clearHits(): void
  on(event: BuilderEvent, handler: (payload?: unknown) => void): () => void
}

const DEFAULT_STORAGE_KEY = 'taplu:builder:draft'
/** 命中上报最多留这么多条，够排行了，别把 localStorage 撑爆 */
const MAX_HIT_REPORTS = 400

interface StoredDraft {
  draft: BuilderDraft
  selected: number
}

function resolveMount(mount: BuilderOptions['mount']): Element {
  if (typeof mount === 'string') {
    const found = document.querySelector(mount)
    if (!found) throw new Error(`TapLu builder: 找不到挂载点 ${mount}`)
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

/** 注入到 iframe 里那份 TapLu 的最小接口 */
interface PlayerApi {
  createGuide: typeof createGuide
  driverRenderer: typeof driverRenderer
}

/**
 * 拿到 iframe 里的 TapLu：有就复用，没有就注入。
 *
 * 为什么要注入：driver.js 只会在**它自己所在的那个 document** 上画遮罩与气泡，
 * 宿主里创建的实例画不到 iframe 里面去。所以 iframe 预览必须让代码在 iframe 的
 * realm 里跑一遍 —— 这也是「同源 iframe 一等公民」的实际含义。
 */
async function ensurePlayer(
  frame: HTMLIFrameElement,
  url?: string,
  cssUrl?: string,
): Promise<PlayerApi> {
  const win = frame.contentWindow as (Window & { TapLu?: PlayerApi }) | null
  const doc = frame.contentDocument
  if (!win || !doc) throw new Error('拿不到 iframe 的文档（跨域，或者还没加载完）')
  if (win.TapLu && typeof win.TapLu.createGuide === 'function') return win.TapLu

  const src = url ?? guessPlayerUrl()
  if (!src) throw new Error('没找到 taplu.iife.js 的地址，请给 createBuilder 传 playerUrl')

  // 样式也得注进去：没有 driver 的 css，气泡没有层级，会被遮罩盖住点不到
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
    el.onerror = () => reject(new Error(`注入失败：${absolute}`))
    doc.head.append(el)
  })

  if (!win.TapLu || typeof win.TapLu.createGuide !== 'function') {
    throw new Error('注入之后 iframe 里仍然没有 TapLu（可能是 CSP 挡住了外部脚本）')
  }
  return win.TapLu
}

/** `taplu.iife.js` → `taplu.css`：同一份产物目录里的样式，命名是固定的 */
function deriveCssUrl(playerUrl: string): string | null {
  if (/taplu(\.min)?\.iife\.js(\?.*)?$/.test(playerUrl)) return playerUrl.replace(/taplu(\.min)?\.iife\.js(\?.*)?$/, 'taplu.css')
  return null
}

/** 从宿主页面已有的 `<script>` 里认出播放器地址，省得每个接入方都写一遍 */
function guessPlayerUrl(): string | null {
  const tags = document.querySelectorAll<HTMLScriptElement>('script[src]')
  for (const tag of tags) {
    const src = tag.getAttribute('src') ?? ''
    if (/taplu(\.min)?\.iife\.js$/.test(src)) return src
  }
  return null
}

export function createBuilder(options: BuilderOptions = {}): BuilderInstance {
  const storageKey = options.storageKey === undefined ? DEFAULT_STORAGE_KEY : options.storageKey
  const stored = readStorage(storageKey)
  let draft: BuilderDraft
  if (options.flow) draft = fromFlow(options.flow)
  else if (stored) draft = stored.draft
  else draft = createDraft({ name: options.name, key: options.key })

  let selected = stored && stored.draft === draft ? stored.selected : 0
  selected = Math.max(0, Math.min(selected, draft.steps.length - 1))

  const hitsKey = storageKey ? `${storageKey}:hits` : null
  let hitLog: HitReport[] = readHits(hitsKey)

  const rememberHit = (report: HitReport): void => {
    hitLog.push(report)
    if (hitLog.length > MAX_HIT_REPORTS) hitLog.splice(0, hitLog.length - MAX_HIT_REPORTS)
    if (!hitsKey) return
    try {
      window.localStorage.setItem(hitsKey, JSON.stringify(hitLog))
    } catch {
      // 存不下就算了：排行是诊断用的，不该影响写教程
    }
  }

  const hitRank = (): HitStatsRow[] => summarizeHits(hitLog)

  const wipeHits = (): void => {
    hitLog = []
    if (!hitsKey) return
    try {
      window.localStorage.removeItem(hitsKey)
    } catch {
      // 同 rememberHit：清不掉不影响使用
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
        // 监听器崩了不能把配置台带崩
        console.warn('[TapLu builder] 监听器抛出异常', error)
      }
    }
  }

  const persist = (): void => {
    if (!storageKey) return
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ draft, selected }))
    } catch {
      // 隐私模式 / 配额满：忽略，草稿只活在当前页面里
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
      if (draft.steps.length && !window.confirm('清空当前草稿的所有步骤？')) return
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
      updateStep(draft, index, patch)
      persist()
      emit('change', toFlow(draft))
    },
    move(index, delta) {
      selected = moveStep(draft, index, index + delta)
      persist()
      panel.refresh()
      emit('change', toFlow(draft))
    },
    remove(index) {
      selected = removeStep(draft, index)
      persist()
      panel.refresh()
      emit('change', toFlow(draft))
      core.notify('已删除这一步')
    },
    setMeta(patch) {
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
      const index = addStep(draft, {
        id: '',
        content: { title: '', body: '' },
      })
      selected = index
      persist()
      panel.refresh()
      emit('change', toFlow(draft))
      core.notify('已加入一个居中卡片步骤，填好文案即可')
    },
    exportJson() {
      const flow = toFlow(draft)
      return JSON.stringify(flow, null, 2)
    },
    importJson(text: string) {
      try {
        const flow = JSON.parse(text) as GuideFlow
        if (!flow || typeof flow !== 'object' || !Array.isArray(flow.steps)) {
          return 'JSON 里没有 steps 数组，看起来不是一份 GuideFlow'
        }
        draft = fromFlow(flow)
        selected = 0
        persist()
        panel.refresh()
        emit('change', toFlow(draft))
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
    notify(message: string, kind?: 'info' | 'error') {
      panel.notice(message, kind)
    },
  }

  const panel = createPanel(core)

  const changed = (): void => {
    panel.refresh()
    emit('change', toFlow(draft))
  }

  const stopPreview = (): void => {
    guide?.stop()
    guide = null
    panel.setPreviewing(false)
  }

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

    async pick(replaceIndex?: number): Promise<boolean> {
      const doc = options.frame?.contentDocument ?? document
      const hint = replaceIndex === undefined
        ? '点击要高亮的元素（Alt 精确选择，Esc 取消）'
        : `点击新的目标位置，替换第 ${replaceIndex + 1} 步（Esc 取消）`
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

      if (replaceIndex !== undefined) {
        updateStep(draft, replaceIndex, { target: picked.target })
        selected = replaceIndex
        core.notify(`第 ${replaceIndex + 1} 步的目标已更新`)
        changed()
        emit('pick', { index: replaceIndex, target: picked.target })
        return true
      }

      const patch: Partial<GuideStep> = draft.steps.length === 0 ? { placement: 'right' } : {}
      const step = toStep(picked.element, patch)
      const index = addStep(draft, step)
      selected = index
      core.notify(`已加入第 ${index + 1} 步，填好文案即可预览`)
      changed()
      emit('pick', { index, target: picked.target })
      return true
    },

    async preview(): Promise<void> {
      if (draft.steps.length === 0) {
        core.notify('还没有步骤，先拾取一个元素', 'error')
        return
      }
      stopPreview()
      const flow = toFlow(draft)
      const memory = createMemoryStore({ flows: [flow] })
      // 包一层只为记账：命中顺位和落空都落到排行榜里，预览结束后面板就能显示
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
          core.notify(`iframe 预览起不来：${(error as Error).message}`, 'error')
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

  const parent = resolveMount(options.mount)
  parent.append(panel.root)
  panel.refresh()

  return builder
}

export type { BuilderDraft } from './draft'
export { toFlow, fromFlow, createDraft } from './draft'
