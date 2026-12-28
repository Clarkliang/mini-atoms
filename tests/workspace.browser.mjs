// Node 22.22+；安装 playwright 并运行 npx playwright install chromium，或设置 CHROME_PATH。
// node --test tests/workspace.browser.mjs
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire, stripTypeScriptTypes } from 'node:module'
import test from 'node:test'

const { chromium } = createRequire(import.meta.url)('playwright')
const origin = 'http://127.0.0.1:9956'
const modules = new Map()
for (const name of ['workspace', 'preview', 'project-store', 'app-runtime', 'react.generated']) {
  const source = await readFile(new URL('../src/lib/' + name + '.ts', import.meta.url), 'utf8')
  modules.set('/' + name, stripTypeScriptTypes(source))
}

// Playwright 的普通操作超时不覆盖 evaluate，故单独为每个异步步骤设限。
async function step(page, fn, arg) {
  let timer
  try {
    return await Promise.race([
      page.evaluate(fn, arg),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('工作台步骤超过 4 秒：' + fn)), 4000)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

async function openTab(context) {
  const page = await context.newPage()
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><main style="width:640px;height:440px"></main>',
      })
    const body = modules.get(url.pathname.replace(/\.(ts|js)$/, ''))
    return body ? route.fulfill({ contentType: 'text/javascript', body }) : route.abort()
  })
  await page.goto(origin + '/')
  return page
}

function restore(page) {
  return step(page, async () => {
    const { createWorkspace } = await import(location.origin + '/workspace')
    const host = document.querySelector('main')
    window.w = createWorkspace(host, 'my-project', () => {})
    window.action = (files) => ({
      mode: 'live',
      tool: 'write_files',
      summary: '本地测试',
      files: Object.entries(files).map(([name, content]) => ({ name, content })),
    })
    await w.restore()
    return w.current?.id ?? null
  })
}

