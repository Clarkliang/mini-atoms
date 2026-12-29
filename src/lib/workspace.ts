import { rememberVersion, reportError, track, versionContext, type TraceContext } from './telemetry.ts'
import { mountPreview } from './preview'
import { previewStorage } from './project-storage.ts'
import {
  resolveRuntime,
  serializeSource,
  type AppFiles,
  type AppRuntime,
  type AppSource,
} from './app-runtime.ts'
import { readHistory, saveSnapshot, type Snapshot } from './project-store'

export type Change = {
  runtime?: AppRuntime
  mode: Snapshot['mode']
  summary: string
  files: { name: keyof AppFiles; content: string }[]
}
type RequestStep = (context: {
  files: AppSource | null
  diagnostic?: string
  signal: AbortSignal
}) => Promise<Change>
export type RunOptions = {
  trace?: TraceContext
  repair?: boolean
  title?: string
  referenceImages?: Blob[]
  onStage?: (stage: 'checking' | 'saving') => void
}
const names = ['html', 'css', 'js'] as const

function merge(base: AppSource | null, change: Change): AppSource {
  const result: AppSource = { html: '', css: '', js: '', ...base }
  const seen = new Set<string>()
  if (!Array.isArray(change.files) || !change.files.length || typeof change.summary !== 'string')
    throw new TypeError('缺少文件或变更摘要')
  for (const { name, content } of change.files) {
    if (!names.includes(name) || seen.has(name) || typeof content !== 'string' || content.length > 40000)
      throw new TypeError('文件名、数量或内容长度不正确')
    seen.add(name)
    result[name] = content
  }
  if ((!base && seen.size !== 3) || !result.html.trim()) throw new TypeError('缺少页面内容')
  const runtime = resolveRuntime(result.js, change.runtime ?? base?.runtime)
  if (runtime === 'react') result.runtime = runtime
  else delete result.runtime
  return result
}

// JSON 只包含这一份源码。解析不执行，调用者应先展示来源和摘要，让用户确认后再运行。
export function exportSource(files: AppSource) {
  return new Blob([serializeSource(files)], {
    type: 'application/json',
  })
}
export function parseSource(text: string): Change {
  if (text.length > 800000) throw new TypeError('文件过大')
  const data = JSON.parse(text)
  if (data?.format !== 'mini-atoms/1' || !data.files) throw new TypeError('不支持的源码格式')
  const change: Change = {
    mode: 'import',
    runtime: resolveRuntime(data.files.js, data.runtime),
    summary: '导入源码',
    files: names.map((name) => ({ name, content: data.files[name] })),
  }
  merge(null, change)
  return change
}

class StartupError extends Error {}
type Candidate = { show(): void; flush(): Promise<void>; dispose(): void }

// 同一时刻最多两个实际渲染的预览。通过检查后只切换可见性，不搬移 iframe。
async function stage(
  layer: HTMLElement,
  projectId: string,
  files: AppSource,
  signal: AbortSignal,
  report: (msg: string) => void,
  trace: TraceContext,
) {
  signal.throwIfAborted()
  const begin = Date.now()
  const meta = { ...trace, from_task: !!trace.trace_id, runtime: resolveRuntime(files.js, files.runtime) }
  const storage = await previewStorage(projectId)
  if (storage.initial === null) track('storage_error', { ...meta, stage: 'read' })
  if (signal.aborted) {
    storage.close()
    signal.throwIfAborted()
  }
  return new Promise<Candidate>((resolve, reject) => {
    const slot = document.createElement('div')
    slot.style.cssText = 'position:absolute;inset:0;opacity:0;pointer-events:none'
    slot.inert = true
    layer.append(slot)
    let started = false
    function dispose() {
      signal.removeEventListener('abort', cancel)
      unmount()
      storage.close()
      slot.remove()
    }
    function cancel() {
      dispose()
      reject(signal.reason)
    }
    const unmount = mountPreview(
      slot,
      files,
      (event) => {
        if (event.type === 'ready') {
          track('preview_ready', { ...meta, duration_ms: Date.now() - begin })
          started = true
          signal.removeEventListener('abort', cancel)
          resolve({
            dispose,
            flush: unmount.flush,
            show() {
              storage.activate()
              slot.style.opacity = '1'
              slot.style.pointerEvents = 'auto'
              slot.inert = false
            },
          })
        } else {
          const stage = started ? 'interaction' : 'startup'
          const kind = event.type === 'timeout'
            ? event.message.startsWith('React') ? 'ReactLoadError' : 'TimeoutError'
            : event.message.startsWith('预览没有检测到') ? 'EmptyPreview' : event.message
          track('preview_error', { ...meta, stage, duration_ms: Date.now() - begin })
          reportError(started ? 'preview_interaction' : 'preview_startup', kind, meta)
          // 交互错误只提醒，由用户决定是否修复。不要自动执行或调用付费服务。
          if (started) return report(event.message)
          dispose()
          reject(event.type === 'error' ? new StartupError(event.message) : new Error(event.message))
        }
      },
      storage,
    )
    signal.addEventListener('abort', cancel, { once: true })
  })
}

