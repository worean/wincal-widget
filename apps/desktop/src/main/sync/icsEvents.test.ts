import { describe, expect, it } from 'vitest'
import { icsToEvents } from './icsEvents'
import { parseIcs } from './icsParser'

// 표시 시간대를 인자로 넘기므로 이 PC 의 시간대와 무관하게 같은 결과가 나온다.
// (시스템 시간대를 쓰는 경로는 'floating' 테스트와 timezone.test.ts 에서 확인한다.)
const SEOUL = 'Asia/Seoul'
const NEW_YORK = 'America/New_York'

const vevent = (...lines: string[]): string => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n')
const calendar = (...events: string[]): string =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events, 'END:VCALENDAR'].join('\r\n')

const convert = (text: string, start = '2026-01-01', end = '2026-02-01', timeZone: string | undefined = SEOUL) =>
  icsToEvents(parseIcs(text), { calendarId: 'cal', range: { start, end }, timeZone })

/** 일정을 `시작~끝` 문자열 목록으로 줄인다. */
const spans = (result: ReturnType<typeof convert>): string[] => result.events.map((e) => `${e.start}~${e.end}`)

describe('종일 일정', () => {
  it('VALUE=DATE 는 종일이고 끝은 exclusive 그대로다', () => {
    const { events, warnings } = convert(
      calendar(vevent('UID:a1', 'SUMMARY:워크숍', 'DTSTART;VALUE=DATE:20260105', 'DTEND;VALUE=DATE:20260108'))
    )
    expect(events).toEqual([
      { id: 'cal:a1', calendarId: 'cal', title: '워크숍', allDay: true, start: '2026-01-05', end: '2026-01-08' }
    ])
    expect(warnings).toEqual([])
  })

  it('DTEND 가 없으면 하루, DURATION 이 있으면 그만큼', () => {
    expect(spans(convert(calendar(vevent('UID:a', 'DTSTART;VALUE=DATE:20260105'))))).toEqual(['2026-01-05~2026-01-06'])
    expect(spans(convert(calendar(vevent('UID:a', 'DTSTART;VALUE=DATE:20260105', 'DURATION:P3D'))))).toEqual([
      '2026-01-05~2026-01-08'
    ])
  })

  it('끝이 시작보다 늦지 않으면 하루로 본다', () => {
    expect(
      spans(convert(calendar(vevent('UID:a', 'DTSTART;VALUE=DATE:20260105', 'DTEND;VALUE=DATE:20260105'))))
    ).toEqual(['2026-01-05~2026-01-06'])
  })

  it('종일 일정은 표시 시간대가 달라도 날짜가 바뀌지 않는다', () => {
    const text = calendar(vevent('UID:a', 'DTSTART;VALUE=DATE:20260105', 'DTEND;VALUE=DATE:20260106'))
    expect(spans(convert(text, '2026-01-01', '2026-02-01', NEW_YORK))).toEqual(['2026-01-05~2026-01-06'])
  })
})

