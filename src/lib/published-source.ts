import { serializeSource } from './app-runtime.ts'
import { readGallery } from './pages-gallery.ts'
import { galleryUrl, pagesUrl } from './pages-url.ts'

const idPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/
export const maxPageBytes = 1_200_000
export const maxJsonBytes = 800_000

// 发布地址由工作台配置决定。输入链接只用来提取项目 ID，不直接作为请求地址。
export function publishedId(repo: string, input: string) {
  const text = input.trim()
  if (idPattern.test(text)) return text
  const url = URL.parse(text)
  const path = url?.pathname.match(
    /^\/mini-atoms-projects\/([a-zA-Z0-9][a-zA-Z0-9_-]{0,79})(?:\/index\.html|\/)?$/,
  )
  if (!url || url.username || url.password || url.origin !== new URL(galleryUrl(repo)).origin || !path) {
    throw new Error('请填写本应用广场的应用链接或项目 ID。')
  }
  return path[1]
}

function unescapePage(value: string) {
  return value
    .replaceAll('&quot;', '"')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&')
}

function decodeData(encoded: string) {
  const binary = atob(encoded)
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
}

// 只从 Mini Atoms 静态包提取文本，不将远程网页插入 DOM。旧页面和新页面使用相同封装。
// 从实际发布的 HTML 还原，避免 main 已更新但 Pages 尚未发布时读到不同的版本。
export function unpackPublished(html: string, expectedId?: string) {
  const id = html.match(/^<!doctype html>\r?\n<!-- mini-atoms:([A-Za-z0-9_-]+) -->/)?.[1]
  const srcdoc = html.match(/<iframe\b[^>]*?\bsrcdoc="([^"]*)"/)?.[1]
  if (!id || !idPattern.test(id) || (expectedId && id !== expectedId) || !srcdoc) {
    throw new Error('无法确认应用来源，请使用 Mini Atoms 发布的独立网页。')
  }
  const frame = unescapePage(srcdoc)
  const split = frame.indexOf('</head><body>')
  const head = frame.slice(0, split)
  const css = head.match(/<link rel="stylesheet" href="data:text\/css;charset=utf-8;base64,([\w+/=]*)">/)
  // 标有 data-mini-atoms 的沙箱脚本不属于源码，也不参与 React 运行库计数。
  const scripts = [
    ...head.matchAll(/<script defer src="data:text\/javascript;charset=utf-8;base64,([\w+/=]*)"><\/script>/g),
  ]
  const end = '</body></html>'
  if (split < 0 || !frame.endsWith(end) || !css || (scripts.length !== 1 && scripts.length !== 2)) {
    throw new Error('网页缺少完整源码，请改用导出的 JSON 文件。')
  }
  const title = unescapePage(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '').trim() || id
  // React 页第一个脚本是打包的框架。只提取应用本身，预览时使用工作台提供的运行库。
  const source = serializeSource({
    html: frame.slice(split + '</head><body>'.length, -end.length),
    css: decodeData(css[1]),
    js: decodeData(scripts.at(-1)![1]),
    runtime: scripts.length === 2 ? 'react' : undefined,
  })
  return { title, source }
}

async function readPublic(url: string, signal: AbortSignal) {
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    cache: 'no-store',
  })
  if (response.status === 404) throw new Error('未找到已发布的页面，请确认地址或稍后重试。')
  if (!response.ok || !response.body) throw new Error('暂时无法读取应用广场，请稍后重试。')
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let text = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) return text + decoder.decode()
    size += value.length
    if (size > maxPageBytes) {
      await reader.cancel()
      throw new Error('页面过大，请改用导出的 JSON 文件。')
    }
    text += decoder.decode(value, { stream: true })
  }
}

export async function fetchGallery(repo: string, signal: AbortSignal) {
  return readGallery(await readPublic(galleryUrl(repo), signal))
}

export async function fetchPublished(repo: string, input: string, signal: AbortSignal) {
  const id = publishedId(repo, input)
  const url = pagesUrl(repo, id)
  return { ...unpackPublished(await readPublic(url, signal), id), url }
}
