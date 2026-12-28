import { createServer, type Server } from 'node:http'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { IcsProvider, decodeIcs, loadIcs, resolveIcsSource } from './ics'
import { ProviderError, type IcsAccountConfig } from './provider'

const ICS = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'X-WR-CALNAME:팀 일정',
  'BEGIN:VEVENT',
  'UID:e1',
  'SUMMARY:배포',
  'DTSTART;VALUE=DATE:20260105',
  'DTEND;VALUE=DATE:20260106',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:e2',
  'SUMMARY:회고',
  'DTSTART:20260107T010000Z',
  'DTEND:20260107T020000Z',
  'RRULE:FREQ=WEEKLY;COUNT=2',
  'END:VEVENT',
  'END:VCALENDAR',
  ''
].join('\r\n')

const RANGE = { start: '2026-01-01', end: '2026-02-01' }
const account = (source: string, over: Partial<IcsAccountConfig> = {}): IcsAccountConfig => ({
  id: 'ics1',
  kind: 'ical',
  source,
  ...over
})

/** 던져진 ProviderError 의 code 를 돌려준다. */
async function errorOf(promise: Promise<unknown>): Promise<ProviderError> {
  try {
    await promise
  } catch (error) {
    expect(error).toBeInstanceOf(ProviderError)
    return error as ProviderError
  }
  throw new Error('예외가 발생하지 않음')
}

describe('resolveIcsSource', () => {
  it('http(s) 주소는 그대로, webcal(s) 는 https 로 바꾼다', () => {
    const url = (source: string): string => {
      const resolved = resolveIcsSource(source)
      return resolved.type === 'url' ? resolved.url.href : `파일:${resolved.path}`
    }
    expect(url('https://example.com/a.ics?x=1')).toBe('https://example.com/a.ics?x=1')
    expect(url('http://example.com/a.ics')).toBe('http://example.com/a.ics')
    expect(url(' webcal://example.com/a.ics ')).toBe('https://example.com/a.ics')
    expect(url('WEBCALS://example.com/a.ics')).toBe('https://example.com/a.ics')
  })

  it('그 밖의 문자열은 파일 경로로 본다', () => {
    expect(resolveIcsSource('C:\\달력\\회사.ics')).toEqual({ type: 'file', path: 'C:\\달력\\회사.ics' })
    expect(resolveIcsSource('./a.ics')).toEqual({ type: 'file', path: './a.ics' })
    const path = join(tmpdir(), 'a b.ics')
    expect(resolveIcsSource(pathToFileURL(path).href)).toEqual({ type: 'file', path })
  })

  it('빈 값과 지원하지 않는 주소는 설정 오류', () => {
    for (const bad of ['', '   ', 'ftp://example.com/a.ics', 'https://']) {
      expect(() => resolveIcsSource(bad), bad).toThrowError(ProviderError)
    }
  })
})

describe('decodeIcs', () => {
  it('BOM 을 떼고 UTF-8 로 읽는다', () => {
    expect(decodeIcs(new Uint8Array([0xef, 0xbb, 0xbf, ...Buffer.from('SUMMARY:가')]))).toBe('SUMMARY:가')
  })

  it('여러 바이트 문자의 중간에서 접힌 줄을 바이트 단위로 먼저 편다', () => {
    const bytes = Buffer.from('SUMMARY:가나')
    const cut = bytes.length - 2 // '나' 의 첫 바이트 뒤
    for (const fold of ['\r\n ', '\n\t']) {
      const folded = Buffer.concat([bytes.subarray(0, cut), Buffer.from(fold), bytes.subarray(cut), Buffer.from('\r\nUID:1')])
      expect(decodeIcs(folded)).toBe('SUMMARY:가나\r\nUID:1')
    }
  })
})

describe('로컬 파일', () => {
  let dir: string
  let file: string

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'wincal-ics-'))
    file = join(dir, '팀.ics')
    await writeFile(file, ICS, 'utf8')
    await writeFile(join(dir, 'page.html'), '<html><body>로그인</body></html>', 'utf8')
  })
  afterAll(() => rm(dir, { recursive: true, force: true }))

  it('캘린더 하나를 돌려주고 이름은 X-WR-CALNAME 에서 읽는다', async () => {
    const provider = new IcsProvider(account(file, { color: '#0b8043' }))
    expect(provider.kind).toBe('ical')
    expect(provider.accountId).toBe('ics1')
    expect(await provider.listCalendars()).toEqual([{ id: 'ics1', name: '팀 일정', color: '#0b8043', readOnly: true }])
  })

  it('설정한 이름이 있으면 그것을 쓴다', async () => {
    expect((await new IcsProvider(account(file, { name: '회사' })).listCalendars())[0].name).toBe('회사')
  })

  it('기간 내 일정을 정규화해 돌려준다 (file:// 주소도 받는다)', async () => {
    for (const source of [file, pathToFileURL(file).href]) {
      const provider = new IcsProvider(account(source), { timeZone: 'Asia/Seoul' })
      const { events, warnings } = await provider.fetchEvents('ics1', RANGE)
      expect(events.map((e) => [e.id, e.calendarId, e.title, e.allDay, e.start, e.end])).toEqual([
        ['ics1:e1', 'ics1', '배포', true, '2026-01-05', '2026-01-06'],
        ['ics1:e2:20260107T010000Z', 'ics1', '회고', false, '2026-01-07T10:00', '2026-01-07T11:00'],
        ['ics1:e2:20260114T010000Z', 'ics1', '회고', false, '2026-01-14T10:00', '2026-01-14T11:00']
      ])
      expect(warnings).toEqual([])
    }
  })

  it('없는 파일, 폴더, 달력이 아닌 파일은 각각 다른 오류다', async () => {
    const fetchFrom = (source: string) => new IcsProvider(account(source)).fetchEvents('ics1', RANGE)
    expect((await errorOf(fetchFrom(join(dir, '없음.ics')))).code).toBe('not-found')
    expect((await errorOf(fetchFrom(dir))).code).toBe('not-found')
    expect((await errorOf(fetchFrom(join(dir, 'page.html')))).code).toBe('parse')
  })

  it('크기 제한을 넘으면 읽지 않는다', async () => {
    expect((await errorOf(loadIcs(file, { maxBytes: 10 }))).code).toBe('too-large')
  })

  it('다른 캘린더 id 나 잘못된 기간은 설정 오류다', async () => {
    const provider = new IcsProvider(account(file))
    expect((await errorOf(provider.fetchEvents('other', RANGE))).code).toBe('config')
    expect((await errorOf(provider.fetchEvents('ics1', { start: '2026-02-01', end: '2026-02-01' }))).code).toBe('config')
    expect((await errorOf(provider.fetchEvents('ics1', { start: '2026/01/01', end: '2026-02-01' }))).code).toBe('config')
  })
})

