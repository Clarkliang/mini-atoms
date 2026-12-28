import { resolveRuntime, type AppSource } from './app-runtime.ts'
import { reactRuntime } from './react.generated.ts'
import { openStorage } from './project-storage.ts'
import { publishedStorage } from './sandbox-storage.ts'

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

// 模板中的 iframe 尚未运行。先装入本机访客的数据，再启动一次应用，避免首屏空值覆盖旧数据。
function pageHost(projectId: string) {
  const key = JSON.stringify('published:' + projectId).replace(/</g, '\\u003c')
  return `(async () => {
    const store = await (${openStorage.toString()})(${key});
    const template = document.querySelector('template');
    const frame = template.content.querySelector('iframe');
    const id = crypto.getRandomValues(new Uint32Array(4)).join('-');
    const target = location.protocol === 'file:' || location.origin === 'null' ? '*' : location.origin;
    const context = encodeURIComponent(JSON.stringify([store.initial, id, target]));
    const marker = '<script data-mini-atoms="storage"';
    frame.srcdoc = frame.srcdoc.replace(marker, marker + ' data-context="' + context + '"');
    window.addEventListener('message', async event => {
      if (!frame.contentWindow || event.source !== frame.contentWindow || event.origin !== 'null') return;
      const data = event.data;
      if (data?.id !== id || data.type !== 'storage' || typeof data.message !== 'string') return;
      if (!await store.save(data.message)) frame.contentWindow.postMessage({id, type: 'storage-error'}, '*');
    });
    template.replaceWith(frame);
  })();`
}

// 每个项目只有一个静态文件，便于按文件 SHA 原子更新，避免页面和脚本跨版本。
export function pagesDocument(projectId: string, files: AppSource) {
  const heading = files.html.match(/<h1\b[^>]*>([^<>]{1,100})<\/h1>/i)?.[1].trim()
  const title = escapeHtml(heading || 'Mini Atoms · ' + projectId)
  // 单独标记沙箱脚本，旧版导入器也只会提取框架和用户脚本。
  const storage = `<script data-mini-atoms="storage" defer src="data:text/javascript;charset=utf-8;base64,${encode(publishedStorage)}"></script>`
  // 表单需要触发 submit 事件；form-action 限制真实提交，沙箱不授予同源权限。
  const frame = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src https:; script-src data:; style-src data: 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="data:text/css;charset=utf-8;base64,${encode(files.css)}">
${storage}
${runtimeScript(files)}<script defer src="data:text/javascript;charset=utf-8;base64,${encode(files.js)}"></script>
</head><body>${files.html}</body></html>`
  return (
    pageMarker(projectId) +
    `<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${title}</title>
<style>html,body,iframe{width:100%;height:100%;margin:0;border:0;display:block}</style>
</head><body><template><iframe title="${title}" sandbox="allow-scripts allow-forms" srcdoc="${escapeHtml(frame)}"></iframe></template>
<script>${pageHost(projectId)}</script></body></html>
`
  )
}
