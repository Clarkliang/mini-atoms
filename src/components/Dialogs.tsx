import { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  Check,
  CircleAlert,
  Copy,
  FileCode2,
  FolderOpen,
  Github,
  KeyRound,
  LoaderCircle,
  Pencil,
  Play,
  Trash2,
  X,
} from 'lucide-react'
import { deleteProject, listProjects, renameProject, type Project, type Snapshot } from '@/lib/project-store'
import type { createGitHubSync } from '@/lib/github-sync'
import { messageOf, type Job } from '@/lib/runner'
import { Alex, Modal } from './Controls'

type Close = { close: () => void }
export function AccessDialog({
  close,
  live,
  code,
  repair,
  pending,
  save,
  sample,
}: Close & {
  live: boolean
  code: string
  repair: boolean
  pending: boolean
  save: (code: string, repair: boolean) => void
  sample?: () => void
}) {
  const [input, setInput] = useState(code)
  const [fix, setFix] = useState(repair)
  return (
    <Modal title={pending ? '开始实时生成' : '工作台设置'} close={close}>
      <div className="agentInfo">
        <Alex size={39} />
        <div>
          <b>Alex</b>
          <small>AI 工程师</small>
        </div>
        <span className={'pill ' + (live ? 'enabled' : '')}>{live ? '已配置模型' : '仅离线示例'}</span>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!pending || (live && input.trim())) save(input.trim(), fix)
        }}
      >
        {live ? (
          <>
            <label className="field">
              <span>生成访问码</span>
              <input
                type="password"
                placeholder="输入 DEMO_ACCESS_CODE"
                autoComplete="off"
                required={pending}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={128}
              />
            </label>
            <p className="helper">使用服务端配置的访问码，请勿填写 API Key。访问码只保留在本次页面中。</p>
            <label className="switch">
              <input type="checkbox" checked={fix} onChange={(e) => setFix(e.target.checked)} />
              启动报错后自动修复一次
            </label>
            <p className="helper">
              实时生成会把需求、当前源码和相关报错发送给 OpenAI。每次生成或修复都会使用 API 额度。
            </p>
          </>
        ) : (
          <p className="helper">
            实时生成尚未启用。在项目的 .env.local 设置 OPENAI_API_KEY、DEMO_ACCESS_CODE 和
            AGENT_MODE=live，重启服务。你也可以直接体验预置示例。
          </p>
        )}
        <div className="actions">
          {sample && (
            <button type="button" className="btn" onClick={sample}>
              <Play size={14} />
              体验示例
            </button>
          )}
          <button
            type={live ? 'submit' : 'button'}
            className="btn black"
            disabled={pending && live && !input.trim()}
            onClick={!live ? close : undefined}
          >
            {live ? (pending ? '确认并生成' : '保存设置') : '知道了'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function ProjectList({ open, close }: Close & { open: (item: Project) => void }) {
  const [items, setItems] = useState<Project[]>()
  const [edit, setEdit] = useState<{ p: Project; action: 'delete' | 'edit' } | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    listProjects()
      .then(setItems)
      .catch((e) => setError(messageOf(e)))
  }, [])
  async function save() {
    if (!edit || loading) return
    setLoading(true)
    try {
      if (edit.action === 'edit') await renameProject(edit.p.id, name)
      else await deleteProject(edit.p.id, edit.p.revision)
      setItems(await listProjects())
      setEdit(null)
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setLoading(false)
    }
  }
  return (
    <Modal title="我的项目" close={close} wide locked={loading}>
      <p className="helper">保存在当前浏览器中。清除站点数据前，请先导出需要的项目。</p>
      <div className="projectList">
        {!items && !error && <LoaderCircle className="spin" />}
        {items?.length === 0 && (
          <div className="empty">
            <FolderOpen />
            <b>还没有项目</b>
            <p>创建应用或打开示例后，项目会出现在这里。</p>
          </div>
        )}
        {items?.map((p) => (
          <div className="listRow" key={p.id}>
            {edit?.p.id === p.id ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void save()
                }}
              >
                {edit.action === 'delete' ? (
                  <span>删除「{p.title}」和全部本地版本？此操作无法恢复。</span>
                ) : (
                  <input
                    aria-label="项目名称"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={60}
                    autoFocus
                    required
                  />
                )}
                <button
                  className={'btn ' + (edit.action === 'delete' ? 'danger' : 'black')}
                  disabled={loading || !name.trim()}
                >
                  {edit.action === 'delete' ? '确认删除' : '保存'}
                </button>
                <button
                  type="button"
                  className="icon"
                  aria-label="取消"
                  disabled={loading}
                  onClick={() => setEdit(null)}
                >
                  <X />
                </button>
              </form>
            ) : (
              <>
                <button className="rowMain" onClick={() => open(p)} disabled={loading}>
                  <span className="fileIcon">
                    <FileCode2 size={22} />
                  </span>
                  <span>
                    <b>{p.title}</b>
                    <small>
                      v{p.revision} · {new Date(p.updatedAt).toLocaleString('zh-CN')}
                    </small>
                  </span>
                </button>
                <button
                  className="icon"
                  aria-label={'重命名 ' + p.title}
                  disabled={loading}
                  onClick={() => {
                    setEdit({ p, action: 'edit' })
                    setName(p.title)
                    setError('')
                  }}
                >
                  <Pencil />
                </button>
                <button
                  className="icon"
                  aria-label={'删除 ' + p.title}
                  disabled={loading}
                  onClick={() => {
                    setEdit({ p, action: 'delete' })
                    setName(p.title)
                    setError('')
                  }}
                >
                  <Trash2 />
                </button>
              </>
            )}
          </div>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
    </Modal>
  )
}

