import { resolveRuntime, type AppSource } from './app-runtime.ts'
import { reactRuntime } from './react.generated.ts'

const encode = (s: string) => Buffer.from(s, 'utf8').toString('base64')
const escapeHtml = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

// 两种发布格式都按文档顺序执行 defer 脚本。运行库只放在入口，app.js 与源码快照保持一致。
function runtimeScript(files: AppSource) {
  if (resolveRuntime(files.js, files.runtime) !== 'react') return ''
  return `<script defer src="data:text/javascript;charset=utf-8;base64,${encode(reactRuntime)}"></script>\n`
}

export function sourceDocument(files: AppSource) {
  return `<!doctype html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="./styles.css">
${runtimeScript(files)}<script defer src="./app.js"></script>
</head><body>
${files.html}
</body></html>
`
}

export function pageMarker(projectId: string) {
  return '<!doctype html>\n<!-- mini-atoms:' + projectId + ' -->\n'
}

// 每个项目只有一个静态文件，便于按文件 SHA 原子更新，避免页面和脚本跨版本。
export function pagesDocument(projectId: string, files: AppSource) {
  const heading = files.html.match(/<h1\b[^>]*>([^<>]{1,100})<\/h1>/i)?.[1].trim()
  const title = escapeHtml(heading || 'Mini Atoms · ' + projectId)
  // 表单需要触发 submit 事件；form-action 限制真实提交，沙箱不授予同源权限。
  const frame = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src https:; script-src data:; style-src data: 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="data:text/css;charset=utf-8;base64,${encode(files.css)}">
${runtimeScript(files)}<script defer src="data:text/javascript;charset=utf-8;base64,${encode(files.js)}"></script>
</head><body>${files.html}</body></html>`
  return (
    pageMarker(projectId) +
    `<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${title}</title>
<style>html,body,iframe{width:100%;height:100%;margin:0;border:0;display:block}</style>
</head><body><iframe title="${title}" sandbox="allow-scripts allow-forms" srcdoc="${escapeHtml(frame)}"></iframe></body></html>
`
  )
}
