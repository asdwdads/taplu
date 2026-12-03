import io

# ---------- 1. types.ts：GuideSaveResult + 可选方法 ----------
p = 'C:/Users/liule/Desktop/MavenProject/taplu/packages/core/src/types.ts'
s = io.open(p, encoding='utf-8').read()

old = """export interface GuideAdminStore {
  listRecords(): GuideFlowRecord[] | Promise<GuideFlowRecord[]>
  /** 新建或整体覆盖一条记录（按 key 去重），返回落库后的记录 */
  saveRecord(record: GuideFlowRecord): GuideFlowRecord | null | Promise<GuideFlowRecord | null>
  deleteRecord(key: string): boolean | Promise<boolean>
  /** 切换发布状态；只有 published 的记录对播放端可见 */
  setStatus(key: string, status: FlowStatus): GuideFlowRecord | null | Promise<GuideFlowRecord | null>
}"""

new = """/**
 * 带版本校验的保存结果。
 *
 * `conflict` 表示「你基于的那一版已经被人改过了」：服务端没有写入，并把当前
 * 那一版一并返回，由界面决定是覆盖还是重新载入。
 */
export type GuideSaveResult =
  | { ok: true; record: GuideFlowRecord }
  | { ok: false; reason: 'conflict'; current: GuideFlowRecord | null }
  | { ok: false; reason: 'error'; message?: string }

export interface GuideAdminStore {
  listRecords(): GuideFlowRecord[] | Promise<GuideFlowRecord[]>
  /** 新建或整体覆盖一条记录（按 key 去重），返回落库后的记录 */
  saveRecord(record: GuideFlowRecord): GuideFlowRecord | null | Promise<GuideFlowRecord | null>
  deleteRecord(key: string): boolean | Promise<boolean>
  /** 切换发布状态；只有 published 的记录对播放端可见 */
  setStatus(key: string, status: FlowStatus): GuideFlowRecord | null | Promise<GuideFlowRecord | null>
  /**
   * 带版本校验的保存（乐观并发控制）。
   *
   * 可选：不实现就退化成 `saveRecord` 的「后写覆盖先写」。
   * 实现了、且调用方传了 `expectedUpdatedAt`，服务端应当在版本不一致时拒绝写入，
   * 并返回当前那一版。这不需要数据库行锁——一条带条件的 update 就够。
   */
  saveRecordVersioned?(
    record: GuideFlowRecord,
    expected: { updatedAt: number },
  ): GuideSaveResult | Promise<GuideSaveResult>
}"""
assert s.count(old) == 1
s = s.replace(old, new)
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('types ok')

# ---------- 2. store/http.ts：实现 saveRecordVersioned ----------
p = 'C:/Users/liule/Desktop/MavenProject/taplu/packages/core/src/store/http.ts'
s = io.open(p, encoding='utf-8').read()

old = """    async saveRecord(record: GuideFlowRecord): Promise<GuideFlowRecord | null> {
      return send<GuideFlowRecord>('PUT', `/admin/flows/${encodeURIComponent(record.key)}`, record)
    },"""
new = """    async saveRecord(record: GuideFlowRecord): Promise<GuideFlowRecord | null> {
      return send<GuideFlowRecord>('PUT', `/admin/flows/${encodeURIComponent(record.key)}`, record)
    },
    /**
     * 带版本校验的保存。
     *
     * 服务端认可时返回 `{ ok: true, record }`；版本过期时（HTTP 409 或
     * `{ conflict: true }`）返回 `{ ok: false, reason: 'conflict', current }`，
     * 由调用方决定覆盖还是重新载入。其余失败一律算 `error`，不抛错。
     */
    async saveRecordVersioned(
      record: GuideFlowRecord,
      expected: { updatedAt: number },
    ): Promise<GuideSaveResult> {
      const path = `/admin/flows/${encodeURIComponent(record.key)}`
      let response: Response
      try {
        response = await doFetch(`${base}${path}`, {
          method: 'PUT',
          headers: headers(true),
          credentials: options.credentials ?? 'same-origin',
          body: JSON.stringify({ ...record, expectedUpdatedAt: expected.updatedAt }),
        })
      } catch (error) {
        return { ok: false, reason: 'error', message: (error as Error)?.message }
      }
      if (response.status === 409) {
        const current = await safeJson<{ current?: GuideFlowRecord } | GuideFlowRecord>(response)
        const value = current && 'current' in current ? current.current : (current as GuideFlowRecord | null)
        return { ok: false, reason: 'conflict', current: value ?? null }
      }
      if (!response.ok) return { ok: false, reason: 'error', message: `保存失败：HTTP ${response.status}` }
      const saved = await safeJson<GuideFlowRecord>(response)
      if (!saved) return { ok: false, reason: 'error', message: '服务端返回的内容无法解析' }
      return { ok: true, record: saved }
    },"""
assert s.count(old) == 1
s = s.replace(old, new)

# safeJson 辅助 + 导入类型
old_import = "import type {"
assert s.count(old_import) == 1
# 找到 import 块，追加 GuideSaveResult
import re
m = re.search(r"import type \{([\s\S]*?)\} from './types'", s)
assert m, 'import types not found'
names = [n.strip() for n in m.group(1).split(',') if n.strip()]
if 'GuideSaveResult' not in names:
    names.append('GuideSaveResult')
    names_sorted = sorted(set(names))
    s = s[:m.start()] + "import type {\n  " + ",\n  ".join(names_sorted) + ",\n} from './types'" + s[m.end():]

# 插入 safeJson 到 send 之后（模块级函数）
anchor = """  async function send<T>(method: string, path: string, body?: unknown): Promise<T | null> {"""
helper = """  /** 读响应体，解析失败不抛错（409 的响应体缺字段时也要能走 conflict 分支） */
  async function safeJson<T>(response: Response): Promise<T | null> {
    try {
      return ((await response.json()) ?? null) as T | null
    } catch {
      return null
    }
  }

"""
assert s.count(anchor) == 1
s = s.replace(anchor, helper + anchor)

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('http ok')

# ---------- 3. 参考后端：PUT 支持 expectedUpdatedAt ----------
p = 'C:/Users/liule/Desktop/MavenProject/taplu/apps/store-server/server.mjs'
s = io.open(p, encoding='utf-8').read()

old = """    const wanted = body.status === 'published' || body.status === 'draft' ? body.status : 'draft'
    const record = saveRecord(key, flow, wanted)"""
new = """    // 乐观并发：调用方带了 expectedUpdatedAt，就要求与库里的版本一致。
    // 不一致返回 409 并把当前那一版带回去，由界面决定覆盖还是重新载入。
    const expected = body?.expectedUpdatedAt
    if (typeof expected === 'number' && Number.isFinite(expected)) {
      const existing = db.records[key]
      const current = existing ? existing.updatedAt : 0
      if (existing && current !== expected) {
        return json(res, 409, {
          error: 'conflict',
          current: existing,
          message: '这条引导在你编辑期间被改过',
        })
      }
    }
    const wanted = body.status === 'published' || body.status === 'draft' ? body.status : 'draft'
    const record = saveRecord(key, flow, wanted)"""
assert s.count(old) == 1
s = s.replace(old, new)
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('server ok')
