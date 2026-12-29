import { useEffect, useRef, useState, type RefObject } from 'react'
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Download,
  Eye,
  Github,
  Layers,
  LoaderCircle,
  Maximize2,
  MessageCircle,
  Minimize2,
  Monitor,
  Pencil,
  RefreshCw,
  Smartphone,
  WandSparkles,
  X,
} from 'lucide-react'
import type { Snapshot } from '@/lib/project-store'
import type { AppFiles } from '@/lib/preview'
import { reading, readingUrl, samples, sourceUrl } from '@/lib/runner'
import { track, versionContext } from '@/lib/telemetry'
import CodeView from './CodeView'
import { Alex, Brand, Composer, type ComposerProps } from './Controls'
import { ReferenceImages } from './ReferenceImages'

export type RunInfo = {
  goal: string
  images?: string[]
  mode: Snapshot['mode']
  begin: number
  phase: 'working' | 'checking' | 'saving'
  written: string[]
  repaired: boolean
  duration?: number
}
type Props = {
  live: boolean
  canPublish: boolean
  project: { id: string; title: string }
  host: RefObject<HTMLDivElement | null>
  active: Snapshot | null
  versions: Snapshot[]
  records: Record<string, RunInfo>
  run: RunInfo | null
  error: string
  runtime: string
  compose: ComposerProps
  pane: 'chat' | 'canvas'
  setPane: (p: 'chat' | 'canvas') => void
  published: boolean
  unsaved: boolean
  home: () => void
  rename: () => void
  download: () => void
  publish: () => void
  saveDraft: () => void
  discard: () => void
  select: (id: string) => void
  notify: (msg: string) => void
  upgrade: () => void
  repair: () => void
  reload: () => void
  retry?: () => void
}
const files = { html: 'index.html', css: 'styles.css', js: 'app.js' }
const keys = Object.keys(files) as (keyof AppFiles)[]
const typeLabel = { live: '实时生成', sample: '预置示例', replay: '模型回放', import: '导入项目' }

function Progress({ info }: { info: RunInfo }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="log">
      <div className="userMsg">
        {info.images && <ReferenceImages images={info.images} />}
        {info.goal}
      </div>
      <div className="author">
        <Alex />
        Alex <small>{typeLabel[info.mode]}</small>
      </div>
      <div className="progress" role="status">
        <LoaderCircle className="spin" size={16} />
        {info.phase === 'checking'
          ? '正在验证预览'
          : info.phase === 'saving'
            ? '正在本地保存'
            : info.repaired
              ? '正在修复启动错误'
              : info.mode === 'live'
                ? '正在生成应用'
                : '正在准备源码'}
        <small>{Math.max(0, Math.floor((now - info.begin) / 1000))} 秒</small>
      </div>
      {info.written.length > 0 && <small>已写入 {info.written.length} 个文件</small>}
    </div>
  )
}

function SavedReferences({ images }: { images: Blob[] }) {
  const [urls, setUrls] = useState<string[]>([])
  useEffect(() => {
    const next = images.map((blob) => URL.createObjectURL(blob))
    setUrls(next)
    return () => next.forEach((url) => URL.revokeObjectURL(url))
  }, [images])
  return <ReferenceImages images={urls} />
}

