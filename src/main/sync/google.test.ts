import { describe, expect, it } from 'vitest'
import {
  buildAuthUrl,
  createAuthSession,
  exchangeCode,
  GoogleProvider,
  normalizeGoogleEvent,
  refreshAccessToken,
  waitForAuthCode,
  type GoogleCredentials
} from './google'
import { ProviderError } from './provider'
import { formatDateTime, instantToWall } from './timezone'

const credentials: GoogleCredentials = {
  clientId: 'client-id',
  clientSecret: 'client-secret',
  redirectUri: 'http://localhost:4000/api/auth/google/callback'
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/** 호출 기록을 남기는 가짜 fetch */
function fakeFetch(handler: (url: URL, init?: RequestInit) => Response): { fetch: typeof fetch; calls: { url: URL; init?: RequestInit }[] } {
  const calls: { url: URL; init?: RequestInit }[] = []
  const impl = async (input: Parameters<typeof fetch>[0], init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input))
    calls.push({ url, init })
    return handler(url, init)
  }
  return { fetch: impl as typeof fetch, calls }
}

/** 이 PC 시간대의 'YYYY-MM-DDTHH:mm' */
const local = (iso: string): string => formatDateTime(instantToWall(Date.parse(iso), undefined))

describe('로그인 주소', () => {
  it('읽기 전용 범위와 PKCE, 오프라인 접근을 요청한다', () => {
    const session = createAuthSession()
    const url = new URL(buildAuthUrl(credentials, session))
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(url.searchParams.get('client_id')).toBe('client-id')
    expect(url.searchParams.get('redirect_uri')).toBe(credentials.redirectUri)
    expect(url.searchParams.get('scope')).toBe('https://www.googleapis.com/auth/calendar.readonly')
    expect(url.searchParams.get('state')).toBe(session.state)
    expect(url.searchParams.get('code_challenge')).toBe(session.challenge)
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    expect(url.searchParams.get('access_type')).toBe('offline')
    // 보안 비밀은 브라우저 주소에 넣지 않는다.
    expect(url.toString()).not.toContain('client-secret')
  })

  it('세션마다 state 와 검증값이 다르다', () => {
    const a = createAuthSession()
    const b = createAuthSession()
    expect(a.state).not.toBe(b.state)
    expect(a.verifier).not.toBe(b.verifier)
  })
})

describe('로그인 결과 대기', () => {
  // 실제 4000번은 다른 프로그램이 쓰고 있을 수 있어 시험용 포트를 쓴다.
  const redirectUri = 'http://localhost:47631/api/auth/google/callback'

  it('state 가 같은 응답의 코드를 받는다', async () => {
    const waiting = waitForAuthCode({ redirectUri, state: 'abc' })
    await waiting.ready
    const wrong = await fetch(`http://127.0.0.1:47631/api/auth/google/callback?state=other&code=bad`)
    expect(wrong.status).toBe(400)
    const other = await fetch(`http://127.0.0.1:47631/elsewhere?state=abc&code=bad`)
    expect(other.status).toBe(404)
    const ok = await fetch(`http://127.0.0.1:47631/api/auth/google/callback?state=abc&code=the-code`)
    expect(ok.status).toBe(200)
    expect(await waiting.code).toBe('the-code')
  })

  it('사용자가 거부하면 인증 오류로 끝난다', async () => {
    const waiting = waitForAuthCode({ redirectUri, state: 'abc' })
    await waiting.ready
    await fetch(`http://127.0.0.1:47631/api/auth/google/callback?state=abc&error=access_denied`)
    await expect(waiting.code).rejects.toMatchObject({ code: 'auth', message: 'Google 계정 접근을 허용하지 않았습니다.' })
  })

  it('취소하면 기다리기를 끝내고 포트를 놓는다', async () => {
    const controller = new AbortController()
    const waiting = waitForAuthCode({ redirectUri, state: 'abc', signal: controller.signal })
    await waiting.ready
    controller.abort()
    await expect(waiting.code).rejects.toMatchObject({ message: '로그인을 취소했습니다.' })
    // 포트가 풀렸으면 다시 열 수 있다.
    const again = waitForAuthCode({ redirectUri, state: 'abc', signal: controller.signal, timeoutMs: 50 })
    await again.ready
    await expect(again.code).rejects.toMatchObject({ code: 'timeout' })
  })

  it('포트를 열지 못하면 포트 번호를 알려 준다', async () => {
    const first = waitForAuthCode({ redirectUri, state: 'abc', timeoutMs: 2000 })
    await first.ready
    const controller = new AbortController()
    const second = waitForAuthCode({ redirectUri, state: 'abc', signal: controller.signal })
    await expect(second.ready).rejects.toMatchObject({ code: 'config' })
    await expect(second.code).rejects.toThrow('47631')
    await fetch(`http://127.0.0.1:47631/api/auth/google/callback?state=abc&code=x`)
    await first.code
  })
})