test('预览切换、取消、修复、分支保存与跨标签冲突', async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
  })
  try {
    // 干净的临时上下文。拦截所有网络请求，不给不透明源的 iframe 注入 serviceWorker 脚本。
    const context = await browser.newContext()
    context.setDefaultTimeout(4000)
    const page = await openTab(context)
    assert.equal(await restore(page), null)
    const v1 = await step(page, async () => {
      await w.run(async () =>
        action({
          html: '<button>0</button>',
          css: 'button{padding:10px}',
          js: 'const b=document.querySelector("button"); b.onclick=()=>b.textContent=+b.textContent+1',
        }),
      )
      return w.current
    })
    const counter = page.frameLocator('iframe').locator('button')
    await counter.click()
    assert.equal(await counter.innerText(), '1')

    const failed = await step(page, async () => {
      try {
        await w.run(async () => action({ js: 'throw Error("bad draft")' }))
      } catch {
        return [w.current.id, w.versions.length]
      }
    })
    assert.deepEqual(failed, [v1.id, 1])
    assert.equal(await counter.innerText(), '1')

    // 确认候选帧挂载后再取消，此时旧帧的内存状态必须保留。
    const afterCancel = await step(page, async () => {
      let cancelled = false
      const observer = new MutationObserver(() => {
        if (document.querySelectorAll('iframe').length === 2) {
          observer.disconnect()
          cancelled = true
          w.cancel()
        }
      })
      observer.observe(document.body, { childList: true, subtree: true })
      try {
        await w.run(async () => action({ html: '<button>100</button>' }))
      } catch (error) {
        if (!cancelled) throw error
      } finally {
        observer.disconnect()
      }
      return [cancelled, w.current.id, w.versions.length]
    })
    assert.deepEqual(afterCancel, [true, v1.id, 1])
    assert.equal(await counter.innerText(), '1')

    const repair = await step(page, async () => {
      const inputs = []
      await w.run(
        async ({ files, diagnostic }) => {
          inputs.push({ files, diagnostic })
          return action({
            js:
              inputs.length === 1
                ? 'throw Error("repair me")'
                : 'document.querySelector("button").textContent = "2"',
          })
        },
        { repair: true },
      )
      return { inputs, v2: w.current }
    })
    const { inputs, v2 } = repair
    assert.equal(inputs.length, 2)
    assert.match(inputs[1].diagnostic, /repair me/)
    assert.deepEqual(inputs[1].files, { ...v1.files, js: 'throw Error("repair me")' })
    assert.equal(v2.parentId, v1.id)
    assert.equal(await counter.innerText(), '2')

    const stale = await openTab(context)
    assert.equal(await restore(stale), v2.id)
    await step(page, (id) => w.select(id), v1.id)
    const v3 = await step(page, async () => {
      await w.run(async () => action({ css: 'button{padding:20px}' }))
      return w.current
    })
    assert.equal(v3.number, 3)
    assert.equal(v3.parentId, v1.id)
    assert.equal(v3.files.js, v1.files.js)
    const conflict = await step(stale, async () => {
      try {
        await w.run(async () => action({ css: 'button{padding:30px}' }))
      } catch (error) {
        return error.name
      }
    })
    assert.equal(conflict, 'ConflictError')
    assert.equal(await step(stale, () => w.unsaved.css), 'button{padding:30px}')
    assert.equal(await step(stale, () => w.current.id), v2.id)
    const protectedDraft = await step(stale, async () => {
      let requests = 0,
        message
      await w.restore()
      try {
        await w.run(async () => {
          requests++
          return action({ css: 'button{padding:40px}' })
        })
      } catch (error) {
        message = error.message
      }
      const draft = w.unsaved
      w.discardUnsaved()
      return { requests, message, draft, after: w.unsaved }
    })
    assert.equal(protectedDraft.requests, 0)
    assert.match(protectedDraft.message, /未保存的草稿/)
    assert.equal(protectedDraft.draft.css, 'button{padding:30px}')
    assert.equal(protectedDraft.after, null)
    await page.reload()
    assert.equal(await restore(page), v3.id)
    const ids = await step(page, () => w.versions.map((v) => v.id).sort())
    assert.deepEqual(ids, [v1.id, v2.id, v3.id].sort())
    assert.equal(await counter.innerText(), '0')
    await counter.click()
    assert.equal(await counter.innerText(), '1')
    const imported = await step(page, async () => {
      const { exportSource, parseSource, createWorkspace } = await import('/workspace')
      const { listProjects } = await import('/project-store')
      const text = await exportSource({ ...w.current.files, extra: 'removed' }).text()
      const update = parseSource(text)
      const host = document.createElement('div')
      host.style.height = '240px'
      document.body.append(host)
      const target = createWorkspace(host, 'other-project')
      await target.restore()
      const copy = await target.run(async () => update)
      target.dispose()
      return [copy.files, copy.mode, copy.number, (await listProjects()).length, text.includes('removed')]
    })
    assert.deepEqual(imported, [v3.files, 'import', 1, 2, false])
    await step(page, () => w.dispose())
    assert.equal(await page.locator('iframe').count(), 0)
  } finally {
    await browser.close()
  }
})

