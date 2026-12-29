import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Braces, ChevronLeft, ChevronRight, CodeXml, Copy, GitCompareArrows, Hash } from 'lucide-react'
import { compareLines } from '@/lib/line-diff'
import { track, versionContext } from '@/lib/telemetry'
import type { AppFiles } from '@/lib/preview'
import type { Snapshot } from '@/lib/project-store'
import '@/app/code-view.css'

const tabs = [
  { key: 'html', name: 'index.html', icon: CodeXml, language: 'HTML' },
  { key: 'css', name: 'styles.css', icon: Hash, language: 'CSS' },
  { key: 'js', name: 'app.js', icon: Braces, language: 'JavaScript' },
] as const
const pageSize = 500

// 逐行装饰常见标记。内容始终是 React 文本，不交给浏览器解析为 HTML。
const tokens =
  /\/\/.*|\/\*.*|<!--.*|"(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?|`(?:\\.|[^`\\])*`?|<\/?[a-zA-Z][\w-]*|#\w+|\d+(?:\.\d+)?(?:[a-z]+|%)?|[$\w-]+/g
const keywords =
  /^(?:const|let|var|if|else|for|while|function|return|class|new|async|await|throw|try|catch|switch|case|break|typeof|true|false|undefined|null)$/
function highlight(text: string, file: keyof AppFiles) {
  if (!text || text.length > 5000) return text || ' '
  const parts: ReactNode[] = []
  let start = 0
  for (const match of text.matchAll(tokens)) {
    const word = match[0],
      next = match.index + word.length
    let color = ''
    if (word.startsWith('//') || word.startsWith('/*') || word.startsWith('<!--')) color = 'comment'
    else if (/^["'`]/.test(word)) color = 'string'
    else if (/^[0-9#]/.test(word)) color = 'number'
    else if (file === 'html' && word.startsWith('<')) color = 'tag'
    else if (file === 'html' && text[next] === '=') color = 'property'
    else if (file === 'css') color = text[next] === ':' ? 'property' : 'string'
    else if (file === 'js' && keywords.test(word)) color = 'keyword'
    else if (file === 'js' && text[next] === '(') color = 'function'
    if (!color) continue
    if (match.index > start) parts.push(text.slice(start, match.index))
    parts.push(
      <span key={match.index} className={'syntax-' + color}>
        {word}
      </span>,
    )
    start = next
  }
  parts.push(text.slice(start))
  return parts
}

type Props = {
  snapshot: Snapshot
  previous?: Snapshot
  notify: (message: string) => void
}

export default function CodeView({ snapshot, previous, notify }: Props) {
  const source = snapshot.files
  const [tab, setTab] = useState<(typeof tabs)[number]>(tabs[0])
  const [compare, setCompare] = useState(false)
  const diff = compare && !!previous
  const before = diff ? previous.files[tab.key] : undefined
  const text = source[tab.key]
  const rows = useMemo(() => compareLines(before, text), [before, text])
  const firstChange = rows.findIndex((r) => r.kind !== 'same')
  const [page, setPage] = useState(0)
  const last = Math.max(0, Math.ceil(rows.length / pageSize) - 1)
  const initial = Math.floor(Math.max(firstChange, 0) / pageSize)
  const view = useRef<HTMLPreElement>(null)
  useLayoutEffect(() => setPage(initial), [initial, rows, tab])
  useLayoutEffect(() => {
    const pre = view.current
    if (!pre) return
    const change = pre.querySelector<HTMLElement>('[data-first]')
    pre.scrollTop = change
      ? Math.max(0, change.offsetTop - 3 * parseFloat(getComputedStyle(change).lineHeight))
      : 0
  }, [page, rows, tab])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      notify('已复制 ' + tab.name)
    } catch {
      notify('无法访问剪贴板，请手动选择代码复制。')
    }
  }

  return (
    <div className="codeView">
      <div className="sourceBar">
        {tabs.map((item) => (
          <button
            key={item.key}
            aria-pressed={item === tab}
            className={'sourceFile ' + item.key}
            onClick={() => setTab(item)}
          >
            <item.icon size={15} />
            {item.name}
            {previous && previous.files[item.key] !== source[item.key] && (
              <i title="文件有变更" aria-hidden />
            )}
          </button>
        ))}
        <span className="space" />
        {previous && (
          <button
            className="sourceDiff"
            aria-label="对比版本"
            aria-pressed={diff}
            title={'与 v' + previous.number + ' 对比'}
            onClick={() => {
              if (!diff) track('code_diff_click', { ...versionContext(snapshot), base_version: previous?.number })
              setCompare(!diff)
            }}
          >
            <GitCompareArrows size={16} />
            <span>对比 v{previous.number}</span>
          </button>
        )}
        <button className="sourceCopy" onClick={copy} title="复制当前文件" aria-label="复制当前文件">
          <Copy size={15} />
        </button>
      </div>
      <pre ref={view} tabIndex={0} aria-label="源代码">
        <code>
          {!rows.length && <span className="sourceBlank">空文件</span>}
          {rows.slice(page * pageSize, (page + 1) * pageSize).map((row, i) => (
            <span
              key={i}
              data-first={i + page * pageSize === firstChange || undefined}
              className={'sourceRow ' + row.kind}
            >
              {diff && <i aria-hidden>{row.oldNo}</i>}
              <i aria-hidden>{row.newNo}</i>
              {diff && <b>{row.kind === 'add' ? '+' : row.kind === 'del' ? '−' : ''}</b>}
              <span>{highlight(row.text, tab.key)}</span>
            </span>
          ))}
        </code>
      </pre>
      <div className="sourceFoot">
        {diff ? (
          <>
            <span>对比 v{previous.number}</span>
            {firstChange < 0 ? (
              <span>无变更</span>
            ) : (
              <>
                <span className="sourcePlus">+{rows.filter((r) => r.kind === 'add').length}</span>
                <span className="sourceMinus">−{rows.filter((r) => r.kind === 'del').length}</span>
              </>
            )}
          </>
        ) : (
          <span>{rows.length} 行</span>
        )}
        <span className="space" />
        {last > 0 ? (
          <>
            <button aria-label="上一页" onClick={() => setPage(page - 1)} disabled={page === 0}>
              <ChevronLeft size={14} />
            </button>
            <span>
              {page + 1} / {last + 1}
            </span>
            <button aria-label="下一页" onClick={() => setPage(page + 1)} disabled={page === last}>
              <ChevronRight size={14} />
            </button>
          </>
        ) : (
          <span>{tab.language}</span>
        )}
      </div>
    </div>
  )
}
