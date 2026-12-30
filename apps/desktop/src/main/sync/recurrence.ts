// RRULE 해석과 전개. 순수 함수만 둔다.
//
// 전개는 일정이 적힌 시간대의 벽시계 시각(timezone.ts) 위에서 한다. "매주 화요일 9시"는 서머타임이
// 바뀌어도 그 시간대의 9시여야 하기 때문이다. 시점으로의 변환은 호출하는 쪽(icsEvents.ts)이 한다.
//
// 지원: FREQ=DAILY/WEEKLY/MONTHLY/YEARLY, INTERVAL, COUNT, UNTIL, WKST, 요일만 적은 BYDAY(WEEKLY,
// 그리고 INTERVAL=1 인 DAILY), DTSTART 와 같은 값이라 의미가 없는 BYMONTHDAY/BYMONTH.
// 그 밖의 규칙은 틀린 날짜를 만들지 않도록 "지원하지 않음"으로 돌려준다.
import { DAY_MS, floorDay } from './timezone'
import { parseDateValue, type IcsDateValue } from './icsParser'

export type Frequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'

export interface RecurrenceRule {
  freq: Frequency
  interval: number
  count?: number
  /** 마지막 발생 한계(포함). 시간대 해석은 호출하는 쪽이 한다. */
  until?: IcsDateValue
  /** WEEKLY 의 요일(0=일 ~ 6=토). 없으면 DTSTART 의 요일. */
  byDay?: number[]
  /** 주의 시작 요일. 기본 월요일. */
  weekStart: number
}

export type ParsedRule = { ok: true; rule: RecurrenceRule } | { ok: false; reason: string }

const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const FREQUENCIES: Frequency[] = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']

const unsupported = (reason: string): ParsedRule => ({ ok: false, reason })

/** 양의 정수 하나만 받아들인다. */
function positiveInt(value: string): number | null {
  return /^\d+$/.test(value) && Number(value) >= 1 ? Number(value) : null
}

/**
 * RRULE 값을 해석한다. startWall 은 DTSTART 의 벽시계 시각(의미 없는 BY* 인지 판단하는 데 쓴다).
 * 지원하지 않거나 잘못된 규칙이면 ok=false 와 사유를 돌려준다.
 */
export function parseRRule(value: string, startWall: number): ParsedRule {
  const parts = new Map<string, string>()
  for (const piece of value.split(';')) {
    if (!piece.trim()) continue
    const eq = piece.indexOf('=')
    if (eq < 0) return unsupported(`해석할 수 없는 규칙 "${piece}"`)
    const key = piece.slice(0, eq).trim().toUpperCase()
    if (parts.has(key)) return unsupported(`${key} 가 두 번 나옴`)
    parts.set(key, piece.slice(eq + 1).trim().toUpperCase())
  }

  const freq = parts.get('FREQ') as Frequency | undefined
  if (!freq || !FREQUENCIES.includes(freq)) return unsupported(`FREQ=${parts.get('FREQ') ?? '(없음)'}`)

  const rule: RecurrenceRule = { freq, interval: 1, weekStart: 1 }
  const start = new Date(startWall)

  for (const [key, raw] of parts) {
    switch (key) {
      case 'FREQ':
        break
      case 'INTERVAL': {
        const n = positiveInt(raw)
        if (n === null) return unsupported(`INTERVAL=${raw}`)
        rule.interval = n
        break
      }
      case 'COUNT': {
        const n = positiveInt(raw)
        if (n === null) return unsupported(`COUNT=${raw}`)
        rule.count = n
        break
      }
      case 'UNTIL': {
        const until = parseDateValue(raw)
        if (!until) return unsupported(`UNTIL=${raw}`)
        rule.until = until
        break
      }
      case 'WKST': {
        const day = WEEKDAYS.indexOf(raw)
        if (day < 0) return unsupported(`WKST=${raw}`)
        rule.weekStart = day
        break
      }
      case 'BYDAY': {
        // "2TU", "-1FR" 처럼 순서가 붙은 요일은 지원하지 않는다.
        const days = raw.split(',').map((d) => WEEKDAYS.indexOf(d.trim()))
        if (days.some((d) => d < 0)) return unsupported(`BYDAY=${raw}`)
        if (freq !== 'WEEKLY' && freq !== 'DAILY') return unsupported(`FREQ=${freq} 의 BYDAY`)
        rule.byDay = [...new Set(days)]
        break
      }
      case 'BYMONTHDAY':
        // DTSTART 의 날짜와 같은 값 하나일 때만 규칙의 뜻이 바뀌지 않는다.
        if (raw !== String(start.getUTCDate())) return unsupported(`BYMONTHDAY=${raw}`)
        if (freq !== 'MONTHLY' && !(freq === 'YEARLY' && parts.has('BYMONTH'))) {
          return unsupported(`FREQ=${freq} 의 BYMONTHDAY`)
        }
        break
      case 'BYMONTH':
        if (freq !== 'YEARLY' || raw !== String(start.getUTCMonth() + 1)) return unsupported(`BYMONTH=${raw}`)
        break
      default:
        // BYSETPOS, BYYEARDAY, BYWEEKNO, BYHOUR, BYMINUTE, BYSECOND 와 알 수 없는 항목
        return unsupported(key)
    }
  }

  if (freq === 'DAILY' && rule.byDay) {
    // "매일, 단 이 요일만"은 INTERVAL=1 일 때 매주 반복과 같다.
    if (rule.interval !== 1) return unsupported('INTERVAL 이 있는 DAILY 의 BYDAY')
    rule.freq = 'WEEKLY'
  }
  return { ok: true, rule }
}

