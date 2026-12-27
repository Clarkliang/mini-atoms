import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { POST } from '../src/app/api/github/sync/route.ts'
import { createGitHubSync } from '../src/lib/github-sync.ts'
import { pagesDocument } from '../src/lib/pages-document.ts'

// 在独立进程里模拟浏览器、服务器及 GitHub，永远不向网络发请求。
const repo = 'Clarkliang/mini-atoms-projects'
const actor = { name: 'demo-owner', email: '123+demo-owner@users.noreply.github.com' }
const url = 'https://api.github.com/repos/' + repo
const code = randomBytes(24).toString('hex')
const token = randomBytes(24).toString('hex')
const viewerCode = randomBytes(24).toString('hex')
const head = '1'.repeat(40),
  root = '2'.repeat(40),
  old = '3'.repeat(40)
const projectTree = '4'.repeat(40),
  nextRoot = '5'.repeat(40),
  commit = '6'.repeat(40)
const files = { html: '<button>你好</button>', css: '', js: 'let n = 1' }
const snapshot = { projectId: 'cafe', id: 'id1', number: 1, summary: '不应同步', files }
const dir = 'projects/cafe'
const input = { projectId: 'cafe', baseTree: null, files, confirmedPublicRepo: repo }
const previewUrl = 'https://clarkliang.github.io/mini-atoms-projects/cafe/'
const pagesInput = { ...input, confirmedPagesUrl: previewUrl }
const blob = (text) =>
  createHash('sha1')
    .update('blob ' + Buffer.byteLength(text) + '\0' + text)
    .digest('hex')
const site = {
  build_type: 'legacy',
  source: { branch: 'gh-pages', path: '/' },
  html_url: 'https://clarkliang.github.io/mini-atoms-projects/',
}
const record = new Map()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key) => record.get(key) ?? null,
    setItem: (key, value) => record.set(key, value),
  },
})
const post = (body = input, password = code) =>
  POST(
    new Request('http://localhost/api/github/sync', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + password },
      body: JSON.stringify(body),
    }),
  )
