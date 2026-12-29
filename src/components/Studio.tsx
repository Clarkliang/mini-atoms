'use client'

import { useEffect, useRef, useState } from 'react'
import { useReportWebVitals } from 'next/web-vitals'
import { pageView, reportVital, traceId, track } from '@/lib/telemetry'
import { createWorkspace, exportSource } from '@/lib/workspace'
import { listProjects, type Snapshot } from '@/lib/project-store'
import { createGitHubSync } from '@/lib/github-sync'
import { hasRemoteApi, remoteCapabilities } from '@/lib/api-client'
import { referenceBlob } from '@/lib/reference-images'
import { describe, downloadSource, messageOf, requestChange, titleFor, type Job } from '@/lib/runner'
import { Brand, Home, Notice, type Connection } from './Controls'
import { AccessDialog, ProjectList, PublishDialog, RenameDialog } from './Dialogs'
import ImportProject from './ImportProject'
import Workbench, { type RunInfo } from './Workbench'

type Workspace = ReturnType<typeof createWorkspace>
type Dialog = 'access' | 'list' | 'import' | 'publish' | 'rename' | null
type ProjectRef = { id: string; title: string }
const projectFromHash = () => location.hash.match(/^#project\/([a-zA-Z0-9_-]{1,80})$/)?.[1]

export default function Studio(initial: { live: boolean; repo: string }) {
  const [{ live, repo }, setFeatures] = useState(initial)
  const [connection, setConnection] = useState<Connection>(hasRemoteApi ? 'checking' : 'ready')
  const checking = connection === 'checking' || connection === 'slow'
  // undefined 表示首次路由尚未确认，null 才是首页。
  const [project, setProject] = useState<ProjectRef | null>()
  const [input, setInput] = useState('')
  const [images, setImages] = useState<string[]>([])
  const [dialog, setDialog] = useState<Dialog>(null)
  const [pending, setPending] = useState<Job | null>(null)
  const [code, setCode] = useState('')
  const [repair, setRepair] = useState(true)
  const [active, setActive] = useState<Snapshot | null>(null)
  const [versions, setVersions] = useState<Snapshot[]>([])
  const [records, setRecords] = useState<Record<string, RunInfo>>({})
  const [run, setRun] = useState<RunInfo | null>(null)
  const [error, setError] = useState('')
  const [runtime, setRuntime] = useState('')
  const [working, setWorking] = useState(false)
  const [toast, setToast] = useState('')
  const [published, setPublished] = useState('')
  const [mobilePane, setPane] = useState<'chat' | 'canvas'>('chat')
  const launch = useRef<Job | null>(null)
  const retry = useRef<Job | null>(null)
  const host = useRef<HTMLDivElement>(null)
  const ws = useRef<Workspace | null>(null)
  const sync = useRef<ReturnType<typeof createGitHubSync> | null>(null)
  const ticket = useRef(0)
  useReportWebVitals(reportVital)
  const lastPage = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    if (project === undefined) return
    const key = project?.id ?? null
    if (lastPage.current === key) return
    lastPage.current = key
    pageView(project ? 'project' : 'home')
  }, [project])

  // 直接发起请求，只延迟提示。checking → slow 不会重启请求。
  useEffect(() => {
    if (!checking) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => setConnection('slow'), 1500)
    remoteCapabilities(controller.signal)
      .then((features) => {
        if (controller.signal.aborted) return
        setFeatures(features)
        setConnection('ready')
      })
      .catch(() => {
        if (!controller.signal.aborted) setConnection('failed')
      })
      .finally(() => window.clearTimeout(timer))
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [checking])

  useEffect(() => {
    if (project !== undefined) delete document.documentElement.dataset.projectBoot
  }, [project])

  function close() {
    setDialog(null)
    setPending(null)
  }
  async function go(next: ProjectRef | null, job: Job | null = null, push = true) {
    const navigation = ++ticket.current
    if (ws.current) await ws.current.dispose()
    if (navigation !== ticket.current) return
    ws.current = null
    sync.current = null
    if (push) history.pushState(null, '', location.pathname + (next ? '#project/' + next.id : ''))
    close()
    launch.current = job
    retry.current = null
    setProject(next)
    setVersions([])
    setActive(null)
    setRecords({})
    setRun(null)
    setInput('')
    setImages([])
    setError('')
    setRuntime('')
    setToast('')
    setPublished('')
    setWorking(!!next)
    setPane(job?.mode === 'live' ? 'chat' : 'canvas')
  }
  useEffect(() => {
    let alive = true
    async function navigate() {
      const id = projectFromHash()
      if (!id) {
        go(null, null, false)
        return
      }
      try {
        const item = (await listProjects()).find((p) => p.id === id)
        if (!alive || projectFromHash() !== id) return
        if (item) {
          go({ id: item.id, title: item.title }, null, false)
          return
        }
        await go(null, null, false)
        if (!alive || projectFromHash() !== id) return
        history.replaceState(null, '', location.pathname)
        setToast('当前浏览器没有这个项目。')
      } catch (e) {
        if (!alive || projectFromHash() !== id) return
        await go(null, null, false)
        if (alive && projectFromHash() === id) {
          track('storage_error', { stage: 'read' })
          setToast(messageOf(e))
        }
      }
    }
    if (projectFromHash()) void navigate()
    else setProject(null)
    const back = () => {
      void navigate()
    }
    window.addEventListener('popstate', back)
    return () => {
      alive = false
      window.removeEventListener('popstate', back)
    }
  }, [])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 3600)
    return () => clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (project && repo) {
      try {
        sync.current = createGitHubSync(project.id, repo)
        setPublished(sync.current.lastSnapshotId || '')
      } catch {
        sync.current = null
        setToast('无法读取同步记录，请允许站点本地存储后刷新。')
      }
    }
  }, [project?.id, repo])

  // 新项目挂载完成后才消费首个任务。跳过开发模式下 StrictMode 的临时挂载。
  useEffect(() => {
    if (!project || !host.current) return
    const workspace = createWorkspace(host.current, project.id, (msg) => setRuntime(msg))
    ws.current = workspace
    let disposed = false
    queueMicrotask(async () => {
      if (disposed) return
      const first = launch.current
      launch.current = null
      if (first) {
        void start(first, workspace, project.title)
        return
      }
      await inspect(() => workspace.restore(), workspace)
    })
    return () => {
      disposed = true
      workspace.dispose()
      if (ws.current === workspace) ws.current = null
    }
  }, [project?.id])

  async function inspect(task: () => Promise<Snapshot | null>, workspace = ws.current) {
    if (!workspace || workspace.busy) return
    setWorking(true)
    setError('')
    setRuntime('')
    retry.current = null
    try {
      const v = await task()
      if (ws.current !== workspace) return
      if (v) setRuntime('')
      setActive(v)
      setVersions(workspace.versions)
      setRun(null)
      setPane('canvas')
    } catch (e) {
      if (ws.current === workspace) {
        setVersions(workspace.versions)
        setError(messageOf(e))
        setPane('chat')
      }
    } finally {
      if (ws.current === workspace) setWorking(false)
    }
  }

  async function start(
    job: Job,
    workspace = ws.current,
    title = project?.title,
    access = code,
    fix = repair,
  ) {
    if (!workspace || workspace.busy) return
    const id = ++ticket.current
    const current = () => ticket.current === id && ws.current === workspace
    const begin = Date.now()
    const task = job.mode === 'import' ? 'import' : job.mode === 'live' && job.diagnostic ? 'repair'
      : active ? 'modify' : 'generate'
    const contextProps = {
      mode: job.mode, trace_id: traceId(), has_image: job.mode === 'live' && !!job.images?.length,
    }
    track(`${task}_started`, contextProps)
    let info: RunInfo = {
      mode: job.mode,
      goal: describe(job),
      images: job.mode === 'live' ? job.images : undefined,
      begin,
      phase: 'working',
      written: [],
      repaired: false,
    }
    function update(part: Partial<RunInfo>) {
      info = { ...info, ...part }
      if (current()) setRun(info)
    }
    setInput('')
    setImages([])
    setWorking(true)
    setRun(info)
    setError('')
    setRuntime('')
    retry.current = null
    if (job.mode === 'live') setPane('chat')
    try {
      const v = await workspace.run(
        async (context) => {
          if (context.diagnostic) {
            track('auto_repair_started', contextProps)
            update({ phase: 'working', repaired: true })
          }
          const change = await requestChange(job, access, context, contextProps.trace_id)
          update({ written: change.files.map((f) => f.name) })
          return change
        },
        {
          title,
          trace_id: contextProps.trace_id,
          repair: job.mode === 'live' && fix,
          referenceImages: info.images?.map(referenceBlob),
          onStage: (phase) => update({ phase }),
        },
      )
      if (!current()) return
      const finished = { ...info, images: undefined, duration: Date.now() - begin }
      track(`${task}_success`, {
        ...contextProps, duration_ms: finished.duration, repaired: info.repaired, runtime: v.files.runtime ?? 'vanilla',
      })
      if (v.number === 1 && title === '新建应用') {
        void listProjects()
          .then((projects) => {
            const name = projects.find((item) => item.id === v.projectId)?.title
            if (name && current()) setProject({ id: v.projectId, title: name })
          })
          .catch(() => {})
      }
      setRecords((prev) => ({ ...prev, [v.id]: finished }))
      setRuntime('')
      setActive(v)
      setVersions(workspace.versions)
      setRun(null)
      setPane('canvas')
    } catch (e) {
      const cancelled = e instanceof DOMException && e.name === 'AbortError'
      track(`${task}_${cancelled ? 'cancelled' : 'failed'}`, {
        ...contextProps, stage: info.phase, repaired: info.repaired, duration_ms: Date.now() - begin,
      })
      if (!current()) return
      retry.current = workspace.unsaved ? null : job
      setRun(null)
      setError(messageOf(e))
      setPane('chat')
      if (job.mode === 'live') {
        setInput(job.goal)
        setImages(job.images ?? [])
        if (messageOf(e).includes('访问码')) setCode('')
      }
    } finally {
      if (current()) setWorking(false)
    }
  }

  function submit(job: Job, access = code, fix = repair) {
    if (working) return
    if (ws.current?.unsaved) {
      close()
      setPane('chat')
      setToast('请先处理未保存的草稿。')
      return
    }
    if (job.mode === 'live' && (!live || !access)) {
      setPending(job)
      setDialog('access')
      return
    }
    close()
    // 导入始终创建副本，不继承原项目的版本链或公开发布目标。
    if (!project || job.mode === 'import') go({ id: crypto.randomUUID(), title: titleFor(job) }, job)
    else void start(job, ws.current, project.title, access, fix)
  }
  function stop() {
    if (!ws.current?.cancel()) return
    ticket.current++
    if (run?.mode === 'live') {
      setInput(run.goal)
      setImages(run.images ?? [])
    }
    setRun(null)
    setWorking(false)
    setToast('已停止。已保存的版本不受影响。')
  }
  function download(draft = false) {
    const v = active || versions.at(-1)
    const files = draft ? ws.current?.unsaved : v?.files
    if (files) {
      track('export_click')
      downloadSource(exportSource(files), (project?.title || '应用') + (draft ? '-草稿' : '-v' + v?.number))
    }
  }
  function leave() {
    if (ws.current?.unsaved && !window.confirm('离开后未保存的草稿将丢失，仍要返回首页吗？')) return
    go(null)
  }
  const sample = () => {
    track('sample_click')
    submit({ mode: 'sample', version: 1 })
  }
  const compose = {
    value: input,
    images,
    update: (text: string) => {
      if (retry.current?.mode === 'live') retry.current = null
      setInput(text)
    },
    updateImages: (next: string[]) => {
      // 删图或换图后不能通过旧的重试按钮再次发出附件。
      if (retry.current?.mode === 'live') retry.current = null
      setImages(next)
    },
    settings: () => setDialog('access'),
    connecting: checking,
    send: () => {
      if (!input.trim() && !images.length) return
      track(active ? 'modify_click' : 'generate_click', { mode: 'live', has_image: !!images.length })
      const goal = input.trim() || (project ? '参考图片调整当前应用，保留已有功能。' : '参考图片生成可交互的网页应用。')
      submit({ mode: 'live', goal, images: images.length ? images : undefined })
    },
    busy: working,
    running: !!run && run.phase !== 'saving',
    cancel: stop,
  }
  return (
    <>
      {project === undefined && (
        <div className="projectBoot workHeader" role="status">
          <Brand />
          <span className="divider" />
          正在打开项目…
        </div>
      )}
      {!project ? (
        <Home
          {...compose}
          live={live}
          connection={connection}
          reconnect={() => setConnection('checking')}
          open={() => {
            track('projects_view')
            setDialog('list')
          }}
          sample={sample}
          replay={() => {
            track('replay_click')
            submit({ mode: 'replay', version: 1 })
          }}
        />
      ) : (
        <Workbench
          key={project.id}
          live={live}
          canPublish={!!repo}
          project={project}
          host={host}
          active={active}
          versions={versions}
          records={records}
          run={run}
          error={error}
          runtime={runtime}
          compose={compose}
          pane={mobilePane}
          setPane={setPane}
          home={leave}
          rename={() => setDialog('rename')}
          published={!!active && published === active.id}
          publish={() => {
            track('publish_click')
            setDialog('publish')
          }}
          download={() => download()}
          saveDraft={() => download(true)}
          discard={() => {
            if (!window.confirm('确认丢弃未保存的草稿？')) return
            ws.current?.discardUnsaved()
            setError('')
            setToast('草稿已丢弃')
          }}
          unsaved={!!ws.current?.unsaved}
          notify={setToast}
          upgrade={() => {
            if (active?.mode !== 'sample' && active?.mode !== 'replay') return
            const existing = versions.find((v) => v.parentId === active.id && v.mode === active.mode)
            if (existing) {
              track('version_switch')
              void inspect(() => ws.current!.select(existing.id))
            } else {
              track('modify_click', { mode: active.mode })
              submit({ mode: active.mode, version: 2 })
            }
          }}
          repair={() => {
            track('repair_click')
            submit({
              mode: 'live',
              goal: '修复预览交互时报出的错误，保留现有功能和外观。',
              diagnostic: runtime,
            })
          }}
          retry={
            retry.current
              ? () => {
                  track('retry_click')
                  if (retry.current) submit(retry.current)
                }
              : undefined
          }
          select={(id) => {
            if (id !== active?.id) track('version_switch')
            void inspect(() => ws.current!.select(id))
          }}
          reload={() => {
            track('preview_reload')
            void inspect(() => ws.current!.reload())
          }}
        />
      )}
      {dialog === 'access' && (
        <AccessDialog
          live={live}
          code={code}
          repair={repair}
          close={close}
          sample={!project ? sample : undefined}
          pending={pending?.mode === 'live'}
          save={(value, fix) => {
            setCode(value)
            setRepair(fix)
            close()
            if (pending?.mode === 'live') submit(pending, value, fix)
            else setToast('设置已保存在当前页面')
          }}
        />
      )}
      {dialog === 'list' && (
        <ProjectList
          close={close}
          open={(p) => go({ id: p.id, title: p.title })}
          onImport={() => {
            track('import_click')
            setDialog('import')
          }}
        />
      )}
      {dialog === 'import' && <ImportProject repo={repo} close={() => setDialog('list')} run={submit} />}
      {dialog === 'rename' && project && (
        <RenameDialog
          title={project.title}
          id={project.id}
          close={close}
          done={(title) => {
            setProject({ ...project, title })
            close()
          }}
        />
      )}
      {dialog === 'publish' && active && (
        <PublishDialog
          repo={repo}
          sync={sync.current}
          snapshot={active}
          close={close}
          done={() => setPublished(active.id)}
        />
      )}
      <Notice text={toast} />
    </>
  )
}