test('隔离宿主页、允许 HTTPS API、阻止 HTTP 和外链资源、处理错误与超时', async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
  })
  try {
    const page = await openTab(await browser.newContext())
    const outside = []
    const api = 'https://weather.example.invalid:8443/current'
    // request 事件也包含被 CSP 拒绝的尝试，只记录实际进入网络层的请求。
    await page.route('**/*', (route) => {
      const url = route.request().url()
      if (url.startsWith(origin + '/')) return route.fallback()
      outside.push(url)
      if (url !== api) return route.abort()
      return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { degrees: 23 } })
    })
    await restore(page)
    await step(page, () =>
      w.run(async () =>
        action({
          html: '<button>开始</button><output></output>',
          css: 'button{color:rgb(1,2,3)}',
          js: `const blocked = [];
          try { parent.document.title } catch { blocked.push('DOM') }
          try { localStorage.length } catch { blocked.push('storage') }
          try { indexedDB.open('forbidden') } catch { blocked.push('idb') }
          const b = document.querySelector('button');
          b.onclick = () => {
            fetch('http://example.invalid/blocked').catch(() => {
              blocked.push('network');
              b.textContent = blocked.join(',') + '</script>';
            });
            fetch('https://weather.example.invalid:8443/current', {credentials:'omit'})
              .then(r => r.json())
              .then(data => document.querySelector('output').textContent = data.degrees + '°C');
            const script = document.createElement('script');
            script.src = 'https://example.invalid/remote.js';
            document.body.append(script);
            new Image().src = 'https://example.invalid/photo.png';
            parent.postMessage({id:'wrong',type:'error',message:'wrong'},'*');
          }`,
        }),
      ),
    )
    const button = page.frameLocator('iframe').locator('button')
    await button.click()
    await page.frameLocator('iframe').getByText('23°C', { exact: true }).waitFor({ timeout: 4000 })
    assert.equal(await button.innerText(), 'DOM,storage,idb,network</script>')
    assert.equal(await button.evaluate((el) => getComputedStyle(el).color), 'rgb(1, 2, 3)')
    assert.deepEqual(outside, [api])
    for (const tag of ['script', 'iframe', 'object', 'embed', 'link', 'meta', 'base']) {
      const message = await step(
        page,
        async (tag) => {
          try {
            await w.run(async () => action({ html: '<p>测试</p><' + tag + '></' + tag + '>' }))
          } catch (error) {
            return error.message
          }
        },
        tag,
      )
      assert.ok(message.includes('禁用 <' + tag + '>'))
    }
    for (const [html, expected] of [
      ['<template><template><script></script></template></template>', /禁用 <script>/],
      ['<button onclick="">测试</button>', /内联事件/],
      ['<a href="javascript:void(0)">测试</a>', /禁用 javascript:/],
      ['<svg><a xlink:href="Java&#x09;Script:void(0)">测试</a></svg>', /禁用 javascript:/],
    ]) {
      const message = await step(
        page,
        async (html) => {
          try {
            await w.run(async () => action({ html }))
          } catch (error) {
            return error.message
          }
        },
        html,
      )
      assert.match(message, expected)
    }
    for (const js of ['const broken = ;', 'Promise.reject(Error("bad"))', 'window.setTimeout=()=>{}']) {
      const msg = await step(
        page,
        async (js) => {
          try {
            await w.run(async () => action({ js }))
          } catch (error) {
            return error.message
          }
        },
        js,
      )
      assert.match(msg, /SyntaxError|Unexpected|bad|启动信号/)
    }
    assert.equal(await step(page, () => w.versions.length), 1)
    assert.equal(await button.innerText(), 'DOM,storage,idb,network</script>')
  } finally {
    await browser.close()
  }
})

test('最新版本启动失败时仍能基于旧版恢复并新增版本', async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
  })
  try {
    const page = await openTab(await browser.newContext())
    await restore(page)
    const ids = await step(page, async () => {
      const { saveSnapshot } = await import('/project-store')
      const v1 = await w.run(async () => action({ html: '<p>可用</p>', css: '', js: '' }))
      const v2 = await saveSnapshot({
        ...v1,
        files: { ...v1.files, js: 'throw Error("bad head")' },
        expectedRevision: 1,
        parentId: v1.id,
      })
      return [v1.id, v2.id]
    })
    await page.reload()
    await assert.rejects(restore(page), /bad head/)
    assert.deepEqual(await step(page, () => w.versions.map((v) => v.id)), ids)
    assert.equal(await step(page, () => w.current), null)
    const recovered = await step(
      page,
      async (id) => {
        await w.select(id)
        return w.run(async () => action({ html: '<p>已恢复</p>' }))
      },
      ids[0],
    )
    assert.equal(recovered.parentId, ids[0])
    assert.equal(recovered.number, 3)
    assert.equal(await page.frameLocator('iframe').locator('p').innerText(), '已恢复')
  } finally {
    await browser.close()
  }
})

