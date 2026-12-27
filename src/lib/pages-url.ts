// repo 和 projectId 均先由调用方按白名单校验。保留项目 ID 的大小写。
export function pagesUrl(repo: string, projectId: string) {
  const [owner, name] = repo.split('/')
  return `https://${owner.toLowerCase()}.github.io/${name}/${projectId}/`
}
