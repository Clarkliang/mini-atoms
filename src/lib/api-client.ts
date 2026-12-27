// Pages 在构建时固定服务来源。本地 Next.js 继续使用相对路径。
const origin = process.env.NEXT_PUBLIC_ATOMS_API_ORIGIN || ''
export const hasRemoteApi = !!origin

type Endpoint = '/api/agent' | '/api/github/sync' | '/api/capabilities'

export function apiFetch(path: Endpoint, init: RequestInit) {
  return fetch(origin + path, {
    ...init,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    mode: origin ? 'cors' : 'same-origin',
  })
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
