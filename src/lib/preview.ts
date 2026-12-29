/** 浏览器端预览。html 只写 body 内容，事件绑定放在 js 中。 */
import { resolveRuntime, type AppSource } from './app-runtime.ts'
import { track } from './telemetry.ts'
import { sandboxStorage } from './sandbox-storage.ts'
import type { previewStorage } from './project-storage.ts'
export type { AppFiles } from './app-runtime.ts'
export type PreviewEvent = { type: 'ready' } | { type: 'error' | 'timeout'; message: string }

function buildDocument(files: AppSource, id: string, library: string, initial: string | null) {
  const nonce = crypto.getRandomValues(new Uint32Array(4)).join('-')
  const policy = [
    "default-src 'none'",
    'connect-src https:',
    `script-src 'nonce-${nonce}'`,
    "style-src 'unsafe-inline'",
    'img-src data:',
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
  const target = location.origin === 'null' ? '*' : location.origin
  // 防止生成代码中的 </script> 等片段提前结束宿主脚本。
  const payload = JSON.stringify({ files, id, target, library, initial }).replace(/</g, '\\u003c')
  return `<!doctype html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width,initial-scale=1">
</head><body><script nonce="${nonce}">
(() => {
  const bootstrap = document.currentScript;
  const nonce = bootstrap.nonce;
  bootstrap.remove();
  const { files, id, target, library, initial } = ${payload};
  const send = (type, message = '') => parent.postMessage({ id, type, message }, target);
  // 回执与此前的 storage 消息通过同一窗口按顺序发送。无需重新提交内存数据。
  window.addEventListener('message', event => {
    if (event.source === parent && event.data?.type === 'mini-atoms-flush') {
      send('storage-flushed', event.data.request);
    }
  });
  let failed = false;
  function fail(reason) {
    if (failed) return;
    failed = true;
    let message = '预览脚本运行失败';
    try { message = String(reason || message).slice(0, 600); } catch {}
    send('error', message);
  }
  window.addEventListener('error', e => {
    let hint = '';
    if (library && e.message.includes("Unexpected token '<'")) {
      hint = '。当前环境不编译 JSX，请使用 React.createElement。';
    } else if (library && e.message.includes('ReactDOM.render is not a function')) {
      hint = '。React 19 请使用 ReactDOM.createRoot(...).render(...)。';
    }
    fail(e.message + ' (行 ' + e.lineno + ')' + hint);
  });
  window.addEventListener('unhandledrejection', e => fail(e.reason));
  // 原生模态框在沙箱中可能被静默忽略。向工作台返回可操作的诊断。
  for (const name of ['prompt', 'confirm', 'alert']) {
    window[name] = () => {
      fail('沙箱不支持 window.' + name + '()。请改用行内输入框或页面内 <dialog>，提供保存与取消。');
      return name === 'confirm' ? false : name === 'prompt' ? null : undefined;
    };
  }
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
  // 运行库和用户脚本分开执行，保留报错时对应的用户代码行号。
  function run(source) {
    const script = document.createElement('script');
    script.nonce = nonce;
    script.textContent = source;
    document.body.append(script);
    script.remove();
  }
  ${sandboxStorage}(initial, id, target);
  if (library) run(library);
  if (!failed) run(files.js);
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
  files: AppSource,
  onEvent: (event: PreviewEvent) => void,
  storage?: Awaited<ReturnType<typeof previewStorage>>,
) {
  const id = crypto.getRandomValues(new Uint32Array(4)).join('-')
  const frame = document.createElement('iframe')
  frame.title = '应用预览'
  frame.setAttribute('sandbox', 'allow-scripts allow-forms')
  frame.referrerPolicy = 'no-referrer'
  frame.style.cssText = 'display:block;width:100%;height:100%;border:0'
  const needsReact = resolveRuntime(files.js, files.runtime) === 'react'
  let disposed = false
  let ready = false
  let reported = false
  let waiting: { request: string; finish(): void } | undefined

  // 刚刚点过的操作可能还在 iframe 消息队列中。先等回执，再等宿主写事务。
  async function flush() {
    const child = frame.contentWindow
    if (disposed || !ready || !storage || !child) return
    await new Promise<void>((resolve) => {
      const request = crypto.randomUUID()
      function finish() {
        window.clearTimeout(timeout)
        if (waiting?.request === request) waiting = undefined
        resolve()
      }
      // 应用可能已跳转或失去响应，避免无限期阻塞退出。
      const timeout = window.setTimeout(finish, 1000)
      waiting?.finish()
      waiting = { request, finish }
      child.postMessage({ type: 'mini-atoms-flush', request }, '*')
    })
    await storage.settled()
  }

  function stopListening() {
    window.clearTimeout(timer)
    window.removeEventListener('message', receive)
  }
  function receive(event: MessageEvent) {
    if (!frame.contentWindow || event.source !== frame.contentWindow || event.origin !== 'null') return
    const data = event.data
    if (!data || typeof data !== 'object' || data.id !== id) return
    if (data.type === 'storage' && typeof data.message === 'string') {
      storage?.update(data.message, () => {
        track('storage_error', { stage: 'write' })
        frame.contentWindow?.postMessage({ id, type: 'storage-error' }, '*')
      })
    } else if (data.type === 'storage-flushed' && waiting && data.message === waiting.request) {
      waiting.finish()
    } else if (data.type === 'ready' && !ready) {
      ready = true
      window.clearTimeout(timer)
      onEvent({ type: 'ready' })
    } else if (data.type === 'error' && typeof data.message === 'string') {
      // 已显示的应用仍可继续操作和保存数据，出错只上报一次。
      if (reported) return
      reported = true
      onEvent({ type: 'error', message: data.message.slice(0, 600) })
    }
  }

  // 冷启动只在宿主加载站点自带的代码块，不从 iframe 访问 CDN。
  // 运行库下载失败不计为生成代码错误，避免无意义的模型重试。
  let timer: number
  function start(library: string) {
    if (disposed) return
    window.clearTimeout(timer)
    frame.srcdoc = buildDocument(files, id, library, storage ? storage.initial : '[]')
    timer = window.setTimeout(() => {
      stopListening()
      onEvent({ type: 'timeout', message: '3 秒内未收到预览启动信号' })
    }, 3000)
    window.addEventListener('message', receive)
    host.append(frame)
  }
  if (needsReact) {
    const unavailable = () => {
      if (disposed) return
      disposed = true
      window.clearTimeout(timer)
      onEvent({ type: 'timeout', message: 'React 运行库加载失败，请刷新工作台后重试。' })
    }
    timer = window.setTimeout(unavailable, 10000)
    void import('./react.generated.ts').then(({ reactRuntime }) => start(reactRuntime), unavailable)
  } else {
    start('')
  }
  function unmount() {
    disposed = true
    waiting?.finish()
    stopListening()
    frame.remove()
  }
  return Object.assign(unmount, { flush })
}
