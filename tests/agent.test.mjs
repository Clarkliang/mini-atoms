import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { POST } from '../src/app/api/agent/route.ts'

// 本文件在独立测试进程运行。始终覆盖凭据并替换 fetch，不需要网络或真实密钥。
const access = randomBytes(24).toString('hex')
const dummyKey = randomBytes(24).toString('hex')
let requests = 0
let answer
let requestBody
globalThis.fetch = async (url, init) => {
  requests++
  assert.equal(url, 'https://api.openai.com/v1/chat/completions')
  assert.equal(init.headers.Authorization, 'Bearer ' + dummyKey)
  assert(!init.body.includes(access))
  assert(!init.body.includes(dummyKey))
  requestBody = JSON.parse(init.body)
  assert.equal(requestBody.tool_choice.function.name, 'write_files')
  return answer()
}
const live = { mode: 'live', goal: '制作一个计数器', files: null }
const files = { html: '<button>1</button>', css: '', js: '' }
const action = (entries, runtime) =>
  Response.json({
    choices: [
      {
        message: {
          tool_calls: [
            {
              function: {
                name: 'write_files',
                arguments: JSON.stringify({
                  runtime,
                  summary: '完成',
                  files: entries.map(([name, content]) => ({ name, content })),
                }),
              },
            },
          ],
        },
      },
    ],
  })
function send(data, token = '', handler = POST) {
  const req = new Request('http://localhost/api/agent', {
    method: 'POST',
    body: JSON.stringify(data),
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer ' + token,
    },
  })
  return handler(req)
}
test.beforeEach(() => {
  Object.assign(process.env, {
    AGENT_MODE: 'live',
    OPENAI_API_KEY: dummyKey,
    DEMO_ACCESS_CODE: access,
    OPENAI_MODEL: 'gpt-5.4-mini',
  })
  delete process.env.IS_PULL_REQUEST
  requests = 0
  answer = () => action(Object.entries(files))
})

