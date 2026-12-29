// 对生产构建启动独立测试服务。用一次性的无效值覆盖服务端凭据，仅在浏览器内模拟付费和写入接口。
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { setTimeout as pause } from 'node:timers/promises'

const reserve = createServer()
reserve.listen(0, '127.0.0.1')
await once(reserve, 'listening')
const port = reserve.address().port
const url = 'http://127.0.0.1:' + port
await new Promise((resolve) => reserve.close(resolve))
const dummy = () => randomBytes(24).toString('hex')
const server = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '-p', String(port)],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      NEXT_TELEMETRY_DISABLED: '1',
      CI: '',
      GITHUB_ACTIONS: '',
      IS_PULL_REQUEST: '',
      AGENT_MODE: 'live',
      OPENAI_API_KEY: dummy(),
      DEMO_ACCESS_CODE: dummy(),
      GITHUB_TOKEN: dummy(),
      ATOMS_SYNC_CODE: dummy(),
      ATOMS_GITHUB_REPO: 'test-owner/mini-atoms-projects',
    },
  },
)
try {
  let ready = false
  for (let i = 0; i < 80 && server.exitCode === null; i++) {
    await pause(150)
    if (
      await fetch(url)
        .then((r) => r.ok)
        .catch(() => false)
    ) {
      ready = true
      break
    }
  }
  if (!ready) throw new Error('请先执行 npm run build 并检查本地服务。')
  const suites = process.env.ATOMS_TEST_TELEMETRY === '1'
    ? ['tests/telemetry.e2e.mjs']
    : ['tests/studio.e2e.mjs', 'tests/generation.e2e.mjs', 'tests/images.e2e.mjs']
  const test = spawn(
    process.execPath,
    ['--test', '--test-concurrency=1', ...suites],
    { stdio: 'inherit', env: { ...process.env, STUDIO_URL: url } },
  )
  const [exit] = await once(test, 'exit')
  process.exitCode = exit ?? 1
} finally {
  server.kill('SIGTERM')
}
