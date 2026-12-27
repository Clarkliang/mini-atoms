/** 浏览器端预览。html 只写 body 内容，事件绑定放在 js 中。 */
export type AppFiles = { html: string; css: string; js: string }
export type PreviewEvent = { type: 'ready' } | { type: 'error' | 'timeout'; message: string }

function buildDocument(files: AppFiles, id: string) {
  const nonce = crypto.getRandomValues(new Uint32Array(4)).join('-')
  const policy = [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    "style-src 'unsafe-inline'",
    'img-src data:',
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
  const target = location.origin === 'null' ? '*' : location.origin
  // 防止生成代码中的 </script> 等片段提前结束宿主脚本。
  const payload = JSON.stringify({ files, id, target }).replace(/</g, '\\u003c')
  return `<!doctype html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width,initial-scale=1">
</head><body><script nonce="${nonce}">
(() => {
  const bootstrap = document.currentScript;
  const nonce = bootstrap.nonce;
  bootstrap.remove();
  const { files, id, target } = ${payload};
  const send = (type, message = '') => parent.postMessage({ id, type, message }, target);
  let failed = false;
  function fail(reason) {
    if (failed) return;
    failed = true;
    let message = '预览脚本运行失败';
    try { message = String(reason || message).slice(0, 600); } catch {}
    send('error', message);
  }
  window.addEventListener('error', e => fail(e.message + ' (行 ' + e.lineno + ')'));
  window.addEventListener('unhandledrejection', e => fail(e.reason));
  // 阻止常见的页面跳转。不能把此机制当作网络或进程级隔离。
  document.addEventListener('submit', e => e.preventDefault(), true);
  document.addEventListener('click', e => {
    const link = e.target.closest?.('a,area');
    if (link && !link.getAttribute('href')?.startsWith('#')) e.preventDefault();
  }, true);
  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      if (failed) return;
      if (!document.body.innerText.trim() &&
          !document.body.querySelector('canvas, svg, img, input, textarea, button')) {
        return fail('预览没有检测到文本或常用可视元素');
      }
      send('ready');
    }, 400);
  });

  const fragment = document.createElement('template');
  fragment.innerHTML = files.html;
  // 预览不得静默改写待保存的源码，嵌套 template 的内容也要检查。
  const banned = new Set(['script', 'iframe', 'object', 'embed', 'link', 'meta', 'base']);
  const links = new Set(['href', 'xlink:href', 'src', 'action', 'formaction']);
  const roots = [fragment.content];
  for (const root of roots) {
    for (const element of root.querySelectorAll('*')) {
      const tag = element.localName.toLowerCase();
      if (banned.has(tag)) return fail('HTML 中禁用 <' + tag + '> 标签，请移除后重试。');
      if (element instanceof HTMLTemplateElement) roots.push(element.content);
      for (const attr of element.attributes) {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on')) return fail('请移除 HTML 的内联事件属性，在 js 文件里绑定事件。');
        if (links.has(name) && attr.value.replace(/[\\x00-\\x20]/g, '').toLowerCase().startsWith('javascript:')) {
          return fail('HTML 中禁用 javascript: 链接，请在 js 文件里绑定事件。');
        }
      }
    }
  }
  const style = document.createElement('style');
  style.textContent = files.css;
  document.head.append(style);
  document.body.append(fragment.content);
  const script = document.createElement('script');
  script.nonce = nonce;
  script.textContent = files.js;
  document.body.append(script);
  script.remove();
})();
</script></body></html>`
}

/**
 * 在独立容器中挂载预览。ready 只表示初始渲染通过基本检查。
 * 之后首次交互报错仍会回调。替换预览或卸载组件时调用返回的清理函数。
 * 适合本地演示，无法阻止死循环，也不提供生产级网络或进程隔离。
 */
export function mountPreview(
  host: HTMLElement,
  files: AppFiles,
  onEvent: (event: PreviewEvent) => void,
): () => void {
  const id = crypto.getRandomValues(new Uint32Array(4)).join('-')
  const frame = document.createElement('iframe')
  frame.title = '应用预览'
  frame.setAttribute('sandbox', 'allow-scripts')
  frame.referrerPolicy = 'no-referrer'
  frame.style.cssText = 'display:block;width:100%;height:100%;border:0'
  frame.srcdoc = buildDocument(files, id)
  let ready = false

  function stopListening() {
    window.clearTimeout(timer)
    window.removeEventListener('message', receive)
  }
  function receive(event: MessageEvent) {
    if (!frame.contentWindow || event.source !== frame.contentWindow || event.origin !== 'null') return
    const data = event.data
    if (!data || typeof data !== 'object' || data.id !== id) return
    if (data.type === 'ready' && !ready) {
      ready = true
      window.clearTimeout(timer)
      onEvent({ type: 'ready' })
    } else if (data.type === 'error' && typeof data.message === 'string') {
      stopListening()
      onEvent({ type: 'error', message: data.message.slice(0, 600) })
    }
  }

  const timer = window.setTimeout(() => {
    stopListening()
    onEvent({ type: 'timeout', message: '3 秒内未收到预览启动信号' })
  }, 3000)
  window.addEventListener('message', receive)
  host.append(frame)
  return () => {
    stopListening()
    frame.remove()
  }
}
