export type AppFiles = { html: string; css: string; js: string }
export type AppRuntime = 'vanilla' | 'react'
export type AppSource = AppFiles & { runtime?: AppRuntime }

// 旧导出和早期工具响应没有 runtime。只识别现有的全局 API，不接受自定义 URL。
export function resolveRuntime(js: string, requested?: unknown): AppRuntime {
  if (requested !== undefined && requested !== 'react' && requested !== 'vanilla') {
    throw new TypeError('仅支持原生 JavaScript 或 React。')
  }
  if (requested === 'react' || /\bReact(?:DOM)?\s*\.|\}\s*=\s*(?:window\.)?React\b/.test(js)) return 'react'
  return 'vanilla'
}

// 保持旧版原生项目的 JSON 和提交内容不变，运行库不进入源码或模型上下文。
export function runtimeMetadata(source: AppSource): { runtime?: AppRuntime } {
  return resolveRuntime(source.js, source.runtime) === 'react' ? { runtime: 'react' } : {}
}

export function serializeSource(source: AppSource) {
  const { html, css, js } = source
  return JSON.stringify(
    { format: 'mini-atoms/1', ...runtimeMetadata(source), files: { html, css, js } },
    null,
    2,
  )
}
