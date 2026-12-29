// 仅用于 Pages 正式构建。Actions 变量优先，缺省时可复用同一账号下应用广场的公开配置。
import { appendFileSync } from 'node:fs'
import { posthogConfig } from '../src/lib/posthog.ts'

const { GITHUB_REPOSITORY_OWNER: owner, GITHUB_ENV: file, GITHUB_REPOSITORY: repo } = process.env
const config = async () => {
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST
  const geoip = process.env.NEXT_PUBLIC_POSTHOG_GEOIP
  if (token || host || geoip) return posthogConfig(token, host, geoip)
  if (repo !== owner + '/mini-atoms' || !/^[a-z\d-]+$/i.test(owner)) return null
  try {
    const res = await fetch(
      'https://raw.githubusercontent.com/' + owner + '/mini-atoms-projects/gh-pages/posthog-public.json',
      { redirect: 'error', signal: AbortSignal.timeout(10000) },
    )
    if (!res.ok) return null
    const data = await res.json()
    if (typeof data.geoip !== 'boolean') return null
    return posthogConfig(data.token, data.host, data.geoip ? '1' : '0')
  } catch {
    return null
  }
}

if (file && process.env.GITHUB_ACTIONS === 'true') {
  const settings = await config()
  if (settings) {
    // 只写入已校验的公开字段，远端不能指定变量名或任意采集域名。
    appendFileSync(file, [
      'NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN=' + settings.token,
      'NEXT_PUBLIC_POSTHOG_HOST=' + settings.host,
      'NEXT_PUBLIC_POSTHOG_GEOIP=' + (settings.geoip ? '1' : '0'),
      '',
    ].join('\n'))
    console.log('已启用工作台访问统计', settings.host)
  } else {
    console.log('没有可用的公开统计配置，继续构建工作台。')
  }
}
