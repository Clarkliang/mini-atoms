import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'
import { chromium } from 'playwright'

const source = await readFile(new URL('../src/lib/pages-gallery.ts', import.meta.url), 'utf8')
const { galleryDocument } = await import(
  'data:text/javascript,' + encodeURIComponent(stripTypeScriptTypes(source))
)

test('应用列表支持移动端搜索和按项目 ID 跳转，未点击时不加载其他页面', async () => {
  const root = 'https://example.invalid/mini-atoms-projects/'
  const body = galleryDocument([
    { id: 'Trip_2', title: '旅行规划', description: '拆分预算，安排每日行程' },
    { id: 'legacy-42', title: '旧应用', description: '' },
    { id: 'book-3', title: '纸间', description: '阅读 & "</script><script>window.injected=true</script>' },
  ])
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 800 } })
    page.setDefaultTimeout(5000)
    const requests = []
    await page.route('**/*', (route) => {
      const url = route.request().url()
      requests.push(url)
      if (url === root) return route.fulfill({ contentType: 'text/html', body })
      if (url === root + 'Trip_2/')
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<h1>行程</h1>' })
      return route.abort()
    })
    await page.goto(root)
    const trip = page.locator('a[href="./Trip_2/"]')
    const book = page.locator('a[href="./book-3/"]')
    const search = page.getByRole('searchbox')
    await trip.waitFor()
    await book.waitFor()
    const legacy = page.locator('a[href="./legacy-42/"]')
    assert.doesNotMatch(await legacy.innerText(), /legacy-42/)
    await search.fill('legacy-42')
    await legacy.waitFor()
    await trip.waitFor({ state: 'hidden' })
    await search.clear()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    for (const [query, match, other] of [
      ['纸间', book, trip],
      ['预算', trip, book],
      ['book-3', book, trip],
    ]) {
      await search.fill(query)
      await other.waitFor({ state: 'hidden' })
      await match.waitFor()
    }
    await search.fill('不存在的应用')
    await book.waitFor({ state: 'hidden' })
    await trip.waitFor({ state: 'hidden' })
    await search.clear()
    await book.waitFor()
    await trip.waitFor()
    assert.equal(await page.evaluate(() => window.injected), undefined)
    assert.deepEqual(requests, [root])
    await trip.click()
    await page.waitForURL(root + 'Trip_2/')
    assert.equal(await page.locator('h1').innerText(), '行程')
  } finally {
    await browser.close()
  }
})
