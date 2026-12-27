// 个人演示用。仅在操作者确认目标后发布选定版本，不修改仓库权限。
import { createHash, timingSafeEqual } from 'node:crypto'
import { pagesUrl } from '../../../../lib/pages-url.ts'
import { pageMarker, pagesDocument } from '../../../../lib/pages-document.ts'
import { galleryDocument, galleryEntry, readGallery } from '../../../../lib/pages-gallery.ts'

export const runtime = 'nodejs'
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/
const shaPattern = /^[a-f0-9]{40}$/
const codePattern = /^[a-zA-Z0-9_-]{24,128}$/
const maxBytes = 800_000
const obviousSecret =
  /(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[\w]{20,}|sk-[A-Za-z0-9_-]{20,}|-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----)/

function reply(data: object, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}
function error(message: string, status: number) {
  return reply({ error: message }, status)
}
function sha(value: unknown): string {
  if (typeof value !== 'string' || !shaPattern.test(value)) throw new Error('无效的 Git 对象')
  return value
}
// 按 Git blob 格式比较文件，处理提交成功但客户端没有收到回执的重试。
function blobId(content: string) {
  return createHash('sha1')
    .update('blob ' + Buffer.byteLength(content) + '\0')
    .update(content)
    .digest('hex')
}
async function read(req: Request) {
  const reader = req.body?.getReader()
  if (!reader) throw new TypeError()
  let bytes = 0
  const chunks: Uint8Array[] = []
  while (true) {
    const part = await reader.read()
    if (part.done) break
    bytes += part.value.byteLength
    if (bytes > maxBytes) {
      await reader.cancel()
      throw new RangeError()
    }
    chunks.push(part.value)
  }
  const { projectId, baseTree, files, confirmedPublicRepo, confirmedPagesUrl } = JSON.parse(
    Buffer.concat(chunks).toString('utf8'),
  )
  if (
    typeof projectId !== 'string' ||
    !idPattern.test(projectId) ||
    (baseTree !== null && (typeof baseTree !== 'string' || !shaPattern.test(baseTree))) ||
    !['html', 'css', 'js'].every((k) => typeof files?.[k] === 'string' && files[k].length <= 40000) ||
    !files.html.trim()
  )
    throw new TypeError()
  const { html, css, js } = files
  const index = [
    '<!doctype html>',
    '<html><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<link rel="stylesheet" href="./styles.css">',
    '<script defer src="./app.js"></script>',
    '</head><body>',
    html,
    '</body></html>',
    '',
  ].join('\n')
  const source = JSON.stringify({ format: 'mini-atoms/1', files: { html, css, js } }, null, 2)
  const entries = Object.entries({
    'index.html': index,
    'styles.css': css as string,
    'app.js': js as string,
    'source.json': source,
  }).map(([path, content]) => ({ path, content, type: 'blob', mode: '100644' }))
  return {
    dir: 'projects/' + projectId,
    projectId,
    entries,
    files: { html, css, js },
    baseTree,
    confirmedPublicRepo,
    confirmedPagesUrl,
  }
}

