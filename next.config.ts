import type { NextConfig } from 'next'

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
// 静态演示仅包含 .tsx 页面，两个 route.ts 服务端接口不进入部署产物。
if (process.env.ATOMS_STATIC === '1') {
  config.output = 'export'
  config.pageExtensions = ['tsx', 'jsx']
  delete config.headers
}
export default config
