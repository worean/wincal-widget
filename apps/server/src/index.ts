// 서버 진입점. 설정은 저장소 루트의 .env 에서 읽는다(npm 스크립트가 --env-file-if-exists 로 넘긴다).
//   SERVER_PORT: 듣는 포트(기본 4000)
//   SERVER_HOST: 듣는 주소(기본 127.0.0.1, 이 PC 에서만 접속). 다른 PC 에서 접속하게 하려면 0.0.0.0
import { createApp } from './app.ts'

const port = Number(process.env.SERVER_PORT) || 4000
const host = process.env.SERVER_HOST?.trim() || '127.0.0.1'

const server = createApp()
server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[server] 포트 ${port}번을 다른 프로그램이 쓰고 있습니다. 그 프로그램을 끄거나 .env 의 SERVER_PORT 를 바꾸세요.`)
  } else {
    console.error('[server] 시작하지 못했습니다:', err)
  }
  process.exit(1)
})
server.listen(port, host, () => {
  console.log(`[server] http://${host}:${port} 에서 듣는 중`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)))
}