let remote, calls, browserBody
globalThis.window = {
  confirm: (msg) => {
    assert.ok(msg.includes(repo + '/projects/cafe') && msg.includes('所有人') && msg.includes('README.md'))
    assert.ok(msg.includes(previewUrl))
    return remote.confirm
  },
}
globalThis.fetch = async (path, init) => {
  if (path === '/api/github/sync') {
    browserBody = JSON.parse(init.body)
    return POST(new Request('http://localhost' + path, init))
  }
  if (
    path === 'https://api.github.com/user' &&
    init.method === 'GET' &&
    init.headers.Authorization === 'Bearer ' + token
  )
    return Response.json({ id: 123, login: 'demo-owner', email: 'private@example.invalid' })
  const action = init.method + ' ' + path.slice(url.length)
  const body = init.body ? JSON.parse(init.body) : undefined
  calls.push({ action, body })
  if (
    !path.startsWith(url) ||
    init.redirect !== 'error' ||
    init.cache !== 'no-store' ||
    init.headers.Authorization !== 'Bearer ' + token
  )
    throw new Error('意外的请求')
  switch (action) {
    case 'GET ':
      return Response.json({
        private: remote.private,
        visibility: remote.private ? 'private' : 'public',
        default_branch: remote.branch,
        full_name: remote.name,
      })
    case 'GET /git/ref/heads/main':
      return Response.json({ object: { sha: remote.head || head } }, { status: remote.refStatus })
    case 'GET /pages':
      return remote.pages ? Response.json(remote.pages) : Response.json({}, { status: 404 })
    case 'GET /contents/cafe/index.html?ref=gh-pages':
      if (remote.newer) remote.head = old
      return remote.page ? Response.json(remote.page) : Response.json({}, { status: 404 })
    case 'PUT /contents/cafe/index.html': {
      if (remote.rejectPage) return Response.json({}, { status: 409 })
      const html = Buffer.from(body.content, 'base64').toString()
      remote.page = { type: 'file', encoding: 'base64', content: body.content, sha: blob(html) }
      return Response.json({ content: { sha: remote.page.sha } })
    }
    case 'GET /branches?per_page=1':
      return Response.json(remote.branches)
    case 'PUT /contents/README.md':
      remote.refStatus = 200
      return Response.json({ commit: { sha: head, parents: remote.parents } }, { status: remote.initStatus })
    case 'GET /git/commits/' + head:
    case 'GET /git/commits/' + commit:
      return Response.json({ tree: { sha: root } })
    case 'GET /git/trees/' + root + '?recursive=1':
      return Response.json(remote.listing)
    case 'POST /git/trees':
      return Response.json({ sha: body.base_tree === root ? nextRoot : projectTree })
    case 'POST /git/commits':
      return Response.json({ sha: commit })
    case 'PATCH /git/refs/heads/main':
      if (remote.interrupted) throw new Error('断网')
      if (remote.status === 200) remote.head = commit
      return Response.json({ object: { sha: commit } }, { status: remote.status })
    default:
      throw new Error('意外的 GitHub 路径')
  }
}
test.beforeEach(() => {
  record.clear()
  calls = []
  remote = {
    private: false,
    status: 200,
    listing: { truncated: false, tree: [] },
    name: repo,
    refStatus: 200,
    initStatus: 201,
    parents: [],
    branch: 'main',
    branches: [],
    confirm: true,
  }
  delete process.env.VERCEL_ENV
  delete process.env.CI
  delete process.env.GITHUB_ACTIONS
  delete process.env.ATOMS_GITHUB_TOKEN
  Object.assign(process.env, {
    DEMO_ACCESS_CODE: viewerCode,
    ATOMS_GITHUB_REPO: repo,
    ATOMS_SYNC_CODE: code,
    GITHUB_TOKEN: token,
    OPENAI_API_KEY: randomBytes(24).toString('hex'),
  })
})

test('发布口令缺失、格式无效或误填生成访问码时，提示正确的配置项且不访问 GitHub', async () => {
  const missing = await POST(new Request('http://localhost/api/github/sync', { method: 'POST' }))
  for (const res of [missing, await post(input, 'ATOMS_SYNC_CODE=' + code), await post(input, viewerCode)]) {
    assert.equal(res.status, 401)
    const { error } = await res.json()
    assert.match(error, /ATOMS_SYNC_CODE/)
    assert.ok([viewerCode, code, token].every((secret) => !error.includes(secret)))
  }
  assert.equal(calls.length, 0)
})

test('拒绝共用口令、预览部署及缺失配置', async () => {
  process.env.DEMO_ACCESS_CODE = code
  assert.equal((await post()).status, 403)
  process.env.DEMO_ACCESS_CODE = viewerCode
  process.env.VERCEL_ENV = 'preview'
  assert.equal((await post()).status, 403)
  delete process.env.VERCEL_ENV
  delete process.env.GITHUB_TOKEN
  assert.equal((await post()).status, 403)
  assert.equal(calls.length, 0)
})

test('路径穿越和超长文件在请求 GitHub 前被拒绝', async () => {
  for (const body of [
    { projectId: '../.github/workflows' },
    { baseTree: 'x' },
    { files: { ...files, js: 'x'.repeat(40001) } },
  ])
    assert.equal((await post({ ...input, ...body })).status, 400)
  assert.equal((await post({ ...input, extra: 'x'.repeat(800001) })).status, 413)
  assert.equal(calls.length, 0)
})

test('拒绝私有仓库，未向 GitHub 发送源码', async () => {
  remote.private = true
  assert.equal((await post()).status, 403)
  assert.deepEqual(calls, [{ action: 'GET ', body: undefined }])
})

