import type { NextConfig } from 'next'

// NEXT_PUBLIC_* 会编译进静态资源。阻止误填个人 API Key 或私有令牌。
const projectToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim()
if (projectToken && !/^phc_[\w-]{12,128}$/.test(projectToken))
  throw new Error('PostHog 只能配置 phc_ 开头的公开 Project token。')

const config: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ]
  },
}
// 导出物不包含服务端路由。只允许构建者指定公开的 API 来源，不能由访客改写。
const pages = process.env.ATOMS_STATIC === '1' && process.env.ATOMS_PAGES === '1'
const origin = pages ? process.env.ATOMS_API_ORIGIN?.trim() || '' : ''
const localTest = process.env.ATOMS_SPLIT_TEST === '1' && origin === 'http://127.0.0.1:14321'
if (origin && !localTest && !/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(origin)) {
  throw new Error('ATOMS_API_ORIGIN 必须是 Render HTTPS 来源，不含路径或末尾斜杠。')
}
config.env = { NEXT_PUBLIC_ATOMS_API_ORIGIN: origin }
if (process.env.ATOMS_STATIC === '1') {
  config.output = 'export'
  config.pageExtensions = ['tsx', 'jsx']
  if (pages) config.basePath = '/mini-atoms'
  delete config.headers
}
export default config
