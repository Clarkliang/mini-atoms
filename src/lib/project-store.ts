import { runtimeMetadata, type AppSource } from './app-runtime.ts'
import { removePreviewStorage } from './project-storage.ts'

const modes = ['sample', 'live', 'import', 'replay'] as const

export type Snapshot = {
  id: string
  projectId: string
  parentId: string | null
  number: number
  createdAt: number
  summary: string
  files: AppSource
  // 只供本地对话展示。图片和源码分别存储，历史读取时再按版本关联。
  referenceImages?: Blob[]
  mode: (typeof modes)[number]
}

export type Project = { id: string; title: string; headId: string; revision: number; updatedAt: number }
export type HistoryData = { project: Project | null; versions: Snapshot[] }

const defaultTitle = '未命名项目'

function normalizeTitle(title: string) {
  return Array.from(title.trim().replace(/\s+/g, ' ')).slice(0, 60).join('')
}

// 旧数据没有 title。只在读写时补齐，保留原数据库结构和所有历史。
function withTitle(project: Project): Project {
  return { ...project, title: project.title || defaultTitle }
}

function conflict() {
  return new DOMException('项目已在其他窗口更新，请刷新后继续。', 'ConflictError')
}

function openStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('mini-atoms-projects', 2)
    request.onupgradeneeded = (event) => {
      const db = request.result
      if (event.oldVersion < 1) {
        db.createObjectStore('projects', { keyPath: 'id' })
        db.createObjectStore('versions', { keyPath: 'id' }).createIndex('byProject', 'projectId')
      }
      db.createObjectStore('references', { keyPath: 'versionId' }).createIndex('byProject', 'projectId')
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}

// 先同步发起数据库请求，只有整个事务提交后才读取并交付结果。
async function transact<T>(
  mode: IDBTransactionMode,
  start: (tx: IDBTransaction, abort: (error: Error) => void) => () => T,
): Promise<T> {
  const db = await openStore()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(['projects', 'versions', 'references'], mode)
      let reason: Error | undefined
      tx.onabort = () => reject(reason ?? tx.error ?? new Error('项目存储已中断'))
      const finish = start(tx, (error) => {
        reason = error
        tx.abort()
      })
      tx.oncomplete = () => {
        try {
          resolve(finish())
        } catch (error) {
          reject(error)
        }
      }
    })
  } finally {
    db.close()
  }
}

export function readHistory(projectId: string): Promise<HistoryData> {
  return transact('readonly', (tx) => {
    const project = tx.objectStore('projects').get(projectId)
    const versions = tx.objectStore('versions').index('byProject').getAll(projectId)
    const references = tx.objectStore('references').index('byProject').getAll(projectId)
    return () => {
      const history: Snapshot[] = versions.result.sort((a, b) => a.number - b.number)
      const byId = new Map(history.map((version) => [version.id, version]))
      for (const { versionId, images } of references.result) {
        const version = byId.get(versionId)
        if (version) version.referenceImages = images
      }
      return { project: project.result ? withTitle(project.result) : null, versions: history }
    }
  })
}

export function listProjects(): Promise<Project[]> {
  return transact('readonly', (tx) => {
    const projects = tx.objectStore('projects').getAll()
    return () => projects.result.map(withTitle).sort((a, b) => b.updatedAt - a.updatedAt)
  })
}

export async function renameProject(projectId: string, title: string): Promise<void> {
  const next = normalizeTitle(title)
  if (!next) throw new TypeError('项目名称不能为空')
  return transact('readwrite', (tx, abort) => {
    const projects = tx.objectStore('projects')
    const current = projects.get(projectId)
    current.onsuccess = () => {
      if (!current.result) return abort(new Error('项目不存在或已被删除'))
      // 改名无需创建新版本。并发保存始终从数据库读取最新的项目名称。
      projects.put({ ...current.result, title: next, updatedAt: Date.now() })
    }
    return () => {}
  })
}

/** 传入列表显示的 revision 可避免误删另一窗口刚保存的版本。 */
export async function deleteProject(projectId: string, expectedRevision?: number): Promise<void> {
  if (typeof projectId !== 'string' || !projectId.trim()) throw new TypeError('项目 ID 无效')
  await transact('readwrite', (tx, abort) => {
    const projects = tx.objectStore('projects')
    const versions = tx.objectStore('versions')
    const current = projects.get(projectId)
    current.onsuccess = () => {
      if (!current.result) return
      if (expectedRevision !== undefined && current.result.revision !== expectedRevision)
        return abort(conflict())
      // 只读主键，不把所有版本的源码加载到内存。
      const keys = versions.index('byProject').getAllKeys(IDBKeyRange.only(projectId))
      keys.onsuccess = () => {
        const references = tx.objectStore('references')
        for (const key of keys.result) {
          versions.delete(key)
          references.delete(key)
        }
        projects.delete(projectId)
      }
    }
    return () => {}
  })
  await removePreviewStorage(projectId)
}

export async function saveSnapshot(input: {
  projectId: string
  title?: string
  expectedRevision: number
  parentId: string | null
  files: AppSource
  referenceImages?: Blob[]
  summary: string
  mode: Snapshot['mode']
}): Promise<Snapshot> {
  const { projectId, expectedRevision, parentId, summary, mode } = input
  const { html, css, js } = input.files
  if (
    typeof projectId !== 'string' ||
    !projectId.trim() ||
    (parentId !== null && typeof parentId !== 'string') ||
    !Number.isSafeInteger(expectedRevision) ||
    expectedRevision < 0 ||
    typeof summary !== 'string' ||
    !modes.includes(mode) ||
    ![html, css, js].every((value) => typeof value === 'string')
  ) {
    throw new TypeError('无效的项目版本')
  }
  const metadata = runtimeMetadata(input.files)
  const id = crypto.randomUUID()
  const initialTitle = normalizeTitle(input.title ?? '') || defaultTitle
  return transact('readwrite', (tx, abort) => {
    const projects = tx.objectStore('projects')
    const versions = tx.objectStore('versions')
    const current = projects.get(projectId)
    let snapshot: Snapshot
    current.onsuccess = () => {
      const project: Project | undefined = current.result
      if ((project?.revision ?? 0) !== expectedRevision) return abort(conflict())
      const write = () => {
        const number = expectedRevision + 1
        const createdAt = Date.now()
        snapshot = {
          id,
          projectId,
          parentId,
          number,
          createdAt,
          summary,
          mode,
          files: { html, css, js, ...metadata },
        }
        versions.add(snapshot)
        if (mode === 'live' && input.referenceImages?.length) {
          const images = input.referenceImages
          tx.objectStore('references').add({ versionId: id, projectId, images })
          snapshot = { ...snapshot, referenceImages: images }
        }
        const title = project ? withTitle(project).title : initialTitle
        projects.put({ id: projectId, title, headId: id, revision: number, updatedAt: createdAt })
      }
      if (!project && parentId === null) return write()
      if (!project || parentId === null) return abort(new Error('父版本与项目不匹配'))
      const parent = versions.get(parentId)
      parent.onsuccess = () => {
        if (parent.result?.projectId !== projectId) return abort(new Error('父版本不存在或属于其他项目'))
        write()
      }
    }
    return () => snapshot
  })
}
