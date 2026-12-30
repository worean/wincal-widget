import { describe, expect, it } from 'vitest'
import { expandRule, parseRRule, type RecurrenceRule } from './recurrence'
import { DAY_MS, formatDate, formatDateTime } from './timezone'

// 모든 값은 벽시계 시각이라 이 PC 의 시간대와 무관하다.
const day = (y: number, m: number, d: number, h = 0): number => Date.UTC(y, m - 1, d, h)
const FAR = day(2100, 1, 1)

const rule = (text: string, startWall: number): RecurrenceRule => {
  const parsed = parseRRule(text, startWall)
  if (!parsed.ok) throw new Error(`지원하지 않는 규칙: ${parsed.reason}`)
  return parsed.rule
}

/** 규칙을 전개해 날짜 문자열 목록으로 돌려준다. */
const dates = (text: string, startWall: number, fromWall = 0, toWall = FAR, untilWall?: number): string[] => {
  const result = expandRule(rule(text, startWall), startWall, { fromWall, toWall, untilWall })
  expect(result.truncated).toBe(false)
  return result.occurrences.map(formatDate)
}

describe('parseRRule', () => {
  const start = day(2026, 1, 15) // 목요일

  it('지원하는 항목을 읽는다', () => {
    expect(rule('FREQ=WEEKLY;INTERVAL=2;COUNT=5;BYDAY=MO,WE;WKST=SU', start)).toEqual({
      freq: 'WEEKLY',
      interval: 2,
      count: 5,
      byDay: [1, 3],
      weekStart: 0
    })
    expect(rule('freq=daily;until=20260120T000000Z', start).until).toEqual({
      isDate: false,
      wall: day(2026, 1, 20),
      utc: true
    })
  })

  it('DTSTART 와 같은 값이라 의미가 없는 BYMONTHDAY/BYMONTH 는 받아들인다', () => {
    expect(rule('FREQ=MONTHLY;BYMONTHDAY=15', start).freq).toBe('MONTHLY')
    expect(rule('FREQ=YEARLY;BYMONTH=1;BYMONTHDAY=15', start).freq).toBe('YEARLY')
    expect(rule('FREQ=YEARLY;BYMONTH=1', start).freq).toBe('YEARLY')
  })

  it('INTERVAL 이 1인 DAILY 의 BYDAY 는 매주 반복으로 바꾼다', () => {
    expect(rule('FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR', start)).toMatchObject({ freq: 'WEEKLY', interval: 1 })
  })

  it.each([
    'FREQ=HOURLY',
    'FREQ=MINUTELY;INTERVAL=30',
    'INTERVAL=2',
    'FREQ=MONTHLY;BYDAY=2TU',
    'FREQ=MONTHLY;BYDAY=TU',
    'FREQ=WEEKLY;BYDAY=-1FR',
    'FREQ=YEARLY;BYDAY=MO',
    'FREQ=MONTHLY;BYMONTHDAY=1',
    'FREQ=MONTHLY;BYMONTHDAY=15,30',
    'FREQ=MONTHLY;BYMONTHDAY=-1',
    'FREQ=YEARLY;BYMONTHDAY=15',
    'FREQ=YEARLY;BYMONTH=6',
    'FREQ=DAILY;BYMONTH=1',
    'FREQ=DAILY;INTERVAL=2;BYDAY=MO',
    'FREQ=MONTHLY;BYSETPOS=-1;BYDAY=MO,TU,WE,TH,FR',
    'FREQ=YEARLY;BYWEEKNO=20',
    'FREQ=YEARLY;BYYEARDAY=100',
    'FREQ=DAILY;BYHOUR=9,15',
    'FREQ=DAILY;INTERVAL=0',
    'FREQ=DAILY;COUNT=abc',
    'FREQ=DAILY;UNTIL=내일',
    'FREQ=WEEKLY;WKST=XX',
    'FREQ=DAILY;X-CUSTOM=1',
    'FREQ=DAILY;엉터리',
    ''
  ])('지원하지 않는 규칙을 가려낸다: %s', (text) => {
    expect(parseRRule(text, start).ok).toBe(false)
  })
})

