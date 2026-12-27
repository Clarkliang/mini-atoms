// 每个项目只有一个静态文件，便于按文件 SHA 原子更新，避免页面和脚本跨版本。
type Files = { html: string; css: string; js: string }
const encode = (s: string) => Buffer.from(s, 'utf8').toString('base64')
const escapeHtml = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

export function pageMarker(projectId: string) {
  return '<!doctype html>\n<!-- mini-atoms:' + projectId + ' -->\n'
}

export function pagesDocument(projectId: string, files: Files) {
  const heading = files.html.match(/<h1\b[^>]*>([^<>]{1,100})<\/h1>/i)?.[1].trim()
  const title = escapeHtml(heading || 'Mini Atoms · ' + projectId)
  // 表单需要触发 submit 事件；form-action 限制真实提交，沙箱不授予同源权限。
  const frame = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src data:; style-src data: 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="data:text/css;charset=utf-8;base64,${encode(files.css)}">
<script defer src="data:text/javascript;charset=utf-8;base64,${encode(files.js)}"></script>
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
