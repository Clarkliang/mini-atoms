import assert from 'node:assert/strict'
import test from 'node:test'
import { randomBytes } from 'node:crypto'
import { chromium } from 'playwright'

const url = process.env.STUDIO_URL
const fake = () => randomBytes(24).toString('hex')
const access = fake(),
  owner = fake()
const html = '<button id="count">0</button>'
const js =
  'document.getElementById("count").onclick = function(){ this.textContent = Number(this.textContent)+1 }'
const files = (data) => Object.entries(data).map(([name, content]) => ({ name, content }))

test('模拟实时工具调用、增量修改、启动修复、停止、重试、发布和导入', { timeout: 60_000 }, async () => {
  assert.ok(url?.startsWith('http://127.0.0.1:'))
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1310, height: 820 } })
    page.setDefaultTimeout(8000)
    const requests = [],
      published = [],
      errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    let action = 'first',
      release
    await page.route('**/*', async (route) => {
      const request = route.request()
      const target = new URL(request.url())
      if (target.origin !== url) return route.abort()
      if (request.method() === 'GET') return route.continue()
      const body = request.postDataJSON()
      if (target.pathname === '/api/agent') {
        if (request.headers().authorization !== 'Bearer ' + access) errors.push('bad agent credentials')
        requests.push(body)
        if (action === 'wait')
          await new Promise((resolve) => {
            release = resolve
          })
        if (action === 'error') return route.fulfill({ status: 502, json: { error: '模拟服务失败' } })
        const result =
          action === 'first'
            ? { html, css: '', js }
            : action === 'break' && !body.diagnostic
              ? { js: 'throw new Error("测试启动错误")' }
              : { js: js.replace('+1', '+2') }
        return route
          .fulfill({ json: { mode: 'live', summary: '计数器', files: files(result) } })
          .catch(() => {})
      }
      if (target.pathname === '/api/github/sync') {
        if (request.headers().authorization === 'Bearer ' + access)
          return route.fulfill({ status: 401, json: { error: '请核对 ATOMS_SYNC_CODE 的值。' } })
        if (request.headers().authorization !== 'Bearer ' + owner) errors.push('bad publish credentials')
        published.push(body)
        const changed = published.length === 1
        const repo = 'https://github.com/test-owner/mini-atoms-projects'
        const commit = 'b'.repeat(40)
        return route.fulfill({
          json: {
            changed,
            tree: 'a'.repeat(40),
            commit,
            commitUrl: changed ? repo + '/commit/' + commit : null,
            folderUrl: repo + '/tree/' + commit + '/projects/' + body.projectId,
            previewUrl: 'https://test-owner.github.io/mini-atoms-projects/' + body.projectId + '/',
          },
        })
      }
      return route.abort()
    })
    const btn = (name) => page.getByRole('button', { name, exact: true })
    const preview = page.frameLocator('div:not([inert]) > iframe[title="应用预览"]').locator('#count')
    const prompt = page.getByLabel('描述修改需求')
    const send = async (txt) => {
      await prompt.fill(txt)
      await btn('发送修改').click()
    }
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.getByLabel('描述应用').fill('测试计数器')
    await btn('生成应用').click()
    await page.getByPlaceholder('输入 DEMO_ACCESS_CODE').fill(access)
    await btn('确认并生成').click()
    await preview.click()
    assert.equal(await preview.innerText(), '1')
    const shot = { name: 'counter.png', mimeType: 'image/png', buffer: await preview.screenshot() }
    const attach = async () => {
      await page.locator('.composer input[type=file]').setInputFiles(shot)
      await btn('移除参考图 1').waitFor()
    }
    action = 'break'
    await attach()
    await send('每次加 2')
    await btn('查看版本 2').waitFor()
    assert.equal(requests.length, 3)
    assert.equal(requests[1].files.js, js)
    assert.equal(requests[1].images.length, 1)
    assert.equal(requests[2].images, undefined)
    assert.match(requests[2].diagnostic, /测试启动错误/)
    await preview.click()
    assert.equal(await preview.innerText(), '2')
    action = 'wait'
    await attach()
    await send('取消这条')
    await btn('停止生成').waitFor()
    await page.waitForFunction(() => document.querySelector('.progress') !== null)
    await btn('停止生成').click()
    release?.()
    await btn('发送修改').waitFor()
    await btn('移除参考图 1').click()
    assert.equal(requests.filter((r) => r.goal === '取消这条').length, 1)
    assert.equal(await preview.innerText(), '2')
    action = 'error'
    await send('保留原有界面')
    await page.getByText('模拟服务失败', { exact: false }).waitFor()
    assert.equal(requests[3].images.length, 1)
    assert.equal(requests[4].images, undefined)
    assert.deepEqual(
      requests.map((r) => r.goal),
      ['测试计数器', '每次加 2', '每次加 2', '取消这条', '保留原有界面'],
    )
    assert.equal(await preview.innerText(), '2')
    action = 'ok'
    await btn('重新尝试').click()
    await btn('查看版本 3').waitFor()
    await btn('发布到 GitHub').click()
    const password = page.getByPlaceholder('输入 ATOMS_SYNC_CODE')
    const dialog = page.getByRole('dialog', { name: '发布到 GitHub' })
    const appLink = dialog.getByRole('link', { name: '打开应用' })
    await dialog.getByText(/GitHub Pages 会将应用列入公开的应用广场/).waitFor()
    assert.equal(await appLink.count(), 0)
    await dialog.getByText(/\.env\.local/).waitFor()
    await password.fill('ATOMS_SYNC_CODE=' + owner)
    await btn('公开发布').click()
    await dialog.getByRole('alert').filter({ hasText: '只粘贴口令值' }).waitFor()
    assert.equal(await password.inputValue(), '')
    await password.fill(access)
    page.once('dialog', (d) => d.accept())
    await btn('公开发布').click()
    await dialog.getByRole('alert').filter({ hasText: 'ATOMS_SYNC_CODE' }).waitFor()
    assert.equal(await password.inputValue(), '')
    await password.fill(owner)
    assert.equal(await dialog.getByRole('alert').count(), 0)
    page.once('dialog', (d) => d.dismiss())
    await btn('公开发布').click()
    assert.equal(published.length, 0)
    await page.getByPlaceholder('输入 ATOMS_SYNC_CODE').fill(owner)
    page.once('dialog', (d) => d.accept())
    await btn('公开发布').click()
    await page.getByText('已发布到 GitHub').waitFor()
    assert.equal(published.length, 1)
    assert.equal(published[0].baseTree, null)
    assert.equal(published[0].confirmedPublicRepo, 'test-owner/mini-atoms-projects')
    assert.deepEqual(Object.keys(published[0].files), ['html', 'css', 'js'])
    const previewUrl = 'https://test-owner.github.io/mini-atoms-projects/' + published[0].projectId + '/'
    assert.equal(published[0].confirmedPagesUrl, previewUrl)
    assert.equal(await appLink.getAttribute('href'), previewUrl)
    assert.equal(
      await dialog.getByRole('link', { name: '应用广场' }).getAttribute('href'),
      'https://test-owner.github.io/mini-atoms-projects/',
    )
    assert.equal(await appLink.getAttribute('target'), '_blank')
    await dialog.getByRole('link', { name: '查看提交' }).waitFor()
    await page.setViewportSize({ width: 360, height: 780 })
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
    // 仅在测试页面记录复制结果，不访问系统剪贴板。
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text) => {
            window.copiedAddress = text
          },
        },
      })
    })
    await btn('复制地址').click()
    await btn('已复制').waitFor()
    assert.equal(await page.evaluate(() => window.copiedAddress), previewUrl)
    assert.equal(await dialog.getByRole('alert').count(), 0)
    await page.setViewportSize({ width: 1310, height: 820 })
    await btn('关闭').click()
    await page.reload({ waitUntil: 'networkidle' })
    await btn('发布到 GitHub').getByText('已发布', { exact: true }).waitFor()
    await btn('发布到 GitHub').click()
    assert.equal(await page.getByPlaceholder('输入 ATOMS_SYNC_CODE').inputValue(), '')
    await dialog.getByText('上次公开的应用').waitFor()
    assert.equal(await appLink.getAttribute('href'), previewUrl)
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined })
    })
    await btn('复制地址').click()
    await dialog.getByRole('alert').filter({ hasText: '手动复制' }).waitFor()
    await dialog.getByText(previewUrl, { exact: true }).waitFor()
    assert.equal(published.length, 1)
    await page.getByPlaceholder('输入 ATOMS_SYNC_CODE').fill(owner)
    page.once('dialog', (d) => d.accept())
    await btn('公开发布').click()
    await dialog.getByText('当前源码与远端一致').waitFor()
    assert.equal(await appLink.getAttribute('href'), previewUrl)
    assert.equal(await dialog.getByRole('alert').count(), 0)
    assert.equal(published.length, 2)
    assert.deepEqual(published[1], { ...published[0], baseTree: 'a'.repeat(40) })
    const folder = await dialog.getByRole('link', { name: '查看项目' }).getAttribute('href')
    assert.ok(folder.endsWith('/projects/' + published[0].projectId))
    assert.ok([access, owner].every((s) => !JSON.stringify([published, requests]).includes(s)))
    await btn('关闭').click()
    const saved = page.waitForEvent('download')
    await btn('导出源码').click()
    const dl = await saved
    await btn('返回首页').click()
    assert.equal(await btn('导入项目').count(), 0)
    await btn('我的项目').click()
    await btn('导入项目').click()
    const chooser = page.waitForEvent('filechooser')
    await btn('选择文件').click()
    await (
      await chooser
    ).setFiles({
      name: 'counter.json',
      mimeType: 'application/json',
      buffer: await (await import('node:fs/promises')).readFile(await dl.path()),
    })
    await btn('信任并运行').click()
    await preview.click()
    assert.equal(await preview.innerText(), '2')
    // 浏览器可能在移除失败候选前转发这条异常。上面已单独断言诊断内容及修复请求次数。
    assert.deepEqual(
      errors.filter((message) => message !== '测试启动错误'),
      [],
    )
    assert.ok(errors.length <= 1)
  } finally {
    await browser.close()
  }
})

