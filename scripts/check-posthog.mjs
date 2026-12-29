// 默认仅测试连通性。显式指定 --send 才会写入一条独立的测试事件。
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { posthogConfig } from '../src/lib/posthog.ts'

const send = process.argv.includes('--send')
const file = new URL('../.env.local', import.meta.url)
let local = {}
try {
  local = parseEnv(readFileSync(file, 'utf8'))
} catch (e) {
  if (e.code !== 'ENOENT') throw Error('读取 .env.local 失败')
}
const config = posthogConfig(
  process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN ?? local.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN,
  process.env.NEXT_PUBLIC_POSTHOG_HOST ?? local.NEXT_PUBLIC_POSTHOG_HOST,
  process.env.NEXT_PUBLIC_POSTHOG_GEOIP ?? local.NEXT_PUBLIC_POSTHOG_GEOIP,
)
const hosts = ['https://us.i.posthog.com', 'https://eu.i.posthog.com']
const origin = 'http://127.0.0.1:3210'

async function check(host, token) {
  const start = Date.now()
  const id = crypto.randomUUID()
  const payload = {
    api_key: token,
    batch: [{
      event: 'mini_atoms_connectivity_test', timestamp: new Date().toISOString(),
      properties: {
        distinct_id: id, environment: 'test', $process_person_profile: false,
        ...(config?.geoip ? {} : { $geoip_disable: true, $ip: null }),
      },
    }],
  }
  const res = await fetch(host + '/batch/', {
    redirect: 'error', signal: AbortSignal.timeout(15000),
    method: send ? 'POST' : 'OPTIONS',
    headers: send ? { 'Content-Type': 'application/json' } : {
      Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type',
    },
    body: send ? JSON.stringify(payload) : undefined,
  })
  console.log(host, send ? 'POST' : 'OPTIONS', res.status, Date.now() - start, 'ms')
  if (!res.ok) throw Error('HTTP 请求失败')
  if (send) {
    console.log('请在 PostHog Activity 搜索 mini_atoms_connectivity_test，核对 distinct_id', id)
  } else {
    const allowed = res.headers.get('access-control-allow-origin')
    if (![origin, '*'].includes(allowed) || !res.headers.get('access-control-allow-methods')?.includes('POST') ||
        !res.headers.get('access-control-allow-headers')?.toLowerCase().includes('content-type'))
      throw Error('未确认跨域权限')
    console.log('预检通过，未发送事件。')
  }
}

if (send && !config) {
  console.error('请在 .env.local 设置公开 Project token (phc_) 及对应的美区或欧区 Host。')
  process.exitCode = 1
} else {
  for (const host of config ? [config.host] : hosts) {
    try {
      await check(host, config?.token)
    } catch (error) {
      console.error(host, '请求未确认，请核查网络及项目配置。', error.cause?.code ?? error.name)
      process.exitCode = 1
    }
  }
}
