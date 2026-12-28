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
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const frame = page.frameLocator('div:not([inert]) > iframe[title="应用预览"]')
  await page.goto(url)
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
  await btn('重新连接').click()
  await btn('体验示例').click()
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
  for (const path of ['/api/agent', '/api/github/sync']) {
    assert.ok(traffic.includes('OPTIONS ' + path))
    assert.ok(traffic.includes('POST ' + path))
  }
  assert.equal(calls, 1)
  assert.deepEqual(errors, [])
})
