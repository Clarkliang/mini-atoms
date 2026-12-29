import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronRight, FileCode2, Globe, LoaderCircle, Upload } from 'lucide-react'
import { galleryDescription, type GalleryEntry } from '@/lib/pages-gallery'
import { galleryUrl } from '@/lib/pages-url'
import {
  fetchGallery,
  fetchPublished,
  maxJsonBytes,
  maxPageBytes,
  unpackPublished,
} from '@/lib/published-source'
import { parseSource } from '@/lib/workspace'
import { messageOf, type Job } from '@/lib/runner'
import { track } from '@/lib/telemetry'
import { Modal } from './Controls'

type ImportJob = Extract<Job, { mode: 'import' }>
type Candidate = { job: ImportJob; url?: string }

function review(source: string, name: string, url?: string): Candidate {
  try {
    return { job: { mode: 'import', name, change: parseSource(source) }, url }
  } catch {
    throw new Error('无法识别项目源码。请确认文件由 Mini Atoms 导出，并且每份源码不超过 40,000 字符。')
  }
}

async function readFile(file: File) {
  if (/\.html?$/i.test(file.name)) {
    if (file.size > maxPageBytes) throw new Error('独立网页不能超过 1.2 MB。')
    const { title, source } = unpackPublished(await file.text())
    return review(source, title)
  }
  if (!/\.json$/i.test(file.name)) throw new Error('请选择 JSON 文件或 Mini Atoms 发布的独立 HTML 网页。')
  if (file.size > maxJsonBytes) throw new Error('源码文件不能超过 800 KB。')
  return review(await file.text(), file.name)
}

export default function ImportProject({
  repo,
  close,
  run,
}: {
  repo: string
  close: () => void
  run: (job: ImportJob, source: 'file' | 'published') => void
}) {
  const [published, setPublished] = useState(false)
  const [candidate, setCandidate] = useState<Candidate>()
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [input, setInput] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  async function prepare(load: (signal: AbortSignal) => Promise<Candidate>) {
    const controller = new AbortController()
    request.current?.abort()
    request.current = controller
    setError('')
    setWorking(true)
    try {
      const result = await load(controller.signal)
      if (!controller.signal.aborted) setCandidate(result)
    } catch (e) {
      if (!controller.signal.aborted) {
        track('import_failed', { stage: 'read', mode: 'import', task: 'import', import_source: published ? 'published' : 'file' })
        setError(e instanceof DOMException && e.name === 'TimeoutError' ? '读取超时，请重试。' : messageOf(e))
      }
    } finally {
      if (!controller.signal.aborted) setWorking(false)
    }
  }

  function selectFiles(files: FileList | null) {
    if (!files?.length) return
    if (files.length !== 1) return setError('一次只能导入一个项目。')
    const selected = files[0]
    void prepare(() => readFile(selected))
  }
  function selectApp(id: string) {
    void prepare(async (signal) => {
      const { title, source, url } = await fetchPublished(repo, id, signal)
      return review(source, title, url)
    })
  }
  function switchTab(next: boolean) {
    request.current?.abort()
    setWorking(false)
    setError('')
    setDragging(false)
    setPublished(next)
  }

  if (candidate) {
    const { job, url } = candidate
    return (
      <Modal key="review" title="确认导入" close={close} wide>
        <div className="sourceName">
          <b>{job.name}</b>
          <span className="pill">{job.change.runtime === 'react' ? 'React 19' : '原生 JavaScript'}</span>
        </div>
        {url && (
          <a className="sourceOrigin" href={url} target="_blank" rel="noreferrer">
            {url} ↗
          </a>
        )}
        <p className="helper">
          确认后将创建独立项目。应用可以向任意 HTTPS 地址发送数据，请先检查源码，只运行可信的项目。
        </p>
        <pre className="importView" tabIndex={0}>
          {job.change.files.map((f) => '— ' + f.name + ' —\n' + f.content).join('\n\n')}
        </pre>
        <div className="actions importActions">
          <button className="btn" onClick={() => setCandidate(undefined)}>
            返回
          </button>
          <span className="space" />
          <button className="btn" onClick={close}>
            取消
          </button>
          <button className="btn black" onClick={() => run(job, url ? 'published' : 'file')}>
            信任并运行
          </button>
        </div>
      </Modal>
    )
  }

  return (
    <Modal key="picker" title="导入项目" close={close} wide>
      <div className="importTabs" role="group" aria-label="导入来源">
        <button aria-pressed={!published} onClick={() => switchTab(false)}>
          <FileCode2 size={16} />
          导出的文件
        </button>
        <button aria-pressed={published} onClick={() => switchTab(true)}>
          <Globe size={16} />
          已发布的应用
        </button>
      </div>
      {published ? (
        <PublishedPicker
          repo={repo}
          busy={working}
          value={input}
          onChange={(text) => {
            setInput(text)
            setError('')
          }}
          select={selectApp}
        />
      ) : (
        <>
          <input
            hidden
            type="file"
            ref={file}
            accept=".json,.html,.htm,application/json,text/html"
            onChange={(e) => {
              selectFiles(e.currentTarget.files)
              e.currentTarget.value = ''
            }}
          />
          <div
            className={'fileDrop' + (dragging ? ' active' : '')}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={(e) => {
              if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setDragging(false)
            }}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              selectFiles(e.dataTransfer.files)
            }}
          >
            <span className="fileIcon">
              <Upload size={21} />
            </span>
            <b>拖放项目文件到这里</b>
            <p>支持导出的 JSON 和 Mini Atoms 发布的独立 HTML 网页</p>
            <button className="btn black" disabled={working} onClick={() => file.current?.click()}>
              选择文件
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <p className="helper importNote" role="status">
        {working ? '正在读取源码…' : '导入会创建新项目，保留原项目及其历史版本。'}
      </p>
    </Modal>
  )
}

