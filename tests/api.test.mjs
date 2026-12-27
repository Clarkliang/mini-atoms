import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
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

test('声明长度和分块上传都限制到 800,000 字节', async () => {
  async function* chunks() {
    yield 'x'.repeat(790000)
    yield 'x'.repeat(10001)
  }
  const fixed = await post('/api/agent', viewer, 'x'.repeat(800001))
  const chunked = await post('/api/agent', viewer, chunks(), { duplex: 'half' })
  for (const res of [fixed, chunked]) {
    assert.equal(res.status, 413)
    assert.equal(res.headers.get('access-control-allow-origin'), origin)
  }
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
