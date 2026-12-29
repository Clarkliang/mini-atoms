import { createCapture, posthogConfig } from './posthog.ts'
import { resolveRuntime } from './app-runtime.ts'
import type { Snapshot } from './project-store'

type Task = 'generate' | 'modify' | 'import' | 'repair'
type EventName =
  | '$pageview' | 'projects_view' | 'sample_click' | 'replay_click' | 'import_click'
  | 'generate_click' | 'modify_click' | 'image_upload_click' | 'repair_click' | 'retry_click'
  | 'code_view_click' | 'code_diff_click' | 'device_switch' | 'version_switch' | 'preview_reload'
  | 'export_click' | 'publish_click' | 'publish_confirm_click' | 'copy_url_click' | 'open_app_click'
  | 'publish_success' | 'publish_failed' | 'publish_partial' | 'publish_cancelled'
  | 'api_request' | 'preview_ready' | 'preview_error' | 'storage_error'
  | 'auto_repair_started' | `${Task}_${'started' | 'success' | 'failed' | 'cancelled'}`

// 跨异步步骤只传结构化字段。提示词不能进入上下文、快照或 API 请求头。
export type TraceContext = {
  task?: Task | 'publish'
  trace_id?: string
  source_trace_id?: string
  retry_of?: string
  mode?: Snapshot['mode']
  runtime?: 'vanilla' | 'react'
  base_version?: number
  version?: number
  has_image?: boolean
  image_count?: number
  attempt?: number
  import_source?: 'file' | 'published'
}

type Fields = TraceContext & {
  prompt?: string
  target_version?: number
  stage?: 'working' | 'checking' | 'saving' | 'startup' | 'interaction' | 'read' | 'write' | 'restore'
  device?: 'desktop' | 'mobile'
  endpoint?: '/api/agent' | '/api/github/sync' | '/api/capabilities'
  result?: 'ok' | 'http_error' | 'network' | 'timeout' | 'cancelled'
  status?: number
  duration_ms?: number
  repaired?: boolean
  from_task?: boolean
  changed?: boolean
}
type Source = 'script' | 'promise' | 'resource' | 'react' | 'preview_startup' | 'preview_interaction'
let capture: ReturnType<typeof createCapture> = null
let screen: 'home' | 'project' = 'home'
let initialPage: 'home' | 'project' | undefined
const errors = new Map<string, number>()
// 只在当前工作台页面关联已保存版本。快照 ID 仅用于本地查找。
const versionTraces = new Map<string, string>()

export function rememberVersion(snapshot: Snapshot, trace?: string) {
  if (trace) versionTraces.set(snapshot.id, trace)
}

export function versionContext(snapshot?: Snapshot | null): TraceContext {
  return snapshot ? {
    mode: snapshot.mode, version: snapshot.number, runtime: resolveRuntime(snapshot.files.js, snapshot.files.runtime),
    source_trace_id: versionTraces.get(snapshot.id),
  } : {}
}

function contextFields(fields: TraceContext) {
  const { task, trace_id, source_trace_id, retry_of, mode, runtime, base_version, version,
    has_image, image_count, attempt, import_source } = fields
  return { task, trace_id, source_trace_id, retry_of, mode, runtime, base_version, version,
    has_image, image_count, attempt, import_source }
}

export function telemetryEnabled() {
  return capture !== null
}

// 疑似粘贴了凭据或图片时，整条提示词不进入统计。模型仍使用原始需求。
function promptForAnalytics(text?: string) {
  if (!text || text.length > 3000) return
  if (/\b(?:gh[pousr]_|github_pat_|sk-|phx_)[\w-]{12,}|\bBearer\s+\S+|[a-f0-9]{48,}/i.test(text)) return
  if (/-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|data:image\//i.test(text)) return
  const assignment = /(?:api[_ -]?key|token|password|DEMO_ACCESS_CODE|ATOMS_SYNC_CODE|密钥|口令|访问码|密码)["']?\s*[:=：]\s*\S/i
  if (assignment.test(text)) return
  return text
}

export function traceId() {
  return capture ? crypto.randomUUID() : undefined
}

export function track(name: EventName, fields: Fields = {}) {
  if (!capture) return
  const { stage, device, endpoint, result, status, duration_ms, repaired, changed, from_task, target_version } = fields
  const prompt = fields.mode === 'live' && (name === 'generate_started' || name === 'modify_started')
    ? promptForAnalytics(fields.prompt) : undefined
  capture(name, screen, {
    ...contextFields(fields), stage, device, endpoint, result, status, duration_ms, repaired, from_task,
    target_version, prompt, prompt_length: prompt?.length,
    changed: typeof changed === 'boolean' ? changed : undefined,
  })
}

export function pageView(page: 'home' | 'project') {
  initialPage ??= page
  screen = page
  track('$pageview')
}

// 从不发送异常原文。沙箱消息可能由任意应用控制，只匹配已知类型。
export function reportError(source: Source, error?: unknown, fields: TraceContext = {}) {
  if (!capture) return
  let type = 'Error'
  try {
    const name = error instanceof Error ? error.name : typeof error === 'string' ? error : ''
    type = name.match(/^(?:Uncaught )?(TypeError|ReferenceError|SyntaxError|RangeError|SecurityError|QuotaExceededError|NetworkError|TimeoutError|ReactLoadError|EmptyPreview)\b/)?.[1] || type
  } catch {}
  const fingerprint = [screen, source, type].join('.')
  const now = Date.now()
  const key = [fingerprint, fields.trace_id ?? fields.source_trace_id, fields.attempt, fields.version].join('.')
  if (now - (errors.get(key) ?? 0) < 10000) return
  for (const [id, time] of errors) if (now - time >= 10000) errors.delete(id)
  errors.set(key, now)
  capture('$exception', screen, {
    ...contextFields(fields), source, $exception_fingerprint: fingerprint,
    $exception_list: [{ type, value: source, mechanism: { handled: source.startsWith('preview') || source === 'react', synthetic: true } }],
  })
}

export function startTelemetry() {
  if (capture || typeof window === 'undefined') return
  try {
    const config = posthogConfig(
      process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN,
      process.env.NEXT_PUBLIC_POSTHOG_HOST,
      process.env.NEXT_PUBLIC_POSTHOG_GEOIP,
    )
    if (!config) return
    capture = createCapture(config)
    if (!capture) return
    if (location.hash.startsWith('#project/')) screen = 'project'
    window.addEventListener('error', (event: Event) => {
      if (event instanceof ErrorEvent) reportError('script', event.error || event.message)
      else if (event.target instanceof Element && event.target.matches('script,img,link')) reportError('resource')
    }, true)
    window.addEventListener('unhandledrejection', event => reportError('promise', event.reason))
  } catch {
    // 不支持存储或安全上下文的浏览器仍可使用工作台。
    capture = null
  }
}

export function reportVital(metric: { name: string; value: number; navigationType?: string; navigationURL?: string }) {
  const { name, value, navigationType, navigationURL } = metric
  if (!capture || !Number.isFinite(value) || value < 0) return
  if (name !== 'LCP' && name !== 'CLS' && name !== 'INP' && name !== 'FCP' && name !== 'TTFB') return
  // Next.js 也会报告站内切换。指标可能延迟到离开页面才送达，只在本地判断目标页面。
  const soft = navigationType === 'soft-navigation'
  let page = initialPage ?? screen
  if (soft) {
    page = screen
    if (navigationURL) page = navigationURL.includes('#project/') ? 'project' : 'home'
  }
  capture('web_vital', page, {
    metric: name, value: Math.round(value * 1000) / 1000, navigation: soft ? 'soft' : 'document',
  })
}
