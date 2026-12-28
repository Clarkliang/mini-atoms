import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Mini Atoms · AI 应用工作台',
  description: '和工程师 Alex 一起，从一句描述到可以运行的网页应用。',
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        {/* 同一份静态 HTML 服务首页和项目页。浏览器解析正文前先识别项目链接。 */}
        <script
          dangerouslySetInnerHTML={{
            __html: "if(location.hash.startsWith('#project/'))document.documentElement.dataset.projectBoot=''",
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  )
}