test('命名、改名、重载历史版本、跨窗口删除和旧数据兼容', async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
  })
  try {
    const context = await browser.newContext()
    context.setDefaultTimeout(4000)
    const page = await openTab(context)
    await restore(page)
    assert.equal(await step(page, () => w.reload()), null)
    const initial = await step(page, async () => {
      const store = await import('/project-store')
      const stages = []
      const v1 = await w.run(
        async () =>
          action({
            html: '<button>0</button>',
            css: '',
            js: 'const b=document.querySelector("button"); b.onclick=()=>b.textContent=+b.textContent+1',
          }),
        { title: '  数字   计数器  ', onStage: (stage) => stages.push([stage, w.saving]) },
      )
      const [project] = await store.listProjects()
      return { v1, project, stages }
    })
    assert.equal(initial.project.title, '数字 计数器')
    assert.deepEqual(initial.stages, [
      ['checking', false],
      ['saving', true],
    ])
    const second = await openTab(context)
    assert.equal(await restore(second), initial.v1.id)
    const titleAfterRename = await step(second, async () => {
      const store = await import('/project-store')
      await store.renameProject('my-project', ' 新名字 ')
      return (await store.readHistory('my-project')).project
    })
    assert.equal(titleAfterRename.title, '新名字')
    assert.equal(titleAfterRename.revision, 1)
    const v2 = await step(page, () =>
      w.run(async () => action({ html: '<button>99</button>' }), { title: '不会覆盖新名字' }),
    )
    const staleDelete = await step(second, async () => {
      const store = await import('/project-store')
      try {
        await store.deleteProject('my-project', 1)
      } catch (error) {
        return error.name
      }
    })
    assert.equal(staleDelete, 'ConflictError')
    await step(page, (id) => w.select(id), initial.v1.id)
    const counter = page.frameLocator('iframe').locator('button')
    await counter.click()
    assert.equal(await counter.innerText(), '1')
    assert.equal((await step(page, () => w.reload())).id, initial.v1.id)
    assert.equal(await counter.innerText(), '0')
    const history = await step(page, async () => (await import('/project-store')).readHistory('my-project'))
    assert.equal(history.project.headId, v2.id)
    assert.equal(history.project.title, '新名字')
    assert.equal(history.versions.length, 2)

    // 模拟旧版浏览器遗留的项目记录，不改动版本对象。
    const legacy = await step(page, async () => {
      const store = await import('/project-store')
      await store.saveSnapshot({ ...w.current, projectId: 'legacy', expectedRevision: 0 })
      await new Promise((resolve, reject) => {
        const req = indexedDB.open('mini-atoms-projects')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const db = req.result
          const tx = db.transaction('projects', 'readwrite')
          const projects = tx.objectStore('projects')
          const old = projects.get('legacy')
          old.onsuccess = () => {
            delete old.result.title
            projects.put(old.result)
          }
          tx.oncomplete = () => {
            db.close()
            resolve()
          }
          tx.onabort = () => {
            db.close()
            reject(tx.error)
          }
        }
      })
      return [
        (await store.readHistory('legacy')).project.title,
        (await store.listProjects()).find((p) => p.id === 'legacy').title,
      ]
    })
    assert.deepEqual(legacy, ['未命名项目', '未命名项目'])
    await step(second, async () => (await import('/project-store')).deleteProject('my-project', 2))
    const deleted = await step(page, async () => {
      const store = await import('/project-store')
      let conflict
      try {
        await w.run(async () => action({ css: 'button{color:red}' }))
      } catch (error) {
        conflict = error.name
      }
      return {
        conflict,
        draft: w.unsaved.css,
        gone: await store.readHistory('my-project'),
        other: (await store.readHistory('legacy')).versions.length,
        ids: (await store.listProjects()).map((p) => p.id),
      }
    })
    assert.deepEqual(deleted, {
      conflict: 'ConflictError',
      draft: 'button{color:red}',
      gone: { project: null, versions: [] },
      other: 1,
      ids: ['legacy'],
    })
  } finally {
    await browser.close()
  }
})