test('取消确认、旧版请求、冒用其他仓库均不发起 GitHub 请求', async () => {
  remote.confirm = false
  await assert.rejects(createGitHubSync('cafe').push(snapshot, code), { name: 'AbortError' })
  assert.equal((await post({ ...input, confirmedPublicRepo: undefined })).status, 403)
  assert.equal((await post({ ...input, confirmedPublicRepo: 'other/mini-atoms-projects' })).status, 403)
  assert.equal((await post({ ...input, confirmedPagesUrl: 'https://example.com/' })).status, 403)
  process.env.ATOMS_GITHUB_REPO = 'Clarkliang/mini-atoms'
  assert.equal((await post({ ...input, confirmedPublicRepo: process.env.ATOMS_GITHUB_REPO })).status, 403)
  assert.equal(calls.length, 0)
})

test('仓库所有者变化或默认分支不符时不写入', async () => {
  remote.name = 'other/mini-atoms-projects'
  assert.equal((await post()).status, 403)
  remote.name = repo
  remote.branch = 'different'
  assert.equal((await post()).status, 403)
  assert.ok(calls.every((c) => c.action === 'GET '))
})

test('禁止在 CI 中用自动提供的令牌发布', async () => {
  process.env.CI = 'true'
  assert.equal((await post()).status, 403)
  delete process.env.CI
  process.env.GITHUB_ACTIONS = 'true'
  assert.equal((await post()).status, 403)
  assert.equal(calls.length, 0)
})

test('源码和目录中的凭证会被拦截，响应不回显凭证', async () => {
  for (const value of [
    token,
    code,
    viewerCode,
    process.env.OPENAI_API_KEY,
    'github_' + 'pat_' + 'z'.repeat(32),
  ]) {
    const res = await post({ ...input, files: { ...files, js: '// ' + value } })
    assert.equal(res.status, 400)
    assert.ok(!(await res.text()).includes(value))
  }
  assert.equal((await post({ ...input, projectId: token })).status, 400)
  assert.equal(calls.length, 0)
})

test('仅在确认发布且没有任何分支时初始化 README，再创建项目提交', async () => {
  remote.refStatus = 409
  const result = await createGitHubSync('cafe').push(snapshot, code)
  assert.equal(result.changed, true)
  assert.deepEqual(
    calls.slice(1, 5).map((c) => c.action),
    [
      'GET /git/ref/heads/main',
      'GET /branches?per_page=1',
      'PUT /contents/README.md',
      'GET /git/ref/heads/main',
    ],
  )
  assert.equal(calls[3].body.sha, undefined)
  assert.deepEqual(calls[3].body.author, actor)
  assert.deepEqual(calls[3].body.committer, actor)
  assert.ok(!Buffer.from(calls[3].body.content, 'base64').toString().includes(files.html))
  assert.deepEqual(calls.at(-3).body.parents, [head])
  assert.deepEqual(calls.at(-2).body, { sha: commit, force: false })
  assert.equal(calls.at(-1).action, 'GET /pages')
})

test('缺少 main 但有其他分支、已有回执或并发初始化冲突时停止', async () => {
  remote.refStatus = 404
  remote.branches = [{ name: 'feature' }]
  assert.equal((await post()).status, 409)
  remote.branches = []
  remote.refStatus = 409
  assert.equal((await post({ ...input, baseTree: old })).status, 409)
  assert.ok(calls.every((c) => c.action.startsWith('GET ')))
  remote.initStatus = 422
  assert.equal((await post()).status, 409)
  assert.equal(calls.at(-1).action, 'PUT /contents/README.md')
  assert.ok(calls.every((c) => !c.action.startsWith('POST ')))
})

