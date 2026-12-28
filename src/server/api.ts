import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { POST as generate } from '../app/api/agent/route.ts'
import { POST as publish } from '../app/api/github/sync/route.ts'
import { capabilities } from './capabilities.ts'
import { maxAgentBytes } from './reference-images.ts'

function webOrigin() {
  const value = process.env.ATOMS_WEB_ORIGIN
  const url = value && URL.parse(value)
  if (
    !url ||
    url.origin !== value ||
    /[*,]/.test(value) ||
    url.port === '0' ||
    !(url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.port))
  )
    throw new Error('请将 ATOMS_WEB_ORIGIN 设为单个 HTTPS 源，或本地 http://127.0.0.1:端口，不含路径。')
  return value
}

function error(status: number, message: string) {
  return Response.json({ error: message }, { status })
}

async function dispatch(req: IncomingMessage, res: ServerResponse, allowed: string) {
  const origin = req.headers.origin
  if (origin !== undefined) {
    if (origin !== allowed) return error(403, '不允许此来源。')
    res.setHeader('Access-Control-Allow-Origin', allowed)
  }

  const path = req.url
  if (path !== '/api/capabilities' && path !== '/api/agent' && path !== '/api/github/sync')
    return error(404, '未知接口。')
  const method = path === '/api/capabilities' ? 'GET' : 'POST'
  if (req.method === 'OPTIONS') {
    const requested = req.headers['access-control-request-method']
    const headers = req.headers['access-control-request-headers']
    if (
      (requested && requested !== method) ||
      (headers && headers.split(',').some((name) => !/^(authorization|content-type)$/i.test(name.trim())))
    )
      return error(403, '不允许此预检请求。')
    res.setHeader('Access-Control-Allow-Methods', method)
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    res.setHeader('Access-Control-Max-Age', '600')
    return new Response(null, { status: 204 })
  }
  if (req.method !== method) {
    res.setHeader('Allow', method + ', OPTIONS')
    return error(405, '请求方法不支持。')
  }
  if (method === 'GET') return Response.json(capabilities())

  // 读完请求体后，浏览器仍可能取消生成。响应连接关闭时把取消信号转交给上游。
  const controller = new AbortController()
  res.once('close', () => {
    if (!res.writableEnded) controller.abort()
  })

  const limit = path === '/api/agent' ? maxAgentBytes : 800_000
  const chunks: Buffer[] = []
  let size = 0
  if (Number(req.headers['content-length']) > limit) return error(413, '请求过大。')
  // 超限时保留连接以返回 413，分块上传也必须逐块计数。
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > limit) return error(413, '请求过大。')
    chunks.push(chunk)
  }
  const request = new Request('http://localhost' + path, {
    method,
    signal: controller.signal,
    headers: {
      'Content-Type': req.headers['content-type'] ?? '',
      Authorization: req.headers.authorization ?? '',
    },
    body: Buffer.concat(chunks),
  })
  return path === '/api/agent' ? generate(request) : publish(request)
}

// Render 只提供这三个接口。CORS 约束浏览器访问，两个业务处理器各自验证口令。
export function createApiServer() {
  const allowed = webOrigin()
  return createServer({ requestTimeout: 30_000 }, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Vary', 'Origin')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    try {
      const result = await dispatch(req, res, allowed)
      if (!req.complete) res.shouldKeepAlive = false
      res.statusCode = result.status
      res.end(await result.text())
    } catch {
      if (res.destroyed) return
      res.statusCode = 500
      res.end(JSON.stringify({ error: '服务暂时不可用。' }))
    }
  })
}