test('无凭据样例，两份内容各自可辨，模拟两杯和空单', async () => {
  delete process.env.OPENAI_API_KEY
  delete process.env.DEMO_ACCESS_CODE
  delete process.env.AGENT_MODE
  for (const version of [1, 2]) {
    const r = await send({ mode: 'sample', version })
    assert.equal(r.status, 200)
    const result = await r.json()
    assert.equal(result.mode, 'sample')
    assert.equal(result.runtime, 'vanilla')
    const app = Object.fromEntries(result.files.map((f) => [f.name, f.content]))
    assert.equal(app.html.includes('外带'), version === 2)
    const nodes = Object.fromEntries([...app.html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => [id, {}]))
    let opened = false
    nodes.order.showModal = () => {
      opened = true
    }
    nodes.order.close = () => {
      opened = false
    }
    nodes.again.focus = () => {}
    for (const source of Object.values(app)) assert.ok(source.length <= 40000)
    // 只执行代码库内受信的测试样例。浏览器中生成的代码必须进隔离预览。
    const { runInNewContext } = await import('node:vm')
    runInNewContext(app.js, { document: { getElementById: (k) => nodes[k] } }, { timeout: 500 })
    assert.equal(nodes.checkout.disabled, true)
    nodes.more.onclick()
    nodes.more.onclick()
    assert.equal(nodes.total.textContent, '合计 ¥56')
    if (version === 2) {
      nodes.pack.checked = true
      nodes.pack.onchange()
      assert.equal(nodes.total.textContent, '合计 ¥58')
    }
    nodes.less.onclick()
    nodes.less.onclick()
    assert.equal(nodes.total.textContent, '合计 ¥0')
    assert.equal(nodes.checkout.disabled, true)
    nodes['more-1'].onclick()
    nodes['more-2'].onclick()
    assert.equal(nodes.total.textContent, version === 2 ? '合计 ¥54' : '合计 ¥52')
    assert.equal(nodes.checkout.disabled, false)
    nodes.checkout.onclick()
    assert.equal(opened, true)
    assert.equal(nodes.line0.hidden, true)
    assert.equal(nodes.line1.hidden, false)
    nodes.back.onclick()
    assert.equal(opened, false)
    nodes.checkout.onclick()
    nodes.confirm.onclick()
    assert.equal(nodes.complete.hidden, false)
    nodes.again.onclick()
    assert.equal(nodes.total.textContent, '合计 ¥0')
    assert.equal(opened, false)
  }
  assert.equal(requests, 0)
})
test('默认模式和预览分支不调用模型，即使环境中误配了密钥', async () => {
  delete process.env.AGENT_MODE
  assert.equal((await send(live, access)).status, 403)
  process.env.AGENT_MODE = 'live'
  process.env.IS_PULL_REQUEST = 'true'
  assert.equal((await send(live, access)).status, 403)
  assert.equal(requests, 0)
})
test('真实模式拒绝未授权和错误配置', async () => {
  assert.equal((await send(live)).status, 401)
  assert.equal((await send(live, 'a'.repeat(48))).status, 401)
  delete process.env.DEMO_ACCESS_CODE
  assert.equal((await send(live, access)).status, 503)
  process.env.DEMO_ACCESS_CODE = access
  delete process.env.OPENAI_API_KEY
  assert.equal((await send(live, access)).status, 503)
  assert.equal(requests, 0)
})
test('拒绝超限输入和隐式切换模式', async () => {
  assert.equal((await send({ goal: 'test' }, access)).status, 400)
  assert.equal((await send({ ...live, goal: 'a'.repeat(3001) }, access)).status, 400)
  assert.equal((await send({ ...live, goal: 'a'.repeat(800001) }, access)).status, 413)
  for (const runtime of ['vue', null, ['react']])
    assert.equal((await send({ ...live, runtime }, access)).status, 400)
  assert.equal(requests, 0)
})
test('工具调用的首次完整输出和二次局部修改', async () => {
  const r = await send({ ...live, baseURL: 'https://example.invalid' }, access)
  assert.equal(r.status, 200)
  const data = await r.json()
  assert.equal(data.mode, 'live')
  assert.equal(data.runtime, 'vanilla')
  assert.equal(data.files.length, 3)
  answer = () => action([['js', 'const count = 1;']])
  const edit = await send({ ...live, files, diagnostic: 'missing count' }, access)
  assert.equal((await edit.json()).files.length, 1)
  assert.equal(requests, 2)
})
test('React 运行环境随增量修改和诊断传递，旧结果可推断，非法工具值被拒绝', async () => {
  const { POST: generate } = await import('../src/app/api/agent/route.ts?runtime-test')
  const goal = '用 React 做一个计数器'
  const app = {
    html: '<div id="app"><h1>计数器</h1></div>',
    css: '',
    js: 'ReactDOM.createRoot(document.getElementById("app")).render(React.createElement("button", null, 0))',
  }
  answer = () => action(Object.entries(app), 'react')
  const first = await send({ ...live, goal }, access, generate)
  assert.equal((await first.json()).runtime, 'react')
  const tool = requestBody.tools[0].function
  assert.equal(tool.strict, true)
  assert.ok(tool.parameters.required.includes('runtime'))
  assert.deepEqual(tool.parameters.properties.runtime.enum, ['vanilla', 'react'])
  const system = requestBody.messages[0].content
  for (const term of [
    'React.createElement',
    'ReactDOM.createRoot',
    'JSX',
    'preventDefault',
    'prompt',
    '<dialog>',
    'fetch',
    'HTTPS',
    'CORS',
    'credentials: "omit"',
    '禁止嵌入密钥',
    'response.ok',
    '重试',
    'localStorage',
    'sessionStorage',
    '按项目保存在当前浏览器的 IndexedDB',
    '不能用初始值覆盖历史数据',
    'mini-atoms-storage-error',
    '读取和写入都要用 try/catch',
    '继续渲染',
  ])
    assert.ok(system.includes(term), term)

  answer = () => action([['css', 'button { color: red }']], 'vanilla')
  const edit = await send({ ...live, files: app, diagnostic: '颜色不清楚' }, access, generate)
  assert.equal((await edit.json()).runtime, 'react')
  assert.deepEqual(JSON.parse(requestBody.messages[1].content), {
    goal: live.goal,
    runtime: 'react',
    files: app,
    diagnostic: '颜色不清楚',
  })

  answer = () => action(Object.entries(app))
  const legacy = await send({ ...live, goal }, access, generate)
  assert.equal((await legacy.json()).runtime, 'react')
  answer = () => action([['js', app.js]])
  const repair = await send({ ...live, files: app, runtime: 'react' }, access, generate)
  assert.equal((await repair.json()).runtime, 'react')
  assert.equal(JSON.parse(requestBody.messages[1].content).runtime, 'react')

  answer = () => action([['css', '']], 'unknown')
  assert.equal((await send({ ...live, files: app }, access, generate)).status, 502)
  assert.equal(requests, 5)
})
test('拦截不完整的工具结果、非白名单文件名，丢弃上游错误正文', async () => {
  answer = () => action([['html', '<p>仅一个文件</p>']])
  assert.equal((await send(live, access)).status, 502)
  answer = () => action([['other', 'ignore']])
  assert.equal((await send({ ...live, files }, access)).status, 502)
  answer = () => new Response('sensitive-upstream-message', { status: 429 })
  const r = await send(live, access)
  assert.equal(r.status, 429)
  assert(!(await r.text()).includes('sensitive-upstream-message'))
})
test('模型不可用时只提供配置指引，不回显上游正文或擅自换模型', async () => {
  answer = () =>
    Response.json({ error: { code: 'model_not_found', message: 'private-provider-error' } }, { status: 404 })
  const r = await send(live, access)
  assert.equal(r.status, 502)
  const { error } = await r.json()
  assert.match(error, /model_not_found.*OPENAI_MODEL/)
  assert.doesNotMatch(error, /private-provider-error/)
  assert.equal(requests, 1)
})
test('独立实例达到每分钟六次上限后不再请求模型', async () => {
  const { POST: isolated } = await import('../src/app/api/agent/route.ts?rate-test')
  const once = () =>
    isolated(
      new Request('http://localhost/api/agent', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + access },
        body: JSON.stringify(live),
      }),
    )
  for (let i = 0; i < 6; i++) assert.equal((await once()).status, 200)
  assert.equal((await once()).status, 429)
  assert.equal(requests, 6)
})
