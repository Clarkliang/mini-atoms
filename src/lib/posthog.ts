// 工作台和 Pages 外层共用 PostHog Capture API。不加载第三方脚本，不扫描 DOM。
export function posthogConfig(token?: string, host?: string, geoip?: string) {
  token = token?.trim()
  host = host?.trim().replace(/\/$/, '')
  if (!token || !/^phc_[\w-]{12,128}$/.test(token)) return null
  if (host !== 'https://us.i.posthog.com' && host !== 'https://eu.i.posthog.com') return null
  return { token, host, geoip: geoip === '1' }
}

export type Surface = 'home' | 'project' | 'gallery' | 'published_app'
type Config = NonNullable<ReturnType<typeof posthogConfig>>

// 此函数也随独立网页发布，不能引用外部变量。仅接收调用方生成的固定字段。
export function createCapture({ token, host, geoip }: Config) {
  // 独立发布页也会内联此函数。先检查来源，未获准的页面不创建访客标识。
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)
  if (location.protocol !== 'https:' && !(local && location.protocol === 'http:')) return null
  if (!local && location.origin !== 'https://clarkliang.github.io') return null
  if (navigator.doNotTrack === '1' || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl)
    return null
  const uuid = () => crypto.randomUUID()
  const key = 'mini-atoms:analytics:' + token.slice(-10)
  let visitor: string = uuid()
  try {
    // 随机浏览器标识每 30 天轮换。禁用存储时回退到当前文档的内存标识。
    const raw = localStorage.getItem(key) || ''
    const [id, expires] = raw.split(':')
    if (/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id) && Number(expires) > Date.now()) visitor = id
    else localStorage.setItem(key, visitor + ':' + (Date.now() + 30 * 86400000))
  } catch {}
  let timer: number | undefined
  let queue: object[] = []
  function flush() {
    clearTimeout(timer)
    timer = undefined
    if (!queue.length) return
    const batch = queue
    queue = []
    try {
      // 断网、被拦截或超额时丢弃，不重试，不经过业务接口或递归上报。
      void fetch(host + '/batch/', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: token, batch }), credentials: 'omit',
        referrerPolicy: 'no-referrer', redirect: 'error', keepalive: true,
      }).catch(() => {})
    } catch {}
  }
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flush()
  })
  return (event: string, page: Surface, fields: Record<string, unknown> = {}) => {
    const path = '/' + page
    queue.push({
      event, timestamp: new Date().toISOString(),
      properties: {
        ...fields, page, environment: local ? 'local' : 'production',
        distinct_id: visitor, $process_person_profile: false,
        ...(geoip ? {} : { $geoip_disable: true, $ip: null }),
        $pathname: path, $current_url: location.origin + path,
      },
    })
    // 卡片是跨文档导航；在浏览器处理链接前发起 keepalive 请求。
    if (queue.length >= 15 || document.hidden || event === 'gallery_card_click') flush()
    else timer ??= window.setTimeout(flush, 1000)
  }
}
