import { describe, expect, it } from 'vitest'
import type { GoogleEventDraft } from '../../shared/types'
import {
  buildAuthUrl,
  buildEventBody,
  canWriteEvents,
  createAuthSession,
  exchangeCode,
  GoogleProvider,
  normalizeGoogleEvent,
  refreshAccessToken,
  shiftMaster,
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
    // 캘린더 목록 읽기 + 일정 읽기·쓰기
    expect(url.searchParams.get('scope')).toBe(
      'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events'
    )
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
    const { fetch: f, calls } = fakeFetch(() => json({ access_token: 'at', refresh_token: 'rt', expires_in: 3600, scope: 'a b' }))
    const before = Date.now()
    const result = await exchangeCode(credentials, 'code-1', 'verifier-1', f)
    expect(result.refreshToken).toBe('rt')
    expect(result.scope).toBe('a b')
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
  const plain = (eventId: string) => ({ eventId, reminders: 'default', transparency: 'opaque', visibility: 'default' })

  it('종일 일정은 날짜를 그대로 쓴다(종료 exclusive)', () => {
    expect(
      normalizeGoogleEvent({ id: 'e1', summary: '휴가', start: { date: '2026-12-29' }, end: { date: '2026-12-31' } }, CAL)
    ).toEqual({ id: `${CAL}:e1`, calendarId: CAL, title: '휴가', google: plain('e1'), allDay: true, start: '2026-12-29', end: '2026-12-31' })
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
      google: plain('e2'),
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

  it('위치·색·알림·공개 설정·반복 회차 정보를 함께 가져온다', () => {
    const event = normalizeGoogleEvent(
      {
        id: 'e9_20261229',
        recurringEventId: 'e9',
        summary: '주간 회의',
        location: '3층 회의실',
        colorId: '11',
        transparency: 'transparent',
        visibility: 'private',
        reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 10 }, { method: 'email', minutes: 60 }] },
        start: { date: '2026-12-29' },
        end: { date: '2026-12-30' }
      },
      CAL
    )
    expect(event).toMatchObject({
      location: '3층 회의실',
      color: '#d50000',
      google: { eventId: 'e9_20261229', recurringEventId: 'e9', colorId: '11', reminders: 60, transparency: 'transparent', visibility: 'private' }
    })
    const none = normalizeGoogleEvent(
      { id: 'n', reminders: { useDefault: false }, start: { date: '2026-12-29' }, end: { date: '2026-12-30' } },
      CAL
    )
    expect(none?.google?.reminders).toBe('none')
    expect(none?.color).toBeUndefined()
  })
})

