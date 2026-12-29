import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseEnv } from 'node:util'

test('Pages 只接受公开配置，仓库变量优先，配置缺失、无效或显式关闭时不启用', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'pages-telemetry-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const token = 'phc_local_test_0123456789'
  const host = 'https://eu.i.posthog.com'
  let calls = 0
  let config = { token, host, geoip: true, EXTRA: 'ignore' }
  t.mock.method(globalThis, 'fetch', async url => {
    calls++
    assert.equal(url, 'https://raw.githubusercontent.com/demo-owner/mini-atoms-projects/gh-pages/posthog-public.json')
    return config ? Response.json(config) : new Response(null, { status: 404 })
  })
  let n = 0
  async function read(values = {}) {
    const file = join(dir, 'vars-' + ++n)
    Object.assign(process.env, {
      GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY_OWNER: 'demo-owner',
      GITHUB_REPOSITORY: 'demo-owner/mini-atoms', GITHUB_ENV: file,
      NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: '', NEXT_PUBLIC_POSTHOG_HOST: '', NEXT_PUBLIC_POSTHOG_GEOIP: '',
      ...values,
    })
    await import('../scripts/pages-telemetry.mjs?case=' + n)
    return existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {}
  }
  const expected = { NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: token, NEXT_PUBLIC_POSTHOG_HOST: host, NEXT_PUBLIC_POSTHOG_GEOIP: '1' }
  assert.deepEqual(await read(), expected)
  assert.deepEqual(await read({ ...expected, NEXT_PUBLIC_POSTHOG_GEOIP: '0' }), { ...expected, NEXT_PUBLIC_POSTHOG_GEOIP: '0' })
  assert.deepEqual(await read({ NEXT_PUBLIC_POSTHOG_HOST: 'off' }), {})
  assert.deepEqual(await read({ GITHUB_REPOSITORY: 'demo-owner/other' }), {})
  assert.equal(calls, 1)
  config = { ...config, token: token + '\nUNTRUSTED=1' }
  assert.deepEqual(await read(), {})
  config = { token, host: host + '.example.org', geoip: true }
  assert.deepEqual(await read(), {})
  config = null
  assert.deepEqual(await read(), {})
})