export function RenameDialog({
  title,
  id,
  close,
  done,
}: Close & { title: string; id: string; done: (title: string) => void }) {
  const [name, setName] = useState(title)
  const [error, setError] = useState('')
  return (
    <Modal title="重命名项目" close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            await renameProject(id, name)
            done(name.trim())
          } catch (e) {
            setError(messageOf(e))
          }
        }}
      >
        <label className="field">
          项目名称
          <input maxLength={60} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button className="btn black" disabled={!name.trim()}>
            保存
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function ImportDialog({
  job,
  close,
  run,
}: Close & { job: Extract<Job, { mode: 'import' }>; run: () => void }) {
  return (
    <Modal title="导入源码" close={close} wide>
      <p className="helper">
        <b>{job.name}</b> 将在隔离预览中运行。
        {job.change.runtime === 'react' && '工作台将加载内置的 React 19。'}
        请先核对文件内容，仅导入可信的代码。
      </p>
      <pre className="importView">
        {job.change.files.map((f) => '— ' + f.name + ' —\n' + f.content).join('\n\n')}
      </pre>
      <div className="actions">
        <button className="btn" onClick={close}>
          取消
        </button>
        <button className="btn black" onClick={run}>
          信任并运行
        </button>
      </div>
    </Modal>
  )
}

type GitHubSync = ReturnType<typeof createGitHubSync>
type PublishReceipt = Awaited<ReturnType<GitHubSync['push']>>

function PublishedApp({ href, receipt }: { href: string; receipt?: PublishReceipt }) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(href)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }
  return (
    <div className="publishedApp">
      <div className="publishedHead">
        <b>{receipt ? '应用地址' : '上次公开的应用'}</b>
        <a href={new URL('../', href).href} target="_blank" rel="noreferrer">
          应用广场 <ArrowUpRight size={14} />
        </a>
      </div>
      <code>{href}</code>
      <p className="helper">GitHub Pages 需要时间部署。若暂时打不开或仍显示旧版，请稍后刷新。</p>
      <div className="actions">
        {receipt && (
          <a className="btn" href={receipt.commitUrl || receipt.folderUrl} target="_blank" rel="noreferrer">
            <Github size={15} />
            查看{receipt.changed ? '提交' : '项目'}
          </a>
        )}
        <button type="button" className="btn" onClick={copyLink} aria-live="polite">
          {copyState === 'copied' ? <Check size={15} /> : <Copy size={15} />}
          {copyState === 'copied' ? '已复制' : '复制地址'}
        </button>
        <a className="btn black" href={href} target="_blank" rel="noreferrer">
          打开应用
          <ArrowUpRight size={15} />
        </a>
      </div>
      {copyState === 'failed' && <p role="alert">无法访问剪贴板，请选中上方地址手动复制。</p>}
    </div>
  )
}

