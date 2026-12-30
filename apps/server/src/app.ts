// HTTP 요청 처리. 서버를 띄우는 일(포트, 종료)은 index.ts 가 하고, 여기는 테스트에서 임의 포트로 띄울 수 있게 둔다.
import { createServer, type Server, type ServerResponse } from 'node:http'
import type { ServerHealth } from '@shared/types'
import pkg from '../package.json' with { type: 'json' }

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(text),
    'cache-control': 'no-store'
  })
  res.end(text)
}

export function createApp(): Server {
  return createServer((req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost')
    if (req.method === 'GET' && pathname === '/api/health') {
      const health: ServerHealth = { ok: true, name: pkg.name, version: pkg.version, time: new Date().toISOString() }
      sendJson(res, 200, health)
      return
    }
    sendJson(res, 404, { ok: false, error: '없는 주소입니다.' })
  })
}
