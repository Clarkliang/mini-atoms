import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'
import { chromium } from 'playwright'

const source = await readFile(new URL('../src/lib/pages-document.ts', import.meta.url), 'utf8')
const { pagesDocument } = await import(
  'data:text/javascript,' + encodeURIComponent(stripTypeScriptTypes(source))
)

test('Pages 子目录独立运行中文应用，沙箱隔离宿主页并保留样式和表单交互', async () => {
  const url = 'https://example.invalid/mini-atoms-projects/Trip_2/'
  const body = pagesDocument('Trip_2', {
    html: '<h1>旅行计划</h1><form><input><button>添加</button></form><output></output>',
    css: 'output { color: rgb(12, 34, 56) }',
    js: `document.addEventListener('DOMContentLoaded', () => {
      document.forms[0].onsubmit = (event) => {
        event.preventDefault()
        document.querySelector('output').textContent = document.querySelector('input').value + ' · </script></iframe>'
      }
    })`,
  })
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.route('**/*', (route) =>
      route.request().url() === url ? route.fulfill({ contentType: 'text/html', body }) : route.abort(),
    )
    await page.goto(url)
    assert.equal(await page.title(), '旅行计划')
    assert.equal(await page.locator('iframe').evaluate((frame) => frame.contentDocument === null), true)
    const frame = page.frameLocator('iframe')
    await frame.locator('input').fill('杭州')
    await frame.getByRole('button', { name: '添加' }).click()
    const result = frame.locator('output')
    assert.equal(await result.textContent(), '杭州 · </script></iframe>')
    assert.equal(await result.evaluate((el) => getComputedStyle(el).color), 'rgb(12, 34, 56)')
    assert.equal(page.url(), url)
  } finally {
    await browser.close()
  }
})
