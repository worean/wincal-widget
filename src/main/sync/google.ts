// Google 캘린더 제공자와 OAuth 절차 (D-SYNC-07).
// Electron 에 의존하지 않는다(테스트 가능). 토큰 보관과 브라우저 열기는 googleAccount.ts 가 맡는다.
import { createHash, randomBytes } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { CalendarEvent } from '../../shared/types'
import {
  assertDateRange,
  ProviderError,
  type CalendarProvider,
  type DateRange,
  type FetchEventsResult,
  type ProviderCalendar
} from './provider'
import { formatDateTime, instantToWall, parseDateString, wallToInstant } from './timezone'

export interface GoogleCredentials {
  clientId: string
  clientSecret: string
  /** Google Cloud 에 등록한 리디렉션 주소와 글자 하나까지 같아야 한다. */
  redirectUri: string
}

/** 읽기 전용. 외부 캘린더는 가져오기만 하고 이슈·로컬 일정을 내보내지 않는다(R-SYNC-08). */
export const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly'

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke'
const API = 'https://www.googleapis.com/calendar/v3'
const TIMEOUT_MS = 20_000
/** 시간 지정 일정의 끝이 시작보다 늦지 않을 때 화면에 보이도록 주는 길이 */
const MIN_DURATION_MS = 30 * 60_000

type Fetch = typeof fetch

const base64url = (buf: Buffer): string => buf.toString('base64url')

/** 로그인 한 번에 쓰는 값: 위조 방지용 state 와 PKCE 검증값 */
export function createAuthSession(): { state: string; verifier: string; challenge: string } {
  const verifier = base64url(randomBytes(32))
  return {
    state: base64url(randomBytes(16)),
    verifier,
    challenge: base64url(createHash('sha256').update(verifier).digest())
  }
}

export function buildAuthUrl(credentials: GoogleCredentials, session: { state: string; challenge: string }): string {
  const params = new URLSearchParams({
    client_id: credentials.clientId,
    redirect_uri: credentials.redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPE,
    state: session.state,
    code_challenge: session.challenge,
    code_challenge_method: 'S256',
    // refresh token 을 받으려면 offline + consent 가 필요하다.
    access_type: 'offline',
    prompt: 'consent'
  })
  return `${AUTH_URL}?${params}`
}

const page = (title: string, body: string): string =>
  `<!doctype html><meta charset="utf-8"><title>WinCal 위젯</title>` +
  `<body style="font:16px/1.6 'Malgun Gothic',sans-serif;margin:15vh auto;max-width:420px;padding:0 24px">` +
  `<h1 style="font-size:20px">${title}</h1><p>${body}</p>`

/**
 * 리디렉션 주소(localhost)에서 로그인 결과를 한 번 기다린다.
 * 브라우저가 localhost 를 IPv4·IPv6 어느 쪽으로 풀지 모르므로 양쪽에서 듣는다. 이 PC 밖에서는 접속할 수 없다.
 */
export function waitForAuthCode(options: {
  redirectUri: string
  state: string
  timeoutMs?: number
  signal?: AbortSignal
}): { ready: Promise<void>; code: Promise<string> } {
  const target = new URL(options.redirectUri)
  const port = Number(target.port) || 80
  const servers: Server[] = []
  let settle: { resolve(code: string): void; reject(err: Error): void }
  const code = new Promise<string>((resolve, reject) => {
    settle = { resolve, reject }
  })

  const close = (): void => {
    clearTimeout(timer)
    for (const s of servers) {
      s.close()
      s.closeAllConnections()
    }
  }
  const fail = (err: Error): void => {
    close()
    settle.reject(err)
  }
  const timer = setTimeout(
    () => fail(new ProviderError('timeout', '로그인을 기다리다 시간이 지났습니다. 다시 시도하세요.')),
    options.timeoutMs ?? 5 * 60_000
  )
  options.signal?.addEventListener('abort', () => fail(new ProviderError('auth', '로그인을 취소했습니다.')))

  const listen = (host: string): Promise<boolean> =>
    new Promise((resolve) => {
      const server = createServer((req, res) => {
        const url = new URL(req.url ?? '/', options.redirectUri)
        const html = (status: number, title: string, body: string): void => {
          res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', connection: 'close' })
          res.end(page(title, body))
        }
        if (url.pathname !== target.pathname) return html(404, '찾을 수 없습니다', '')
        // 다른 곳에서 만든 요청이 끼어들지 못하게 state 가 같은 응답만 받는다.
        if (url.searchParams.get('state') !== options.state) {
          return html(400, '연결하지 못했습니다', '요청이 일치하지 않습니다. 위젯에서 다시 시도하세요.')
        }
        const error = url.searchParams.get('error')
        const value = url.searchParams.get('code')
        if (error || !value) {
          html(400, '연결하지 못했습니다', '위젯으로 돌아가 다시 시도하세요.')
          return fail(
            new ProviderError(
              'auth',
              error === 'access_denied' ? 'Google 계정 접근을 허용하지 않았습니다.' : `Google 로그인 오류: ${error ?? '코드 없음'}`
            )
          )
        }
        html(200, 'Google 캘린더를 연결했습니다', '이 창을 닫고 위젯으로 돌아가세요.')
        close()
        settle.resolve(value)
      })
      server.once('error', () => resolve(false))
      server.listen(port, host, () => {
        servers.push(server)
        resolve(true)
      })
    })

  const ready = Promise.all([listen('127.0.0.1'), listen('::1')]).then(([v4, v6]) => {
    if (v4 || v6) return
    const err = new ProviderError(
      'config',
      `로그인 결과를 받을 포트 ${port}번을 열지 못했습니다. 이 포트를 쓰는 다른 프로그램을 끄고 다시 시도하세요.`
    )
    fail(err)
    throw err
  })
  // ready 가 실패하면 code 도 실패한다. 호출자가 한쪽만 기다려도 처리되지 않은 거부가 남지 않게 한다.
  code.catch(() => {})
  return { ready, code }
}

