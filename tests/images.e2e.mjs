import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { chromium } from 'playwright'

test('参考图支持选择、粘贴、拖放和重试，按轮保存且不进入源码或发布请求', { timeout: 45_000 }, async (t) => {
  const url = process.env.STUDIO_URL
  assert.ok(url?.startsWith('http://127.0.0.1:'))
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(8000)
  const requests = []
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const source = (n) => ({ html: '<h1>结果 ' + n + '</h1>', css: '', js: '' })
  await page.route('**/*', (route) => {
    const req = route.request()
    const target = new URL(req.url())
    if (target.origin !== url) return route.abort()
    if (req.method() === 'GET') return route.continue()
    if (target.pathname !== '/api/agent') return route.abort()
    requests.push(req.postDataJSON())
    if (requests.length === 2) return route.fulfill({ status: 502, json: { error: '模拟请求失败' } })
    const files = Object.entries(source(requests.length)).map(([name, content]) => ({ name, content }))
    return route.fulfill({ json: { mode: 'live', summary: '已调整', files } })
  })
  const btn = (name) => page.getByRole('button', { name, exact: true })
  await page.goto(url, { waitUntil: 'networkidle' })
  // 现场绘制无敏感信息的截图，验证超长边压缩。
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 2048
    canvas.height = 512
    canvas.getContext('2d').fillRect(0, 0, 512, 512)
    return canvas.toDataURL().split(',')[1]
  })
  const file = { name: 'layout.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') }
  const picker = page.locator('.composer input[type=file]')
  await picker.setInputFiles({ ...file, buffer: Buffer.from('broken') })
  await page.locator('.composer').getByRole('alert').filter({ hasText: '图片无法读取' }).waitFor()
  await picker.setInputFiles([file, file, file, file])
  await page.getByRole('alert').filter({ hasText: /3 张/ }).waitFor()
  assert.ok(await btn('生成应用').isDisabled())
  const choose = page.waitForEvent('filechooser')
  await btn('添加图片').click()
  await (await choose).setFiles(file)
  await btn('查看参考图 1').click()
  const modal = page.getByRole('dialog', { name: '参考图预览' })
  const width = await modal.locator('img').evaluate(async (image) => {
    await image.decode()
    return image.naturalWidth
  })
  assert.ok(width > 0 && width <= 1536)
  await page.keyboard.press('Escape')
  await modal.waitFor({ state: 'hidden' })
  await btn('生成应用').click()
  await page.getByPlaceholder('输入 DEMO_ACCESS_CODE').fill(randomBytes(24).toString('hex'))
  await btn('确认并生成').click()
  await btn('查看版本 1').waitFor()
  assert.equal(requests[0].images.length, 1)
  assert.match(requests[0].images[0], /^data:image\/(webp|jpeg|png);base64,/)
  assert.ok(requests[0].goal.trim())

  // 在浏览器内构造粘贴及拖放事件，不读写系统剪贴板。
  const prompt = page.getByLabel('描述修改需求')
  for (const [i, type] of ['paste', 'drop', 'drop'].entries()) {
    await prompt.evaluate(async (target, [index, event]) => {
      const canvas = document.createElement('canvas')
      canvas.getContext('2d').fillRect(0, 0, 50 * (index + 1), 80)
      const blob = await new Promise((done) => canvas.toBlob(done))
      const data = new DataTransfer()
      data.items.add(new File([blob], event + index + '.png', { type: blob.type }))
      const options = { bubbles: true, cancelable: true }
      target.dispatchEvent(
        event === 'paste'
          ? new ClipboardEvent(event, { ...options, clipboardData: data })
          : new DragEvent(event, { ...options, dataTransfer: data }),
      )
    }, [i, type])
    await btn('移除参考图 ' + (i + 1)).waitFor()
  }
  await btn('移除参考图 3').click()
  await prompt.fill('按这两张图调整布局')
  await btn('发送修改').click()
  await btn('重新尝试').click()
  await btn('查看版本 2').waitFor()
  assert.equal(requests[1].goal, '按这两张图调整布局')
  assert.equal(requests[1].images.length, 2)
  assert.deepEqual(requests[2].images, requests[1].images)
  assert.equal(await btn('移除参考图 1').count(), 0)

  const download = page.waitForEvent('download')
  await btn('导出源码').click()
  const exported = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  assert.deepEqual(exported, { format: 'mini-atoms/1', files: source(3) })
  await prompt.fill('只改标题')
  await btn('发送修改').click()
  await btn('查看版本 3').waitFor()
  assert.equal(requests[3].images, undefined)
  assert.doesNotMatch(JSON.stringify(requests[3]), /data:image/)

  await page.reload()
  await btn('查看版本 3').waitFor()
  const thumbnails = page.locator('.timeline article').getByRole('button', { name: /^查看参考图/ }).locator('img')
  await thumbnails.nth(2).waitFor()
  const restored = await thumbnails.evaluateAll((imgs) =>
    Promise.all(imgs.map(async (img) => {
      await img.decode()
      if (img.src.startsWith('data:')) return img.src
      const blob = await (await fetch(img.src)).blob()
      return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(blob)
      })
    })),
  )
  assert.deepEqual(restored, [...requests[0].images, ...requests[1].images])
  await btn('查看版本 2').click()
  await btn('发布到 GitHub').click()
  await page.getByPlaceholder('输入 ATOMS_SYNC_CODE').fill(randomBytes(24).toString('hex'))
  const sync = page.waitForRequest('**/api/github/sync')
  page.once('dialog', (dialog) => dialog.accept())
  await btn('公开发布').click()
  const body = (await sync).postDataJSON()
  assert.deepEqual(body.files, source(3))
  assert.doesNotMatch(JSON.stringify(body), /data:image/)
  assert.equal(requests.length, 4)
  assert.deepEqual(errors, [])
})
