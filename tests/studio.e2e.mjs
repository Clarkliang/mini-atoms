// 先在另一个终端启动应用，再运行 STUDIO_URL=http://127.0.0.1:3210 node --test tests/studio.e2e.mjs
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const { chromium } = createRequire(import.meta.url)('playwright')
const studio = new URL(process.env.STUDIO_URL || 'http://127.0.0.1:3210')

test('首页示例 → 保留预览状态 → 外带升级 → 版本回看 → 刷新与重新打开', { timeout: 90_000 }, async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
  })
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 920 } })
    context.setDefaultTimeout(15_000)
    const blocked = []
    // 样例完全由浏览器运行。即使在已配置的服务上也不调用模型或发布。
    await context.route('**/*', (route) => {
      const request = route.request()
      const { origin, pathname } = new URL(request.url())
      if (origin !== studio.origin) return route.abort()
      if (!pathname.startsWith('/api/') && ['GET', 'HEAD'].includes(request.method())) return route.continue()
      blocked.push(request.method() + ' ' + pathname)
      return route.abort()
    })

    const page = await context.newPage()
    const button = (name) => page.getByRole('button', { name, exact: true })
    // 启动检查期间，旧预览旁还会短暂存在一个 inert 的候选容器。
    const preview = page.frameLocator('div:not([inert]) > iframe[title="应用预览"]')
    const takeaway = preview.locator('label[for="pack"]')
    const total = preview.locator('#total')
    async function twoLattes() {
      await preview.locator('#more').click()
      await preview.locator('#more').click()
      assert.equal(await total.innerText(), '合计 ¥56')
    }

    await page.goto(studio.href)
    await button('体验示例').click()
    await twoLattes()
    assert.equal(await preview.locator('#pack').count(), 0)
    await button('代码').click()
    await total.waitFor({ state: 'hidden' })
    await button('预览').click()
    await total.waitFor({ state: 'visible' })
    assert.equal(await total.innerText(), '合计 ¥56')

    await button('体验外带升级').click()
    await takeaway.waitFor({ state: 'visible' })
    await twoLattes()
    await takeaway.click()
    assert.equal(await total.innerText(), '合计 ¥58')
    await button('代码').click()
    await button('对比版本').click()
    await page.locator('.sourceRow.add').first().waitFor()
    await button('预览').click()
    assert.equal(await total.innerText(), '合计 ¥58')
    await button('查看版本 1').click()
    await preview.locator('#pack').waitFor({ state: 'detached' })
    await total.waitFor({ state: 'visible' })
    assert.equal(await preview.locator('#pack').count(), 0)
    assert.equal(await total.innerText(), '合计 ¥0')

    // 回看不会更改项目 head，刷新和从项目列表重新进入都应恢复 v2。
    await page.reload()
    await takeaway.waitFor({ state: 'visible' })
    assert.equal(await total.innerText(), '合计 ¥0')
    await button('返回首页').click()
    await button('我的项目').click()
    const dialog = page.getByRole('dialog', { name: '我的项目' })
    await dialog.getByRole('button', { name: /MORI 咖啡点单.*v2/ }).click()
    await takeaway.waitFor({ state: 'visible' })
    assert.equal(await total.innerText(), '合计 ¥0')
    assert.deepEqual(blocked, [])
  } finally {
    await browser.close()
  }
})