test('并发创建了第一笔提交时，放弃后续源码推送', async () => {
  remote.refStatus = 409
  remote.parents = [{ sha: old }]
  assert.equal((await post()).status, 409)
  assert.equal(calls.at(-1).action, 'PUT /contents/README.md')
})
test('令牌不能写入时显示 GitHub 权限指引', async () => {
  remote.refStatus = 409
  remote.initStatus = 403
  const res = await post()
  assert.equal(res.status, 403)
  assert.match((await res.json()).error, /Contents/)
  assert.equal(calls.at(-1).action, 'PUT /contents/README.md')
})
test('未配置 Pages 时保留四个源码文件和提交回执，避免展示无效链接', async () => {
  const sync = createGitHubSync('cafe')
  const other = createGitHubSync('cafe')
  const result = await sync.push(snapshot, code)
  assert.deepEqual(browserBody, pagesInput)
  assert.equal(result.previewUrl, null)
  assert.match(result.pagesError, /Pages/)
  assert.equal(sync.hasPreview, false)
  assert.equal(result.commitUrl, 'https://github.com/' + repo + '/commit/' + commit)
  assert.equal(result.recorded, true)
  assert.equal(sync.lastSnapshotId, snapshot.id)
  assert.equal(createGitHubSync('cafe').lastSnapshotId, snapshot.id)
  assert.deepEqual(
    [...record.values()].map((x) => JSON.parse(x)),
    [{ tree: projectTree, id: snapshot.id, pages: false }],
  )
  assert.equal(calls.length, 9)
  const entries = calls[4].body.tree
  assert.deepEqual(
    entries.map((e) => e.path),
    ['index.html', 'styles.css', 'app.js', 'source.json'],
  )
  assert.ok(entries[0].content.includes(files.html) && entries[0].content.includes('./app.js'))
  assert.equal(entries[1].content, files.css)
  assert.equal(entries[2].content, files.js)
  assert.deepEqual(JSON.parse(entries[3].content), { format: 'mini-atoms/1', files })
  assert.deepEqual(calls[5].body, {
    base_tree: root,
    tree: [{ path: dir, type: 'tree', mode: '040000', sha: projectTree }],
  })
  assert.deepEqual(calls[6].body, {
    author: actor,
    committer: actor,
    message: 'Sync ' + dir,
    parents: [head],
    tree: nextRoot,
  })
  assert.deepEqual(calls[7].body, { sha: commit, force: false })
  assert.ok(![token, code, viewerCode, snapshot.summary].some((s) => JSON.stringify(calls).includes(s)))
  await assert.rejects(other.push(snapshot, code), /其他窗口/)
})

function sourceAlreadyPushed() {
  remote.listing.tree = [
    { path: dir, type: 'tree', sha: projectTree },
    ...calls
      .find((c) => c.action === 'POST /git/trees')
      .body.tree.map((entry) => ({
        path: dir + '/' + entry.path,
        type: 'blob',
        mode: '100644',
        sha: blob(entry.content),
      })),
  ]
  calls = []
}

test('按 projectId 部署到 gh-pages，不改根站点、其他项目或导入文件，重复发布只读', async () => {
  remote.pages = site
  const sync = createGitHubSync('cafe')
  assert.equal(sync.previewUrl, previewUrl)
  const res = await sync.push(snapshot, code)
  assert.equal(res.previewUrl, previewUrl)
  assert.equal(res.pagesError, undefined)
  assert.equal(createGitHubSync('cafe').hasPreview, true)
  const puts = calls.filter((c) => c.action.startsWith('PUT '))
  assert.equal(puts.length, 1)
  const { action, body } = puts[0]
  assert.equal(action, 'PUT /contents/cafe/index.html')
  assert.equal(body.branch, 'gh-pages')
  assert.equal(body.sha, undefined)
  assert.deepEqual(body.author, actor)
  assert.deepEqual(body.committer, actor)
  assert.equal(Buffer.from(body.content, 'base64').toString(), pagesDocument('cafe', files))
  sourceAlreadyPushed()
  const retry = await sync.push(snapshot, code)
  assert.equal(retry.changed, false)
  assert.equal(retry.previewUrl, previewUrl)
  assert.ok(calls.every((c) => c.action.startsWith('GET ')))
})

