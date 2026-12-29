import { createCapture, posthogConfig } from './posthog.ts'

type Task = 'generate' | 'modify' | 'import' | 'repair'
type EventName =
  | '$pageview' | 'projects_view' | 'sample_click' | 'replay_click' | 'import_click'
  | 'generate_click' | 'modify_click' | 'image_upload_click' | 'repair_click' | 'retry_click'
  | 'code_view_click' | 'code_diff_click' | 'device_switch' | 'version_switch' | 'preview_reload'
  | 'export_click' | 'publish_click' | 'publish_confirm_click' | 'copy_url_click' | 'open_app_click'
  | 'publish_success' | 'publish_failed' | 'publish_partial' | 'publish_cancelled'
  | 'api_request' | 'preview_ready' | 'preview_error' | 'storage_error'
  | 'auto_repair_started' | `${Task}_${'started' | 'success' | 'failed' | 'cancelled'}`

// 没有任意字符串参数。对话、标题、项目 ID、堆栈、文件和请求体不进入事件。
type Fields = {
  mode?: 'sample' | 'replay' | 'live' | 'import'
  runtime?: 'vanilla' | 'react'
  stage?: 'working' | 'checking' | 'saving' | 'startup' | 'interaction' | 'read' | 'write' | 'restore'
  device?: 'desktop' | 'mobile'
  endpoint?: '/api/agent' | '/api/github/sync' | '/api/capabilities'
  result?: 'ok' | 'http_error' | 'network' | 'timeout' | 'cancelled'
  status?: number
  duration_ms?: number
  has_image?: boolean
  repaired?: boolean
  from_task?: boolean
  changed?: boolean
  trace_id?: string
}
type Source = 'script' | 'promise' | 'resource' | 'react' | 'preview_startup' | 'preview_interaction'
let capture: ReturnType<typeof createCapture> = null
let screen: 'home' | 'project' = 'home'
let initialPage: 'home' | 'project' | undefined
const errors = new Map<string, number>()

export function traceId() {
  return capture ? crypto.randomUUID() : undefined
}

export function track(name: EventName, fields: Fields = {}) {
  if (!capture) return
  const { mode, runtime, stage, device, endpoint, result, status, duration_ms,
    has_image, repaired, changed, trace_id, from_task } = fields
  capture(name, screen, {
    mode, runtime, stage, device, endpoint, result, status, duration_ms,
    has_image, repaired, trace_id, from_task,
    changed: typeof changed === 'boolean' ? changed : undefined,
  })
}

export function pageView(page: 'home' | 'project') {
  initialPage ??= page
  screen = page
  track('$pageview')
}

// 从不发送异常原文。沙箱消息可能由任意应用控制，只匹配已知类型。
export function reportError(source: Source, error?: unknown, fields: Pick<Fields, 'trace_id' | 'runtime'> = {}) {
  if (!capture) return
  let type = 'Error'
  try {
    const name = error instanceof Error ? error.name : typeof error === 'string' ? error : ''
    type = name.match(/^(?:Uncaught )?(TypeError|ReferenceError|SyntaxError|RangeError|SecurityError|QuotaExceededError|NetworkError|TimeoutError|ReactLoadError|EmptyPreview)\b/)?.[1] || type
  } catch {}
  const fingerprint = [screen, source, type].join('.')
  const now = Date.now()
  if (now - (errors.get(fingerprint) ?? 0) < 10000) return
  errors.set(fingerprint, now)
  capture('$exception', screen, {
    source, trace_id: fields.trace_id, runtime: fields.runtime, $exception_fingerprint: fingerprint,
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
