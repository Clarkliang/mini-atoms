export function galleryUrl(repo: string) {
  const target = repo || 'Clarkliang/mini-atoms-projects'
  if (!/^[a-zA-Z0-9-]+\/mini-atoms-projects$/.test(target)) throw new Error('应用广场地址配置无效。')
  const [owner, name] = target.split('/')
  return `https://${owner.toLowerCase()}.github.io/${name}/`
}

// projectId 由调用方校验。应用目录保留原有大小写。
export function pagesUrl(repo: string, projectId: string) {
  return galleryUrl(repo) + projectId + '/'
}