test('从广场或应用地址导入前先确认，导入后保留原项目', { timeout: 40_000 }, async (t) => {
  assert.ok(url?.startsWith('http://127.0.0.1:'))
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(8000)
  const site = 'https://test-owner.github.io/mini-atoms-projects/'
  const catalog = [{ id: 'counter', title: '计数器', description: '点击加一' }]
  // 旧版 Pages 仅提供单页 HTML，未在站点公开单独的 source.json。
  const frame = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<link rel="stylesheet" href="data:text/css;charset=utf-8;base64,">
<script defer src="data:text/javascript;charset=utf-8;base64,${Buffer.from(js).toString('base64')}"></script>
</head><body>${html}</body></html>`
  const srcdoc = frame.replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  const pages = new Map([
    [
      site,
      `<!doctype html>\n<!-- mini-atoms-gallery:v1 -->\n<script type="application/json" id="catalog">${JSON.stringify(catalog)}</script>`,
    ],
    [
      site + 'counter/',
      `<!doctype html>\n<!-- mini-atoms:counter -->\n<html><head><title>计数器</title></head><body><iframe title="计数器" sandbox="allow-scripts allow-forms" srcdoc="${srcdoc}"></iframe></body></html>\n`,
    ],
  ])
  const unexpected = []
  await page.route('**/*', (route) => {
    const req = route.request()
    const target = new URL(req.url())
    if (req.method() === 'GET' && !req.headers().authorization) {
      if (target.origin === url) return route.continue()
      const body = pages.get(target.origin + target.pathname)
      if (body)
        return route.fulfill({
          body,
          contentType: 'text/html',
          headers: { 'Access-Control-Allow-Origin': '*' },
        })
    }
    unexpected.push(req.method() + ' ' + target.origin + target.pathname)
    return route.abort()
  })
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const preview = page.frameLocator('div:not([inert]) > iframe[title="应用预览"]').locator('#count')
  const published = async () => {
    await btn('我的项目').click()
    await btn('导入项目').click()
    await btn('已发布的应用').click()
    await btn('导入 计数器').waitFor()
  }
  await page.goto(url, { waitUntil: 'networkidle' })
  await published()
  await btn('导入 计数器').click()
  await btn('信任并运行').waitFor()
  assert.equal(await page.locator('iframe[title="应用预览"]').count(), 0)
  await btn('信任并运行').click()
  await preview.click()
  assert.equal(await preview.innerText(), '1')
  const original = page.url()
  assert.match(original, /#project\/[\da-f-]+$/)
  assert.equal(await btn('导入项目').count(), 0)
  await btn('返回首页').click()
  await btn('我的项目').click()
  await btn('导入项目').click()
  await btn('关闭').click()
  await page.getByRole('dialog', { name: '我的项目' }).waitFor()
  await btn('关闭').click()
  await published()
  const input = page.getByLabel('应用链接或项目 ID')
  await input.fill('https://example.invalid/mini-atoms-projects/counter/')
  if (await btn('读取源码').isEnabled()) {
    await btn('读取源码').click()
    await page.getByRole('dialog').getByRole('alert').filter({ hasText: '应用链接或项目 ID' }).waitFor()
  }
  await input.fill(site + 'counter/')
  await btn('读取源码').click()
  await btn('信任并运行').waitFor()
  assert.equal(page.url(), url + '/')
  assert.equal(await preview.count(), 0)
  await btn('信任并运行').click()
  await page.waitForURL((u) => u.href !== original && u.hash.startsWith('#project/'))
  assert.equal(await preview.innerText(), '0')
  await btn('返回首页').click()
  await btn('我的项目').click()
  const copies = page.getByRole('dialog', { name: '我的项目' }).getByRole('button', { name: /v1 ·/ })
  await copies.nth(1).waitFor()
  assert.equal(await copies.count(), 2)
  assert.deepEqual(unexpected, [])
})