export async function POST(req: Request) {
  if (process.env.GITHUB_ACTIONS === 'true' || /^(1|true)$/i.test(process.env.CI ?? ''))
    return error('CI 环境禁用公开发布。', 403)
  const repo = process.env.ATOMS_GITHUB_REPO?.trim()
  const token = process.env.GITHUB_TOKEN?.trim()
  const code = process.env.ATOMS_SYNC_CODE
  const otherSecrets = [process.env.DEMO_ACCESS_CODE, process.env.OPENAI_API_KEY?.trim()]
  if (
    !repo ||
    !/^[a-zA-Z0-9-]+\/mini-atoms-projects$/.test(repo) ||
    !token ||
    !code ||
    !codePattern.test(code) ||
    code === token ||
    otherSecrets.includes(code) ||
    otherSecrets.includes(token) ||
    (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production')
  )
    return error('此环境未开启 GitHub 同步。', 403)
  const supplied = req.headers.get('authorization')?.match(/^Bearer ([a-zA-Z0-9_-]{24,128})$/)?.[1]
  if (
    !supplied ||
    supplied.length !== code.length ||
    !timingSafeEqual(Buffer.from(supplied), Buffer.from(code))
  )
    return error('发布管理口令缺失或不正确。请核对 ATOMS_SYNC_CODE 的值，生成访问码不能用于发布。', 401)
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type') ?? ''))
    return error('仅支持 JSON。', 415)
  let input: Awaited<ReturnType<typeof read>>
  try {
    input = await read(req)
  } catch (e) {
    return error('请检查项目 ID、同步记录及文件长度。', e instanceof RangeError ? 413 : 400)
  }
  const { dir, projectId, entries, baseTree } = input
  if (input.confirmedPublicRepo !== repo) return error('请在工作台确认公开发布的目标仓库。', 403)
  const previewUrl = pagesUrl(repo, projectId)
  if (input.confirmedPagesUrl !== undefined && input.confirmedPagesUrl !== previewUrl)
    return error('请核对 GitHub Pages 地址后重新发布。', 403)
  // 只做常见密钥的兜底拦截，不能替代公开前的人工检查。
  const forbidden = [token, code, ...otherSecrets, process.env.ATOMS_GITHUB_TOKEN?.trim()]
  if (
    [dir, ...entries.map((e) => e.content)].some(
      (text) => obviousSecret.test(text) || forbidden.some((secret) => secret && text.includes(secret)),
    )
  )
    return error('发现可能的凭证，已停止公开发布。请检查项目 ID 和源码。', 400)
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(45000)])
  async function github(path: string, method = 'GET', body?: object) {
    const url =
      path === '/user' ? 'https://api.github.com/user' : 'https://api.github.com/repos/' + repo + path
    const result = await fetch(url, {
      method,
      signal,
      cache: 'no-store',
      redirect: 'error',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        'User-Agent': 'mini-atoms-sync',
        'X-GitHub-Api-Version': '2026-03-10',
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (!result.ok) {
      if (method !== 'GET' && result.status === 403 && result.headers.get('x-ratelimit-remaining') !== '0')
        throw new Error('write_forbidden')
      throw result.status
    }
    return result.json()
  }
  // 用实际令牌所属账号的 GitHub noreply 地址，避免在公开的 Git 历史里暴露私人邮箱。
  let actor: { name: string; email: string } | undefined
  async function attribution() {
    if (!actor) {
      const user = await github('/user')
      if (
        !Number.isSafeInteger(user.id) ||
        user.id <= 0 ||
        typeof user.login !== 'string' ||
        !/^[a-zA-Z0-9-]+$/.test(user.login)
      )
        throw new Error('identity_unavailable')
      actor = { name: user.login, email: user.id + '+' + user.login + '@users.noreply.github.com' }
    }
    return { author: actor, committer: actor }
  }
  type Entry = { path: string; type: string; mode: string; sha: string }
  async function readTree(head: string) {
    const root = sha((await github('/git/commits/' + head)).tree.sha)
    const listing = await github('/git/trees/' + root + '?recursive=1')
    if (listing.truncated !== false || !Array.isArray(listing.tree)) return null
    const paths = new Map<string, Entry>(listing.tree.map((e: Entry) => [e.path, e]))
    return { root, paths }
  }
  async function commitTree(branch: 'main' | 'gh-pages', parent: string, tree: string, message: string) {
    const commit = sha(
      (
        await github('/git/commits', 'POST', {
          ...(await attribution()),
          message,
          parents: [parent],
          tree,
        })
      ).sha,
    )
    const ref = await github('/git/refs/heads/' + branch, 'PATCH', { sha: commit, force: false })
    if (ref.object?.sha !== commit) throw new Error()
    return commit
  }
  async function readBlob(entry: Entry) {
    if (entry.type !== 'blob' || entry.mode !== '100644') throw new Error('非普通网页文件')
    const blob = await github('/git/blobs/' + sha(entry.sha))
    if (blob.encoding !== 'base64' || typeof blob.content !== 'string') throw new Error('网页无法读取')
    const text = Buffer.from(blob.content, 'base64').toString('utf8')
    if (blobId(text) !== entry.sha) throw new Error('网页内容不完整')
    return text
  }

  // 在同一份 gh-pages 快照上生成项目和列表，单次快进提交，避免半发布。
  async function publishPage(commit: string) {
    const site = await github('/pages')
    if (
      site.build_type !== 'legacy' ||
      site.source?.branch !== 'gh-pages' ||
      site.source?.path !== '/' ||
      site.html_url + projectId + '/' !== previewUrl
    )
      return '请检查 Pages 是否从 gh-pages 根目录发布，并使用默认域名。'

    const head = sha((await github('/git/ref/heads/gh-pages')).object.sha)
    const snapshot = await readTree(head)
    if (!snapshot) return '无法完整读取 Pages 分支，已停止更新。'
    const { root, paths } = snapshot
    const home = paths.get('index.html')
    let entries: ReturnType<typeof readGallery> = []
    if (home) {
      try {
        entries = readGallery(await readBlob(home))
      } catch {
        return '无法确认根目录首页为 Mini Atoms 应用广场，已停止覆盖。请检查 gh-pages 分支。'
      }
    }

    const path = projectId + '/index.html'
    const html = pagesDocument(projectId, input.files)
    const expected = blobId(html)
    const previous = paths.get(path)
    if (
      (paths.has(projectId) && paths.get(projectId)?.type !== 'tree') ||
      (previous &&
        (previous.mode !== '100644' ||
          previous.type !== 'blob' ||
          (previous.sha !== expected && !(await readBlob(previous)).startsWith(pageMarker(projectId)))))
    )
      return '目标路径已有其他网页，已停止覆盖。请检查 gh-pages 分支。'

    // 从实际发布的文件恢复漏项，删除失效链接。未变的条目复用元数据，不逐个请求应用。
    const apps = new Map(
      entries
        .filter(({ id, sha }) => {
          const file = paths.get(id + '/index.html')
          return file?.type === 'blob' && file.mode === '100644' && file.sha === sha
        })
        .map((app) => [app.id, app]),
    )
    for (const [name, file] of paths) {
      const id = name.split('/')[0]
      if (
        name !== id + '/index.html' ||
        !idPattern.test(id) ||
        id === projectId ||
        apps.has(id) ||
        file.type !== 'blob' ||
        file.mode !== '100644'
      )
        continue
      const page = await readBlob(file)
      if (page.startsWith(pageMarker(id))) apps.set(id, galleryEntry(id, page, file.sha))
    }
    const current = galleryEntry(projectId, html, expected)
    const cards = apps.has(projectId)
      ? [...apps.set(projectId, current).values()]
      : [current, ...apps.values()]
    const index = galleryDocument(cards, repo)
    const changes = [
      { path, content: html },
      { path: 'index.html', content: index },
    ]
      .filter((file) => paths.get(file.path)?.sha !== blobId(file.content))
      .map((file) => ({ ...file, type: 'blob', mode: '100644' }))
    if (!changes.length) return

    await attribution()
    if (sha((await github('/git/ref/heads/main')).object.sha) !== commit)
      return '源码分支已更新，请核对版本后重试。'
    const next = sha((await github('/git/trees', 'POST', { base_tree: root, tree: changes })).sha)
    await commitTree(
      'gh-pages',
      head,
      next,
      'Publish ' + projectId + ' and update gallery from ' + commit.slice(0, 7),
    )
  }

  async function receipt(changed: boolean, commit: string, tree: string) {
    const root = 'https://github.com/' + repo
    let pagesError: string | undefined
    if (input.confirmedPagesUrl === previewUrl) {
      try {
        pagesError = await publishPage(commit)
      } catch (e) {
        pagesError =
          e === 409 || e === 422
            ? '网页已被其他发布更新，请重新核对后重试。'
            : '未能确认网页部署。请检查 Pages 配置、读取权限和 gh-pages 写入权限，再次发布同一版本即可重试。'
      }
    }
    return reply({
      changed,
      commit,
      tree,
      folderUrl: root + '/tree/' + commit + '/' + dir,
      commitUrl: changed ? root + '/commit/' + commit : null,
      previewUrl: !pagesError && input.confirmedPagesUrl === previewUrl ? previewUrl : null,
      pagesError,
    })
  }

  try {
    const target = await github('')
    if (
      target.private !== false ||
      target.visibility !== 'public' ||
      target.full_name?.toLowerCase() !== repo.toLowerCase()
    )
      return error('目标必须是配置中指定的公开仓库。', 403)
    if (
      target.default_branch !== 'main' ||
      target.archived ||
      target.disabled ||
      target.permissions?.push === false
    )
      return error('需要可写的公开仓库，且默认分支为 main。', 403)
    let head: string
    try {
      head = sha((await github('/git/ref/heads/main')).object.sha)
    } catch (e) {
      // 不能只凭 404 判断空仓库，也不能在已有远端回执时重新初始化。
      if ((e !== 404 && e !== 409) || baseTree !== null) throw e
      const branches = await github('/branches?per_page=1')
      if (!Array.isArray(branches) || branches.length !== 0)
        return error('已有其他分支，无法安全初始化 main。', 409)
      // Contents API 省略 sha，仅允许新建 README。并发创建失败时停止。
      const readme = '# Mini Atoms Projects\n\nGenerated web projects selected for public review.\n'
      const first = await github('/contents/README.md', 'PUT', {
        ...(await attribution()),
        message: 'Initialize Mini Atoms Projects',
        content: Buffer.from(readme).toString('base64'),
      })
      if (!Array.isArray(first.commit?.parents) || first.commit.parents.length !== 0)
        return error('初始化时检测到其他提交或无法确认初始提交。README 可能已写入，请核对后重试。', 409)
      head = sha(first.commit.sha)
      if ((await github('/git/ref/heads/main')).object?.sha !== head)
        return error('初始化后分支已发生变化，请检查 GitHub 后重试。', 409)
    }
    const snapshot = await readTree(head)
    if (!snapshot) return error('无法完整检查远端目录，已停止同步。', 409)
    const { root, paths } = snapshot
    const folder = paths.get(dir)
    if (['projects', dir].some((p) => paths.has(p) && paths.get(p)?.type !== 'tree'))
      return error('目标路径已被其他文件使用。', 409)
    const current = folder ? sha(folder.sha) : null
    if (
      current &&
      entries.every((e) => {
        const old = paths.get(dir + '/' + e.path)
        return old?.type === 'blob' && old.mode === e.mode && old.sha === blobId(e.content)
      })
    )
      return receipt(false, head, current)
    if (current !== baseTree) return error('远端目录已变化或缺少同步记录。请先对比版本，或另建项目。', 409)

    // 两层均以已有目录为基准。保留其他项目及同目录内额外的文件。
    await attribution()
    const projectTree = sha(
      (
        await github('/git/trees', 'POST', {
          base_tree: current ?? undefined,
          tree: entries,
        })
      ).sha,
    )
    const nextRoot = sha(
      (
        await github('/git/trees', 'POST', {
          base_tree: root,
          tree: [{ path: dir, mode: '040000', type: 'tree', sha: projectTree }],
        })
      ).sha,
    )
    const commit = await commitTree('main', head, nextRoot, 'Sync ' + dir)
    return receipt(true, commit, projectTree)
  } catch (e) {
    if (e instanceof Error && e.message === 'write_forbidden')
      return error('GitHub 拒绝写入，请检查令牌是否选中目标仓库并授予 Contents 读写权限，以及分支规则。', 403)
    if (e instanceof Error && e.message === 'identity_unavailable')
      return error('无法确认提交者的 GitHub 账号，请使用个人访问令牌。', 502)
    if (e === 409 || e === 422) return error('分支已变化或写入被拒绝，请核对远端及分支规则。', 409)
    if (e === 401 || e === 403 || e === 404 || e === 429)
      return error('请检查公开仓库、main 分支、令牌权限和 GitHub 限流。', 502)
    return error('未能确认提交结果。请检查 GitHub 或重试同一版本。', 502)
  }
}