describe('http 주소', () => {
  // 실제 전역 fetch 로 이 PC 의 임시 서버에 요청한다(외부 네트워크는 쓰지 않는다).
  let server: Server
  let origin: string

  beforeAll(async () => {
    server = createServer((req, res) => {
      const path = new URL(req.url ?? '/', 'http://localhost').pathname
      if (path === '/cal.ics') {
        res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8' }).end(ICS)
      } else if (path === '/redirect') {
        res.writeHead(302, { Location: '/cal.ics' }).end()
      } else if (path === '/private') {
        res.writeHead(401).end('인증 필요')
      } else if (path === '/error') {
        res.writeHead(503).end()
      } else if (path === '/login') {
        res.writeHead(200, { 'Content-Type': 'text/html' }).end('<html><body>로그인</body></html>')
      } else if (path === '/slow') {
        // 응답하지 않는다.
      } else if (path === '/stall') {
        // 머리만 보내고 본문을 끝내지 않는다.
        res.writeHead(200, { 'Content-Type': 'text/calendar' })
        res.write('BEGIN:VCALENDAR\r\n')
      } else if (path === '/big') {
        // 길이를 알리지 않고 계속 보낸다.
        res.writeHead(200, { 'Content-Type': 'text/calendar' })
        res.write('BEGIN:VCALENDAR\r\n')
        res.end(`X-PAD:${'x'.repeat(5000)}\r\nEND:VCALENDAR\r\n`)
      } else {
        res.writeHead(404).end()
      }
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(async () => {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  })

  const fetchFrom = (path: string, options = {}) =>
    new IcsProvider(account(`${origin}${path}`), { timeZone: 'Asia/Seoul', ...options }).fetchEvents('ics1', RANGE)

  it('주소에서 받아 일정을 돌려준다 (리디렉션 포함)', async () => {
    for (const path of ['/cal.ics', '/redirect']) {
      const { events } = await fetchFrom(path)
      expect(events.map((e) => e.id)).toEqual(['ics1:e1', 'ics1:e2:20260107T010000Z', 'ics1:e2:20260114T010000Z'])
    }
  })

  it('이름이 없으면 호스트를 캘린더 이름으로 쓴다', async () => {
    const plain = ICS.replace('X-WR-CALNAME:팀 일정\r\n', '')
    const provider = new IcsProvider(account('https://calendar.example.com/a.ics'), {
      fetch: async () => new Response(plain)
    })
    expect((await provider.listCalendars())[0].name).toBe('calendar.example.com')
  })

  it('HTTP 오류를 종류별로 구분한다', async () => {
    expect((await errorOf(fetchFrom('/missing'))).code).toBe('not-found')
    expect((await errorOf(fetchFrom('/private'))).code).toBe('auth')
    expect((await errorOf(fetchFrom('/error'))).code).toBe('http')
    expect((await errorOf(fetchFrom('/login'))).code).toBe('parse')
  })

  it('제한 시간 안에 응답이 없거나 본문이 끝나지 않으면 시간 초과다', async () => {
    expect((await errorOf(fetchFrom('/slow', { timeoutMs: 150 }))).code).toBe('timeout')
    expect((await errorOf(fetchFrom('/stall', { timeoutMs: 150 }))).code).toBe('timeout')
  })

  it('크기 제한을 넘으면 중단한다', async () => {
    expect((await errorOf(fetchFrom('/big', { maxBytes: 1000 }))).code).toBe('too-large')
    expect((await errorOf(fetchFrom('/cal.ics', { maxBytes: 100 }))).code).toBe('too-large')
  })

  it('연결할 수 없으면 네트워크 오류이고, 문구에 주소의 경로(비밀 토큰)를 담지 않는다', async () => {
    const provider = new IcsProvider(account('webcal://calendar.example.com/private/SECRET-TOKEN/basic.ics'), {
      fetch: async (input) => {
        expect(String(input)).toBe('https://calendar.example.com/private/SECRET-TOKEN/basic.ics')
        throw new TypeError('fetch failed')
      }
    })
    const error = await errorOf(provider.fetchEvents('ics1', RANGE))
    expect(error.code).toBe('network')
    expect(error.message).toContain('calendar.example.com')
    expect(error.message).not.toContain('SECRET-TOKEN')
  })
})