describe('시간 지정 일정과 시간대', () => {
  it('UTC 시각을 표시 시간대의 로컬 시간으로 바꾼다', () => {
    const text = calendar(vevent('UID:u', 'SUMMARY:회의', 'DTSTART:20260105T010000Z', 'DTEND:20260105T023000Z'))
    expect(convert(text).events).toEqual([
      { id: 'cal:u', calendarId: 'cal', title: '회의', allDay: false, start: '2026-01-05T10:00', end: '2026-01-05T11:30' }
    ])
    expect(spans(convert(text, '2026-01-01', '2026-02-01', NEW_YORK))).toEqual(['2026-01-04T20:00~2026-01-04T21:30'])
  })

  it('TZID 가 IANA 이름이면 그 시간대에서 변환한다', () => {
    const text = calendar(
      vevent('UID:t', 'DTSTART;TZID=America/New_York:20260105T090000', 'DTEND;TZID=America/New_York:20260105T100000')
    )
    // 뉴욕 09:00 (EST) = 14:00Z = 서울 23:00
    expect(spans(convert(text))).toEqual(['2026-01-05T23:00~2026-01-06T00:00'])
  })

  it('서머타임 중에는 오프셋이 달라진다', () => {
    const text = calendar(vevent('UID:t', 'DTSTART;TZID=America/New_York:20260701T090000', 'DURATION:PT1H'))
    // 뉴욕 09:00 (EDT) = 13:00Z = 서울 22:00
    expect(spans(convert(text, '2026-07-01', '2026-07-02'))).toEqual(['2026-07-01T22:00~2026-07-01T23:00'])
  })

  it('시작과 끝의 시간대가 달라도 각각 변환한다', () => {
    const text = calendar(
      vevent('UID:t', 'DTSTART;TZID=Asia/Seoul:20260105T100000', 'DTEND;TZID=America/Los_Angeles:20260105T060000')
    )
    // LA 06:00 (PST) = 14:00Z = 서울 23:00
    expect(spans(convert(text))).toEqual(['2026-01-05T10:00~2026-01-05T23:00'])
  })

  it('floating 시각은 표시 시간대가 무엇이든 적힌 그대로다', () => {
    const text = calendar(vevent('UID:f', 'DTSTART:20260105T090000', 'DTEND:20260105T100000'))
    const expected = ['2026-01-05T09:00~2026-01-05T10:00']
    expect(spans(convert(text))).toEqual(expected)
    expect(spans(convert(text, '2026-01-01', '2026-02-01', NEW_YORK))).toEqual(expected)
    // 표시 시간대를 생략하면 시스템 시간대를 쓴다. 어떤 PC 에서도 같은 결과여야 한다.
    expect(spans(convert(text, '2026-01-01', '2026-02-01', undefined))).toEqual(expected)
  })

  it('자주 쓰는 Windows 시간대 이름을 받아들인다', () => {
    const text = calendar(vevent('UID:w', 'DTSTART;TZID="Korea Standard Time":20260105T090000', 'DURATION:PT30M'))
    const result = convert(text, '2026-01-01', '2026-02-01', NEW_YORK)
    // 서울 09:00 = 00:00Z = 뉴욕 전날 19:00
    expect(spans(result)).toEqual(['2026-01-04T19:00~2026-01-04T19:30'])
    expect(result.warnings).toEqual([])
  })

  it('알 수 없는 시간대는 로컬 시간으로 간주하고 경고한다', () => {
    const text = calendar(vevent('UID:x', 'DTSTART;TZID=Mars/Olympus:20260105T090000', 'DURATION:PT1H'))
    const result = convert(text, '2026-01-01', '2026-02-01', NEW_YORK)
    expect(spans(result)).toEqual(['2026-01-05T09:00~2026-01-05T10:00'])
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0]).toContain('Mars/Olympus')
  })

  it('DTEND 도 DURATION 도 없으면 길이가 0이다', () => {
    expect(spans(convert(calendar(vevent('UID:z', 'DTSTART:20260105T090000Z'))))).toEqual([
      '2026-01-05T18:00~2026-01-05T18:00'
    ])
  })

  it('끝이 시작보다 이르면 길이를 0으로 본다', () => {
    const text = calendar(vevent('UID:z', 'DTSTART:20260105T090000Z', 'DTEND:20260105T080000Z'))
    expect(spans(convert(text))).toEqual(['2026-01-05T18:00~2026-01-05T18:00'])
  })
})

