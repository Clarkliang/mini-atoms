import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { POST } from '../src/app/api/github/sync/route.ts'
import { createGitHubSync } from '../src/lib/github-sync.ts'
import { pagesDocument } from '../src/lib/pages-document.ts'
import { publishedStorage } from '../src/lib/sandbox-storage.ts'
import { galleryEntry, galleryDocument, readGallery } from '../src/lib/pages-gallery.ts'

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
const pagesHead = '7'.repeat(40),
  pagesTree = '8'.repeat(40),
  nextPages = '9'.repeat(40),
  pagesCommit = 'a'.repeat(40)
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
  if (action.startsWith('GET /git/blobs/')) {
    const content = Object.values(remote.siteFiles).find((text) => blob(text) === action.split('/').pop())
    return content === undefined
      ? Response.json({}, { status: 404 })
      : Response.json({ encoding: 'base64', content: Buffer.from(content).toString('base64') })
  }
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
    case 'GET /git/ref/heads/gh-pages':
      return Response.json({ object: { sha: pagesHead } })
    case 'GET /git/commits/' + pagesHead:
      return Response.json({ tree: { sha: pagesTree } })
    case 'GET /git/trees/' + pagesTree + '?recursive=1':
      if (remote.newer) remote.head = old
      return Response.json({
        truncated: !!remote.truncatedPages,
        tree: Object.entries(remote.siteFiles).map(([path, text]) => ({
          path,
          type: 'blob',
          mode: '100644',
          sha: blob(text),
        })),
      })
    case 'PATCH /git/refs/heads/gh-pages': {
      if (remote.rejectPage) return Response.json({}, { status: 409 })
      for (const entry of remote.siteChanges) remote.siteFiles[entry.path] = entry.content
      return Response.json({ object: { sha: body.sha } })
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
      if (body.base_tree === pagesTree) {
        remote.siteChanges = body.tree
        return Response.json({ sha: nextPages })
      }
      return Response.json({ sha: body.base_tree === root ? nextRoot : projectTree })
    case 'POST /git/commits':
      if (body.tree === nextPages) return Response.json({ sha: pagesCommit })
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
    siteFiles: {},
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
  delete process.env.IS_PULL_REQUEST
  delete process.env.CI
  delete process.env.GITHUB_ACTIONS
  delete process.env.ATOMS_GITHUB_TOKEN
  Object.assign(process.env, {
    // Render 在部署构建时也运行本测试，测试不能继承线上埋点配置。
    ATOMS_POSTHOG_PUBLIC_PAGES: '0',
    NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: 'phc_local_test_0123456789',
    NEXT_PUBLIC_POSTHOG_HOST: 'https://eu.i.posthog.com',
    NEXT_PUBLIC_POSTHOG_GEOIP: '0',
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
  process.env.IS_PULL_REQUEST = 'true'
  assert.equal((await post()).status, 403)
  delete process.env.IS_PULL_REQUEST
  delete process.env.GITHUB_TOKEN
  assert.equal((await post()).status, 403)
  assert.equal(calls.length, 0)
})

test('路径穿越、未知运行环境和超长文件在请求 GitHub 前被拒绝', async () => {
  for (const body of [
    { projectId: '../.github/workflows' },
    { baseTree: 'x' },
    { runtime: 'https://example.invalid/react.js' },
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
  assert.ok(!entries[0].content.includes('data:text/javascript'))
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

test('React 的两个入口内置同一份运行库，源码可重导入，旧客户端重试不重复写入', async () => {
  remote.pages = site
  const app = {
    html: '<div id="root"><h1>计数器</h1><p>本地计数</p></div>',
    css: 'button { color: red }',
    js: "ReactDOM.createRoot(document.getElementById('root')).render(React.createElement('button', null, '0'))",
  }
  const body = { ...pagesInput, runtime: 'react', files: app }
  const receipt = await (await post(body)).json()
  assert.equal(receipt.previewUrl, previewUrl)
  const entries = calls.find((c) => c.action === 'POST /git/trees').body.tree
  const source = Object.fromEntries(entries.map(({ path, content }) => [path, content]))
  assert.deepEqual(Object.keys(source), ['index.html', 'styles.css', 'app.js', 'source.json'])
  assert.equal(source['app.js'], app.js)
  assert.deepEqual(JSON.parse(source['source.json']), {
    format: 'mini-atoms/1',
    runtime: 'react',
    files: app,
  })
  const scripts = (s) => [...s.matchAll(/data:text\/javascript;charset=utf-8;base64,([A-Za-z0-9+/=]+)/g)]
  const main = scripts(source['index.html'])
  const published = scripts(remote.siteFiles['cafe/index.html'])
  assert.equal(main.length, 1)
  assert.ok(main[0].index < source['index.html'].indexOf('./app.js'))
  assert.equal(published.length, 3)
  assert.equal(Buffer.from(published[0][1], 'base64').toString(), publishedStorage)
  assert.equal(published[1][1], main[0][1])
  assert.equal(Buffer.from(published[2][1], 'base64').toString(), app.js)
  const [card] = readGallery(remote.siteFiles['index.html'])
  assert.equal(card.title, '计数器')
  assert.equal(card.description, '本地计数')
  sourceAlreadyPushed()
  const retry = await (await post({ ...pagesInput, files: app })).json()
  assert.equal(retry.changed, false)
  assert.equal(retry.previewUrl, previewUrl)
  assert.ok(calls.every((c) => c.action.startsWith('GET ')))
})

test('简介优先使用公开描述，兼容非相邻提示和仅有挂载点的 React 页面', () => {
  function entry(html, js = '') {
    const page = pagesDocument('abc-123', { html, css: '', js })
    return galleryEntry('abc-123', page, blob(page))
  }
  const explicit = entry('<h1 data-description="制定计划 &amp; 回看进度">计划</h1><p>旧说明</p>')
  assert.equal(explicit.title, '计划')
  assert.equal(explicit.description, '制定计划 & 回看进度')
  assert.equal(entry('<h1>清单</h1><form></form><p class="hint">回车添加，<b>本地保存</b>。</p>').description,
    '回车添加，本地保存。')
  assert.equal(entry('<h1>日历</h1><div class="subtitle">按日期管理日程。</div>').description, '按日期管理日程。')
  const root = '<div id="app"><h1>手账</h1></div>'
  const react = entry(root, [
    'throw new Error("不能运行")',
    'React.createElement("p", null, active ? "错误提示" : "其他状态")',
    'React.createElement("p", null, "使用日历查看每日记录。")',
  ].join('\n'))
  assert.equal(react.description, '使用日历查看每日记录。')
  for (const app of [
    entry(root, 'const message = "不要提取这段文本"'),
    entry('<h1>清单</h1><div class="empty"><p>暂无数据</p></div>'),
    entry('<button>开始</button>'),
  ]) {
    assert.ok(app.description)
    assert.doesNotMatch(app.description, /abc-123|暂无数据|不要提取/)
  }
})

test('发布时按原顺序补齐旧广场的空简介，保留有效缓存，重试不再读取旧应用', async () => {
  remote.pages = site
  const todo = pagesDocument('todo', { ...files, html: '<h1>清单</h1><form></form><p class="hint">回车添加任务。</p>' })
  const book = pagesDocument('book', { ...files, html: '<h1>书架</h1><p>书籍分类。</p>' })
  const clock = pagesDocument('clock', { ...files, html: '<h1>时钟</h1><p>设定专注时间。</p>' })
  const cached = galleryEntry('book', book, blob(book))
  remote.siteFiles = {
    'book/index.html': book,
    'clock/index.html': clock,
    'todo/index.html': todo,
    'index.html': galleryDocument([
      { id: 'todo', title: '清单', description: '', sha: blob(todo) },
      cached,
      { id: 'clock', title: '时钟', description: '项目 clock', sha: blob(clock) },
    ]),
  }
  const result = await (await post(pagesInput)).json()
  assert.equal(result.previewUrl, previewUrl)
  const cards = readGallery(remote.siteFiles['index.html'])
  assert.deepEqual(cards.map((card) => card.id), ['cafe', 'todo', 'book', 'clock'])
  assert.equal(cards[1].description, '回车添加任务。')
  assert.deepEqual(cards[2], cached)
  assert.equal(cards[3].description, '设定专注时间。')
  assert.ok(!calls.some((c) => c.action === 'GET /git/blobs/' + cached.sha))
  assert.deepEqual(remote.siteChanges.map((change) => change.path), ['cafe/index.html', 'index.html'])
  sourceAlreadyPushed()
  const retry = await (await post(pagesInput)).json()
  assert.equal(retry.previewUrl, previewUrl)
  assert.ok(calls.every((c) => c.action.startsWith('GET ')))
  for (const card of cards) assert.ok(!calls.some((c) => c.action === 'GET /git/blobs/' + card.sha))
})

test('开启统计仅修改广场和应用外层，保留源码并按最终网页校验 SHA', async () => {
  process.env.ATOMS_POSTHOG_PUBLIC_PAGES = '1'
  remote.pages = site
  const res = await (await post(pagesInput)).json()
  assert.equal(res.previewUrl, previewUrl)
  const app = remote.siteFiles['cafe/index.html']
  const gallery = remote.siteFiles['index.html']
  const metrics = /<script data-mini-atoms="metrics">[\s\S]*?<\/script>/g
  for (const html of [app, gallery]) {
    assert.equal(html.match(metrics)?.length, 1)
    assert.ok(html.includes(process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN))
  }
  assert.equal(app.replace(metrics, ''), pagesDocument('cafe', files))
  assert.ok(gallery.includes('connect-src https://eu.i.posthog.com;'))
  assert.equal(readGallery(gallery)[0].sha, blob(app))
  const source = calls.find(c => c.action === 'POST /git/trees').body.tree
  assert.ok(source.every(entry => !entry.content.includes('phc_local_test_')))
  sourceAlreadyPushed()
  assert.equal((await (await post(pagesInput)).json()).previewUrl, previewUrl)
  assert.ok(calls.every(c => c.action.startsWith('GET ')))
})

test('发布项目和广场只更新一次分支，保留其他项目，重复发布只读', async () => {
  remote.pages = site
  const other = pagesDocument('Trip_2', { ...files, html: '<h1>旅行规划</h1><p>安排行程</p>' })
  const trip = galleryEntry('Trip_2', other, blob(other))
  remote.siteFiles = {
    'Trip_2/index.html': other,
    'index.html': galleryDocument([trip]),
    'robots.txt': 'User-agent: *',
    '.nojekyll': '',
  }
  const sync = createGitHubSync('cafe')
  assert.equal(sync.previewUrl, previewUrl)
  const res = await sync.push(snapshot, code)
  assert.equal(res.previewUrl, previewUrl)
  assert.equal(res.pagesError, undefined)
  assert.equal(createGitHubSync('cafe').hasPreview, true)
  const expectedPage = pagesDocument('cafe', files)
  const expectedCards = [galleryEntry('cafe', expectedPage, blob(expectedPage)), trip]
  assert.deepEqual(readGallery(remote.siteFiles['index.html']), expectedCards)
  assert.equal(remote.siteFiles['Trip_2/index.html'], other)
  assert.deepEqual(
    remote.siteChanges.map((entry) => entry.path),
    ['cafe/index.html', 'index.html'],
  )
  assert.equal(remote.siteFiles['cafe/index.html'], expectedPage)
  assert.equal(calls.filter((c) => c.action === 'PATCH /git/refs/heads/gh-pages').length, 1)
  assert.deepEqual(calls.at(-1).body, { sha: pagesCommit, force: false })
  assert.deepEqual(calls.at(-2).body.parents, [pagesHead])
  assert.deepEqual(calls.at(-2).body.author, actor)
  assert.deepEqual(calls.at(-2).body.committer, actor)
  assert.equal(calls.at(-3).body.base_tree, pagesTree)
  assert.ok(!calls.some((c) => c.action === 'GET /git/blobs/' + trip.sha))
  sourceAlreadyPushed()
  const retry = await sync.push(snapshot, code)
  assert.equal(retry.changed, false)
  assert.equal(retry.previewUrl, previewUrl)
  assert.ok(calls.every((c) => c.action.startsWith('GET ')))
})

test('同一项目更新标题不重复列出，目录遗漏可单独修复，失效条目自动移除', async () => {
  remote.pages = site
  const before = pagesDocument('cafe', { ...files, html: '<h1>旧标题</h1>' })
  const book = pagesDocument('book', { ...files, html: '<h1>纸间</h1><p>阅读</p>' })
  remote.siteFiles = {
    'index.html': galleryDocument([
      galleryEntry('cafe', before, blob(before)),
      { id: 'removed', title: '已删除', description: '' },
    ]),
    'book/index.html': book,
    'cafe/index.html': before,
    'unmanaged/index.html': '<p>custom</p>',
  }
  const updated = { ...files, html: '<h1>咖啡 <span>日记</span></h1><p>记录每日咖啡 &amp; 茶</p>' }
  const body = { ...pagesInput, files: updated }
  const result = await (await post(body)).json()
  assert.equal(result.previewUrl, previewUrl)
  const cards = readGallery(remote.siteFiles['index.html'])
  assert.deepEqual(
    cards.map((card) => card.title),
    ['咖啡 日记', '纸间'],
  )
  assert.equal(cards[0].description, '记录每日咖啡 & 茶')
  assert.equal(remote.siteFiles['unmanaged/index.html'], '<p>custom</p>')
  sourceAlreadyPushed()
  remote.siteFiles['index.html'] = galleryDocument([])
  const repaired = await (await post(body)).json()
  assert.equal(repaired.changed, false)
  assert.deepEqual(
    remote.siteChanges.map((entry) => entry.path),
    ['index.html'],
  )
  assert.deepEqual(readGallery(remote.siteFiles['index.html']), cards)
})

test('网页写入冲突后重试能合并新卡片，源码不会重复提交', async () => {
  remote.pages = site
  remote.rejectPage = true
  const sync = createGitHubSync('cafe')
  const result = await sync.push(snapshot, code)
  assert.equal(result.previewUrl, null)
  assert.ok(result.pagesError)
  assert.equal(sync.lastSnapshotId, snapshot.id)
  assert.deepEqual(remote.siteFiles, {})
  sourceAlreadyPushed()
  remote.rejectPage = false
  remote.siteFiles['travel/index.html'] = pagesDocument('travel', { ...files, html: '<h1>行程</h1>' })
  const retry = await sync.push(snapshot, code)
  assert.equal(retry.previewUrl, previewUrl)
  assert.equal(retry.changed, false)
  assert.deepEqual(
    calls.filter((c) => !c.action.startsWith('GET ')).map((c) => c.action),
    ['POST /git/trees', 'POST /git/commits', 'PATCH /git/refs/heads/gh-pages'],
  )
  assert.deepEqual(
    readGallery(remote.siteFiles['index.html']).map((entry) => entry.id),
    ['cafe', 'travel'],
  )
})

test('未确认 Pages、分支变动、配置不符、目录不完整或非受管页面不写入', async () => {
  remote.pages = site
  assert.equal((await (await post()).json()).previewUrl, null)
  assert.equal(calls.at(-1).action, 'PATCH /git/refs/heads/main')
  sourceAlreadyPushed()
  for (const problem of [
    { pages: { ...site, source: { branch: 'main', path: '/docs' } } },
    { siteFiles: { 'index.html': '<h1>外部首页</h1>' } },
    { siteFiles: { 'index.html': galleryDocument([]).replace('id="catalog">[]', 'id="catalog">bad') } },
    { siteFiles: { 'cafe/index.html': 'other' } },
    { truncatedPages: true },
    { newer: true },
  ]) {
    Object.assign(remote, { pages: site, siteFiles: {}, truncatedPages: false, newer: false }, problem)
    const receipt = await (await post(pagesInput)).json()
    assert.equal(receipt.previewUrl, null)
    assert.ok(receipt.pagesError)
    assert.ok(calls.every((c) => c.action.startsWith('GET ')))
  }
})

test('拒绝无效的链接路径和重复的项目 ID', () => {
  const good = { id: 'a', title: '标题', description: '' }
  assert.throws(() => galleryDocument([{ ...good, id: '../' }]))
  assert.throws(() => galleryDocument([good, good]))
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
