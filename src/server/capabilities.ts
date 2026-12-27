// 由本地 Next.js 页面和 Render API 共用。任何返回给浏览器的配置都不能含凭据。
const codePattern = /^[a-zA-Z0-9_-]{24,128}$/

export function liveEnabled() {
  const env = process.env
  return env.AGENT_MODE === 'live' && env.IS_PULL_REQUEST !== 'true'
}

export function generationConfig() {
  const code = process.env.DEMO_ACCESS_CODE
  const key = process.env.OPENAI_API_KEY?.trim()
  if (!liveEnabled() || !code || !codePattern.test(code) || !key ||
      key === code || code === process.env.GITHUB_TOKEN?.trim()) return null
  return { code, key }
}

export function publishingConfig() {
  const env = process.env
  const repo = env.ATOMS_GITHUB_REPO?.trim()
  const token = env.GITHUB_TOKEN?.trim()
  const code = env.ATOMS_SYNC_CODE
  const otherSecrets = [env.DEMO_ACCESS_CODE, env.OPENAI_API_KEY?.trim()]
  if (
    env.GITHUB_ACTIONS === 'true' || /^(1|true)$/i.test(env.CI ?? '') || env.IS_PULL_REQUEST === 'true' ||
    !repo || !/^[a-zA-Z0-9-]+\/mini-atoms-projects$/.test(repo) ||
    !token || !code || !codePattern.test(code) || code === token ||
    otherSecrets.includes(code) || otherSecrets.includes(token)
  ) return null
  return { repo, token, code, otherSecrets }
}

export function capabilities() {
  return { live: !!generationConfig(), repo: publishingConfig()?.repo ?? '' }
}