/** 只在客户端创建。host 需要明确高度，卸载时调用 dispose。 */
export function createWorkspace(
  host: HTMLElement,
  projectId: string,
  onRuntimeError = (message: string) => {
    console.warn('预览发生交互异常', message)
  },
) {
  const layer = document.createElement('div')
  layer.style.cssText = 'position:relative;width:100%;height:100%'
  host.append(layer)
  let selected: Snapshot | null = null
  let versions: Snapshot[] = []
  let revision = 0
  let active: Candidate | undefined
  let job: AbortController | undefined
  let saving = false
  let closed = false
  let closing: Promise<void> | undefined
  let unsaved: AppSource | null = null

  async function prepare(files: AppSource, signal: AbortSignal, trace: TraceContext) {
    await active?.flush()
    return stage(layer, projectId, files, signal, onRuntimeError, trace)
  }

  async function exclusive<T>(fn: (signal: AbortSignal) => Promise<T>) {
    if (closed || job) throw new Error('工作台已关闭或有任务在执行')
    const handle = new AbortController()
    job = handle
    try {
      return await fn(handle.signal)
    } finally {
      if (job === handle) job = undefined
    }
  }
  function display(next: Candidate, version: Snapshot, signal: AbortSignal) {
    if (signal.aborted) {
      next.dispose()
      signal.throwIfAborted()
    }
    next.show()
    active?.dispose()
    active = next
    selected = version
    return structuredClone(version)
  }
  return {
    get current() {
      return structuredClone(selected)
    },
    get versions() {
      return structuredClone(versions)
    },
    get unsaved() {
      return structuredClone(unsaved)
    },
    discardUnsaved() {
      unsaved = null
    },
    get busy() {
      return !!job
    },
    get saving() {
      return saving
    },
    // 只有明确刷新历史才接受其他标签页的新 revision。
    restore: () =>
      exclusive(async (signal) => {
        const data = await readHistory(projectId)
        signal.throwIfAborted()
        // 即使最新快照无法预览，仍能回看旧版并以此为起点继续保存。
        revision = data.project?.revision ?? 0
        versions = data.versions
        const head = data.versions.find((v) => v.id === data.project?.headId)
        if (data.project && !head) throw new Error('缺少项目的当前版本')
        const next = head ? await prepare(head.files, signal, versionContext(head)) : null
        if (signal.aborted) {
          next?.dispose()
          signal.throwIfAborted()
        }
        if (head && next) return display(next, head, signal)
        active?.dispose()
        active = undefined
        selected = null
        return null
      }),
    select: (id: string) =>
      exclusive(async (signal) => {
        const version = versions.find((v) => v.id === id)
        if (!version) throw new Error('版本不存在')
        if (selected?.id === id) return structuredClone(version)
        const next = await prepare(version.files, signal, versionContext(version))
        return display(next, version, signal)
      }),
    // 只重启当前预览，回看旧版本时也不切回最新的 head。
    reload: () =>
      exclusive(async (signal) => {
        const version = selected
        if (!version) return null
        const next = await prepare(version.files, signal, versionContext(version))
        return display(next, version, signal)
      }),
    run: (request: RequestStep, options: RunOptions = {}) =>
      exclusive(async (signal) => {
        if (unsaved) throw new Error('有未保存的草稿。请先导出需要的源码，再确认丢弃草稿。')
        if (revision && !selected) throw new Error('请先选择一个可预览的历史版本。')
        const parentId = selected?.id ?? null
        let files: AppSource | null = selected?.files ?? null
        let diagnostic: string | undefined
        for (let attempt = 0; attempt < 2; attempt++) {
          const change = await request({ files: structuredClone(files), diagnostic, signal })
          signal.throwIfAborted()
          const draft = merge(files, change)
          const trace = { ...options.trace, version: revision + 1, attempt: attempt + 1 }
          options.onStage?.('checking')
          let next: Candidate
          try {
            next = await prepare(draft, signal, trace)
          } catch (error) {
            if (attempt === 0 && options.repair && change.mode === 'live' && error instanceof StartupError) {
              signal.throwIfAborted()
              files = draft
              diagnostic = error.message
              continue
            }
            throw error
          }
          if (signal.aborted) {
            next.dispose()
            signal.throwIfAborted()
          }
          let saved: Snapshot
          saving = true
          try {
            options.onStage?.('saving')
            signal.throwIfAborted()
            // 仅提取普通文本标题，避免持久化用户的原始提示词或把源码插入宿主页面。
            const heading = draft.html.match(/<h1(?:\s[^>]*)?>([^<>]{1,60})<\/h1>/i)?.[1]?.trim()
            saved = await saveSnapshot({
              projectId,
              expectedRevision: revision,
              parentId,
              files: draft,
              referenceImages: options.referenceImages,
              title: options.title === '新建应用' && heading ? heading : options.title,
              summary: change.summary.slice(0, 160),
              mode: change.mode,
            })
          } catch (error) {
            track('storage_error', { ...trace, stage: 'write' })
            unsaved = draft
            next.dispose()
            throw error
          } finally {
            saving = false
          }
          unsaved = null
          revision = saved.number
          rememberVersion(saved, options.trace?.trace_id)
          versions.push(saved)
          return display(next, saved, signal)
        }
        throw new Error('未获得可运行的版本')
      }),
    // 已经提交到 IndexedDB 的写入不可撤销。此时 UI 应显示“保存中”。
    cancel() {
      if (saving || !job) return false
      job.abort()
      job = undefined
      return true
    },
    dispose() {
      if (closing) return closing
      closed = true
      job?.abort()
      layer.inert = true
      closing = (active?.flush() ?? Promise.resolve()).finally(() => {
        active?.dispose()
        layer.remove()
      })
      return closing
    },
  }
}
