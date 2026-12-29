import type { Change } from './workspace'
import { resolveRuntime, type AppSource } from './app-runtime.ts'
import { apiFetch } from './api-client.ts'
import type { TraceContext } from './telemetry.ts'

export const sourceUrl = 'https://github.com/Clarkliang/mini-atoms'
export const readingUrl =
  'https://github.com/Clarkliang/mini-atoms-projects/tree/71deba2886c2bee6dec98e4c9c8a44def47bac16/projects/1c352053-bfdd-4d20-8c0d-cb6463399216'
export const samples = [
  '做一个 MORI 咖啡点单页，配上手绘饮品插画。可以加减杯数、自动算出总价，最后确认订单。',
  '增加堂食和外带选项，外带每单收 2 元包装费，空单不收费。',
]
export const reading = [
  '做一个叫「纸间」的每日阅读进度应用。目标 30 页，每次记录 5 页，可以撤销。用暖色纸张和手绘书堆做插画。',
  '增加 20、30、50 页三种阅读目标。切换时保留已读页数，进度条最多显示 100%。',
]
export const prompts = [
  [
    '咖啡点单',
    '做一个名叫 MORI 的中文咖啡点单页，奶油白配深绿。燕麦拿铁 28 元、美式 22 元、抹茶拿铁 30 元。用 SVG 画出每种饮品，支持加减杯数和查看订单总价。',
  ],
  [
    '收藏书单',
    '制作一个风格温暖的个人书架，展示 6 本书和各自的封面。支持根据书名、作者搜索，可以收藏和取消收藏，只看收藏时有空状态。',
  ],
  [
    '待办清单',
    '设计一个清爽的每日待办清单，初始为空。点击添加或按回车都能新增任务。支持行内编辑、保存、取消、删除、标记完成和筛选状态，展示完成进度。刷新预览或重新打开项目后保留任务及完成状态。',
  ],
  [
    '专注时钟',
    '做一个专注计时器，提供 25 分钟专注、5 分钟休息模式和可调整时长，圆形进度条，支持开始、暂停、重置。',
  ],
  [
    '旅行计划',
    '帮我设计一个旅行计划工具，初始展示三天的京都行程，支持按天切换、添加和删除景点、修改交通方式和预算。',
  ],
  [
    '记账工具',
    '制作一个简单的个人记账应用，可以选择消费分类，输入金额，添加和删除消费，按类别展示彩色统计图与总额。',
  ],
]

export type Job =
  | { mode: 'sample'; version: 1 | 2 }
  | { mode: 'replay'; version: 1 | 2 }
  | { mode: 'live'; goal: string; diagnostic?: string; images?: string[] }
  | { mode: 'import'; change: Change; name: string }

export function describe(job: Job) {
  if (job.mode === 'sample') return samples[job.version - 1]
  if (job.mode === 'replay') return reading[job.version - 1]
  if (job.mode === 'import') return '导入 ' + job.name
  return job.goal
}
export function titleFor(job: Job) {
  if (job.mode === 'sample') return 'MORI 咖啡点单'
  if (job.mode === 'replay') return '纸间'
  if (job.mode === 'import') return job.name.replace(/\.json$/i, '').slice(0, 42) || '导入的项目'
  // 项目列表使用独立项目名，避免把自由输入的提示词保存为标题。
  return prompts.find((p) => p[1] === job.goal)?.[0] ?? '新建应用'
}

export function downloadSource(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name.replace(/[\\/:*?"<>|]/g, '-') + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1500)
}

export function messageOf(e: unknown) {
  if (e instanceof DOMException && e.name === 'AbortError') return '操作已取消'
  if (e instanceof TypeError && /fetch/i.test(e.message)) return '网络连接失败，请检查服务后重试。'
  return e instanceof Error ? e.message : '操作失败，请重试。'
}

export async function requestChange(
  job: Job,
  code: string,
  context: {
    files: AppSource | null
    diagnostic?: string
    signal: AbortSignal
  },
  trace?: TraceContext,
): Promise<Change> {
  if (job.mode === 'import') return job.change
  if (job.mode === 'sample') {
    const { sample } = await import('../app/api/agent/mori')
    return sample(job.version)
  }
  if (job.mode === 'replay') {
    const saved =
      job.version === 1
        ? await import('./examples/reading-v1.json')
        : await import('./examples/reading-v2.json')
    return {
      mode: 'replay',
      summary:
        job.version === 1
          ? '完成「纸间」阅读进度页，支持计数、撤销和达标提示。'
          : '新增三档阅读目标。已读页数保持不变，进度随目标更新。',
      files: (['html', 'css', 'js'] as const).map((name) => ({ name, content: saved.default.files[name] })),
    }
  }
  const headers = new Headers({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + code })
  const source = context.files
  const body = {
    mode: 'live',
    goal: job.goal,
    // 启动修复只需要刚生成的源码和诊断，不重复发送或计费参考图。
    images: context.diagnostic ? undefined : job.images,
    runtime: source ? resolveRuntime(source.js, source.runtime) : undefined,
    files: source ? { html: source.html, css: source.css, js: source.js } : null,
    diagnostic: context.diagnostic || job.diagnostic,
  }
  const res = await apiFetch('/api/agent', {
    method: 'POST',
    body: JSON.stringify(body),
    headers,
    signal: context.signal,
  }, trace)
  const result = await res.json().catch(() => null)
  if (!res.ok || !result) throw new Error(result?.error || '生成请求失败，请稍后再试。')
  return result
}