test('旧 React 源码按需加载，修改样式、保存、重载和再次导入均保留运行环境', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  try {
    const page = await openTab(await browser.newContext())
    page.setDefaultTimeout(4000)
    await restore(page)
    const app = {
      html: '<div id="app"><h1>计数器</h1></div>',
      css: '',
      js: `const h = React.createElement
        function App() {
          const [n, set] = React.useState(0)
          return h('button', {onClick: () => set(n+1)}, n)
        }
        ReactDOM.createRoot(document.getElementById('app')).render(h(App))`,
    }
    const first = await step(
      page,
      async (files) => {
        const { parseSource } = await import('/workspace')
        const v = await w.run(async () => parseSource(JSON.stringify({ format: 'mini-atoms/1', files })))
        return v.files.runtime
      },
      app,
    )
    assert.equal(first, 'react')
    const btn = page.frameLocator('iframe').getByRole('button')
    await btn.click()
    assert.equal(await btn.innerText(), '1')
    const exported = await step(page, async () => {
      const { exportSource, parseSource } = await import('/workspace')
      await w.run(async () => action({ css: 'button {color: red}' }))
      const text = await exportSource(w.current.files).text()
      if (parseSource(text).runtime !== 'react') throw Error('运行环境丢失')
      return JSON.parse(text)
    })
    assert.deepEqual(exported, {
      format: 'mini-atoms/1',
      runtime: 'react',
      files: { ...app, css: 'button {color: red}' },
    })
    await step(page, () => w.dispose())
    await restore(page)
    assert.equal(await step(page, () => w.current.files.runtime), 'react')
    await btn.click()
    assert.equal(await btn.innerText(), '1')
    assert.equal(await page.evaluate(() => typeof window.React), 'undefined')
    const rejected = await step(page, async () => {
      const { parseSource } = await import('/workspace')
      try {
        parseSource(JSON.stringify({ format: 'mini-atoms/1', runtime: 'url', files: w.current.files }))
        return false
      } catch {
        return true
      }
    })
    assert.equal(rejected, true)
  } finally {
    await browser.close()
  }
})

test('待办表单允许本地 submit 和行内编辑，原生模态框和真实外发仍被限制', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  try {
    const page = await openTab(await browser.newContext())
    page.setDefaultTimeout(4000)
    const outside = []
    page.on('request', (r) => {
      if (!r.url().startsWith(origin + '/')) outside.push(r.url())
    })
    await restore(page)
    const text = await readFile(new URL('../examples/todo.json', import.meta.url), 'utf8')
    await step(
      page,
      async (data) => {
        const { parseSource } = await import('/workspace')
        await w.run(async () => parseSource(data))
      },
      text,
    )
    assert.equal(await page.locator('iframe').getAttribute('sandbox'), 'allow-scripts allow-forms')
    const f = page.frameLocator('iframe')
    const input = f.locator('#taskInput')
    await input.fill('复习')
    await f.locator('#taskForm button').click()
    await input.fill('面试')
    await input.press('Enter')
    assert.equal(await f.locator('#totalCount').innerText(), '4')
    const row = f.locator('.task-item').first()
    await row.locator('.edit').click()
    await row.locator('.edit-input').fill('准备面试')
    await row.locator('.edit-save').click()
    assert.equal(await row.locator('.task-text').innerText(), '准备面试')
    await row.locator('.edit').click()
    await row.locator('.edit-input').press('Escape')
    assert.equal(await row.locator('.task-text').innerText(), '准备面试')
    const directive = await input.evaluate(
      () =>
        new Promise((resolve) => {
          const form = document.createElement('form')
          form.action = 'https://example.invalid/no-submit'
          form.method = 'post'
          document.body.append(form)
          document.addEventListener('securitypolicyviolation', (e) => resolve(e.violatedDirective), {
            once: true,
          })
          form.submit()
          setTimeout(() => resolve('no event'), 1200)
        }),
    )
    assert.equal(directive, 'form-action')
    assert.deepEqual(outside, [])
  } finally {
    await browser.close()
  }
})
