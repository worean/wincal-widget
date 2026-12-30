import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

// 저장소 루트. .env 는 루트 한 곳에 두고 앱과 서버가 함께 읽는다.
const root = resolve(__dirname, '../..')
// 앱과 서버가 같이 쓰는 타입·순수 규칙(packages/shared). 패키지 의존성이 아니라 별칭이라 번들에 그대로 묶인다.
const alias = { '@shared': resolve(root, 'packages/shared/src') }

export default defineConfig({
  main: { envDir: root, resolve: { alias } },
  preload: { envDir: root, resolve: { alias } },
  renderer: {
    envDir: root,
    resolve: { alias },
    plugins: [react()]
  }
})
