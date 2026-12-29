import { runtimeMetadata } from './app-runtime.ts'
import type { Snapshot } from './project-store'
import { pagesUrl } from './pages-url.ts'
import { traceId, track, versionContext, type TraceContext } from './telemetry.ts'
import { apiFetch } from './api-client.ts'

type Receipt = {
  changed: boolean
  commit: string
  tree: string
  folderUrl: string
  commitUrl: string | null
  previewUrl: string | null
  pagesError?: string
}

// 每次打开项目时创建一个实例，切换项目时重建。只在宿主页面调用。
export function createGitHubSync(projectId: string, repo = 'Clarkliang/mini-atoms-projects') {
  if (
    !/^[a-zA-Z0-9-]+\/mini-atoms-projects$/.test(repo) ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(projectId)
  )
    throw new Error('请检查仓库全名和项目 ID。')
  const key = 'mini-atoms:public:' + repo + ':' + projectId
  const previewUrl = pagesUrl(repo, projectId)
  let previous = localStorage.getItem(key)
  let active = false
  return {
    previewUrl,
    get hasPreview() {
      return !!previous && JSON.parse(previous).pages !== false
    },
    get busy() {
      return active
    },
    get lastSnapshotId(): string | null {
      return previous && JSON.parse(previous).id
    },
    async push(snapshot: Snapshot, code: string, trace_id = traceId()) {
      if (active) throw new Error('正在同步，请稍候。')
      if (!snapshot || snapshot.projectId !== projectId) throw new Error('请选择当前项目已保存的版本。')
      if (previous !== localStorage.getItem(key)) throw new Error('其他窗口已同步，请刷新项目。')
      const { html, css, js } = snapshot.files
      const baseTree = previous ? JSON.parse(previous).tree : null
      const id = snapshot.id
      const trace: TraceContext = { ...versionContext(snapshot), task: 'publish', trace_id }
      const confirmed = window.confirm(
        [
          '公开发布 v' + snapshot.number + ' 到 ' + repo + '/projects/' + projectId + ' ？',
          'index.html、styles.css、app.js 和 source.json 将对所有人可见，内容可能在历史记录中保留。',
          '已启用 GitHub Pages 时，应用会出现在公开的应用广场。访问地址为 ' + previewUrl,
          '空仓库会先创建 README.md。请确认源码不含密钥或私人资料。',
        ].join('\n'),
      )
      if (!confirmed) {
        track('publish_cancelled', trace)
        throw new DOMException('已取消公开发布。', 'AbortError')
      }
      const start = Date.now()
      active = true
      try {
        const response = await apiFetch('/api/github/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + code },
          body: JSON.stringify({
            projectId,
            baseTree,
            ...runtimeMetadata(snapshot.files),
            files: { html, css, js },
            confirmedPublicRepo: repo,
            confirmedPagesUrl: previewUrl,
          }),
        }, trace)
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || '同步失败。')
        const receipt = result as Receipt
        // 即使 Pages 暂时失败，也要记录已提交的源码版本，允许安全重试。
        let recorded = false
        try {
          if (previous === localStorage.getItem(key)) {
            const next = JSON.stringify({ id, tree: receipt.tree, pages: receipt.previewUrl === previewUrl })
            localStorage.setItem(key, next)
            previous = next
            recorded = true
          }
        } catch {
          /* 远端已成功，本地空间不足不改变远端结果。 */
        }
        const published = !receipt.pagesError && receipt.previewUrl === previewUrl
        track(published ? 'publish_success' : 'publish_partial', {
          ...trace, duration_ms: Date.now() - start, changed: receipt.changed,
        })
        if (!recorded) track('storage_error', { ...trace, stage: 'write' })
        return { ...receipt, id, recorded }
      } catch (error) {
        track('publish_failed', { ...trace, duration_ms: Date.now() - start })
        throw error
      } finally {
        active = false
      }
    },
  }
}