describe('토큰', () => {
  it('코드를 토큰으로 바꿀 때 검증값과 리디렉션 주소를 보낸다', async () => {
    const { fetch: f, calls } = fakeFetch(() => json({ access_token: 'at', refresh_token: 'rt', expires_in: 3600 }))
    const before = Date.now()
    const result = await exchangeCode(credentials, 'code-1', 'verifier-1', f)
    expect(result.refreshToken).toBe('rt')
    expect(result.access.token).toBe('at')
    expect(result.access.expiresAt).toBeGreaterThanOrEqual(before + 3600_000)
    const body = new URLSearchParams(String(calls[0].init?.body))
    expect(Object.fromEntries(body)).toEqual({
      grant_type: 'authorization_code',
      code: 'code-1',
      code_verifier: 'verifier-1',
      client_id: 'client-id',
      client_secret: 'client-secret',
      redirect_uri: credentials.redirectUri
    })
  })

  it('refresh token 이 없으면 연결을 완료하지 않는다', async () => {
    const { fetch: f } = fakeFetch(() => json({ access_token: 'at' }))
    await expect(exchangeCode(credentials, 'c', 'v', f)).rejects.toBeInstanceOf(ProviderError)
  })

  it('연결이 취소·만료됐으면 다시 연결하라고 알린다', async () => {
    const { fetch: f } = fakeFetch(() => json({ error: 'invalid_grant' }, 400))
    await expect(refreshAccessToken(credentials, 'rt', f)).rejects.toMatchObject({
      code: 'auth',
      message: expect.stringContaining('다시 연결')
    })
  })

  it('클라이언트 정보가 틀리면 설정 오류로 알린다', async () => {
    const { fetch: f } = fakeFetch(() => json({ error: 'invalid_client' }, 401))
    await expect(refreshAccessToken(credentials, 'rt', f)).rejects.toMatchObject({ code: 'config' })
  })

  it('연결하지 못하면 네트워크 오류다', async () => {
    const f = (async () => {
      throw new TypeError('fetch failed')
    }) as unknown as typeof fetch
    await expect(refreshAccessToken(credentials, 'rt', f)).rejects.toMatchObject({ code: 'network' })
  })
})

describe('일정 변환', () => {
  const CAL = 'google/me@example.com'

  it('종일 일정은 날짜를 그대로 쓴다(종료 exclusive)', () => {
    expect(
      normalizeGoogleEvent({ id: 'e1', summary: '휴가', start: { date: '2026-12-29' }, end: { date: '2026-12-31' } }, CAL)
    ).toEqual({ id: `${CAL}:e1`, calendarId: CAL, title: '휴가', allDay: true, start: '2026-12-29', end: '2026-12-31' })
  })

  it('시간 지정 일정은 이 PC 의 시간대로 바꾼다', () => {
    const event = normalizeGoogleEvent(
      {
        id: 'e2',
        summary: '회의',
        description: '안건',
        start: { dateTime: '2026-12-29T10:00:00+09:00' },
        end: { dateTime: '2026-12-29T02:30:00Z' }
      },
      CAL
    )
    expect(event).toEqual({
      id: `${CAL}:e2`,
      calendarId: CAL,
      title: '회의',
      description: '안건',
      allDay: false,
      start: local('2026-12-29T01:00:00Z'),
      end: local('2026-12-29T02:30:00Z')
    })
  })

  it('끝이 시작보다 늦지 않으면 30분으로 표시한다', () => {
    const event = normalizeGoogleEvent(
      { id: 'e3', start: { dateTime: '2026-12-29T01:00:00Z' }, end: { dateTime: '2026-12-29T01:00:00Z' } },
      CAL
    )
    expect(event?.end).toBe(local('2026-12-29T01:30:00Z'))
    expect(event?.title).toBe('')
  })

  it('취소된 일정, 내가 거절한 일정, 시각이 없는 일정은 뺀다', () => {
    const time = { start: { date: '2026-12-29' }, end: { date: '2026-12-30' } }
    expect(normalizeGoogleEvent({ id: 'a', status: 'cancelled', ...time }, CAL)).toBeNull()
    expect(normalizeGoogleEvent({ id: 'b', ...time, attendees: [{ self: true, responseStatus: 'declined' }] }, CAL)).toBeNull()
    expect(normalizeGoogleEvent({ id: 'c' }, CAL)).toBeNull()
    // 다른 참석자가 거절한 것은 내 일정에 영향이 없다.
    expect(normalizeGoogleEvent({ id: 'd', ...time, attendees: [{ responseStatus: 'declined' }] }, CAL)).not.toBeNull()
  })
})