export function PublishDialog({
  repo,
  sync,
  snapshot,
  close,
  done,
}: Close & {
  repo: string
  sync: GitHubSync | null
  snapshot: Snapshot
  done: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState<PublishReceipt>()
  async function publish() {
    const value = code.trim()
    if (busy || !value) return
    if (!/^[a-zA-Z0-9_-]{24,128}$/.test(value)) {
      setCode('')
      setError('请只粘贴口令值，长度为 24–128 位，可包含字母、数字、短横线和下划线。')
      return
    }
    setBusy(true)
    setError('')
    try {
      if (!sync) throw new Error('同步记录不可用，请检查本地存储后刷新。')
      const result = await sync.push(snapshot, value)
      setReceipt(result)
      if (!result.recorded) setError('GitHub 已确认，本机回执保存失败。请再次确认这一版。')
      done()
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(messageOf(e))
    } finally {
      setBusy(false)
      setCode('')
    }
  }
  return (
    <Modal title="发布到 GitHub" close={close} locked={busy}>
      {!repo ? (
        <>
          <p className="helper">
            当前服务没有启用发布。请在服务端设置 GITHUB_TOKEN、ATOMS_GITHUB_REPO 和
            ATOMS_SYNC_CODE，再重新启动。
          </p>
          <div className="actions">
            <button className="btn black" onClick={close}>
              关闭窗口
            </button>
          </div>
        </>
      ) : receipt ? (
        <>
          <div className="success">
            <Check />
            {receipt.changed ? '已发布到 GitHub' : '当前源码与远端一致'}
          </div>
          {receipt.previewUrl ? (
            <PublishedApp href={receipt.previewUrl} receipt={receipt} />
          ) : (
            <>
              <p role="alert">{receipt.pagesError || '仅同步了源码。请刷新工作台后重新发布这一版。'}</p>
              <div className="actions">
                <a className="btn" href={receipt.folderUrl} target="_blank" rel="noreferrer">
                  查看源码
                </a>
                <button className="btn black" onClick={() => setReceipt(undefined)}>
                  重新发布
                </button>
              </div>
            </>
          )}
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void publish()
          }}
        >
          <div className="dest">
            <Github size={18} />
            <b>{repo}</b>
            <span className="pill">Public</span>
          </div>
          {sync?.hasPreview && <PublishedApp href={sync.previewUrl} />}
          <p className="helper">
            v{snapshot.number} 的 index.html、styles.css、app.js 和 source.json 将公开并可能保留在历史中。
            {snapshot.files.runtime === 'react' && '发布页面会包含 React 运行库。'}GitHub Pages
            会将应用列入公开的应用广场。请先审阅代码，确认可信且不含敏感内容。
          </p>
          <label className="field">
            <span>
              <KeyRound size={15} /> 发布管理口令
            </span>
            <input
              type="password"
              placeholder="输入 ATOMS_SYNC_CODE"
              aria-describedby="publish-code-help"
              autoComplete="off"
              value={code}
              onChange={(e) => {
                setCode(e.target.value)
                setError('')
              }}
              disabled={busy}
            />
          </label>
          <p className="helper" id="publish-code-help">
            只填写服务端 <code>ATOMS_SYNC_CODE</code> 的值。线上由发布者在 Render 设置，本地保存在
            <code>.env.local</code>。请勿填写生成访问码、GitHub 令牌或 API 密钥。
          </p>
          <div className="actions">
            <button className="btn" type="button" onClick={close} disabled={busy}>
              取消
            </button>
            <button className="btn black" disabled={busy || !code.trim()}>
              {busy ? (
                <>
                  <LoaderCircle className="spin" size={15} />
                  正在发布
                </>
              ) : (
                '公开发布'
              )}
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert">
          <CircleAlert size={16} />
          {error}
        </p>
      )}
    </Modal>
  )
}
