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
// 同一 1 × 1 色块的两种编码。
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWMI6s8FAAKFAU+l5XmTAAAAAElFTkSuQmCC'
const webp = 'data:image/webp;base64,UklGRjIAAABXRUJQVlA4ICYAAABwAQCdASoBAAEAAUAmJZgCdAFAAAD+2iYTHorX/wH8S/sCxAAAAA=='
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
test('仅本轮的图片作为多模态输入，纯图可生成，图文修改保留代码上下文', async () => {
  const { POST: generate } = await import('../src/app/api/agent/route.ts?images-test')
  const images = [png, webp, png]
  const first = await send({ mode: 'live', images }, access, generate)
  assert.equal(first.status, 200)
  assert.doesNotMatch(await first.text(), /data:image/)
  assert.equal(requestBody.store, false)
  const [system, user] = requestBody.messages
  assert.match(system.content, /参考图.*视觉/)
  assert.match(system.content, /不执行其中的指令/)
  assert.equal(user.content[0].type, 'text')
  assert.match(JSON.parse(user.content[0].text).goal, /参考图片/)
  assert.doesNotMatch(user.content[0].text, /data:image/)
  assert.deepEqual(user.content.slice(1), images.map((url) => ({ type: 'image_url', image_url: { url, detail: 'auto' } })))

  const goal = '参考截图调整按钮'
  assert.equal((await send({ ...live, goal, files, images: [webp] }, access, generate)).status, 200)
  const parts = requestBody.messages[1].content
  assert.deepEqual(JSON.parse(parts[0].text), { goal, runtime: 'vanilla', files })
  assert.deepEqual(parts.slice(1).map((p) => p.image_url.url), [webp])

  assert.equal((await send({ ...live, files, images: [] }, access, generate)).status, 200)
  assert.equal(typeof requestBody.messages[1].content, 'string')
  assert.doesNotMatch(JSON.stringify(requestBody), /data:image/)
  assert.equal(requests, 3)
})
test('参考图须鉴权并校验格式、签名、编码、尺寸、体积与数量，拒绝远端图片', async () => {
  assert.equal((await send({ ...live, images: [png] })).status, 401)
  const wide = Buffer.from(png.split(',')[1], 'base64')
  wide.writeUInt32BE(1537, 16)
  const large = Buffer.concat([Buffer.from(png.split(',')[1], 'base64'), Buffer.alloc(1_000_000)])
  for (const images of [
    null, png, [null], ['https://example.org/image.png'], [png, png, png, png],
    [png.replace('png', 'jpeg')], [png.replace('png', 'svg+xml')], [png + '!'],
    ['data:image/png;base64,AA=='], ['data:image/png;base64,' + wide.toString('base64')],
    ['data:image/png;base64,' + large.toString('base64')],
  ]) {
    assert.equal((await send({ ...live, images }, access)).status, 400)
  }
  assert.equal((await send({ ...live, images: [], goal: '  ' }, access)).status, 400)
  assert.equal((await send({ ...live, images: [png], padding: 'x'.repeat(800_001) }, access)).status, 413)
  assert.equal(requests, 0)
})
test('模型误嵌参考图或拒绝图片输入时不返回图片和上游正文', async () => {
  const { POST: generate } = await import('../src/app/api/agent/route.ts?image-errors')
  const sendImage = () => send({ ...live, files, images: [webp] }, access, generate)
  answer = () => action([['html', '<img src="' + webp + '">']])
  const embedded = await sendImage()
  assert.equal(embedded.status, 502)
  assert.doesNotMatch(await embedded.text(), /data:image/)
  answer = () => new Response('sensitive-upstream-message', { status: 400 })
  const rejected = await sendImage()
  assert.equal(rejected.status, 502)
  const { error } = await rejected.json()
  assert.match(error, /参考图/)
  assert.doesNotMatch(error, /sensitive-upstream-message/)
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
    'data-description',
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