interface TokenResponse {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}

async function request(fetchImpl: Fetch, url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetchImpl(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch (err) {
    const timeout = err instanceof Error && err.name === 'TimeoutError'
    throw new ProviderError(
      timeout ? 'timeout' : 'network',
      timeout ? 'Google 응답이 너무 늦습니다.' : 'Google 에 연결하지 못했습니다.',
      { cause: err }
    )
  }
}

async function tokenRequest(fetchImpl: Fetch, body: Record<string, string>): Promise<TokenResponse> {
  const res = await request(fetchImpl, TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body).toString()
  })
  const json = (await res.json().catch(() => ({}))) as TokenResponse
  if (res.ok && json.access_token) return json
  // invalid_grant: refresh token 이 취소·만료됨 → 다시 연결해야 한다.
  if (json.error === 'invalid_grant') {
    throw new ProviderError('auth', 'Google 계정 연결이 만료되었습니다. 캘린더 화면에서 다시 연결하세요.')
  }
  if (json.error === 'invalid_client') {
    throw new ProviderError('config', 'Google 클라이언트 ID 또는 보안 비밀이 올바르지 않습니다(.env 확인).')
  }
  throw new ProviderError('auth', `Google 인증 실패: ${json.error_description ?? json.error ?? `HTTP ${res.status}`}`)
}

export interface AccessToken {
  token: string
  /** 만료 시점(ms) */
  expiresAt: number
}

const toAccessToken = (json: TokenResponse): AccessToken => ({
  token: json.access_token!,
  expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000
})

/** 로그인으로 받은 코드를 토큰으로 바꾼다. */
export async function exchangeCode(
  credentials: GoogleCredentials,
  code: string,
  verifier: string,
  fetchImpl: Fetch = fetch
): Promise<{ access: AccessToken; refreshToken: string }> {
  const json = await tokenRequest(fetchImpl, {
    grant_type: 'authorization_code',
    code,
    code_verifier: verifier,
    client_id: credentials.clientId,
    client_secret: credentials.clientSecret,
    redirect_uri: credentials.redirectUri
  })
  if (!json.refresh_token) {
    throw new ProviderError('auth', 'Google 이 계속 연결에 필요한 토큰을 주지 않았습니다. 다시 시도하세요.')
  }
  return { access: toAccessToken(json), refreshToken: json.refresh_token }
}

export async function refreshAccessToken(
  credentials: GoogleCredentials,
  refreshToken: string,
  fetchImpl: Fetch = fetch
): Promise<AccessToken> {
  return toAccessToken(
    await tokenRequest(fetchImpl, {
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret
    })
  )
}

/** 연결 해제 때 Google 쪽 권한도 거둔다. 실패해도 로컬 연결 해제는 계속한다. */
export async function revokeToken(token: string, fetchImpl: Fetch = fetch): Promise<void> {
  await request(fetchImpl, REVOKE_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token }).toString()
  })
}

interface GoogleTime {
  date?: string
  dateTime?: string
}

export interface GoogleEvent {
  id: string
  status?: string
  summary?: string
  description?: string
  start?: GoogleTime
  end?: GoogleTime
  attendees?: { self?: boolean; responseStatus?: string }[]
}

/**
 * Google 일정 → 앱 일정. 표시하지 않을 일정(취소됨, 내가 거절함, 시각 없음)은 null.
 * 시간 지정 일정은 이 PC 의 시간대로 바꾼다.
 */
