import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright'
import { createApiServer } from '../src/server/api.ts'

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp' }
const fake = () => randomBytes(24).toString('hex')

test('Pages 子路径和独立 API：断线重连、保留预览、跨域生成 React 应用与发布鉴权', { timeout: 60000 }, async (t) => {
  const web = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname
    const file = path.slice('/mini-atoms/'.length) || 'index.html'
    if (!path.startsWith('/mini-atoms/') || !types[extname(file)]) return res.writeHead(404).end()
    const bytes = await readFile(new URL('../out/' + file, import.meta.url)).catch(() => null)
    if (!bytes) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': types[extname(file)] }).end(bytes)
  })
  web.listen(0, '127.0.0.1')
  t.after(() => web.close())
  await once(web, 'listening')
  const origin = 'http://127.0.0.1:' + web.address().port
  const url = origin + '/mini-atoms/'
  const access = fake()
  Object.assign(process.env, {
    ATOMS_WEB_ORIGIN: origin, AGENT_MODE: 'live', OPENAI_API_KEY: fake(), DEMO_ACCESS_CODE: access,
    ATOMS_GITHUB_REPO: 'test-owner/mini-atoms-projects', GITHUB_TOKEN: fake(), ATOMS_SYNC_CODE: fake(),
    IS_PULL_REQUEST: 'false', CI: '', GITHUB_ACTIONS: '',
  })
  const api = createApiServer()
  const traffic = []
  api.on('request', (req) => traffic.push(req.method + ' ' + req.url))
  let calls = 0
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  t.after(() => browser.close())
  // 浏览器直连两个本地 HTTP 服务。只替换服务端访问外部模型的最后一步。
  t.mock.method(globalThis, 'fetch', async (target) => {
    assert.equal(target, 'https://api.openai.com/v1/chat/completions')
    calls++
    const files = [
      { name: 'html', content: '<div id="app"></div>' },
      { name: 'css', content: '' },
      {
        name: 'js',
        content: 'ReactDOM.createRoot(document.getElementById("app")).render(React.createElement("h1", null, "跨域生成成功"))',
      },
    ]
    const fn = { name: 'write_files', arguments: JSON.stringify({ runtime: 'react', summary: '完成', files }) }
    return Response.json({ choices: [{ message: { tool_calls: [{ function: fn }] } }] })
  })
  const page = await browser.newPage()
  page.setDefaultTimeout(10000)
  const events = []
  // page.route 会替浏览器处理预检，故只在顶层页面替换统计请求，保留真实业务 OPTIONS。
  await page.exposeFunction('collectTestBatch', (url, payload) => {
    assert.equal(url, 'https://eu.i.posthog.com/batch/')
    assert.equal(payload.api_key, 'phc_local_test_0123456789')
    events.push(...payload.batch)
  })
  await page.addInitScript(() => {
    if (window !== top) return
    const send = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      if (typeof input === 'string' && input.includes('.posthog.com/')) {
        await window.collectTestBatch(input, JSON.parse(init.body))
        return Response.json({ status: 1 })
      }
      return send(input, init)
    }
  })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const frame = page.frameLocator('div:not([inert]) > iframe[title="应用预览"]')
  const initial = await page.goto(url)
  // 静态首屏应直接给出需求输入框，即使服务随后被判定为离线。
  const html = await initial.text()
  assert.match(html, /aria-label="描述应用"/)
  assert.doesNotMatch(html, /aria-label="选择演示项目"|正在连接生成服务/)
  await btn('重新连接').waitFor()
  assert.ok(await page.evaluate(() => performance.getEntriesByType('resource').some(
    r => r.name.includes('/mini-atoms/_next/static/media/meadow.') && r.transferSize > 0,
  )))
  const ready = Promise.withResolvers()
  // 延后能力查询的应答，模拟用户已经开始操作时服务才唤醒。
  const handle = api.listeners('request')[0]
  api.removeListener('request', handle)
  api.on('request', async (req, res) => {
    if (req.url === '/api/capabilities') await ready.promise
    await handle(req, res)
  })
  api.listen(14321, '127.0.0.1')
  t.after(() => { api.close(); api.closeAllConnections() })
  await once(api, 'listening')
  // 控制浏览器时钟，避免 CI 机器的运行速度影响 1.5 秒边界。
  await page.clock.install()
  await page.clock.pauseAt(new Date(Date.now() + 60_000))
  const connecting = page.getByText(/正在连接生成服务/)
  const retry = page.waitForRequest('http://127.0.0.1:14321/api/capabilities')
  await btn('重新连接').click()
  await retry
  const prompt = page.getByLabel('描述应用')
  await prompt.fill('等待期间输入的需求')
  await page.clock.runFor(1499)
  assert.equal(await page.locator('.demoBox').isVisible(), false)
  assert.equal(await connecting.isVisible(), false)
  assert.ok(await btn('生成应用').isDisabled())
  await page.clock.runFor(2)
  await connecting.waitFor()
  assert.equal(await prompt.inputValue(), '等待期间输入的需求')
  await page.clock.resume()
  await btn('体验示例').click()
  await btn('体验外带升级').click()
  await frame.locator('label[for="pack"]').waitFor()
  await frame.locator('#more').click()
  ready.resolve()
  await btn('发布到 GitHub').click()
  assert.equal(await frame.locator('#total').innerText(), '合计 ¥28')
  await page.getByPlaceholder('输入 ATOMS_SYNC_CODE').fill(access)
  page.once('dialog', (d) => d.accept())
  await btn('公开发布').click()
  await page.getByRole('alert').filter({ hasText: 'ATOMS_SYNC_CODE' }).waitFor()
  await btn('取消').click()
  await btn('返回首页').click()
  await page.getByLabel('描述应用').fill('用 React 生成标题')
  await btn('生成应用').click()
  await page.getByPlaceholder('输入 DEMO_ACCESS_CODE').fill(access)
  await btn('确认并生成').click()
  await frame.getByText('跨域生成成功').waitFor()

  const received = () => events.some(e => e.event === 'generate_success' && e.properties.mode === 'live')
  for (let i = 0; i < 60 && !received(); i++) await page.waitForTimeout(50)
  assert.ok(received())
  const generation = events.find(e => e.event === 'generate_started' && e.properties.mode === 'live').properties
  assert.equal(generation.prompt, '用 React 生成标题')
  const result = events.find(e => e.event === 'generate_success' && e.properties.mode === 'live').properties
  assert.equal(result.trace_id, generation.trace_id)
  assert.equal(result.version, 1)
  assert.equal(result.runtime, 'react')
  assert.equal(result.prompt, undefined)
  // 在 React 接管前就开始逐帧检查，允许首页 DOM 存在，但不能闪现在项目上。
  await page.addInitScript(() => {
    if (window !== top) return
    window.homeFlashed = false
    function observe() {
      const home = document.querySelector('.home')
      if (home?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) window.homeFlashed = true
      if (!document.querySelector('iframe[title="应用预览"]')) requestAnimationFrame(observe)
    }
    requestAnimationFrame(observe)
  })
  await page.reload()
  await frame.getByText('跨域生成成功').waitFor()
  assert.equal(await page.evaluate(() => window.homeFlashed), false)
  for (const path of ['/api/agent', '/api/github/sync']) {
    assert.ok(traffic.includes('OPTIONS ' + path))
    assert.ok(traffic.includes('POST ' + path))
  }
  assert.ok(events.some(e => e.event === 'api_request' && e.properties.endpoint === '/api/capabilities' && e.properties.result === 'ok'))
  assert.ok(events.some(e => e.event === 'publish_failed'))
  assert.ok(events.every(e => !('$ip' in e.properties) && !('$geoip_disable' in e.properties)))
  assert.equal(JSON.stringify(events).includes(access), false)
  assert.equal(calls, 1)
  assert.deepEqual(errors, [])
})
