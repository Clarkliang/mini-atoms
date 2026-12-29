import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { request } from 'node:http'
import { crc32, deflateSync } from 'node:zlib'
import test from 'node:test'
import { createApiServer } from '../src/server/api.ts'

// 仅通过回环地址访问真实 HTTP 服务，拦截处理器的所有外部请求。
const origin = 'https://clarkliang.github.io'
const repo = 'test-owner/mini-atoms-projects'
const dummy = () => randomBytes(24).toString('hex')
const viewer = dummy()
const owner = dummy()
const live = JSON.stringify({ mode: 'live', goal: '测试' })
const http = globalThis.fetch
let server, base
test.before(async () => {
  Object.assign(process.env, {
    ATOMS_WEB_ORIGIN: origin,
    AGENT_MODE: 'live',
    OPENAI_API_KEY: dummy(),
    DEMO_ACCESS_CODE: viewer,
    ATOMS_SYNC_CODE: owner,
    GITHUB_TOKEN: dummy(),
    ATOMS_GITHUB_REPO: repo,
    IS_PULL_REQUEST: 'false',
    CI: '',
    GITHUB_ACTIONS: '',
  })
  globalThis.fetch = async () => {
    throw new Error('测试不访问外部服务')
  }
  server = createApiServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = 'http://127.0.0.1:' + server.address().port
})
test.after(() => {
  server.close()
  server.closeAllConnections()
})

