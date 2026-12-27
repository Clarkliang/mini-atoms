import { createApiServer } from './api.ts'

const port = Number(process.env.PORT || 10000)
const host = process.env.RENDER === 'true' ? '0.0.0.0' : '127.0.0.1'
const server = createApiServer()
server.listen(port, host, () => console.log(`Mini Atoms API listening on ${host}:${port}`))
process.once('SIGTERM', () => server.close())
