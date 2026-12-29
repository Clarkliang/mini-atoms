import { track, type TraceContext } from './telemetry.ts'

// Pages 在构建时固定服务来源。本地 Next.js 继续使用相对路径。
const origin = process.env.NEXT_PUBLIC_ATOMS_API_ORIGIN || ''
export const hasRemoteApi = !!origin

type Endpoint = '/api/agent' | '/api/github/sync' | '/api/capabilities'

export async function apiFetch(path: Endpoint, init: RequestInit, context: TraceContext = {}) {
  const begin = Date.now()
  const fields = () => ({ ...context, endpoint: path, duration_ms: Date.now() - begin })
  try {
    const res = await fetch(origin + path, {
      ...init,
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      mode: origin ? 'cors' : 'same-origin',
    })
    track('api_request', { ...fields(), result: res.ok ? 'ok' : 'http_error', status: res.status })
    return res
  } catch (error) {
    const result = init.signal?.aborted
      ? init.signal.reason?.name === 'TimeoutError' ? 'timeout' : 'cancelled'
      : 'network'
    track('api_request', { ...fields(), result })
    throw error
  }
}

export async function remoteCapabilities(signal: AbortSignal) {
  const res = await apiFetch('/api/capabilities', {
    signal: AbortSignal.any([signal, AbortSignal.timeout(90_000)]),
  })
  if (!res.ok) throw new Error('无法连接服务。')
  const data = await res.json()
  if (
    typeof data?.live !== 'boolean' ||
    typeof data.repo !== 'string' ||
    (data.repo && !/^[a-zA-Z0-9-]+\/mini-atoms-projects$/.test(data.repo))
  ) throw new Error('服务配置无效。')
  return { live: data.live, repo: data.repo as string }
}