export function normalizeGoogleEvent(event: GoogleEvent, calendarId: string): CalendarEvent | null {
  if (event.status === 'cancelled' || !event.start || !event.end) return null
  if (event.attendees?.some((a) => a.self && a.responseStatus === 'declined')) return null
  const base = {
    id: `${calendarId}:${event.id}`,
    calendarId,
    title: event.summary ?? '',
    ...(event.description ? { description: event.description } : {})
  }
  if (event.start.date && event.end.date) {
    // Google 의 종일 일정 종료일도 exclusive 다.
    return { ...base, allDay: true, start: event.start.date, end: event.end.date }
  }
  if (!event.start.dateTime || !event.end.dateTime) return null
  const start = Date.parse(event.start.dateTime)
  let end = Date.parse(event.end.dateTime)
  if (Number.isNaN(start) || Number.isNaN(end)) return null
  if (end <= start) end = start + MIN_DURATION_MS
  return {
    ...base,
    allDay: false,
    start: formatDateTime(instantToWall(start, undefined)),
    end: formatDateTime(instantToWall(end, undefined))
  }
}

interface CalendarListEntry {
  id: string
  summary?: string
  summaryOverride?: string
  backgroundColor?: string
  primary?: boolean
  selected?: boolean
  deleted?: boolean
}

export interface GoogleCalendarInfo extends ProviderCalendar {
  /** Google 쪽 캘린더 id */
  remoteId: string
  primary: boolean
  /** Google 캘린더 화면에서 체크해 둔 캘린더인지 */
  selected: boolean
}

export const GOOGLE_ACCOUNT_ID = 'google'

export class GoogleProvider implements CalendarProvider {
  readonly kind = 'google' as const
  readonly accountId = GOOGLE_ACCOUNT_ID

  constructor(
    /** 유효한 access token 을 돌려준다(만료되면 갱신). */
    private readonly accessToken: () => Promise<string>,
    private readonly fetchImpl: Fetch = fetch
  ) {}

  private async get<T>(path: string, params: Record<string, string>): Promise<T> {
    const res = await request(this.fetchImpl, `${API}${path}?${new URLSearchParams(params)}`, {
      headers: { authorization: `Bearer ${await this.accessToken()}` }
    })
    if (res.ok) return (await res.json()) as T
    const detail = ((await res.json().catch(() => ({}))) as { error?: { message?: string } }).error?.message
    if (res.status === 401) {
      throw new ProviderError('auth', 'Google 계정 연결이 만료되었습니다. 캘린더 화면에서 다시 연결하세요.')
    }
    if (res.status === 403) {
      // 주로 Cloud 프로젝트에서 Calendar API 를 켜지 않았을 때다. Google 이 준 사유를 그대로 보여 준다.
      throw new ProviderError('auth', `Google 이 요청을 거부했습니다: ${detail ?? 'HTTP 403'}`)
    }
    if (res.status === 404) throw new ProviderError('not-found', 'Google 에서 캘린더를 찾지 못했습니다.')
    throw new ProviderError('http', `Google 캘린더 오류: ${detail ?? `HTTP ${res.status}`}`)
  }

  async listCalendars(): Promise<GoogleCalendarInfo[]> {
    const calendars: GoogleCalendarInfo[] = []
    let pageToken: string | undefined
    do {
      const body = await this.get<{ items?: CalendarListEntry[]; nextPageToken?: string }>('/users/me/calendarList', {
        maxResults: '250',
        ...(pageToken ? { pageToken } : {})
      })
      for (const item of body.items ?? []) {
        if (item.deleted) continue
        calendars.push({
          id: `${GOOGLE_ACCOUNT_ID}/${item.id}`,
          remoteId: item.id,
          name: item.summaryOverride ?? item.summary ?? item.id,
          color: item.backgroundColor,
          readOnly: true,
          primary: Boolean(item.primary),
          selected: Boolean(item.selected)
        })
      }
      pageToken = body.nextPageToken
    } while (pageToken)
    return calendars
  }

  /** 반복 일정은 Google 이 발생일마다 전개해 준다(singleEvents). */
  async fetchEvents(calendarId: string, range: DateRange): Promise<FetchEventsResult> {
    assertDateRange(range)
    const prefix = `${GOOGLE_ACCOUNT_ID}/`
    if (!calendarId.startsWith(prefix)) throw new ProviderError('config', `Google 캘린더가 아닙니다: ${calendarId}`)
    const remoteId = calendarId.slice(prefix.length)
    const iso = (date: string): string => new Date(wallToInstant(parseDateString(date), undefined)).toISOString()
    const events: CalendarEvent[] = []
    let pageToken: string | undefined
    do {
      const body = await this.get<{ items?: GoogleEvent[]; nextPageToken?: string }>(
        `/calendars/${encodeURIComponent(remoteId)}/events`,
        {
          singleEvents: 'true',
          timeMin: iso(range.start),
          timeMax: iso(range.end),
          maxResults: '2500',
          ...(pageToken ? { pageToken } : {})
        }
      )
      for (const item of body.items ?? []) {
        const event = normalizeGoogleEvent(item, calendarId)
        if (event) events.push(event)
      }
      pageToken = body.nextPageToken
    } while (pageToken)
    return { events, warnings: [] }
  }
}