function PublishedPicker({
  repo,
  value,
  onChange,
  busy,
  select,
}: {
  repo: string
  value: string
  onChange: (text: string) => void
  busy: boolean
  select: (id: string) => void
}) {
  const [apps, setApps] = useState<GalleryEntry[]>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const request = new AbortController()
    setFailed(false)
    setApps(undefined)
    fetchGallery(repo, request.signal).then(
      (items) => {
        if (!request.signal.aborted) setApps(items)
      },
      () => {
        if (!request.signal.aborted) setFailed(true)
      },
    )
    return () => request.abort()
  }, [repo, attempt])

  const query = value.trim().toLowerCase()
  const matches = apps?.filter(
    (app) =>
      app.title.toLowerCase().includes(query) ||
      app.id.toLowerCase().includes(query) ||
      query.includes('/' + app.id.toLowerCase() + '/'),
  )
  return (
    <>
      <form
        className="publishedInput field"
        onSubmit={(event) => {
          event.preventDefault()
          if (value.trim() && !busy) select(value)
        }}
      >
        <input
          aria-label="应用链接或项目 ID"
          placeholder="应用链接或项目 ID"
          value={value}
          disabled={busy}
          maxLength={1024}
          onChange={(event) => onChange(event.target.value)}
        />
        <button className="btn black" disabled={!value.trim() || busy}>
          读取源码
        </button>
      </form>
      <div className="importListHead">
        <b>从广场选择</b>
        <a href={galleryUrl(repo)} target="_blank" rel="noreferrer">
          打开应用广场 <ArrowUpRight size={14} />
        </a>
      </div>
      <div className="importList">
        {failed ? (
          <div className="galleryEmpty">
            列表加载失败，仍可粘贴应用链接。
            <button className="btn" onClick={() => setAttempt((n) => n + 1)}>
              重试
            </button>
          </div>
        ) : !matches ? (
          <div className="galleryEmpty" role="status">
            <LoaderCircle className="spin" size={18} />
            正在加载应用…
          </div>
        ) : !matches.length ? (
          <div className="galleryEmpty">
            {query ? '未找到匹配项，可直接读取应用链接。' : '广场还没有已发布的应用。'}
          </div>
        ) : (
          matches.map((app) => (
            <button
              className="appChoice"
              key={app.id}
              disabled={busy}
              onClick={() => select(app.id)}
              aria-label={'导入 ' + app.title}
            >
              <span className="fileIcon">
                <Globe size={18} />
              </span>
              <span>
                <b>{app.title}</b>
                <small>{galleryDescription(app)}</small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))
        )}
      </div>
    </>
  )
}