describe('일정 쓰기', () => {
  const CAL = 'google/me@example.com'
  const draft = (over: Partial<GoogleEventDraft> = {}): GoogleEventDraft => ({
    calendarId: CAL,
    title: '회의',
    allDay: false,
    start: '2026-12-29T10:00',
    end: '2026-12-29T11:00',
    location: '',
    description: '',
    reminders: 'default',
    transparency: 'opaque',
    visibility: 'default',
    ...over
  })
  const provider = (f: typeof fetch): GoogleProvider => new GoogleProvider(async () => 'access-1', f)
  const bodyOf = (call: { init?: RequestInit }): Record<string, any> => JSON.parse(String(call.init?.body))

  it('쓰기 권한 여부를 허용받은 범위로 판단한다', () => {
    expect(canWriteEvents('https://www.googleapis.com/auth/calendar.readonly')).toBe(false)
    expect(canWriteEvents('https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events')).toBe(true)
    expect(canWriteEvents(undefined)).toBe(false)
  })

  it('시간 지정 일정은 이 PC 시간대의 시점과 시간대 이름을 보낸다', () => {
    const body = buildEventBody(draft({ repeat: 'weekly', reminders: 30, colorId: '7', location: '회의실' }), 'Asia/Seoul') as any
    expect(body.summary).toBe('회의')
    expect(body.start).toEqual({ dateTime: new Date(2026, 11, 29, 10, 0).toISOString(), date: null, timeZone: 'Asia/Seoul' })
    expect(body.end.dateTime).toBe(new Date(2026, 11, 29, 11, 0).toISOString())
    // 2026-12-29 는 화요일
    expect(body.recurrence).toEqual(['RRULE:FREQ=WEEKLY;BYDAY=TU'])
    expect(body.reminders).toEqual({ useDefault: false, overrides: [{ method: 'popup', minutes: 30 }] })
    expect(body.colorId).toBe('7')
    expect(body.location).toBe('회의실')
  })

  it('종일 일정은 날짜만 보내고, 색을 비우면 캘린더 색으로 되돌린다', () => {
    const body = buildEventBody(draft({ allDay: true, start: '2026-12-29', end: '2026-12-31', reminders: 'none', repeat: 'none' }), 'Asia/Seoul') as any
    expect(body.start).toEqual({ date: '2026-12-29', dateTime: null, timeZone: null })
    expect(body.end.date).toBe('2026-12-31')
    expect(body.colorId).toBeNull()
    expect(body.reminders).toEqual({ useDefault: false, overrides: [] })
    expect(body.recurrence).toEqual([])
    // 반복을 고르지 않은 수정은 규칙을 건드리지 않는다.
    expect(buildEventBody(draft(), 'Asia/Seoul')).not.toHaveProperty('recurrence')
  })

  it('반복 선택을 RRULE 로 바꾼다', () => {
    const rule = (repeat: GoogleEventDraft['repeat']) => (buildEventBody(draft({ repeat }), 'Asia/Seoul') as any).recurrence
    expect(rule('daily')).toEqual(['RRULE:FREQ=DAILY'])
    expect(rule('monthly')).toEqual(['RRULE:FREQ=MONTHLY'])
    expect(rule('yearly')).toEqual(['RRULE:FREQ=YEARLY'])
    expect(rule('weekdays')).toEqual(['RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'])
  })

  it('새 일정은 POST, 기존 일정은 PATCH, 삭제는 DELETE 로 보낸다', async () => {
    const { fetch: f, calls } = fakeFetch((_url, init) => (init?.method === 'DELETE' ? new Response(null, { status: 204 }) : json({ id: 'new' })))
    const p = provider(f)
    await p.saveEvent(draft(), 'Asia/Seoul')
    await p.saveEvent(draft({ eventId: 'abc', title: '바뀜' }), 'Asia/Seoul')
    await p.deleteEvent({ calendarId: CAL, eventId: 'abc' })
    expect(calls.map((c) => [c.init?.method, c.url.pathname])).toEqual([
      ['POST', '/calendar/v3/calendars/me%40example.com/events'],
      ['PATCH', '/calendar/v3/calendars/me%40example.com/events/abc'],
      ['DELETE', '/calendar/v3/calendars/me%40example.com/events/abc']
    ])
    expect(bodyOf(calls[1]).summary).toBe('바뀜')
  })

  it('반복 일정의 회차 하나를 고칠 때는 반복 규칙을 보내지 않는다', async () => {
    const { fetch: f, calls } = fakeFetch(() => json({}))
    await provider(f).saveEvent(draft({ eventId: 'm_20261229', recurringEventId: 'm', scope: 'this', repeat: 'daily' }), 'Asia/Seoul')
    expect(calls).toHaveLength(1)
    expect(calls[0].url.pathname).toMatch(/events\/m_20261229$/)
    expect(bodyOf(calls[0])).not.toHaveProperty('recurrence')
  })

  it('반복 일정 전체를 고치면 원본을 같은 만큼 옮긴다', async () => {
    // 원본은 12/1 09:00`10:00(UTC 표기), 고치는 회차는 12/29 의 회차다.
    const iso = (d: number, h: number, m = 0): string => new Date(2026, 11, d, h, m).toISOString()
    const instance = { id: 'm_x', recurringEventId: 'm', start: { dateTime: iso(29, 9) }, end: { dateTime: iso(29, 10) } }
    const master = { id: 'm', recurrence: ['RRULE:FREQ=WEEKLY'], start: { dateTime: iso(1, 9), timeZone: 'Asia/Seoul' }, end: { dateTime: iso(1, 10), timeZone: 'Asia/Seoul' } }
    const { fetch: f, calls } = fakeFetch((url, init) => (init?.method === 'PATCH' ? json({}) : json(url.pathname.endsWith('/m') ? master : instance)))
    // 회차를 10:30`12:00 으로 옮김 → 원본은 1시간 30분 뒤로, 길이는 1시간 30분
    await provider(f).saveEvent(
      draft({ eventId: 'm_x', recurringEventId: 'm', scope: 'all', start: '2026-12-29T10:30', end: '2026-12-29T12:00', title: '새 제목' }),
      'Asia/Seoul'
    )
    const patch = calls.find((c) => c.init?.method === 'PATCH')!
    expect(patch.url.pathname).toMatch(/events\/m$/)
    const body = bodyOf(patch)
    expect(body.summary).toBe('새 제목')
    expect(body.start).toEqual({ dateTime: iso(1, 10, 30), timeZone: 'Asia/Seoul' })
    expect(body.end).toEqual({ dateTime: iso(1, 12), timeZone: 'Asia/Seoul' })
    expect(body).not.toHaveProperty('recurrence')
  })

  it('시각을 안 바꾸고 전체를 고치면 원본의 시각은 그대로 둔다', () => {
    const instance = { id: 'i', start: { date: '2026-12-29' }, end: { date: '2026-12-30' } }
    const master = { id: 'm', start: { date: '2026-12-01' }, end: { date: '2026-12-02' } }
    expect(shiftMaster({ allDay: true, start: '2026-12-29', end: '2026-12-30' }, instance, master)).toBeNull()
    expect(shiftMaster({ allDay: true, start: '2026-12-30', end: '2027-01-01' }, instance, master)).toEqual({
      start: { date: '2026-12-02' },
      end: { date: '2026-12-04' }
    })
    expect(() => shiftMaster({ allDay: false, start: '2026-12-29T10:00', end: '2026-12-29T11:00' }, instance, master)).toThrow('종일 여부')
  })

  it('반복 일정 전체 삭제는 원본을 지운다', async () => {
    const { fetch: f, calls } = fakeFetch(() => new Response(null, { status: 204 }))
    await provider(f).deleteEvent({ calendarId: CAL, eventId: 'm_x', recurringEventId: 'm', scope: 'all' })
    expect(calls[0].url.pathname).toMatch(/events\/m$/)
  })

  it('읽기 전용으로 연결한 계정이면 다시 연결하라고 알린다', async () => {
    const { fetch: f } = fakeFetch(() => json({ error: { message: 'Request had insufficient authentication scopes.' } }, 403))
    await expect(provider(f).saveEvent(draft(), 'Asia/Seoul')).rejects.toMatchObject({
      code: 'auth',
      message: expect.stringContaining('다시 연결')
    })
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
              { id: 'me@example.com', summary: 'me@example.com', primary: true, selected: true, backgroundColor: '#9fe1e7', accessRole: 'owner' },
              { id: 'gone', deleted: true }
            ]
          })
    )
    expect(await provider(f).listCalendars()).toEqual([
      { id: 'google/me@example.com', remoteId: 'me@example.com', name: 'me@example.com', color: '#9fe1e7', readOnly: false, primary: true, selected: true },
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