describe('내용과 상태', () => {
  it('제목과 설명의 이스케이프와 접힌 줄을 푼다', () => {
    const text = calendar(
      vevent('UID:e', 'SUMMARY:회의\\, 점심\\; 끝', 'DESCRIPTION:첫 줄\\n둘째\r\n  줄', 'DTSTART;VALUE=DATE:20260105')
    )
    expect(convert(text).events[0]).toMatchObject({ title: '회의, 점심; 끝', description: '첫 줄\n둘째 줄' })
  })

  it('제목이 없으면 빈 문자열, 설명이 없으면 필드를 두지 않는다', () => {
    const [event] = convert(calendar(vevent('UID:e', 'DTSTART;VALUE=DATE:20260105'))).events
    expect(event.title).toBe('')
    expect('description' in event).toBe(false)
  })

  it('취소된 일정은 뺀다', () => {
    const text = calendar(
      vevent('UID:c', 'DTSTART;VALUE=DATE:20260105', 'STATUS:CANCELLED'),
      vevent('UID:d', 'DTSTART;VALUE=DATE:20260106', 'STATUS:CONFIRMED')
    )
    expect(convert(text).events.map((e) => e.id)).toEqual(['cal:d'])
  })

  it('VEVENT 가 아닌 컴포넌트는 무시한다', () => {
    const text = calendar(
      'BEGIN:VTIMEZONE\r\nTZID:Asia/Seoul\r\nBEGIN:STANDARD\r\nDTSTART:19700101T000000\r\nEND:STANDARD\r\nEND:VTIMEZONE',
      'BEGIN:VTODO\r\nUID:todo\r\nDTSTART;VALUE=DATE:20260105\r\nEND:VTODO',
      vevent('UID:e', 'DTSTART;VALUE=DATE:20260105', 'BEGIN:VALARM', 'TRIGGER:-PT10M', 'END:VALARM')
    )
    expect(convert(text).events.map((e) => e.id)).toEqual(['cal:e'])
  })
})

describe('잘못된 입력', () => {
  it('DTSTART 가 없거나 잘못된 일정은 경고하고 건너뛴다', () => {
    const result = convert(
      calendar(
        vevent('UID:1', 'SUMMARY:시작 없음'),
        vevent('UID:2', 'SUMMARY:없는 날짜', 'DTSTART;VALUE=DATE:20260230'),
        vevent('UID:3', 'SUMMARY:정상', 'DTSTART;VALUE=DATE:20260105')
      )
    )
    expect(result.events.map((e) => e.id)).toEqual(['cal:3'])
    expect(result.warnings).toHaveLength(2)
  })

  it('UID 가 없으면 임시 id 를 주고 경고한다', () => {
    const result = convert(calendar(vevent('DTSTART;VALUE=DATE:20260105'), vevent('DTSTART;VALUE=DATE:20260106')))
    expect(result.events.map((e) => e.id)).toEqual(['cal:no-uid-1', 'cal:no-uid-2'])
    expect(result.warnings).toHaveLength(2)
  })

  it('해석할 수 없는 DTEND/DURATION 은 무시한다', () => {
    const result = convert(calendar(vevent('UID:b', 'DTSTART;VALUE=DATE:20260105', 'DTEND:내일', 'DURATION:길게')))
    expect(spans(result)).toEqual(['2026-01-05~2026-01-06'])
    expect(result.warnings).toHaveLength(2)
  })

  it('UID 가 중복되면 나중 것만 쓴다', () => {
    const result = convert(
      calendar(
        vevent('UID:dup', 'SUMMARY:이전', 'DTSTART;VALUE=DATE:20260105'),
        vevent('UID:dup', 'SUMMARY:이후', 'DTSTART;VALUE=DATE:20260106')
      )
    )
    expect(result.events.map((e) => e.title)).toEqual(['이후'])
    expect(result.warnings).toHaveLength(1)
  })

  it('달력이 아닌 내용에서는 빈 결과를 돌려준다', () => {
    expect(convert('<html></html>')).toEqual({ events: [], warnings: [] })
    expect(convert('')).toEqual({ events: [], warnings: [] })
  })
})

