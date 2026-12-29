// 仅对启用了测试项目令牌的本地生产构建运行。所有上报、生成与发布均由浏览器拦截。
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'
import { setTimeout as pause } from 'node:timers/promises'
import { chromium } from 'playwright'

test('统计仅在实时生成和修改开始时附上用户提交的文字，排除草稿、凭据和重试', { timeout: 75_000 }, async (t) => {
  const studio = new URL(process.env.STUDIO_URL)
  assert.equal(studio.hostname, '127.0.0.1')
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1440, height: 920 }, serviceWorkers: 'block' })
  page.setDefaultTimeout(10_000)
  const access = randomBytes(24).toString('hex')
  const owner = randomBytes(24).toString('hex')
  const batches = [],
    events = [],
    blocked = [],
    agent = [],
    releases = []
  let rejectTelemetry = false
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type' }
  await page.route('**/*', async (route) => {
    const req = route.request()
    const { origin, pathname } = new URL(req.url())
    if (origin === 'https://us.i.posthog.com' && pathname === '/batch/') {
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
      if (req.method() === 'POST') {
        const body = req.postDataJSON()
        batches.push({ body, headers: req.headers(), url: req.url() })
        events.push(...body.batch)
        if (rejectTelemetry) return route.abort()
        return route.fulfill({ status: 200, headers: cors, json: { status: 1 } })
      }
    }
    if (origin === studio.origin) {
      if (req.method() === 'GET' && !pathname.startsWith('/api/')) return route.continue()
      if (req.method() === 'POST' && pathname === '/api/agent') {
        const body = req.postDataJSON()
        agent.push(body)
        if (body.goal === '模拟限流') return route.fulfill({ status: 429, json: { error: 'private-rate-limit' } })
        const files = body.goal === '自动修复测试' && !body.diagnostic
          ? { js: 'throw new TypeError("private-startup")' }
          : body.files
          ? { js: 'document.querySelector("#probe").onclick = () => { throw new Error("private-crash") }' }
          : { html: '<button id="probe">private-html</button>', css: '/*private-css*/', js: '//private-js' }
        return route.fulfill({
          json: {
            mode: 'live',
            summary: 'private-summary',
            files: Object.entries(files).map(([name, content]) => ({ name, content })),
          },
        })
      }
      if (req.method() === 'POST' && pathname === '/api/github/sync') {
        const body = req.postDataJSON()
        releases.push(body)
        const partial = releases.length === 1
        return route.fulfill({
          json: {
            changed: partial,
            tree: 'a'.repeat(40),
            commit: 'b'.repeat(40),
            folderUrl: 'https://github.com/test-owner/mini-atoms-projects/tree/main/projects/' + body.projectId,
            previewUrl: partial ? null : body.confirmedPagesUrl,
            pagesError: partial ? 'private-pages-error' : undefined,
          },
        })
      }
    }
    blocked.push(origin + pathname)
    return route.abort()
  })

  const btn = (name) => page.getByRole('button', { name, exact: true })
  const preview = page.frameLocator('div:not([inert]) > iframe[title="应用预览"]')
  const views = () => events.filter((e) => e.event === '$pageview').map((e) => e.properties.page)
  async function until(check) {
    for (let i = 0; i < 240; i++) {
      if (check()) return
      await pause(50)
    }
    assert.fail('未收到预期上报。已收到 ' + events.map((e) => e.event).join(', '))
  }
  const saw = (name) => events.some((e) => e.event === name)
  const props = (name) => events.filter(e => e.event === name).map(e => e.properties)
  const sequence = (id) => events.filter(e => e.properties.trace_id === id).map(e => e.event)
  await page.goto(new URL('/?source=private-query#private-hash', studio).href)
  await btn('体验示例').click()
  await btn('体验外带升级').click()
  await btn('查看版本 2').waitFor()
  await btn('代码').click()
  await btn('对比版本').click()
  await btn('预览').click()
  await btn('手机预览').click()
  await until(() => saw('device_switch'))
  assert.ok(['sample_click', 'code_view_click', 'code_diff_click'].every(saw))
  const sampleV2 = props('modify_success')[0].trace_id
  for (const name of ['code_view_click', 'code_diff_click', 'device_switch']) {
    assert.equal(props(name)[0].source_trace_id, sampleV2)
    assert.equal(props(name)[0].version, 2)
  }
  assert.equal(props('code_diff_click')[0].base_version, 1)
  const vitals = events.filter(e => e.event === 'web_vital').map(e => e.properties)
  assert.ok(vitals.some(v => v.navigation === 'document' && v.page === 'home'))
  // 只切换了一次路由，若浏览器支持软导航，相关指标应归属项目页。
  for (const v of vitals) assert.equal(v.page, v.navigation === 'soft' ? 'project' : 'home')
  await page.reload()
  await btn('查看版本 2').waitFor()
  await until(() => views().length >= 3)
  assert.deepEqual(views(), ['home', 'project', 'project'])

  await btn('发布到 GitHub').click()
  async function publish() {
    await page.getByPlaceholder('输入 ATOMS_SYNC_CODE').fill(owner)
    page.once('dialog', (dialog) => dialog.accept())
    await btn('公开发布').click()
  }
  await publish()
  await btn('重新发布').click()
  await publish()
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } })
  })
  await btn('复制地址').click()
  await btn('已复制').waitFor()
  await until(() => saw('copy_url_click'))
  assert.equal(releases.length, 2)
  const publishEvents = events.map((e) => e.event)
  assert.equal(publishEvents.filter((name) => name === 'publish_confirm_click').length, 2)
  assert.ok(saw('publish_click'))
  const [partial, success] = props('publish_confirm_click')
  assert.equal(partial.version, 2)
  assert.equal(partial.mode, 'sample')
  assert.equal(partial.source_trace_id, undefined) // 整页刷新后没有之前的内存映射。
  assert.notEqual(partial.trace_id, success.trace_id)
  assert.deepEqual(sequence(partial.trace_id), ['publish_click', 'publish_confirm_click', 'api_request', 'publish_partial'])
  assert.deepEqual(sequence(success.trace_id), ['publish_confirm_click', 'api_request', 'publish_success', 'copy_url_click'])
  assert.deepEqual(publishEvents.filter((name) => ['publish_success', 'publish_failed', 'publish_partial'].includes(name)),
    ['publish_partial', 'publish_success'])
  await btn('关闭').click()
  await btn('返回首页').click()

  const from = events.length
  await page.getByLabel('描述应用').fill('private-cancelled')
  await btn('生成应用').click()
  await page.getByText(/文字需求会发送到 PostHog/).waitFor()
  await btn('关闭').click()
  assert.equal(agent.length, 0)
  await page.getByLabel('描述应用').fill('  创建待办清单  ')
  await btn('生成应用').click()
  await page.getByPlaceholder('输入 DEMO_ACCESS_CODE').fill(access)
  await btn('确认并生成').click()
  const probe = preview.locator('#probe')
  const reference = {
    name: 'private-reference.png', mimeType: 'image/png', buffer: await probe.screenshot(),
  }
  await page.locator('.composer input[type=file]').setInputFiles(reference)
  await btn('移除参考图 1').waitFor()
  const change = '给 task-management-board 增加完成标记'
  await page.getByLabel('描述修改需求').fill(change)
  await btn('发送修改').click()
  await btn('查看版本 2').waitFor()
  await probe.click()
  await page.locator('.issue').filter({ hasText: 'private-crash' }).waitFor()
  await until(() => saw('preview_error') && saw('$exception'))
  const live = events.slice(from).map((e) => e.event)
  const expected = ['generate_click', 'generate_success', 'modify_click', 'modify_success', 'api_request', 'preview_ready']
  for (const name of expected) assert.ok(live.includes(name), name)
  assert.deepEqual(views(), ['home', 'project', 'project', 'home', 'project'])
  assert.equal(agent.length, 2)
  assert.deepEqual(agent.map(a => a.goal), ['创建待办清单', change])
  assert.equal(agent[1].images.length, 1)
  const first = props('generate_started').find(p => p.mode === 'live')
  const second = props('modify_started').find(p => p.mode === 'live')
  assert.equal(first.prompt_length, first.prompt.length)
  assert.equal(second.source_trace_id, first.trace_id)
  assert.equal(second.base_version, 1)
  assert.equal(second.image_count, 1)
  assert.deepEqual(sequence(first.trace_id), ['generate_click', 'generate_started', 'api_request', 'preview_ready', 'generate_success'])
  assert.deepEqual(sequence(second.trace_id), [
    'modify_click', 'modify_started', 'api_request', 'preview_ready', 'modify_success', 'preview_error', '$exception',
  ])
  assert.equal(props('$exception').at(-1).version, 2)
  assert.equal(props('api_request').at(-1).task, 'modify')
  assert.equal(props('api_request').at(-1).image_count, 1)
  assert.ok(agent.every(body => !('trace_id' in body || 'source_trace_id' in body || 'prompt' in body)))
  const send = async text => {
    await page.getByLabel('描述修改需求').fill(text)
    await btn('发送修改').click()
  }
  await send('自动修复测试')
  await btn('查看版本 3').waitFor()
  await until(() => saw('auto_repair_started') && events.some(e => e.event === 'modify_success' && e.properties.repaired))
  const repair = events.find(e => e.event === 'auto_repair_started').properties.trace_id
  assert.match(repair, /^[a-f0-9-]{36}$/)
  assert.deepEqual(sequence(repair), ['modify_click', 'modify_started', 'api_request', 'preview_error', '$exception', 'auto_repair_started', 'api_request', 'preview_ready', 'modify_success'])
  assert.deepEqual(props('api_request').filter(p => p.trace_id === repair).map(p => p.attempt), [1, 2])
  await page.locator('.composer input[type=file]').setInputFiles(reference)
  await btn('移除参考图 1').waitFor()
  await send('')
  await btn('查看版本 4').waitFor()
  const sensitive = '使用接口 sk-proj-private-test-123456789 获取数据'
  await send(sensitive)
  await btn('查看版本 5').waitFor()
  assert.equal(agent.at(-1).goal, sensitive)
  await send('模拟限流')
  await until(() => saw('modify_failed'))
  await btn('重新尝试').click()
  await until(() => events.filter(e => e.event === 'modify_failed').length === 2)
  const [failed, retried] = props('modify_failed')
  assert.notEqual(failed.trace_id, retried.trace_id)
  assert.equal(retried.retry_of, failed.trace_id)
  assert.deepEqual(sequence(retried.trace_id), ['retry_click', 'modify_started', 'api_request', 'modify_failed'])
  assert.deepEqual(events.filter(e => 'prompt' in e.properties).map(e => [e.event, e.properties.mode, e.properties.prompt]), [
    ['generate_started', 'live', '创建待办清单'],
    ['modify_started', 'live', change],
    ['modify_started', 'live', '自动修复测试'],
    ['modify_started', 'live', '模拟限流'],
  ])
  assert.ok(events.some(e => e.event === 'api_request' && e.properties.status === 429 && e.properties.result === 'http_error'))
  assert.ok(events.some(e => e.event === 'web_vital' && e.properties.value >= 0))
  await page.evaluate(() => {
    for (let i = 0; i < 3; i++) window.dispatchEvent(new ErrorEvent('error', { error: new TypeError('private-body') }))
    window.dispatchEvent(new PromiseRejectionEvent('unhandledrejection', { promise: Promise.resolve(), reason: 'private-rejection' }))
  })
  await until(() => events.some(e => e.properties.source === 'promise'))
  assert.equal(events.filter(e => e.properties.source === 'script').length, 1)
  // 回看后只能关联选中的旧版本，不能带上最后一次输入的内容或失败任务的编号。
  await btn('查看版本 1').click()
  await btn('刷新预览').click()
  await until(() => saw('preview_reload'))
  assert.equal(props('version_switch').at(-1).target_version, 1)
  assert.equal(props('preview_reload').at(-1).source_trace_id, first.trace_id)
  await btn('发布到 GitHub').click()
  await publish()
  await btn('复制地址').waitFor()
  await until(() => props('publish_success').length === 2)
  const published = props('publish_success').at(-1)
  assert.equal(published.source_trace_id, first.trace_id)
  assert.equal(published.version, 1)
  assert.equal(published.mode, 'live')
  assert.equal(published.runtime, 'vanilla')
  assert.deepEqual(sequence(published.trace_id), ['publish_click', 'publish_confirm_click', 'api_request', 'publish_success'])
  assert.ok(releases.every(body => !('trace_id' in body || 'source_trace_id' in body || 'prompt' in body)))
  await btn('关闭').click()
  rejectTelemetry = true
  await btn('代码').click()
  await until(() => events.filter(e => e.event === 'code_view_click').length === 2)
  await btn('预览').click()
  await probe.waitFor()
  assert.deepEqual(blocked, [])
  for (const { body, headers } of batches) {
    assert.equal(body.api_key, 'phc_local_test_0123456789')
    assert.equal(headers.authorization, undefined)
    assert.equal(headers.referer, undefined)
  }
  for (const { properties, timestamp } of events) {
    assert.ok(Number.isFinite(Date.parse(timestamp)))
    assert.equal(properties.environment, 'local')
    assert.equal(properties.$geoip_disable, true)
    assert.equal(properties.$ip, null)
    assert.equal(properties.$process_person_profile, false)
    assert.equal(properties.$current_url, studio.origin + '/' + properties.page)
  }
  const wire = JSON.stringify(batches)
  for (const p of [first, second]) assert.equal(wire.split(p.prompt).length, 2)
  const activeId = new URL(page.url()).hash.slice('#project/'.length)
  const forbidden = [access, owner, releases[0].projectId, activeId, 'private-', 'data:image/', '#project/']
  forbidden.push(agent[1].images[0].slice(-60))
  for (const value of forbidden) assert.ok(!wire.includes(value), '观测请求包含敏感信息')
})
