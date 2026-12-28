import test from 'node:test'
import assert from 'node:assert/strict'
import { pagesDocument } from '../src/lib/pages-document.ts'
import { galleryDocument } from '../src/lib/pages-gallery.ts'
import { serializeSource } from '../src/lib/app-runtime.ts'
import {
  fetchGallery,
  fetchPublished,
  maxPageBytes,
  publishedId,
  unpackPublished,
} from '../src/lib/published-source.ts'

const repo = 'My-Studio/mini-atoms-projects'
const origin = 'https://my-studio.github.io/mini-atoms-projects/'
const id = 'Example_A-2'
const app = {
  html: '<h1>天气 🌧</h1><p title="a &amp; b">&lt;代码&gt; &quot;</p>',
  css: 'p::before { content: "云 ☁"; }',
  js: 'throw new Error("导入审阅前不得执行 </script>");',
}

test('从已发布的原生和 React 页面还原源码，不导入框架，不执行网页脚本', () => {
  for (const source of [app, { ...app, css: '', js: '' }, { ...app, runtime: 'react' }]) {
    const page = pagesDocument(id, source)
    const legacy = page.replace(/&lt;script data-mini-atoms=.*?&lt;\/script&gt;\n/, '')
    assert.notEqual(legacy, page)
    for (const html of [page, legacy, legacy.replace('connect-src https:; ', '')]) {
      assert.deepEqual(unpackPublished(html, id), { title: '天气 🌧', source: serializeSource(source) })
    }
  }
  assert.throws(() => unpackPublished(pagesDocument(id, app), 'other'))
  assert.throws(() => unpackPublished('<html><h1>任意网站</h1></html>'))
  assert.throws(() => unpackPublished(pagesDocument(id, app).replace('data:text/css', 'broken')))
})

test('只从指定应用广场读取合法项目，忽略查询参数和片段', () => {
  for (const value of [id, origin + id, origin + id + '/?utm=123#x', origin + id + '/index.html']) {
    assert.equal(publishedId(repo, value), id)
  }
  for (const value of [
    origin,
    origin + 'a/b',
    origin + '%2f',
    'https://other.example/mini-atoms-projects/a/',
    origin.replace('https:', 'http:') + id,
    origin.replace('://', '://user@') + id,
    '../a',
    'a'.repeat(81),
  ])
    assert.throws(() => publishedId(repo, value))
})

test('广场和单页请求均不携带凭据，不跟随跳转，限制响应大小', async (t) => {
  const requested = []
  const catalog = [{ id, title: '天气', description: '实时天气' }]
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requested.push(url)
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'error')
    assert.equal(options.referrerPolicy, 'no-referrer')
    if (url === origin) return new Response(galleryDocument(catalog, repo))
    if (url === origin + id + '/') return new Response(pagesDocument(id, app))
    if (url === origin + 'huge/') return new Response('x'.repeat(maxPageBytes + 1))
    return new Response(null, { status: 404 })
  })
  await assert.rejects(fetchPublished(repo, 'https://example.org/other', signal))
  assert.deepEqual(requested, [])
  assert.deepEqual(await fetchGallery(repo, signal), catalog)
  const snapshot = await fetchPublished(repo, origin + id + '/?key=abc', signal)
  assert.equal(snapshot.source, serializeSource(app))
  assert.deepEqual(requested, [origin, origin + id + '/'])
  await assert.rejects(fetchPublished(repo, 'missing', signal), /未找到/)
  await assert.rejects(fetchPublished(repo, 'huge', signal), /过大/)
})