export interface ExpandOptions {
  /** UNTIL 을 DTSTART 와 같은 시간대의 벽시계 시각으로 바꾼 값(포함) */
  untilWall?: number
  /** 이 구간(양 끝 포함)에 시작하는 발생만 돌려준다. */
  fromWall: number
  toWall: number
}

export interface ExpandResult {
  /** 발생 시작의 벽시계 시각, 오름차순 */
  occurrences: number[]
  /** 안전 한도에 걸려 중간에 멈췄으면 true */
  truncated: boolean
}

/** 한 번의 전개에서 살펴보는 주기 수의 안전 한도 */
const MAX_PERIODS = 100_000

/** 일 번호(1970-01-01 = 0)의 요일. 0=일요일. */
const weekdayOf = (dayNumber: number): number => (((dayNumber + 4) % 7) + 7) % 7

/**
 * 규칙을 전개한다.
 * - DTSTART 는 규칙과 맞지 않아도 항상 첫 발생이고 COUNT 에 포함된다.
 * - 31일, 2월 29일처럼 없는 날짜가 되는 달·해는 건너뛴다(당기거나 미루지 않는다).
 * - COUNT 는 구간 밖의 발생도 세어야 하므로 처음부터 세고, COUNT 가 없으면 구간 근처로 건너뛴다.
 */
export function expandRule(rule: RecurrenceRule, startWall: number, options: ExpandOptions): ExpandResult {
  const { untilWall, fromWall, toWall } = options
  const startDay = Math.floor(startWall / DAY_MS)
  const timeOfDay = startWall - floorDay(startWall)
  const fromDay = Math.floor(fromWall / DAY_MS)
  const occurrences: number[] = []
  let emitted = 0

  /** 발생 하나를 기록한다. 더 볼 필요가 없으면 false. */
  const emit = (dayNumber: number, isStart = false): boolean => {
    const wall = dayNumber * DAY_MS + timeOfDay
    if (!isStart && untilWall !== undefined && wall > untilWall) return false
    if (wall > toWall) return false
    emitted++
    if (wall >= fromWall) occurrences.push(wall)
    return rule.count === undefined || emitted < rule.count
  }

  if (!emit(startDay, true)) return { occurrences, truncated: false }

  /** COUNT 가 없을 때 구간 직전 주기까지 건너뛴다. */
  const firstPeriod = (min: number, periodsUntilFrom: number): number =>
    rule.count === undefined ? Math.max(min, Math.floor(periodsUntilFrom) - 1) : min

  if (rule.freq === 'DAILY') {
    const first = firstPeriod(1, (fromDay - startDay) / rule.interval)
    for (let k = first; k < first + MAX_PERIODS; k++) {
      if (!emit(startDay + k * rule.interval)) return { occurrences, truncated: false }
    }
    return { occurrences, truncated: true }
  }

  if (rule.freq === 'WEEKLY') {
    const weekStartDay = startDay - ((weekdayOf(startDay) - rule.weekStart + 7) % 7)
    const offsets = (rule.byDay ?? [weekdayOf(startDay)])
      .map((day) => (day - rule.weekStart + 7) % 7)
      .sort((a, b) => a - b)
    const first = firstPeriod(0, (fromDay - startDay) / (7 * rule.interval))
    for (let k = first; k < first + MAX_PERIODS; k++) {
      for (const offset of offsets) {
        const dayNumber = weekStartDay + 7 * k * rule.interval + offset
        if (dayNumber <= startDay) continue
        if (!emit(dayNumber)) return { occurrences, truncated: false }
      }
    }
    return { occurrences, truncated: true }
  }

  // MONTHLY / YEARLY: 달 단위로 건너가며 DTSTART 와 같은 날짜를 찾는다.
  const start = new Date(startWall)
  const dayOfMonth = start.getUTCDate()
  const startMonth = start.getUTCFullYear() * 12 + start.getUTCMonth()
  const step = rule.freq === 'YEARLY' ? rule.interval * 12 : rule.interval
  const from = new Date(fromWall)
  const fromMonth = from.getUTCFullYear() * 12 + from.getUTCMonth()
  const first = firstPeriod(1, (fromMonth - startMonth) / step)
  for (let k = first; k < first + MAX_PERIODS; k++) {
    const month = startMonth + k * step
    const year = Math.floor(month / 12)
    const monthStart = Date.UTC(year, month - year * 12, 1)
    if (monthStart > toWall || (untilWall !== undefined && monthStart > untilWall)) {
      return { occurrences, truncated: false }
    }
    const candidate = Date.UTC(year, month - year * 12, dayOfMonth)
    if (new Date(candidate).getUTCDate() !== dayOfMonth) continue
    if (!emit(candidate / DAY_MS)) return { occurrences, truncated: false }
  }
  return { occurrences, truncated: true }
}
