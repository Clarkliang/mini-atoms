'use client'

import { useEffect, useRef, useState } from 'react'
import { createWorkspace, exportSource, parseSource } from '@/lib/workspace'
import { listProjects, type Snapshot } from '@/lib/project-store'
import { createGitHubSync } from '@/lib/github-sync'
import { hasRemoteApi, remoteCapabilities } from '@/lib/api-client'
import { describe, downloadSource, messageOf, requestChange, titleFor, type Job } from '@/lib/runner'
import { Home, Notice } from './Controls'
import { AccessDialog, ImportDialog, ProjectList, PublishDialog, RenameDialog } from './Dialogs'
import Workbench, { type RunInfo } from './Workbench'

type Workspace = ReturnType<typeof createWorkspace>
type Dialog = 'access' | 'list' | 'import' | 'publish' | 'rename' | null
type ProjectRef = { id: string; title: string }
const projectFromHash = () => location.hash.match(/^#project\/([a-zA-Z0-9_-]{1,80})$/)?.[1]

export default function Studio(initial: { live: boolean; repo: string }) {
  const [{ live, repo }, setFeatures] = useState(initial)
  const [connection, setConnection] = useState<'loading' | 'ready' | 'failed'>(hasRemoteApi ? 'loading' : 'ready')
  const [project, setProject] = useState<ProjectRef | null>(null)
  const [input, setInput] = useState('')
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
  const file = useRef<HTMLInputElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const ws = useRef<Workspace | null>(null)
  const sync = useRef<ReturnType<typeof createGitHubSync> | null>(null)
  const ticket = useRef(0)

  // 首屏和示例不等待 Render 唤醒，连接完成时也不重建已经打开的工作区。
  useEffect(() => {
    if (connection !== 'loading') return
    const controller = new AbortController()
    remoteCapabilities(controller.signal).then((features) => {
      if (controller.signal.aborted) return
      setFeatures(features)
      setConnection('ready')
    }).catch(() => {
      if (!controller.signal.aborted) setConnection('failed')
    })
    return () => controller.abort()
  }, [connection])

  function close() {
    setDialog(null)
    setPending(null)
  }
  function go(next: ProjectRef | null, job: Job | null = null, push = true) {
    ticket.current++
    ws.current?.dispose()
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
        go(null, null, false)
        history.replaceState(null, '', location.pathname)
        setToast('当前浏览器没有这个项目。')
      } catch (e) {
        if (alive) setToast(messageOf(e))
      }
    }
    if (projectFromHash()) void navigate()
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
    let info: RunInfo = {
      mode: job.mode,
      goal: describe(job),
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
    setWorking(true)
    setRun(info)
    setError('')
    setRuntime('')
    retry.current = null
    if (job.mode === 'live') setPane('chat')
    try {
      const v = await workspace.run(
        async (context) => {
          if (context.diagnostic) update({ phase: 'working', repaired: true })
          const change = await requestChange(job, access, context)
          update({ written: change.files.map((f) => f.name) })
          return change
        },
        { title, repair: job.mode === 'live' && fix, onStage: (phase) => update({ phase }) },
      )
      if (!current()) return
      const finished = { ...info, duration: Date.now() - begin }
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
      if (!current()) return
      retry.current = workspace.unsaved ? null : job
      setRun(null)
      setError(messageOf(e))
      setPane('chat')
      if (job.mode === 'live') {
        setInput(job.goal)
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
    if (!project) go({ id: crypto.randomUUID(), title: titleFor(job) }, job)
    else void start(job, ws.current, project.title, access, fix)
  }
  function stop() {
    if (!ws.current?.cancel()) return
    ticket.current++
    if (run?.mode === 'live') setInput(run.goal)
    setRun(null)
    setWorking(false)
    setToast('已停止。已保存的版本不受影响。')
  }
  async function review(f: File) {
    try {
      if (f.size > 800000) throw new Error('源码文件超过 800 KB。')
      const change = parseSource(await f.text())
      setPending({ mode: 'import', name: f.name, change })
      setDialog('import')
    } catch {
      setToast('请选择由 Mini Atoms 导出的有效源码 JSON，大小不超过 800 KB。')
    }
  }
  function download(draft = false) {
    const v = active || versions.at(-1)
    const files = draft ? ws.current?.unsaved : v?.files
    if (files)
      downloadSource(exportSource(files), (project?.title || '应用') + (draft ? '-草稿' : '-v' + v?.number))
  }
  function leave() {
    if (ws.current?.unsaved && !window.confirm('离开后未保存的草稿将丢失，仍要返回首页吗？')) return
    go(null)
  }
  const sample = () => submit({ mode: 'sample', version: 1 })
  const compose = {
    value: input,
    update: setInput,
    settings: () => setDialog('access'),
    load: () => file.current?.click(),
    send: () => {
      if (input.trim()) submit({ mode: 'live', goal: input.trim() })
    },
    busy: working,
    running: !!run && run.phase !== 'saving',
    cancel: stop,
  }
  return (
    <>
      <input
        hidden
        ref={file}
        type="file"
        accept=".json,application/json"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (f) void review(f)
        }}
      />
      {!project ? (
        <Home
          {...compose}
          live={live}
          connection={connection}
          reconnect={() => setConnection('loading')}
          open={() => setDialog('list')}
          sample={sample}
          replay={() => submit({ mode: 'replay', version: 1 })}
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
          publish={() => setDialog('publish')}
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
            if (existing) void inspect(() => ws.current!.select(existing.id))
            else submit({ mode: active.mode, version: 2 })
          }}
          repair={() =>
            submit({
              mode: 'live',
              goal: '修复预览交互时报出的错误，保留现有功能和外观。',
              diagnostic: runtime,
            })
          }
          retry={
            retry.current
              ? () => {
                  if (retry.current) submit(retry.current)
                }
              : undefined
          }
          select={(id) => void inspect(() => ws.current!.select(id))}
          reload={() => void inspect(() => ws.current!.reload())}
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
      {dialog === 'list' && <ProjectList close={close} open={(p) => go({ id: p.id, title: p.title })} />}
      {dialog === 'import' && pending?.mode === 'import' && (
        <ImportDialog job={pending} close={close} run={() => submit(pending)} />
      )}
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
