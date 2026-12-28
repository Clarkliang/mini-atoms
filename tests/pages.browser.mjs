import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright'
import { pagesDocument, sourceDocument } from '../src/lib/pages-document.ts'

test('Pages 沙箱独立持久化表单内容，刷新保留数据且隔离宿主和其他应用', async () => {
  const url = 'https://example.invalid/mini-atoms-projects/Trip_2/'
  const body = pagesDocument('Trip_2', {
    html: '<h1>旅行计划</h1><form><input><button>添加</button></form><output></output>',
    css: 'output { color: rgb(12, 34, 56) }',
    js: `document.addEventListener('DOMContentLoaded', () => {
      const output = document.querySelector('output')
      output.textContent = localStorage.getItem('trip') ?? '空'
      document.forms[0].onsubmit = (event) => {
        event.preventDefault()
        localStorage.setItem('trip', document.querySelector('input').value)
        output.textContent = localStorage.getItem('trip') + ' · </script></iframe>'
      }
    })`,
  })
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    const other = url.replace('Trip_2', 'Trip_3')
    await page.route('**/*', (route) => {
      if (route.request().url() === url) return route.fulfill({ contentType: 'text/html', body })
      if (route.request().url() === other)
        return route.fulfill({ contentType: 'text/html', body: body.replaceAll('Trip_2', 'Trip_3') })
      return route.abort()
    })
    await page.goto(url)
    assert.equal(await page.title(), '旅行计划')
    assert.equal(await page.locator('iframe').evaluate((frame) => frame.contentDocument === null), true)
    const frame = page.frameLocator('iframe')
    await page.evaluate(() => localStorage.setItem('trip', '宿主页'))
    assert.equal(await frame.locator('output').textContent(), '空')
    await frame.locator('input').fill('杭州')
    await frame.getByRole('button', { name: '添加' }).click()
    const result = frame.locator('output')
    assert.equal(await result.textContent(), '杭州 · </script></iframe>')
    assert.equal(await result.evaluate((el) => getComputedStyle(el).color), 'rgb(12, 34, 56)')
    assert.equal(await page.evaluate(() => localStorage.getItem('trip')), '宿主页')
    await page.reload()
    assert.equal(await result.textContent(), '杭州')
    assert.equal(page.url(), url)
    await page.goto(other)
    assert.equal(await result.textContent(), '空')
  } finally {
    await browser.close()
  }
})

test('Pages 沙箱允许跨域 HTTPS API，保持 HTTP、远程脚本和图片限制', async () => {
  const url = 'https://example.invalid/mini-atoms-projects/news/'
  const api = 'https://news.example.invalid/items'
  const body = pagesDocument('news', {
    html: '<button>加载新闻</button><output></output>',
    css: '',
    js: `document.querySelector('button').onclick = () => {
      const script = document.createElement('script');
      script.src = 'https://news.example.invalid/news.js';
      document.head.append(script);
      new Image().src = 'https://news.example.invalid/logo.png';
      Promise.all([
        fetch('${api}', {credentials:'omit'}).then(r => r.json()),
        fetch('http://news.example.invalid/items').then(() => 'unexpected', () => 'blocked')
      ]).then(([item, result]) => {
        document.querySelector('output').textContent = item.title + ' / ' + result
      })
    }`,
  })
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  try {
    const page = await browser.newPage()
    const outside = []
    await page.route('**/*', (route) => {
      const target = route.request().url()
      if (target === url) return route.fulfill({ contentType: 'text/html', body })
      outside.push(target)
      if (target !== api) return route.abort()
      return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { title: '今日要闻' } })
    })
    await page.goto(url)
    // 等跨进程 iframe 挂载后再发起请求，确保 Playwright 的离线拦截已经就绪。
    await page.frameLocator('iframe').getByRole('button', { name: '加载新闻' }).click()
    await page.frameLocator('iframe').getByText('今日要闻 / blocked').waitFor({ timeout: 5000 })
    assert.deepEqual(outside, [api])
  } finally {
    await browser.close()
  }
})

test('React 源码入口和 Pages 离线加载运行库，支持 Hooks 与表单提交', async () => {
  const files = {
    runtime: 'react',
    html: '<div id="root"><h1>计数器</h1></div>',
    css: 'button { color: rgb(42, 68, 96) }',
    js: `const h = React.createElement
      function Counter() {
        const [count, set] = React.useState(0)
        return h('form', {
          onSubmit(event) { event.preventDefault(); set(n => n + 1) }
        }, h('button', { type: 'submit' }, '计数 ' + count))
      }
      ReactDOM.createRoot(document.getElementById('root')).render(h(Counter))`,
  }
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    const resources = new Map([
      ['https://example.invalid/source/', ['text/html', sourceDocument(files)]],
      ['https://example.invalid/source/styles.css', ['text/css', files.css]],
      ['https://example.invalid/source/app.js', ['text/javascript', files.js]],
      ['https://example.invalid/pages/', ['text/html', pagesDocument('counter', files)]],
    ])
    const outside = []
    await page.route('**/*', (route) => {
      const url = route.request().url()
      const resource = resources.get(url)
      if (resource) return route.fulfill({ contentType: resource[0], body: resource[1] })
      outside.push(url)
      return route.abort()
    })
    for (const target of ['source', 'pages']) {
      const url = 'https://example.invalid/' + target + '/'
      await page.goto(url)
      const app = target === 'pages' ? page.frameLocator('iframe') : page
      if (target === 'pages') {
        assert.equal(await page.locator('iframe').getAttribute('sandbox'), 'allow-scripts allow-forms')
        assert.equal(await page.evaluate(() => typeof window.React), 'undefined')
      }
      await app.getByRole('button', { name: '计数 0' }).click()
      const updated = app.getByRole('button', { name: '计数 1' })
      assert.equal(await updated.evaluate((el) => getComputedStyle(el).color), 'rgb(42, 68, 96)')
      assert.equal(page.url(), url)
    }
    assert.deepEqual(outside, [])
  } finally {
    await browser.close()
  }
})