test('网页写入失败后只补部署，不重复提交源码，更新时校验网页 SHA', async () => {
  remote.pages = site
  const oldPage = pagesDocument('cafe', { ...files, html: '旧版' })
  remote.page = {
    type: 'file',
    encoding: 'base64',
    content: Buffer.from(oldPage).toString('base64'),
    sha: blob(oldPage),
  }
  remote.rejectPage = true
  const sync = createGitHubSync('cafe')
  const result = await sync.push(snapshot, code)
  assert.equal(result.previewUrl, null)
  assert.ok(result.pagesError)
  assert.equal(sync.lastSnapshotId, snapshot.id)
  sourceAlreadyPushed()
  remote.rejectPage = false
  const retry = await sync.push(snapshot, code)
  assert.equal(retry.previewUrl, previewUrl)
  assert.equal(retry.changed, false)
  assert.deepEqual(
    calls.filter((c) => !c.action.startsWith('GET ')).map((c) => c.action),
    ['PUT /contents/cafe/index.html'],
  )
  assert.equal(calls.at(-1).body.sha, blob(oldPage))
})

test('未确认 Pages、源分支变动、站点设置不符或网页非本项目时不写网页', async () => {
  remote.pages = site
  assert.equal((await (await post()).json()).previewUrl, null)
  assert.equal(calls.at(-1).action, 'PATCH /git/refs/heads/main')
  sourceAlreadyPushed()
  for (const problem of [
    { pages: { ...site, source: { branch: 'main', path: '/docs' } } },
    {
      page: { type: 'file', encoding: 'base64', content: Buffer.from('other').toString('base64'), sha: old },
    },
    { newer: true },
  ]) {
    Object.assign(remote, { pages: site, page: undefined, newer: false }, problem)
    const receipt = await (await post(pagesInput)).json()
    assert.equal(receipt.previewUrl, null)
    assert.ok(receipt.pagesError)
    assert.ok(calls.every((c) => c.action.startsWith('GET ')))
  }
})

test('有同步记录时在原目录上更新，拒绝非白名单文件进入版本库', async () => {
  remote.listing.tree = [{ path: dir, type: 'tree', sha: old }]
  const res = await post({
    ...input,
    baseTree: old,
    repo: 'not-selected/repo',
    files: { ...files, '.env': 'never-upload' },
  })
  assert.equal(res.status, 200)
  assert.equal(calls[4].body.base_tree, old)
  assert.equal(calls[4].body.tree.length, 4)
  assert.ok(!JSON.stringify(calls).includes('never-upload'))
})

test('远端有改动、目录被删或树被截断时停止写入', async () => {
  remote.listing.tree = [{ path: dir, type: 'tree', sha: old }]
  assert.equal((await post()).status, 409)
  remote.listing.tree = []
  assert.equal((await post({ ...input, baseTree: old })).status, 409)
  remote.listing.truncated = true
  assert.equal((await post()).status, 409)
  assert.ok(calls.every((c) => c.action.startsWith('GET ')))
})

test('并发写入被拒绝后保留原回执，不强推', async () => {
  const sync = createGitHubSync('cafe')
  await sync.push(snapshot, code)
  remote.listing.tree = [{ path: dir, type: 'tree', sha: projectTree }]
  remote.status = 422
  calls = []
  await assert.rejects(
    sync.push({ ...snapshot, id: 'id2', files: { ...files, js: 'let n=2' } }, code),
    /分支/,
  )
  assert.equal(sync.lastSnapshotId, 'id1')
  assert.equal(sync.busy, false)
  assert.equal(calls.filter((c) => c.action.startsWith('PATCH ')).length, 1)
  assert.equal(calls.at(-1).body.force, false)
})

test('提交后断网，重新同步相同内容时不重复提交', async () => {
  const sync = createGitHubSync('cafe')
  remote.interrupted = true
  await assert.rejects(sync.push(snapshot, code), /未能确认/)
  assert.equal(sync.lastSnapshotId, null)
  sourceAlreadyPushed()
  const result = await sync.push(snapshot, code)
  assert.equal(result.changed, false)
  assert.equal(result.commitUrl, null)
  assert.equal(sync.lastSnapshotId, 'id1')
  assert.ok(calls.every((c) => c.action.startsWith('GET ')))
})