describe('expandRule', () => {
  it('DAILY: INTERVAL 과 COUNT', () => {
    expect(dates('FREQ=DAILY;COUNT=3', day(2026, 1, 30))).toEqual(['2026-01-30', '2026-01-31', '2026-02-01'])
    expect(dates('FREQ=DAILY;INTERVAL=10;COUNT=3', day(2026, 1, 30))).toEqual(['2026-01-30', '2026-02-09', '2026-02-19'])
  })

  it('시각은 그대로 유지된다', () => {
    const start = day(2026, 1, 5, 9) + 30 * 60_000
    const result = expandRule(rule('FREQ=DAILY;COUNT=2', start), start, { fromWall: 0, toWall: FAR })
    expect(result.occurrences.map(formatDateTime)).toEqual(['2026-01-05T09:30', '2026-01-06T09:30'])
  })

  it('UNTIL 은 그 시각까지 포함한다', () => {
    const start = day(2026, 1, 5, 9)
    expect(dates('FREQ=DAILY', start, 0, FAR, day(2026, 1, 7, 9))).toEqual(['2026-01-05', '2026-01-06', '2026-01-07'])
    expect(dates('FREQ=DAILY', start, 0, FAR, day(2026, 1, 7, 9) - 1000)).toEqual(['2026-01-05', '2026-01-06'])
  })

  it('UNTIL 이 DTSTART 보다 앞서도 첫 발생은 남긴다', () => {
    expect(dates('FREQ=DAILY', day(2026, 1, 5), 0, FAR, day(2025, 1, 1))).toEqual(['2026-01-05'])
  })

  it('WEEKLY: BYDAY 가 없으면 DTSTART 의 요일', () => {
    expect(dates('FREQ=WEEKLY;COUNT=3', day(2026, 1, 7))).toEqual(['2026-01-07', '2026-01-14', '2026-01-21'])
  })

  it('WEEKLY: 여러 요일과 INTERVAL', () => {
    // 2026-01-05 는 월요일
    expect(dates('FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=5', day(2026, 1, 5))).toEqual([
      '2026-01-05',
      '2026-01-07',
      '2026-01-09',
      '2026-01-12',
      '2026-01-14'
    ])
    expect(dates('FREQ=WEEKLY;INTERVAL=2;BYDAY=FR,MO;COUNT=4', day(2026, 1, 5))).toEqual([
      '2026-01-05',
      '2026-01-09',
      '2026-01-19',
      '2026-01-23'
    ])
  })

  it('WEEKLY: WKST 에 따라 격주의 묶음이 달라진다 (RFC 5545 예제)', () => {
    const start = day(1997, 8, 5) // 화요일
    expect(dates('FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=MO', start)).toEqual([
      '1997-08-05',
      '1997-08-10',
      '1997-08-19',
      '1997-08-24'
    ])
    expect(dates('FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=SU', start)).toEqual([
      '1997-08-05',
      '1997-08-17',
      '1997-08-19',
      '1997-08-31'
    ])
  })

  it('WEEKLY: DTSTART 가 BYDAY 와 맞지 않아도 첫 발생으로 세고 COUNT 에 포함한다', () => {
    // 2026-01-06 은 화요일
    expect(dates('FREQ=WEEKLY;BYDAY=MO;COUNT=3', day(2026, 1, 6))).toEqual(['2026-01-06', '2026-01-12', '2026-01-19'])
  })

  it('DAILY + BYDAY: 평일만', () => {
    // 2026-01-08 은 목요일
    expect(dates('FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR;COUNT=4', day(2026, 1, 8))).toEqual([
      '2026-01-08',
      '2026-01-09',
      '2026-01-12',
      '2026-01-13'
    ])
  })

  it('MONTHLY: 없는 날짜가 되는 달은 건너뛴다', () => {
    expect(dates('FREQ=MONTHLY;COUNT=4', day(2026, 1, 31))).toEqual(['2026-01-31', '2026-03-31', '2026-05-31', '2026-07-31'])
    expect(dates('FREQ=MONTHLY;INTERVAL=3;COUNT=3', day(2026, 11, 15))).toEqual(['2026-11-15', '2027-02-15', '2027-05-15'])
    expect(dates('FREQ=MONTHLY;BYMONTHDAY=30;COUNT=3', day(2026, 1, 30))).toEqual(['2026-01-30', '2026-03-30', '2026-04-30'])
  })

  it('YEARLY: 2월 29일은 윤년에만', () => {
    expect(dates('FREQ=YEARLY;COUNT=3', day(2024, 2, 29))).toEqual(['2024-02-29', '2028-02-29', '2032-02-29'])
    expect(dates('FREQ=YEARLY;INTERVAL=2;COUNT=3', day(2026, 5, 5))).toEqual(['2026-05-05', '2028-05-05', '2030-05-05'])
    // 2100년은 윤년이 아니다.
    expect(dates('FREQ=YEARLY', day(2096, 2, 29), 0, day(2110, 1, 1))).toEqual(['2096-02-29', '2104-02-29', '2108-02-29'])
  })

  it('구간 안에서 시작하는 발생만 돌려주되 COUNT 는 처음부터 센다', () => {
    const start = day(2026, 1, 1)
    expect(dates('FREQ=DAILY;COUNT=10', start, day(2026, 1, 8), day(2026, 2, 1))).toEqual([
      '2026-01-08',
      '2026-01-09',
      '2026-01-10'
    ])
    expect(dates('FREQ=DAILY;COUNT=10', start, day(2026, 1, 11), day(2026, 2, 1))).toEqual([])
    expect(dates('FREQ=DAILY', start, day(2026, 3, 1), day(2026, 3, 3))).toEqual(['2026-03-01', '2026-03-02', '2026-03-03'])
    expect(dates('FREQ=DAILY', start, day(2025, 1, 1), day(2025, 12, 31))).toEqual([])
  })

  it.each([
    ['FREQ=DAILY;INTERVAL=3', day(2001, 3, 4)],
    ['FREQ=WEEKLY;INTERVAL=3;BYDAY=MO,TH,SU', day(2001, 3, 4)],
    ['FREQ=WEEKLY;INTERVAL=2;BYDAY=SA;WKST=SU', day(2001, 3, 7)],
    ['FREQ=MONTHLY;INTERVAL=5', day(2001, 3, 31)],
    ['FREQ=YEARLY;INTERVAL=3', day(2004, 2, 29)]
  ])('오래전에 시작한 규칙을 건너뛰어 전개해도 처음부터 센 것과 같다: %s', (text, start) => {
    // COUNT 가 있으면 건너뛰지 않으므로 두 경로의 결과를 비교한다.
    const window = { fromWall: day(2026, 1, 1), toWall: day(2032, 12, 31) }
    const skipped = expandRule(rule(text, start), start, window)
    const counted = expandRule(rule(`${text};COUNT=1000000`, start), start, window)
    expect(skipped.truncated).toBe(false)
    expect(skipped.occurrences.length).toBeGreaterThan(0)
    expect(skipped.occurrences).toEqual(counted.occurrences)
  })

  it('구간이 DTSTART 보다 앞이면 아무것도 없다', () => {
    expect(dates('FREQ=WEEKLY', day(2026, 6, 1), day(2026, 1, 1), day(2026, 5, 31))).toEqual([])
    expect(dates('FREQ=WEEKLY', day(2026, 6, 1), day(2026, 1, 1), day(2026, 6, 1) + DAY_MS)).toEqual(['2026-06-01'])
  })
})