describe('GoogleProvider', () => {
  const provider = (f: typeof fetch): GoogleProvider => new GoogleProvider(async () => 'access-1', f)

  it('캘린더 목록을 여러 쪽에 걸쳐 받는다', async () => {
    const { fetch: f, calls } = fakeFetch((url) =>
      url.searchParams.get('pageToken')
        ? json({ items: [{ id: 'team@group.calendar.google.com', summary: '팀', summaryOverride: '우리 팀' }] })
        : json({
            nextPageToken: 'p2',
            items: [
              { id: 'me@example.com', summary: 'me@example.com', primary: true, selected: true, backgroundColor: '#9fe1e7' },
              { id: 'gone', deleted: true }
            ]
          })
    )
    expect(await provider(f).listCalendars()).toEqual([
      { id: 'google/me@example.com', remoteId: 'me@example.com', name: 'me@example.com', color: '#9fe1e7', readOnly: true, primary: true, selected: true },
      { id: 'google/team@group.calendar.google.com', remoteId: 'team@group.calendar.google.com', name: '우리 팀', color: undefined, readOnly: true, primary: false, selected: false }
    ])
    expect(calls).toHaveLength(2)
    expect(new Headers(calls[0].init?.headers).get('authorization')).toBe('Bearer access-1')
  })

  it('기간 안의 일정을 전개된 상태로 요청하고 여러 쪽을 합친다', async () => {
    const { fetch: f, calls } = fakeFetch((url) =>
      url.searchParams.get('pageToken')
        ? json({ items: [{ id: 'b', summary: '둘', start: { date: '2026-12-30' }, end: { date: '2026-12-31' } }] })
        : json({
            nextPageToken: 'p2',
            items: [
              { id: 'a', summary: '하나', start: { date: '2026-12-29' }, end: { date: '2026-12-30' } },
              { id: 'x', status: 'cancelled' }
            ]
          })
    )
    const id = 'google/ko.south_korea#holiday@group.v.calendar.google.com'
    const result = await provider(f).fetchEvents(id, { start: '2026-12-01', end: '2027-01-01' })
    expect(result.events.map((e) => e.title)).toEqual(['하나', '둘'])
    expect(result.warnings).toEqual([])
    const first = calls[0].url
    // 캘린더 id 의 '#' 가 주소에서 잘리지 않아야 한다.
    expect(first.pathname).toBe('/calendar/v3/calendars/ko.south_korea%23holiday%40group.v.calendar.google.com/events')
    expect(first.searchParams.get('singleEvents')).toBe('true')
    expect(first.searchParams.get('timeMin')).toBe(new Date(2026, 11, 1).toISOString())
    expect(first.searchParams.get('timeMax')).toBe(new Date(2027, 0, 1).toISOString())
  })

  it('401 은 다시 연결, 403 은 Google 이 준 사유를 알린다', async () => {
    const denied = fakeFetch(() => json({ error: { message: 'Google Calendar API has not been used in project 1 before or it is disabled.' } }, 403))
    await expect(provider(denied.fetch).listCalendars()).rejects.toMatchObject({
      code: 'auth',
      message: expect.stringContaining('Google Calendar API has not been used')
    })
    const expired = fakeFetch(() => json({}, 401))
    await expect(provider(expired.fetch).listCalendars()).rejects.toMatchObject({ message: expect.stringContaining('다시 연결') })
  })

  it('Google 캘린더가 아닌 id 는 거부한다', async () => {
    const { fetch: f } = fakeFetch(() => json({}))
    await expect(provider(f).fetchEvents('ical-1', { start: '2026-12-01', end: '2027-01-01' })).rejects.toMatchObject({ code: 'config' })
  })
})
