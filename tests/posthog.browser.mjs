import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright'
import { posthogConfig } from '../src/lib/posthog.ts'
import { withPageMetrics } from '../src/server/published-telemetry.ts'
import { pagesDocument } from '../src/lib/pages-document.ts'
import { galleryDocument, readGallery } from '../src/lib/pages-gallery.ts'
import { unpackPublished } from '../src/lib/published-source.ts'

const host = 'https://eu.i.posthog.com'
const token = 'phc_local_test_0123456789'
const root = 'https://clarkliang.github.io/mini-atoms-projects/'
const id = 'private-id'
const entry = { id, title: 'private-title', description: 'private-description' }
const app = { html: '<button>private-label</button>', css: '', js: '' }

test('未开启、配置不完整或目标不可信时不注入。地区解析需显式开启', () => {
  assert.equal(posthogConfig('phx_local_test_0123456789', host), null)
  assert.equal(posthogConfig(token, host + '.example.org'), null)
  assert.equal(posthogConfig(token, ''), null)
  assert.equal(posthogConfig(undefined, host), null)
  assert.equal(posthogConfig(token, host + '/').geoip, false)
  assert.equal(posthogConfig(token, host, '1').geoip, true)
  process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN = token
  process.env.NEXT_PUBLIC_POSTHOG_HOST = host
  process.env.ATOMS_POSTHOG_PUBLIC_PAGES = '0'
  const page = pagesDocument(id, app)
  assert.equal(withPageMetrics(page, 'published_app', root), page)
})

test('只有工作台正式域名与本机可初始化统计，其他站点不写访客标识、不发请求', async t => {
  Object.assign(process.env, {
    NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: token, NEXT_PUBLIC_POSTHOG_HOST: host, ATOMS_POSTHOG_PUBLIC_PAGES: '1',
  })
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  t.after(() => browser.close())
  const page = await browser.newPage()
  await page.addInitScript(() => {
    window.batches = []
    window.fetch = async (_, init) => window.batches.push(JSON.parse(init.body))
  })
  await page.route('**/*', route => {
    // 每个页面都匹配自己的发布来源，单独验证共用的采集白名单。
    const body = withPageMetrics('<html><body></body></html>', 'gallery', route.request().url())
    return route.fulfill({ contentType: 'text/html', body })
  })
  for (const [origin, expected] of [
    ['https://clarkliang.github.io', 'production'],
    ['http://localhost:3210', 'local'],
    ['http://127.0.0.1:3210', 'local'],
    ['http://[::1]:3210', 'local'],
    ['https://localhost:3210', 'local'],
    ['http://clarkliang.github.io', null],
    ['https://clarkliang.github.io:3210', null],
    ['https://clarkliang.github.io.example.com', null],
    ['https://other.clarkliang.github.io', null],
    ['https://other.github.io', null],
    ['https://localhost.example.com', null],
  ]) {
    await page.goto(origin + '/mini-atoms/')
    const result = await page.evaluate(() => {
      window.dispatchEvent(new Event('pagehide'))
      return {
        stored: Object.keys(localStorage).some(key => key.startsWith('mini-atoms:analytics:')),
        sent: window.batches.flatMap(b => b.batch.map(e => e.properties.environment)),
      }
    })
    assert.deepEqual(result, { stored: !!expected, sent: expected ? [expected] : [] }, origin)
  }
})

test('可选广场和成品访问统计不改变源码；无回放、搜索词或沙箱内部点击', async t => {
  Object.assign(process.env, {
    NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: token, NEXT_PUBLIC_POSTHOG_HOST: host,
    NEXT_PUBLIC_POSTHOG_GEOIP: '0', ATOMS_POSTHOG_PUBLIC_PAGES: '1',
  })
  const gallery = withPageMetrics(galleryDocument([entry]), 'gallery', root)
  const published = withPageMetrics(pagesDocument(id, app), 'published_app', root)
  assert.deepEqual(readGallery(gallery), [entry])
  assert.deepEqual(JSON.parse(unpackPublished(published, id).source).files, app)
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const events = []
  await page.route('**/*', async route => {
    const url = route.request().url()
    if (url === host + '/batch/') {
      const req = route.request()
      if (req.method() === 'POST') events.push(...req.postDataJSON().batch)
      return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { status: 1 } })
    }
    assert.ok(url.startsWith(root))
    return route.fulfill({ contentType: 'text/html', body: url === root ? gallery : published })
  })
  const flush = () => page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await page.goto(root)
  await page.getByRole('searchbox').fill('private-title')
  await page.locator('.card').click()
  await page.frameLocator('iframe').getByRole('button').click()
  await flush()
  await assertEventually(() => events.length === 3)
  assert.deepEqual(events.map(e => [e.event, e.properties.page]).sort(), [
    ['$pageview', 'gallery'], ['$pageview', 'published_app'], ['gallery_card_click', 'gallery'],
  ])
  assert.equal(new Set(events.map(e => e.properties.distinct_id)).size, 1)
  assert.equal(JSON.stringify(events).includes('private-'), false)
  await page.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }))
  await page.goto(root)
  await flush()
  await page.waitForTimeout(150)
  assert.equal(events.length, 3)
})

async function assertEventually(predicate) {
  for (let i = 0; i < 60 && !predicate(); i++) await new Promise(resolve => setTimeout(resolve, 50))
  assert.ok(predicate())
}