describe('조회 기간', () => {
  const text = calendar(
    vevent('UID:multi', 'DTSTART;VALUE=DATE:20260103', 'DTEND;VALUE=DATE:20260107'),
    vevent('UID:night', 'DTSTART;TZID=Asia/Seoul:20260109T220000', 'DTEND;TZID=Asia/Seoul:20260110T000000'),
    vevent('UID:point', 'DTSTART;TZID=Asia/Seoul:20260110T000000')
  )
  const ids = (start: string, end: string): string[] => convert(text, start, end).events.map((e) => e.id)

  it('기간과 겹치는 일정만 돌려주고 일정을 자르지 않는다', () => {
    expect(spans(convert(text, '2026-01-06', '2026-01-07'))).toEqual(['2026-01-03~2026-01-07'])
  })

  it('exclusive 끝이 기간의 시작과 같으면 겹치지 않는다', () => {
    expect(ids('2026-01-07', '2026-01-09')).toEqual([])
    expect(ids('2026-01-10', '2026-01-11')).toEqual(['cal:point'])
  })

  it('기간의 끝(exclusive)에 시작하는 일정은 포함하지 않는다', () => {
    expect(ids('2026-01-01', '2026-01-03')).toEqual([])
    expect(ids('2026-01-09', '2026-01-10')).toEqual(['cal:night'])
  })

  it('기간은 표시 시간대의 날짜로 해석한다', () => {
    const utc = calendar(vevent('UID:u', 'DTSTART:20260105T200000Z', 'DURATION:PT1H'))
    // 서울에서는 1월 6일 05:00, 뉴욕에서는 1월 5일 15:00
    expect(convert(utc, '2026-01-06', '2026-01-07').events).toHaveLength(1)
    expect(convert(utc, '2026-01-05', '2026-01-06').events).toHaveLength(0)
    expect(convert(utc, '2026-01-05', '2026-01-06', NEW_YORK).events).toHaveLength(1)
  })
})