function post(path, token, body, options = {}) {
  return http(base + path, {
    method: 'POST',
    headers: { Origin: origin, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body,
    ...options,
  })
}

test('必须配置单个 HTTPS 源，联调仅允许指定端口的 127.0.0.1', () => {
  try {
    delete process.env.ATOMS_WEB_ORIGIN
    assert.throws(createApiServer, /ATOMS_WEB_ORIGIN/)
    for (const value of [
      '*',
      'null',
      'http://example.org',
      origin + '/mini-atoms/',
      origin + ',https://a.com',
      'https://*.github.io',
      'https://name@github.io',
      'http://127.0.0.1:0',
      'http://127.0.0.2:3211',
    ]) {
      process.env.ATOMS_WEB_ORIGIN = value
      assert.throws(createApiServer, /ATOMS_WEB_ORIGIN/)
    }
    process.env.ATOMS_WEB_ORIGIN = 'http://127.0.0.1:3211'
    assert.equal(createApiServer().listening, false)
  } finally {
    process.env.ATOMS_WEB_ORIGIN = origin
  }
})

test('健康探测只公开功能开关和仓库名，服务不提供工作台或其他路径', async () => {
  const probe = await http(base + '/api/capabilities')
  assert.equal(probe.status, 200)
  assert.equal(probe.headers.get('access-control-allow-origin'), null)
  assert.deepEqual(await probe.json(), { live: true, repo })
  const status = await http(base + '/api/capabilities', { headers: { origin } })
  assert.equal(status.headers.get('access-control-allow-origin'), origin)
  assert.equal(status.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await status.json(), { live: true, repo })
  assert.equal((await http(base + '/')).status, 404)
  assert.equal((await http(base + '/api/agent')).status, 405)
  assert.equal((await post('/api/capabilities', viewer, '{}')).status, 405)
})

test('Render 预览环境隐藏两项能力并拒绝有效口令', async () => {
  process.env.IS_PULL_REQUEST = 'true'
  try {
    const status = await http(base + '/api/capabilities', { headers: { origin } })
    assert.deepEqual(await status.json(), { live: false, repo: '' })
    assert.equal((await post('/api/agent', viewer, live)).status, 403)
    assert.equal((await post('/api/github/sync', owner, '{}')).status, 403)
  } finally {
    process.env.IS_PULL_REQUEST = 'false'
  }
})

test('预检只放行指定源和请求头，实际请求也会检查来源', async () => {
  for (const path of ['/api/agent', '/api/github/sync']) {
    const headers = {
      origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization, content-type',
    }
    const res = await http(base + path, { method: 'OPTIONS', headers })
    assert.equal(res.status, 204)
    assert.equal(res.headers.get('access-control-allow-origin'), origin)
    assert.equal(res.headers.get('access-control-allow-credentials'), null)
    assert.equal(res.headers.get('access-control-allow-methods'), 'POST')
    assert.equal(res.headers.get('access-control-allow-headers'), 'Authorization, Content-Type')
    assert.equal(res.headers.get('vary'), 'Origin')
    headers['Access-Control-Request-Headers'] = 'x-other'
    assert.equal((await http(base + path, { method: 'OPTIONS', headers })).status, 403)
    for (const bad of ['null', origin + '.invalid', 'https://other.github.io']) {
      for (const method of ['OPTIONS', 'POST']) {
        const denied = await http(base + path, { method, headers: { origin: bad } })
        assert.equal(denied.status, 403)
        assert.equal(denied.headers.get('access-control-allow-origin'), null)
      }
    }
  }
})

test('两个接口分别鉴权，允许前端读取业务错误，非浏览器请求同样需要口令', async () => {
  const sample = await post('/api/agent', '', JSON.stringify({ mode: 'sample', version: 1 }))
  assert.equal((await sample.json()).mode, 'sample')
  for (const res of [
    await post('/api/agent', owner, live),
    await post('/api/github/sync', viewer, '{}'),
  ]) {
    assert.equal(res.status, 401)
    assert.equal(res.headers.get('access-control-allow-origin'), origin)
    assert.ok((await res.json()).error)
  }
  assert.equal((await post('/api/github/sync', owner, '{}')).status, 400)
  assert.equal((await http(base + '/api/github/sync', { method: 'POST' })).status, 401)
})

test('声明长度和分块上传均限制未附图的请求，Agent 另设 5 MB 硬上限', async () => {
  // 超过接口硬上限时，服务读完请求头就会返回 413 并关闭连接。
  // 只发送声明长度，避免客户端仍在写入大请求体时因连接关闭而丢失响应。
  async function declared(path, size) {
    const req = request(base + path, {
      method: 'POST', headers: { Origin: origin, 'Content-Length': size },
      signal: AbortSignal.timeout(5000),
    })
    req.end()
    const [res] = await once(req, 'response')
    res.resume()
    return { status: res.statusCode, headers: new Headers(res.headers) }
  }
  async function* chunks(limit) {
    yield 'x'.repeat(limit - 10_000)
    yield 'x'.repeat(10_001)
  }
  for (const [path, limit] of [['/api/agent', 800_000], ['/api/agent', 5_000_000], ['/api/github/sync', 800_000]]) {
    // Agent 的无图上限小于接口硬上限，必须发送实际内容才能完成校验。
    const fixed = path === '/api/agent' && limit === 800_000
      ? await post(path, viewer, 'x'.repeat(limit + 1))
      : await declared(path, limit + 1)
    const chunked = await post(path, viewer, chunks(limit), { duplex: 'half' })
    for (const res of [fixed, chunked]) {
      assert.equal(res.status, 413)
      assert.equal(res.headers.get('access-control-allow-origin'), origin)
    }
  }
})

test('独立 API 接受总量超过原上限的参考图，仅在鉴权通过后转交给模型', async (t) => {
  // 构造一张 512 × 480 的 RGBA 空白 PNG，保留原始像素大小以验证上传边界。
  function u32(n) {
    const result = Buffer.alloc(4)
    result.writeUInt32BE(n)
    return result
  }
  function chunk(name, bytes) {
    const body = Buffer.concat([Buffer.from(name), bytes])
    return Buffer.concat([u32(bytes.length), body, u32(crc32(body))])
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(512), u32(480), Buffer.from([8, 6, 0, 0, 0])])),
    chunk('IDAT', deflateSync(Buffer.alloc((512 * 4 + 1) * 480), { level: 0 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
  const image = 'data:image/png;base64,' + png.toString('base64')
  const images = [image, image, image]
  const body = JSON.stringify({ mode: 'live', goal: '参考布局', images })
  assert.ok(body.length > 3_900_000 && body.length < 5_000_000)
  const files = ['html', 'css', 'js'].map((name) => ({ name, content: name === 'html' ? '<p>完成</p>' : '' }))
  const fn = { name: 'write_files', arguments: JSON.stringify({ runtime: 'vanilla', summary: '完成', files }) }
  const model = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ choices: [{ message: { tool_calls: [{ function: fn }] } }] }),
  )
  assert.equal((await post('/api/agent', owner, body)).status, 401)
  assert.equal(model.mock.callCount(), 0)
  const result = await post('/api/agent', viewer, body)
  assert.equal(result.status, 200)
  assert.deepEqual((await result.json()).files, files)
  assert.equal(model.mock.callCount(), 1)
  const { messages } = JSON.parse(model.mock.calls[0].arguments[1].body)
  assert.deepEqual(messages[1].content.slice(1).map((p) => p.image_url.url), images)
})

test('客户端中断生成时会取消在途的模型请求', { timeout: 5000 }, async (t) => {
  const started = Promise.withResolvers()
  const cancelled = Promise.withResolvers()
  t.mock.method(globalThis, 'fetch', (_url, { signal }) => {
    started.resolve()
    signal.addEventListener('abort', () => cancelled.resolve(), { once: true })
    return cancelled.promise.then(() => {
      throw new Error('已取消')
    })
  })
  const controller = new AbortController()
  const pending = post('/api/agent', viewer, live, { signal: controller.signal })
  await started.promise
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  await cancelled.promise
})
