import { describe, expect, it } from 'vitest'
import {
  findComponents,
  parseContentLine,
  parseDateProperty,
  parseDateValue,
  parseDuration,
  parseIcs,
  unescapeText,
  unfoldLines
} from './icsParser'

describe('unfoldLines', () => {
  it('공백이나 탭으로 시작하는 줄을 앞줄에 잇는다', () => {
    expect(unfoldLines('SUMMARY:가나\r\n 다라\r\n\t마\r\nUID:1\r\n')).toEqual(['SUMMARY:가나다라마', 'UID:1'])
  })

  it('LF, CR 만 쓴 줄 끝과 BOM, 빈 줄을 받아들인다', () => {
    expect(unfoldLines('\uFEFFA:1\n\nB:2\rC:3')).toEqual(['A:1', 'B:2', 'C:3'])
  })
})

describe('parseContentLine', () => {
  it('이름, 매개변수, 값을 나눈다', () => {
    expect(parseContentLine('dtstart;tzid=Asia/Seoul;VALUE=DATE-TIME:20260105T090000')).toEqual({
      name: 'DTSTART',
      params: { TZID: ['Asia/Seoul'], VALUE: ['DATE-TIME'] },
      value: '20260105T090000'
    })
  })

  it('따옴표 안의 : ; , 는 구분자로 보지 않고, 값의 콜론은 그대로 둔다', () => {
    const prop = parseContentLine('ATTENDEE;CN="Kim, A; B:C";ROLE=CHAIR,OPT:mailto:a@example.com')
    expect(prop?.params).toEqual({ CN: ['Kim, A; B:C'], ROLE: ['CHAIR', 'OPT'] })
    expect(prop?.value).toBe('mailto:a@example.com')
  })

  it('매개변수의 캐럿 인코딩을 푼다', () => {
    expect(parseContentLine("X;CN=a^'b^'^^^n:v")?.params.CN).toEqual(['a"b"^\n'])
  })

  it('형식이 아닌 줄은 null', () => {
    expect(parseContentLine('콜론이 없는 줄')).toBeNull()
    expect(parseContentLine(':값만')).toBeNull()
    expect(parseContentLine('X;CN="닫히지 않음:v')).toBeNull()
  })
})

describe('parseIcs', () => {
  it('중첩된 컴포넌트 트리를 만든다', () => {
    const roots = parseIcs(
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'BEGIN:VEVENT',
        'UID:1',
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'END:VALARM',
        'END:VEVENT',
        'END:VCALENDAR'
      ].join('\r\n')
    )
    expect(roots).toHaveLength(1)
    expect(roots[0].name).toBe('VCALENDAR')
    expect(roots[0].properties.map((p) => p.name)).toEqual(['VERSION'])
    const event = roots[0].children[0]
    expect(event.properties.map((p) => p.name)).toEqual(['UID'])
    expect(event.children[0].name).toBe('VALARM')
  })

  it('깨진 입력에서도 예외 없이 해석할 수 있는 부분을 돌려준다', () => {
    const roots = parseIcs(
      ['쓰레기 줄', 'END:VEVENT', 'BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:1', '콜론 없음', 'BEGIN:VEVENT', 'UID:2'].join('\n')
    )
    // 닫히지 않은 컴포넌트는 파일 끝에서 닫힌 것으로 본다.
    expect(findComponents(roots, 'VEVENT').map((e) => e.properties[0].value)).toEqual(['1'])
    expect(roots[0].children[0].children[0].properties[0].value).toBe('2')
    expect(parseIcs('')).toEqual([])
    expect(parseIcs('<html><body>로그인</body></html>')).toEqual([])
  })

  it('짝이 맞지 않는 END 는 그 이름의 컴포넌트까지 닫는다', () => {
    const roots = parseIcs('BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:1\nEND:VCALENDAR\nBEGIN:VCALENDAR\nEND:VCALENDAR')
    expect(roots.map((r) => r.name)).toEqual(['VCALENDAR', 'VCALENDAR'])
  })
})

describe('값 해석', () => {
  it('TEXT 이스케이프를 푼다', () => {
    expect(unescapeText('회의\\, 점심\\; 끝\\n다음 줄\\N또\\\\n')).toBe('회의, 점심; 끝\n다음 줄\n또\\n')
  })

  it('날짜, 로컬 시각, UTC 시각을 구분한다', () => {
    expect(parseDateValue('20260105')).toEqual({ isDate: true, wall: Date.UTC(2026, 0, 5), utc: false })
    expect(parseDateValue('20260105T093015')).toEqual({ isDate: false, wall: Date.UTC(2026, 0, 5, 9, 30, 15), utc: false })
    expect(parseDateValue('20260105T093000Z')).toEqual({ isDate: false, wall: Date.UTC(2026, 0, 5, 9, 30), utc: true })
    expect(parseDateValue('20260105T093000', 'Asia/Seoul')?.tzid).toBe('Asia/Seoul')
    // UTC 값과 날짜 값에서는 TZID 를 무시한다.
    expect(parseDateValue('20260105T093000Z', 'Asia/Seoul')?.tzid).toBeUndefined()
    expect(parseDateValue('20260105', 'Asia/Seoul')?.tzid).toBeUndefined()
  })

  it('없는 날짜와 형식 오류는 null', () => {
    for (const bad of ['', '2026-01-05', '20260230', '20261301', '20260105T250000', '20260105T09', '어제']) {
      expect(parseDateValue(bad), bad).toBeNull()
    }
    // 초가 빠진 시각은 받아들인다.
    expect(parseDateValue('20260105T0900')?.wall).toBe(Date.UTC(2026, 0, 5, 9))
  })

  it('쉼표로 나열된 값을 모두 읽고 잘못된 값은 뺀다', () => {
    const prop = parseContentLine('EXDATE;TZID=Asia/Seoul:20260105T090000,엉터리,20260107T090000')!
    expect(parseDateProperty(prop).map((v) => [v.wall, v.tzid])).toEqual([
      [Date.UTC(2026, 0, 5, 9), 'Asia/Seoul'],
      [Date.UTC(2026, 0, 7, 9), 'Asia/Seoul']
    ])
  })

  it('DURATION 을 ms 로 바꾼다', () => {
    expect(parseDuration('PT1H30M')).toBe(90 * 60_000)
    expect(parseDuration('P1D')).toBe(86_400_000)
    expect(parseDuration('P2W')).toBe(14 * 86_400_000)
    expect(parseDuration('P1DT2H3M4S')).toBe(86_400_000 + 2 * 3_600_000 + 3 * 60_000 + 4000)
    expect(parseDuration('-PT15M')).toBe(-15 * 60_000)
    for (const bad of ['', 'P', 'PT', '1H', 'P1H']) expect(parseDuration(bad), bad).toBeNull()
  })
})
