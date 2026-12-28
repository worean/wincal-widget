// Google 계정 연결 상태와 토큰 보관 (D-SYNC-07). 계정은 하나만 연결한다.
import { app, safeStorage, shell } from 'electron'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { GoogleStatus } from '../../shared/types'
import {
  buildAuthUrl,
  canWriteEvents,
  createAuthSession,
  exchangeCode,
  GoogleProvider,
  refreshAccessToken,
  revokeToken,
  waitForAuthCode,
  type AccessToken,
  type GoogleCalendarInfo,
  type GoogleCredentials
} from './google'
import { ProviderError } from './provider'

const DEFAULT_REDIRECT = 'http://localhost:4000/api/auth/google/callback'

interface Saved {
  /** safeStorage(Windows DPAPI)로 암호화한 refresh token (base64) */
  refreshToken: string
  /** 표시용 계정 이름(기본 캘린더 id = 계정 메일 주소) */
  account?: string
  /** 허용받은 범위(공백으로 구분) */
  scope?: string
}

const tokenFile = (): string => join(app.getPath('userData'), 'wincal-google.json')

let saved: Saved | null | undefined
let access: AccessToken | null = null
let pending: AbortController | null = null

/** .env 의 클라이언트 정보. 없으면 null (연동 기능을 숨기지 않고 설정 방법을 안내한다). */
function credentials(): GoogleCredentials | null {
  const clientId = (process.env.GOOGLE_CLIENT_ID ?? import.meta.env.MAIN_VITE_GOOGLE_CLIENT_ID ?? '').trim()
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET ?? import.meta.env.MAIN_VITE_GOOGLE_CLIENT_SECRET ?? '').trim()
  if (!clientId || !clientSecret) return null
  const redirectUri = (import.meta.env.MAIN_VITE_GOOGLE_REDIRECT_URI ?? '').trim() || DEFAULT_REDIRECT
  return { clientId, clientSecret, redirectUri }
}

function requireCredentials(): GoogleCredentials {
  const c = credentials()
  if (!c) throw new ProviderError('config', 'Google 클라이언트 정보가 없습니다. 프로젝트의 .env 를 확인하세요.')
  return c
}

function load(): Saved | null {
  if (saved !== undefined) return saved
  saved = null
  try {
    if (existsSync(tokenFile())) {
      const raw = JSON.parse(readFileSync(tokenFile(), 'utf8')) as Saved
      if (typeof raw.refreshToken === 'string') saved = raw
    }
  } catch (err) {
    console.warn('[google] 저장된 연결 정보를 읽지 못했습니다:', err)
  }
  return saved
}

async function refreshTokenOf(s: Saved): Promise<string> {
  try {
    const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(Buffer.from(s.refreshToken, 'base64'))
    // 암호화 키가 바뀌었으면 새 키로 다시 저장해 둔다.
    if (shouldReEncrypt) await save(result, s.account, s.scope ?? '')
    return result
  } catch (err) {
    throw new ProviderError('auth', '저장된 Google 연결 정보를 읽지 못했습니다. 다시 연결하세요.', { cause: err })
  }
}

async function save(refreshToken: string, account: string | undefined, scope: string): Promise<void> {
  // 평문으로는 저장하지 않는다.
  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    throw new ProviderError('config', '이 PC 에서 토큰을 암호화해 저장할 수 없어 연결을 완료하지 못했습니다.')
  }
  saved = { refreshToken: (await safeStorage.encryptStringAsync(refreshToken)).toString('base64'), account, scope }
  mkdirSync(dirname(tokenFile()), { recursive: true })
  writeFileSync(tokenFile(), JSON.stringify(saved), 'utf8')
}

async function accessToken(): Promise<string> {
  // 만료 1분 전부터는 새로 받는다.
  if (access && access.expiresAt - Date.now() > 60_000) return access.token
  const s = load()
  if (!s) throw new ProviderError('auth', 'Google 계정이 연결되어 있지 않습니다.')
  access = await refreshAccessToken(requireCredentials(), await refreshTokenOf(s))
  return access.token
}

export const googleAccount = {
  status(): GoogleStatus {
    const s = load()
    return { configured: credentials() !== null, connected: s !== null, canWrite: canWriteEvents(s?.scope), account: s?.account }
  },

  provider(): GoogleProvider {
    return new GoogleProvider(accessToken)
  },

  /**
   * 기본 브라우저에서 로그인하게 하고, 끝나면 계정의 캘린더 목록을 돌려준다.
   * 사용자가 브라우저에서 마칠 때까지(최대 5분) 기다린다.
   */
  async connect(): Promise<GoogleCalendarInfo[]> {
    const c = requireCredentials()
    pending?.abort()
    const controller = new AbortController()
    pending = controller
    try {
      const session = createAuthSession()
      const waiting = waitForAuthCode({ redirectUri: c.redirectUri, state: session.state, signal: controller.signal })
      await waiting.ready
      await shell.openExternal(buildAuthUrl(c, session))
      const code = await waiting.code
      const tokens = await exchangeCode(c, code, session.verifier)
      access = tokens.access
      const calendars = await new GoogleProvider(async () => tokens.access.token).listCalendars()
      await save(tokens.refreshToken, calendars.find((cal) => cal.primary)?.remoteId, tokens.scope)
      return calendars
    } finally {
      if (pending === controller) pending = null
    }
  },

  /** 진행 중인 로그인 대기를 그만둔다. */
  cancelConnect(): void {
    pending?.abort()
  },

  async disconnect(): Promise<void> {
    const s = load()
    // 파일을 지우기 전에 토큰을 풀어 둔다(Google 쪽 권한 해제에 쓴다).
    let token: string | undefined
    try {
      if (s) token = await refreshTokenOf(s)
    } catch (err) {
      console.warn('[google] 저장된 토큰을 읽지 못해 Google 쪽 권한 해제를 건너뜁니다:', err)
    }
    saved = null
    access = null
    rmSync(tokenFile(), { force: true })
    if (!token) return
    try {
      await revokeToken(token)
    } catch (err) {
      console.warn('[google] Google 쪽 권한 해제에 실패했습니다(로컬 연결은 해제됨):', err)
    }
  }
}
