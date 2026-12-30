// electron-vite 가 .env 의 MAIN_VITE_* 값을 빌드할 때 main 번들에 넣는다.
interface ImportMetaEnv {
  readonly MAIN_VITE_GOOGLE_CLIENT_ID?: string
  readonly MAIN_VITE_GOOGLE_CLIENT_SECRET?: string
  readonly MAIN_VITE_GOOGLE_REDIRECT_URI?: string
  /** 백엔드 서버 주소(예: https://example.com:8443). 아직 쓰는 곳 없음 */
  readonly MAIN_VITE_SERVER_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