function Version({
  version,
  history,
  record,
  current,
  choose,
  disabled,
}: {
  version: Snapshot
  history: Snapshot[]
  record?: RunInfo
  current: boolean
  choose: () => void
  disabled?: boolean
}) {
  const parent = history.find((s) => s.id === version.parentId)
  const changed = keys.filter((k) => version.files[k] !== parent?.files[k])
  const goal =
    record?.goal ??
    (version.mode === 'sample' ? samples : version.mode === 'replay' ? reading : [])[parent ? 1 : 0]
  return (
    <article className="log">
      {(goal || version.referenceImages) && (
        <div className="userMsg">
          {version.referenceImages && <SavedReferences images={version.referenceImages} />}
          {goal}
        </div>
      )}
      <div className="author">
        <Alex />
        Alex{' '}
        <small>
          {typeLabel[version.mode]}
          {version.files.runtime === 'react' && ' · React 19'}
        </small>
        <time>
          {new Date(version.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
        </time>
      </div>
      <p>{version.summary || '已更新应用。'}</p>
      <details>
        <summary>
          <ChevronRight size={14} />
          工作过程{record?.duration != null && ' · ' + (record.duration / 1000).toFixed(1) + ' 秒'}
        </summary>
        <ul>
          <li>
            <Check />
            {version.mode === 'live'
              ? '调用 write_files'
              : version.mode === 'sample'
                ? '已载入示例，未调用模型'
                : version.mode === 'replay'
                  ? '已载入 GPT-5.4 mini 历史生成结果'
                  : '已读取本地源码'}
          </li>
          {record?.repaired && (
            <li>
              <Check />
              根据启动诊断修复一次
            </li>
          )}
          <li>
            <Check />
            变更文件　{changed.map((k) => files[k]).join('、') || '内容一致'}
          </li>
          <li>
            <Check />
            通过预览启动检查，已保存到本地
          </li>
        </ul>
      </details>
      <button
        className={'version' + (current ? ' chosen' : '')}
        aria-label={'查看版本 ' + version.number}
        aria-pressed={current}
        onClick={choose}
        disabled={disabled}
      >
        <span className="versionIcon">
          <Layers size={18} />
        </span>
        <span className="versionText">
          <b>
            版本 {version.number}
            {parent && <small>基于 v{parent.number}</small>}
          </b>
          <small>
            {changed.length ? changed.length + ' 个文件' + (parent ? '变更' : '已写入') : '文件未变更'}
          </small>
        </span>
        <span className="space" />
        {current ? (
          <>
            <Check size={14} />
            当前
          </>
        ) : (
          <ArrowUpRight size={16} />
        )}
      </button>
    </article>
  )
}

export default function Workbench(p: Props) {
  const [code, setCode] = useState(false)
  const [phone, setPhone] = useState(false)
  const [full, setFull] = useState(false)
  const timeline = useRef<HTMLDivElement>(null)
  const { active, compose, run, versions } = p
  const locked = !!compose.busy
  const showComposer = p.live || compose.connecting
  useEffect(() => {
    const el = timeline.current
    if (el) el.scrollTop = el.scrollHeight
  }, [versions.length, run?.phase, p.error, p.runtime, p.pane])
  useEffect(() => {
    const exit = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFull(false)
    }
    window.addEventListener('keydown', exit)
    return () => window.removeEventListener('keydown', exit)
  }, [])
  const book = active?.mode === 'replay'
  const demo = book || active?.mode === 'sample'
  const canUpgrade = demo && !active?.parentId
  const hasNext = active && versions.some((v) => v.parentId === active.id && v.mode === active.mode)
  const upgradeLabel = hasNext ? '回到第二版' : book ? '增加目标切换' : '体验外带升级'
  function upgrade() {
    setCode(false)
    p.upgrade()
  }
  function viewCode() {
    if (!code) track('code_view_click', versionContext(active))
    setCode(true)
  }
  function toggleCode() {
    if (code) setCode(false)
    else viewCode()
    p.setPane('canvas')
  }
  function switchDevice(next: boolean) {
    if (phone === next) return
    track('device_switch', { ...versionContext(active), device: next ? 'mobile' : 'desktop' })
    setPhone(next)
  }
  return (
    <main className={'studio ' + p.pane + (full ? ' full' : '')}>
      <header className="workHeader">
        <Brand onClick={p.home} />
        <span className="divider" />
        <button className="projectName" onClick={p.rename} disabled={locked || !active} title="重命名项目">
          <b>{p.project.title}</b>
          <Pencil size={13} />
        </button>
        <span className="space" />
        {active && (
          <span className="saved">
            <CheckCircle2 size={15} />
            已保存到本地
          </span>
        )}
        <button
          className="btn export"
          disabled={!versions.length || locked}
          aria-label="导出源码"
          title="导出源码 JSON"
          onClick={p.download}
        >
          <Download size={16} />
          <span>导出</span>
        </button>
        {p.canPublish ? (
          <button
            className="black btn publish"
            disabled={!active || locked || p.unsaved}
            onClick={p.publish}
            title="发布到 GitHub"
            aria-label="发布到 GitHub"
          >
            <Github size={17} />
            <span>{p.published ? '已发布' : '发布'}</span>
          </button>
        ) : compose.connecting ? null : (
          <a
            className="btn black repoButton"
            href={sourceUrl}
            target="_blank"
            rel="noreferrer"
            aria-label="查看 GitHub 源码"
          >
            <Github size={16} />
            GitHub
            <ArrowUpRight size={14} />
          </a>
        )}
      </header>
      <div className="mobileTabs">
        <button className={p.pane === 'chat' ? 'selected' : ''} onClick={() => p.setPane('chat')}>
          <MessageCircle />
          对话
        </button>
        <button className={p.pane === 'canvas' ? 'selected' : ''} onClick={() => p.setPane('canvas')}>
          <Layers />
          应用{active ? ' · v' + active.number : ''}
        </button>
        {canUpgrade && (
          <button className="quickUpgrade" onClick={upgrade} disabled={locked}>
            <WandSparkles />
            {hasNext ? '回到 v2' : book ? '增加目标' : '添加外带'}
          </button>
        )}
      </div>
      <div className="workBody">
        <aside>
          <div className="chatTitle">
            <MessageCircle size={17} />
            <b>项目对话</b>
            <span className="space" />
            {demo && <small>{book ? 'GPT-5.4 mini · 回放' : '示例 · 未调用模型'}</small>}
          </div>
          <div className="timeline" ref={timeline}>
            {versions.map((v) => (
              <Version
                key={v.id}
                version={v}
                history={versions}
                current={v.id === active?.id}
                record={p.records[v.id]}
                choose={() => p.select(v.id)}
                disabled={locked}
              />
            ))}
            {run && <Progress info={run} />}
            {(p.error || p.unsaved) && (
              <div role="alert" className="issue">
                {p.error || '有一份未保存的草稿。'}
                <div>
                  {p.retry && (
                    <button onClick={p.retry} disabled={locked}>
                      重新尝试
                    </button>
                  )}
                  {p.unsaved && (
                    <>
                      <button onClick={p.saveDraft}>导出草稿</button>
                      <button onClick={p.discard}>丢弃草稿</button>
                    </>
                  )}
                </div>
              </div>
            )}
            {p.runtime && (
              <div className="issue">
                应用出现错误<p>{p.runtime}</p>
                {p.live && (
                  <button onClick={p.repair} disabled={locked}>
                    带诊断修复
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="chatBottom">
            {showComposer && canUpgrade && !locked && (
              <button className="upgrade" onClick={upgrade}>
                <WandSparkles size={15} />
                {upgradeLabel}
              </button>
            )}
            {showComposer ? (
              <Composer {...compose} />
            ) : locked ? (
              <div className="demoBusy">
                <LoaderCircle className="spin" size={16} />
                正在加载预览…
              </div>
            ) : !active || p.unsaved ? null : (
              <div className="demoNext">
                <div className="nextTitle">
                  <WandSparkles size={15} />
                  {canUpgrade ? '下一条需求' : demo ? '试试新版本' : '本地项目'}
                </div>
                <p>
                  {canUpgrade
                    ? book
                      ? reading[1]
                      : samples[1]
                    : demo
                      ? book
                        ? '记录 25 页后把目标切到 20 页，再试试 50 页。'
                        : '选两杯燕麦拿铁，切换到外带，合计会从 ¥56 变为 ¥58。'
                      : '可以在预览中试用，也可以查看并复制源码。'}
                </p>
                <div className="nextActions">
                  {canUpgrade ? (
                    <small>切换版本会重置预览</small>
                  ) : book ? (
                    <a href={readingUrl} target="_blank" rel="noreferrer">
                      查看原始提交 <ArrowUpRight size={13} />
                    </a>
                  ) : (
                    <button onClick={p.home}>换个案例</button>
                  )}
                  <span className="space" />
                  {canUpgrade ? (
                    <button className="btn black" onClick={upgrade}>
                      {upgradeLabel}
                      <ArrowUpRight size={16} />
                    </button>
                  ) : (
                    <button className="btn black" onClick={toggleCode}>
                      {code ? <Eye size={15} /> : <Code2 size={15} />}
                      {code ? '返回预览' : '查看代码'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
        <section className="canvasPanel">
          <div className="toolBar">
            <div className="tabs">
              <button aria-pressed={!code} className={!code ? 'selected' : ''} onClick={() => setCode(false)}>
                <Eye />
                预览
              </button>
              <button
                aria-pressed={code}
                className={code ? 'selected' : ''}
                onClick={viewCode}
                disabled={!active}
              >
                <Code2 />
                代码
              </button>
            </div>
            {active && (
              <label className="versionPick">
                <select
                  value={active.id}
                  aria-label="选择版本"
                  onChange={(e) => p.select(e.target.value)}
                  disabled={locked}
                >
                  {[...versions].reverse().map((v) => (
                    <option key={v.id} value={v.id}>
                      v{v.number}
                    </option>
                  ))}
                </select>
                <ChevronDown size={13} />
              </label>
            )}
            <span className="space" />
            {!code && (
              <>
                <div className="device">
                  <button
                    className={'icon ' + (!phone ? 'selected' : '')}
                    aria-pressed={!phone}
                    aria-label="桌面预览"
                    title="桌面预览"
                    onClick={() => switchDevice(false)}
                  >
                    <Monitor />
                  </button>
                  <button
                    className={'icon ' + (phone ? 'selected' : '')}
                    aria-pressed={phone}
                    aria-label="手机预览"
                    title="手机预览"
                    onClick={() => switchDevice(true)}
                  >
                    <Smartphone />
                  </button>
                </div>
                <button
                  className="icon"
                  title="刷新预览"
                  aria-label="刷新预览"
                  disabled={locked || !active}
                  onClick={p.reload}
                >
                  <RefreshCw />
                </button>
              </>
            )}
            <button
              className="icon"
              title={full ? '退出全屏' : '全屏查看'}
              aria-label={full ? '退出全屏' : '全屏查看'}
              onClick={() => setFull(!full)}
            >
              {full ? <Minimize2 /> : <Maximize2 />}
            </button>
          </div>
          <div className="surface">
            <div className={'viewport' + (phone ? ' phone' : '') + (code ? ' off' : '')} ref={p.host} />
            {code && active && (
              <CodeView
                snapshot={active}
                previous={versions.find((v) => v.id === active.parentId)}
                notify={p.notify}
              />
            )}
            {!active && (
              <div className="empty canvasEmpty">
                {locked ? <LoaderCircle className="spin" /> : <Code2 />}
                <b>{locked ? '准备预览中…' : '等待应用生成'}</b>
                {p.error && (
                  <button className="btn" onClick={() => p.setPane('chat')}>
                    在对话中查看错误
                  </button>
                )}
              </div>
            )}
            {run && active && (
              <div className="progressTag">
                <LoaderCircle className="spin" size={14} />
                正在更新
              </div>
            )}
          </div>
        </section>
      </div>
      {full && (
        <button className="closeFull" aria-label="关闭全屏" onClick={() => setFull(false)}>
          <X />
        </button>
      )}
    </main>
  )
}
