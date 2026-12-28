import {
  ArrowUp,
  Atom,
  BookOpen,
  CalendarDays,
  CheckCheck,
  ChevronDown,
  Coffee,
  FolderClosed,
  Github,
  ListChecks,
  LoaderCircle,
  Play,
  Plus,
  RefreshCw,
  Settings2,
  Square,
  Timer,
  Wallet,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { prompts, reading, samples, sourceUrl } from '@/lib/runner'

export function Brand({ onClick }: { onClick?: () => void }) {
  const logo = (
    <>
      <Atom size={33} strokeWidth={2.25} />
      <span>Mini Atoms</span>
    </>
  )
  return onClick ? (
    <button className="brand" onClick={onClick} aria-label="返回首页">
      {logo}
    </button>
  ) : (
    <div className="brand">{logo}</div>
  )
}

export function Alex({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
      <path
        d="M7 12C5 4 11 2 17 7c3-1 7-1 10 0 6-5 10-1 8 7 7 17-2 22-15 22C7 36-3 30 7 12Z"
        fill="#4278F7"
      />
      <path d="M9 16c4-5 19-6 23 0 3 6 1 13-10 14S5 24 9 16Z" fill="#EBF6FF" />
      <rect x="15" y="18" width="3.7" height="7" rx="1.85" fill="#12204D" />
      <rect x="24" y="18" width="3.7" height="7" rx="1.85" fill="#12204D" />
    </svg>
  )
}

export function Modal({
  title,
  close,
  children,
  wide = false,
  locked = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
  locked?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => {
      el.close()
    }
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        if (!locked) close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !locked) close()
      }}
    >
      <div className="modalInner">
        <div className="modalHead">
          <h2>{title}</h2>
          <button className="icon" disabled={locked} aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export type ComposerProps = {
  value: string
  update: (v: string) => void
  send: () => void
  settings: () => void
  load: () => void
  sample?: () => void
  busy?: boolean
  running?: boolean
  cancel?: () => void
  disabled?: boolean
  home?: boolean
}
export function Composer({
  value,
  update,
  send,
  settings,
  load,
  sample,
  busy,
  running,
  cancel,
  disabled,
  home,
}: ComposerProps) {
  return (
    <form
      className={'composer' + (home ? ' heroBox' : '')}
      onSubmit={(e) => {
        e.preventDefault()
        if (!busy && !disabled && value.trim()) send()
      }}
    >
      <textarea
        maxLength={3000}
        aria-label={home ? '描述应用' : '描述修改需求'}
        rows={3}
        value={value}
        onChange={(e) => update(e.target.value)}
        placeholder={home ? '描述你的想法，例如「帮我做一个旅行规划应用」…' : '告诉 Alex 你想修改什么…'}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
            e.preventDefault()
            e.currentTarget.form?.requestSubmit()
          }
        }}
      />
      <div className="composerBar">
        <button
          className="add icon"
          type="button"
          title="从文件或已发布的应用导入"
          aria-label="导入项目"
          disabled={busy}
          onClick={load}
        >
          <Plus size={19} />
          {home && <span>导入项目</span>}
        </button>
        <button className="engine" type="button" onClick={settings} title="设置 AI 工程师" disabled={busy}>
          <Alex />
          <strong>Alex</strong>
          <span>工程师</span>
          <ChevronDown size={14} />
        </button>
        <span className="space" />
        {sample && (
          <button type="button" className="sample" onClick={sample}>
            <Play size={14} fill="currentColor" />
            体验示例
          </button>
        )}
        {busy ? (
          <button
            key="stop"
            type="button"
            className="go"
            disabled={!running}
            aria-label={running ? '停止生成' : '处理中'}
            onClick={(event) => {
              event.preventDefault()
              cancel?.()
            }}
          >
            {running ? <Square size={14} fill="currentColor" /> : <LoaderCircle className="spin" size={19} />}
          </button>
        ) : (
          <button
            key="send"
            className="go"
            type="submit"
            disabled={disabled || !value.trim()}
            aria-label={home ? '生成应用' : '发送修改'}
            title="Enter 发送，Shift + Enter 换行"
          >
            <ArrowUp size={home ? 24 : 21} strokeWidth={2.15} />
          </button>
        )}
      </div>
    </form>
  )
}

