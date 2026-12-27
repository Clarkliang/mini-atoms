import Studio from '@/components/Studio'
import { connection } from 'next/server'

export default async function Page() {
  if (process.env.ATOMS_STATIC === '1') return <Studio live={false} repo="" />
  await connection()
  const env = process.env
  const allowed = !env.VERCEL_ENV || env.VERCEL_ENV === 'production'
  const live = !!(allowed && env.AGENT_MODE === 'live' && env.OPENAI_API_KEY?.trim() && env.DEMO_ACCESS_CODE)
  const repo = env.ATOMS_GITHUB_REPO?.trim() || ''
  const publishing =
    allowed &&
    /^[a-zA-Z0-9-]+\/mini-atoms-projects$/.test(repo) &&
    !!env.GITHUB_TOKEN?.trim() &&
    !!env.ATOMS_SYNC_CODE &&
    !/^(1|true)$/i.test(env.CI || '') &&
    env.GITHUB_ACTIONS !== 'true'
  // 仅传递服务开关和公开的仓库名，服务端接口仍会独立校验每次请求。
  return <Studio live={live} repo={publishing ? repo : ''} />
}