describe('반복 일정', () => {
  it('발생마다 일정을 만들고 id 에 원래 시작을 붙인다', () => {
    const text = calendar(
      vevent('UID:r', 'SUMMARY:스탠드업', 'DTSTART;VALUE=DATE:20260105', 'RRULE:FREQ=DAILY;COUNT=3')
    )
    expect(convert(text).events.map((e) => [e.id, e.start, e.end, e.title])).toEqual([
      ['cal:r:20260105', '2026-01-05', '2026-01-06', '스탠드업'],
      ['cal:r:20260106', '2026-01-06', '2026-01-07', '스탠드업'],
      ['cal:r:20260107', '2026-01-07', '2026-01-08', '스탠드업']
    ])
  })

  it('일정이 적힌 시간대의 같은 시각에 반복한다 (서머타임 전환)', () => {
    const text = calendar(
      vevent('UID:r', 'DTSTART;TZID=America/New_York:20260307T090000', 'DURATION:PT1H', 'RRULE:FREQ=DAILY;COUNT=3')
    )
    // 뉴욕 09:00 은 3월 8일부터 EDT: 14:00Z → 13:00Z
    const result = convert(text, '2026-03-01', '2026-04-01')
    expect(spans(result)).toEqual([
      '2026-03-07T23:00~2026-03-08T00:00',
      '2026-03-08T22:00~2026-03-08T23:00',
      '2026-03-09T22:00~2026-03-09T23:00'
    ])
    expect(result.events.map((e) => e.id)).toEqual([
      'cal:r:20260307T140000Z',
      'cal:r:20260308T130000Z',
      'cal:r:20260309T130000Z'
    ])
    expect(spans(convert(text, '2026-03-01', '2026-04-01', NEW_YORK))).toEqual([
      '2026-03-07T09:00~2026-03-07T10:00',
      '2026-03-08T09:00~2026-03-08T10:00',
      '2026-03-09T09:00~2026-03-09T10:00'
    ])
  })

  it('WEEKLY + BYDAY + 날짜 UNTIL (그날 포함)', () => {
    const text = calendar(
      vevent('UID:w', 'DTSTART;VALUE=DATE:20260105', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;UNTIL=20260116')
    )
    expect(convert(text).events.map((e) => e.start)).toEqual([
      '2026-01-05',
      '2026-01-07',
      '2026-01-09',
      '2026-01-12',
      '2026-01-14',
      '2026-01-16'
    ])
  })

  it('UTC 로 적힌 UNTIL 은 시점으로 비교한다', () => {
    const until = (value: string): string[] =>
      convert(
        calendar(vevent('UID:u', 'DTSTART;TZID=Asia/Seoul:20260105T090000', `RRULE:FREQ=DAILY;UNTIL=${value}`))
      ).events.map((e) => e.start)
    // 서울 1월 7일 09:00 = 1월 7일 00:00Z
    expect(until('20260107T000000Z')).toEqual(['2026-01-05T09:00', '2026-01-06T09:00', '2026-01-07T09:00'])
    expect(until('20260106T235959Z')).toEqual(['2026-01-05T09:00', '2026-01-06T09:00'])
  })

  it('종일 일정에 시각이 붙은 UNTIL 은 표시 시간대의 날짜까지 포함한다', () => {
    // 20260106T150000Z = 서울 1월 7일 00:00
    const text = calendar(
      vevent('UID:u', 'DTSTART;VALUE=DATE:20260105', 'RRULE:FREQ=DAILY;UNTIL=20260106T150000Z')
    )
    expect(convert(text).events.map((e) => e.start)).toEqual(['2026-01-05', '2026-01-06', '2026-01-07'])
  })

  it('MONTHLY, YEARLY', () => {
    const monthly = calendar(vevent('UID:m', 'DTSTART;VALUE=DATE:20260131', 'RRULE:FREQ=MONTHLY'))
    expect(convert(monthly, '2026-01-01', '2026-06-01').events.map((e) => e.start)).toEqual([
      '2026-01-31',
      '2026-03-31',
      '2026-05-31'
    ])
    const yearly = calendar(vevent('UID:y', 'SUMMARY:생일', 'DTSTART;VALUE=DATE:20200229', 'RRULE:FREQ=YEARLY'))
    expect(convert(yearly, '2026-01-01', '2033-01-01').events.map((e) => e.start)).toEqual(['2028-02-29', '2032-02-29'])
  })

  it('오래전에 시작한 반복에서 기간 안의 발생만 돌려준다', () => {
    const text = calendar(
      vevent('UID:old', 'DTSTART;TZID=Asia/Seoul:20100104T090000', 'DURATION:PT1H', 'RRULE:FREQ=WEEKLY;BYDAY=MO,TH')
    )
    expect(convert(text, '2026-01-05', '2026-01-12').events.map((e) => e.start)).toEqual([
      '2026-01-05T09:00',
      '2026-01-08T09:00'
    ])
  })

  it('기간 전에 시작해 기간 안까지 이어지는 발생을 포함한다', () => {
    // 금요일부터 3일짜리 종일 일정이 매주 반복
    const text = calendar(
      vevent('UID:long', 'DTSTART;VALUE=DATE:20260102', 'DTEND;VALUE=DATE:20260105', 'RRULE:FREQ=WEEKLY')
    )
    expect(spans(convert(text, '2026-01-11', '2026-01-12'))).toEqual(['2026-01-09~2026-01-12'])
    expect(spans(convert(text, '2026-01-12', '2026-01-16'))).toEqual([])
    // 자정을 넘기는 시간 지정 일정
    const night = calendar(
      vevent('UID:night', 'DTSTART;TZID=Asia/Seoul:20260105T230000', 'DURATION:PT3H', 'RRULE:FREQ=DAILY')
    )
    expect(spans(convert(night, '2026-01-10', '2026-01-11'))).toEqual([
      '2026-01-09T23:00~2026-01-10T02:00',
      '2026-01-10T23:00~2026-01-11T02:00'
    ])
  })

  it('EXDATE 의 발생을 빼되 COUNT 에는 포함한다', () => {
    const allDay = calendar(
      vevent('UID:x', 'DTSTART;VALUE=DATE:20260105', 'RRULE:FREQ=DAILY;COUNT=5', 'EXDATE;VALUE=DATE:20260107,20260108')
    )
    expect(convert(allDay).events.map((e) => e.start)).toEqual(['2026-01-05', '2026-01-06', '2026-01-09'])

    const timed = calendar(
      vevent(
        'UID:x',
        'DTSTART;TZID=America/New_York:20260105T090000',
        'RRULE:FREQ=DAILY;COUNT=4',
        'EXDATE;TZID=America/New_York:20260106T090000',
        'EXDATE:20260107T140000Z'
      )
    )
    expect(convert(timed, '2026-01-01', '2026-02-01', NEW_YORK).events.map((e) => e.start)).toEqual([
      '2026-01-05T09:00',
      '2026-01-08T09:00'
    ])
  })

  it('시각이 다른 EXDATE 는 빼지 않고, 날짜만 적힌 EXDATE 는 그날의 발생을 뺀다', () => {
    const text = (exdate: string): string =>
      calendar(vevent('UID:x', 'DTSTART;TZID=Asia/Seoul:20260105T090000', 'RRULE:FREQ=DAILY;COUNT=3', exdate))
    expect(convert(text('EXDATE;TZID=Asia/Seoul:20260106T100000')).events).toHaveLength(3)
    expect(convert(text('EXDATE;VALUE=DATE:20260106')).events.map((e) => e.start)).toEqual([
      '2026-01-05T09:00',
      '2026-01-07T09:00'
    ])
  })

  describe('RECURRENCE-ID 로 수정된 발생', () => {
    const master = vevent(
      'UID:s',
      'SUMMARY:주간 회의',
      'DESCRIPTION:안건',
      'DTSTART;TZID=Asia/Seoul:20260105T090000',
      'DTEND;TZID=Asia/Seoul:20260105T100000',
      'RRULE:FREQ=WEEKLY;COUNT=3'
    )
    const moved = vevent(
      'UID:s',
      'SUMMARY:주간 회의 (변경)',
      'RECURRENCE-ID;TZID=Asia/Seoul:20260112T090000',
      'DTSTART;TZID=Asia/Seoul:20260113T140000',
      'DTEND;TZID=Asia/Seoul:20260113T153000'
    )

    it('원래 발생 대신 수정된 일정을 표시한다 (파일 안의 순서와 무관)', () => {
      const expected = [
        ['cal:s:20260105T000000Z', '2026-01-05T09:00', '2026-01-05T10:00', '주간 회의'],
        ['cal:s:20260112T000000Z', '2026-01-13T14:00', '2026-01-13T15:30', '주간 회의 (변경)'],
        ['cal:s:20260119T000000Z', '2026-01-19T09:00', '2026-01-19T10:00', '주간 회의']
      ]
      for (const text of [calendar(master, moved), calendar(moved, master)]) {
        expect(convert(text).events.map((e) => [e.id, e.start, e.end, e.title])).toEqual(expected)
      }
    })

    it('RECURRENCE-ID 가 UTC 로 적혀 있어도 같은 발생을 찾는다', () => {
      const utc = moved.replace('RECURRENCE-ID;TZID=Asia/Seoul:20260112T090000', 'RECURRENCE-ID:20260112T000000Z')
      expect(convert(calendar(master, utc)).events.map((e) => e.start)).toEqual([
        '2026-01-05T09:00',
        '2026-01-13T14:00',
        '2026-01-19T09:00'
      ])
    })

    it('수정된 일정에 없는 제목과 설명은 원본 것을 쓴다', () => {
      const bare = vevent('UID:s', 'RECURRENCE-ID;TZID=Asia/Seoul:20260112T090000', 'DTSTART;TZID=Asia/Seoul:20260112T110000')
      const event = convert(calendar(master, bare)).events[1]
      expect(event).toMatchObject({ title: '주간 회의', description: '안건', start: '2026-01-12T11:00' })
    })

    it('취소된 발생은 표시하지 않는다', () => {
      const cancelled = vevent(
        'UID:s',
        'RECURRENCE-ID;TZID=Asia/Seoul:20260112T090000',
        'DTSTART;TZID=Asia/Seoul:20260112T090000',
        'STATUS:CANCELLED'
      )
      expect(convert(calendar(master, cancelled)).events.map((e) => e.start)).toEqual([
        '2026-01-05T09:00',
        '2026-01-19T09:00'
      ])
    })

    it('기간 밖의 발생이 기간 안으로 옮겨졌으면 표시하고, 밖으로 옮겨졌으면 표시하지 않는다', () => {
      expect(convert(calendar(master, moved), '2026-01-13', '2026-01-14').events.map((e) => e.start)).toEqual([
        '2026-01-13T14:00'
      ])
      expect(convert(calendar(master, moved), '2026-01-12', '2026-01-13').events).toEqual([])
    })

    it('종일 반복 일정의 수정', () => {
      const text = calendar(
        vevent('UID:d', 'SUMMARY:당번', 'DTSTART;VALUE=DATE:20260105', 'RRULE:FREQ=WEEKLY;COUNT=2'),
        vevent('UID:d', 'SUMMARY:당번(교대)', 'RECURRENCE-ID;VALUE=DATE:20260112', 'DTSTART;VALUE=DATE:20260114')
      )
      expect(convert(text).events.map((e) => [e.id, e.start, e.title])).toEqual([
        ['cal:d:20260105', '2026-01-05', '당번'],
        ['cal:d:20260112', '2026-01-14', '당번(교대)']
      ])
    })

    it('원본이 없는 수정 발생도 표시한다', () => {
      expect(convert(calendar(moved)).events.map((e) => [e.id, e.start])).toEqual([
        ['cal:s:20260112T000000Z', '2026-01-13T14:00']
      ])
    })

    it('RANGE=THISANDFUTURE 는 한 번의 수정으로 처리하고 경고한다', () => {
      const future = moved.replace('RECURRENCE-ID;', 'RECURRENCE-ID;RANGE=THISANDFUTURE;')
      const result = convert(calendar(master, future))
      expect(result.events.map((e) => e.start)).toEqual(['2026-01-05T09:00', '2026-01-13T14:00', '2026-01-19T09:00'])
      expect(result.warnings).toHaveLength(1)
      expect(result.warnings[0]).toContain('THISANDFUTURE')
    })
  })

  describe('지원하지 않는 규칙', () => {
    it.each([
      ['순서가 붙은 BYDAY', ['RRULE:FREQ=MONTHLY;BYDAY=2TU']],
      ['BYSETPOS', ['RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1']],
      ['FREQ=HOURLY', ['RRULE:FREQ=HOURLY;INTERVAL=6']],
      ['DTSTART 와 다른 BYMONTHDAY', ['RRULE:FREQ=MONTHLY;BYMONTHDAY=1,15']],
      ['깨진 규칙', ['RRULE:매주']],
      ['RRULE 여러 개', ['RRULE:FREQ=DAILY;COUNT=2', 'RRULE:FREQ=WEEKLY;COUNT=2']],
      ['EXRULE', ['RRULE:FREQ=DAILY;COUNT=5', 'EXRULE:FREQ=WEEKLY;BYDAY=WE']]
    ])('%s: 첫 발생만 표시하고 경고한다', (_name, lines) => {
      const result = convert(
        calendar(vevent('UID:n', 'SUMMARY:정기 점검', 'DTSTART;VALUE=DATE:20260113', ...lines)),
        '2026-01-01',
        '2027-01-01'
      )
      expect(result.events.map((e) => [e.id, e.start])).toEqual([['cal:n:20260113', '2026-01-13']])
      expect(result.warnings).toHaveLength(1)
      expect(result.warnings[0]).toContain('정기 점검')
    })

    it('RDATE 는 무시하고 경고한다', () => {
      const result = convert(
        calendar(vevent('UID:n', 'DTSTART;VALUE=DATE:20260113', 'RRULE:FREQ=DAILY;COUNT=2', 'RDATE;VALUE=DATE:20260120'))
      )
      expect(result.events.map((e) => e.start)).toEqual(['2026-01-13', '2026-01-14'])
      expect(result.warnings).toHaveLength(1)
      expect(result.warnings[0]).toContain('RDATE')
    })
  })

  it('결과는 시작 순으로 정렬된다', () => {
    const text = calendar(
      vevent('UID:b', 'DTSTART;VALUE=DATE:20260110'),
      vevent('UID:a', 'DTSTART;VALUE=DATE:20260105', 'RRULE:FREQ=WEEKLY;COUNT=2'),
      vevent('UID:c', 'DTSTART:20260105T000000Z')
    )
    expect(convert(text).events.map((e) => e.id)).toEqual(['cal:a:20260105', 'cal:c', 'cal:b', 'cal:a:20260112'])
  })
})