function DemoPicker({ sample, replay, load }: { sample: () => void; replay: () => void; load: () => void }) {
  const [book, setBook] = useState(false)
  return (
    <div className="composer heroBox demoBox">
      <div className="casePicker" role="group" aria-label="选择演示项目">
        <button aria-pressed={!book} onClick={() => setBook(false)}>
          <Coffee size={16} />
          MORI 咖啡点单
        </button>
        <button aria-pressed={book} onClick={() => setBook(true)}>
          <BookOpen size={16} />
          纸间阅读
        </button>
      </div>
      <p className="caseBrief" key={String(book)} aria-live="polite">
        {book ? reading[0] : samples[0]}
      </p>
      <div className="composerBar">
        <div className="demoAuthor">
          <Alex size={28} />
          <b>Alex</b>
          <span>{book ? '真实生成回放' : '预置示例'}</span>
        </div>
        <span className="space" />
        <button className="importExample" title="从文件或已发布的应用导入" aria-label="导入项目" onClick={load}>
          <Plus size={17} />
          <span>导入项目</span>
        </button>
        <button className="btn black runDemo" onClick={book ? replay : sample}>
          {book ? '开始回放' : '体验示例'}
          <ArrowUp size={18} />
        </button>
      </div>
    </div>
  )
}
export function Home({
  open,
  live,
  connection,
  reconnect,
  replay,
  sample,
  ...props
}: ComposerProps & {
  open: () => void
  live: boolean
  connection: 'loading' | 'ready' | 'failed'
  reconnect: () => void
  sample: () => void
  replay: () => void
}) {
  const [offset, setOffset] = useState(0)
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  const icons = [Coffee, BookOpen, ListChecks, Timer, CalendarDays, Wallet]
  return (
    <main className="home" inert={!ready}>
      <header className="homeHeader">
        <Brand />
        <nav>
          <button className="projectLink" onClick={open}>
            <FolderClosed size={17} />
            我的项目
          </button>
          {live ? (
            <button className="settingsBtn icon" onClick={props.settings} title="设置" aria-label="设置">
              <Settings2 size={19} />
            </button>
          ) : (
            <a
              className="settingsBtn icon repoIcon"
              href={sourceUrl}
              target="_blank"
              rel="noreferrer"
              aria-label="查看 GitHub 源码"
              title="查看 GitHub 源码"
            >
              <Github size={18} />
            </a>
          )}
        </nav>
      </header>
      <div className="hero">
        <h1>今天想创造什么？</h1>
        <p>
          {live ? '和 AI 工程师 Alex 一起，把想法变成网页应用' : '选一个案例，看 Alex 如何把想法变成网页应用'}
        </p>
        {live ? (
          <>
            <Composer {...props} sample={sample} home />
            <div className="ideas">
              {prompts.slice(offset, offset + 3).map(([label, goal], idx) => {
                const Icon = icons[idx + offset]
                return (
                  <button
                    key={label}
                    className={'idea idea' + idx}
                    onClick={() => {
                      props.update(goal)
                      document.querySelector<HTMLTextAreaElement>('.heroBox textarea')?.focus()
                    }}
                  >
                    <Icon />
                    {label}
                  </button>
                )
              })}
              <button
                className="shuffle"
                title="换一组灵感"
                aria-label="换一组灵感"
                onClick={() => setOffset((i) => (i ? 0 : 3))}
              >
                <RefreshCw size={15} />
              </button>
            </div>
          </>
        ) : (
          <>
            <DemoPicker sample={sample} replay={replay} load={props.load} />
            <div className="demoFoot" role="status">
              {connection === 'loading' ? (
                <><LoaderCircle className="spin" size={16} />正在连接生成服务，可先体验示例</>
              ) : connection === 'failed' ? (
                <>生成服务暂时离线，示例仍可用<button onClick={reconnect}>重新连接</button></>
              ) : (
                <>
                  <CheckCheck size={16} />
                  免登录体验 · 仅回放已有版本，不调用模型
                  <a href={sourceUrl + '#让-alex-生成新的应用'} target="_blank" rel="noreferrer">
                    接入模型 ↗
                  </a>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  )
}

export function Notice({ text }: { text: string }) {
  return text ? (
    <div role="status" className="toast">
      <CheckCheck size={17} />
      {text}
    </div>
  ) : null
}
