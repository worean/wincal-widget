// VEVENT → CalendarEvent 정규화 (D-SYNC-01, D-SYNC-04). 순수 함수만 둔다.
//
// 결과 형식: 종일 `YYYY-MM-DD`, 시간 지정 `YYYY-MM-DDTHH:mm`(표시 시간대의 로컬 시간), 종료는 exclusive.
// 일정 id: 한 번뿐인 일정은 `<캘린더 id>:<UID>`, 반복 일정의 각 발생은 `<캘린더 id>:<UID>:<원래 시작>`.
// <원래 시작>은 종일이면 `YYYYMMDD`, 시간 지정이면 UTC `YYYYMMDDTHHmmssZ` 라서 새로고침해도 바뀌지 않는다.
import type { CalendarEvent } from '../../shared/types'
import type { DateRange, FetchEventsResult } from './provider'
import {
  findComponents,
  parseDateProperty,
  parseDuration,
  unescapeText,
  type IcsComponent,
  type IcsDateValue,
  type IcsProperty
} from './icsParser'
import { expandRule, parseRRule } from './recurrence'
import {
  DAY_MS,
  compactDate,
  compactUtc,
  floorDay,
  formatDate,
  formatDateTime,
  instantToWall,
  parseDateString,
  resolveTimeZone,
  wallToInstant
} from './timezone'

export interface IcsConvertOptions {
  calendarId: string
  /** 로컬 날짜 기준 조회 기간(end exclusive). 기간과 겹치는 일정만 돌려준다(일정을 자르지는 않는다). */
  range: DateRange
  /** 결과를 표시할 IANA 시간대. 생략하면 이 PC 의 시스템 시간대. */
  timeZone?: string
}

/** VEVENT 하나에서 읽어 낸 값 */
interface RawEvent {
  uid: string
  summary?: string
  description?: string
  start: IcsDateValue
  end?: IcsDateValue
  durationMs?: number
  rrules: string[]
  exdates: IcsDateValue[]
  hasRdate: boolean
  hasExrule: boolean
  recurrenceId?: IcsDateValue
  thisAndFuture: boolean
  cancelled: boolean
}

/** 발생 하나를 가리키는 키: 종일은 날짜, 시간 지정은 시점 */
interface OccurrenceKeys {
  /** 시점으로 적힌 값(UTC ms) */
  instants: Set<number>
  /** 날짜만 적힌 값(그날 0시의 벽시계 시각). 시간 지정 일정에서는 원래 시간대의 날짜와 비교한다. */
  dates: Set<number>
}

const first = (component: IcsComponent, name: string): IcsProperty | undefined =>
  component.properties.find((p) => p.name === name)

const all = (component: IcsComponent, name: string): IcsProperty[] =>
  component.properties.filter((p) => p.name === name)

function readEvent(component: IcsComponent, index: number, warn: (message: string) => void): RawEvent | null {
  const summaryProp = first(component, 'SUMMARY')
  const summary = summaryProp ? unescapeText(summaryProp.value).trim() : undefined
  const label = summary ? `"${summary}"` : `${index + 1}번째 일정`

  const startProp = first(component, 'DTSTART')
  const start = startProp ? parseDateProperty(startProp)[0] : undefined
  if (!start) {
    warn(`${label}: DTSTART 가 없거나 잘못되어 건너뜀`)
    return null
  }

  let uid = first(component, 'UID')?.value.trim()
  if (!uid) {
    // UID 가 없으면 파일 안의 순서로 대신한다. 파일이 바뀌면 id 도 바뀔 수 있다.
    uid = `no-uid-${index + 1}`
    warn(`${label}: UID 가 없어 임시 id 를 부여함`)
  }

  const endProp = first(component, 'DTEND')
  const end = endProp ? parseDateProperty(endProp)[0] : undefined
  if (endProp && !end) warn(`${label}: DTEND 를 해석할 수 없어 무시함`)

  const durationProp = first(component, 'DURATION')
  const durationMs = durationProp ? (parseDuration(durationProp.value) ?? undefined) : undefined
  if (durationProp && durationMs === undefined) warn(`${label}: DURATION 을 해석할 수 없어 무시함`)

  const description = first(component, 'DESCRIPTION')
  const recurrenceProp = first(component, 'RECURRENCE-ID')
  const recurrenceId = recurrenceProp ? parseDateProperty(recurrenceProp)[0] : undefined
  if (recurrenceProp && !recurrenceId) {
    warn(`${label}: RECURRENCE-ID 를 해석할 수 없어 건너뜀`)
    return null
  }

  return {
    uid,
    summary,
    description: description ? unescapeText(description.value) : undefined,
    start,
    end,
    durationMs,
    rrules: all(component, 'RRULE').map((p) => p.value.trim()),
    exdates: all(component, 'EXDATE').flatMap(parseDateProperty),
    hasRdate: all(component, 'RDATE').length > 0,
    hasExrule: all(component, 'EXRULE').length > 0,
    recurrenceId,
    thisAndFuture: recurrenceProp?.params.RANGE?.[0]?.toUpperCase() === 'THISANDFUTURE',
    cancelled: first(component, 'STATUS')?.value.trim().toUpperCase() === 'CANCELLED'
  }
}

/** 파싱된 ICS 컴포넌트에서 기간과 겹치는 일정을 만들어 낸다. */
export function icsToEvents(components: IcsComponent[], options: IcsConvertOptions): FetchEventsResult {
  const { calendarId, range, timeZone: displayZone } = options
  const warningSet = new Set<string>()
  const warn = (message: string): void => void warningSet.add(message)
  const events: CalendarEvent[] = []

  const rangeStartWall = parseDateString(range.start)
  const rangeEndWall = parseDateString(range.end)
  const rangeStartKey = `${range.start}T00:00`
  const rangeEndKey = `${range.end}T00:00`

  /** 값이 적힌 시간대. undefined 는 표시 시간대(floating 포함). */
  const zoneOf = (value: IcsDateValue): string | undefined => {
    if (value.utc) return 'UTC'
    if (!value.tzid) return displayZone
    const zone = resolveTimeZone(value.tzid)
    if (zone) return zone
    warn(`알 수 없는 시간대 "${value.tzid}": 적힌 시각을 로컬 시간으로 간주함`)
    return displayZone
  }
  const toInstant = (value: IcsDateValue): number => wallToInstant(value.wall, zoneOf(value))

  const base = (raw: RawEvent, fallback: RawEvent | undefined, id: string) => {
    const description = raw.description ?? fallback?.description
    return {
      id,
      calendarId,
      title: raw.summary ?? fallback?.summary ?? '',
      ...(description ? { description } : {})
    }
  }

  /** 종일 일정의 길이(일). 최소 하루. */
  const allDaySpan = (raw: RawEvent): number => {
    let days = 1
    if (raw.end) days = Math.round((floorDay(raw.end.wall) - raw.start.wall) / DAY_MS)
    else if (raw.durationMs !== undefined) days = Math.ceil(raw.durationMs / DAY_MS)
    return Math.max(1, days)
  }

  /** 시간 지정 일정의 길이(ms). DTEND 도 DURATION 도 없으면 0. */
  const timedDuration = (raw: RawEvent, startInstant: number): number => {
    if (raw.end) {
      // 시작은 시각인데 끝이 날짜뿐이면 시작과 같은 시간대의 0시로 본다.
      const end = raw.end.isDate ? { ...raw.start, wall: raw.end.wall } : raw.end
      return Math.max(0, toInstant(end) - startInstant)
    }
    return Math.max(0, raw.durationMs ?? 0)
  }

  const pushAllDay = (raw: RawEvent, fallback: RawEvent | undefined, id: string, startWall: number, days: number) => {
    const start = formatDate(startWall)
    const end = formatDate(startWall + days * DAY_MS)
    if (start < range.end && end > range.start) {
      events.push({ ...base(raw, fallback, id), allDay: true, start, end })
    }
  }

  const pushTimed = (raw: RawEvent, fallback: RawEvent | undefined, id: string, startInstant: number, ms: number) => {
    const start = formatDateTime(instantToWall(startInstant, displayZone))
    let end = formatDateTime(instantToWall(startInstant + ms, displayZone))
    if (end < start) end = start
    // 길이가 0인 일정은 시작이 기간 안에 있을 때만 포함한다.
    if (start < rangeEndKey && (end > rangeStartKey || start >= rangeStartKey)) {
      events.push({ ...base(raw, fallback, id), allDay: false, start, end })
    }
  }

  /** 반복이 없는 일정 하나(또는 수정된 발생 하나)를 내보낸다. */
  const pushSingle = (raw: RawEvent, fallback: RawEvent | undefined, id: string): void => {
    if (raw.start.isDate) {
      pushAllDay(raw, fallback, id, raw.start.wall, allDaySpan(raw))
    } else {
      const startInstant = toInstant(raw.start)
      pushTimed(raw, fallback, id, startInstant, timedDuration(raw, startInstant))
    }
  }

  /** EXDATE / RECURRENCE-ID 값을 발생과 비교할 키로 모은다. */
  const collectKeys = (values: IcsDateValue[], allDay: boolean): OccurrenceKeys => {
    const keys: OccurrenceKeys = { instants: new Set(), dates: new Set() }
    for (const value of values) {
      if (allDay || value.isDate) keys.dates.add(floorDay(value.wall))
      else keys.instants.add(toInstant(value))
    }
    return keys
  }

  /** RECURRENCE-ID 를 일정 id 의 발생 부분으로 바꾼다. */
  const recurrenceKey = (value: IcsDateValue, allDay: boolean): string =>
    allDay || value.isDate ? compactDate(value.wall) : compactUtc(toInstant(value))

  /** 반복 일정의 발생 시작(벽시계 시각)을 구한다. 규칙을 지원하지 않으면 첫 발생만. */
  const occurrencesOf = (master: RawEvent, label: string, spanMs: number): number[] => {
    const startWall = master.start.wall
    const allDay = master.start.isDate
    if (master.rrules.length === 0) return [startWall]
    if (master.hasExrule) {
      warn(`${label}: EXRULE 은 지원하지 않아 첫 발생만 표시함`)
      return [startWall]
    }
    if (master.rrules.length > 1) {
      warn(`${label}: RRULE 이 여러 개인 일정은 지원하지 않아 첫 발생만 표시함`)
      return [startWall]
    }
    const parsed = parseRRule(master.rrules[0], startWall)
    if (!parsed.ok) {
      warn(`${label}: 지원하지 않는 반복 규칙(${parsed.reason})이라 첫 발생만 표시함`)
      return [startWall]
    }

    const sourceZone = allDay ? undefined : zoneOf(master.start)
    const until = parsed.rule.until
    let untilWall: number | undefined
    if (until) {
      if (until.isDate) {
        untilWall = until.wall + DAY_MS - 1
      } else if (allDay) {
        // 종일 일정에 시각이 붙은 UNTIL: 표시 시간대의 날짜로 바꿔 그날까지 포함한다.
        const wall = until.utc ? instantToWall(until.wall, displayZone) : until.wall
        untilWall = floorDay(wall) + DAY_MS - 1
      } else {
        untilWall = until.utc ? instantToWall(until.wall, sourceZone) : until.wall
      }
    }

    // 조회 기간을 일정이 적힌 시간대의 벽시계 시각으로 옮기고, 변환 오차를 덮도록 하루씩 여유를 둔다.
    // 정확한 겹침 판정은 내보낼 때 다시 한다.
    const toSource = (wall: number): number =>
      allDay ? wall : instantToWall(wallToInstant(wall, displayZone), sourceZone)
    const result = expandRule(parsed.rule, startWall, {
      untilWall,
      fromWall: toSource(rangeStartWall) - spanMs - DAY_MS,
      toWall: toSource(rangeEndWall) + DAY_MS
    })
    if (result.truncated) warn(`${label}: 반복 전개가 한도에 걸려 일부 발생만 표시함`)
    return result.occurrences
  }

  // UID 별로 원본과 수정된 발생(RECURRENCE-ID)을 묶는다.
  const groups = new Map<string, { master?: RawEvent; overrides: RawEvent[] }>()
  findComponents(components, 'VEVENT').forEach((component, index) => {
    const raw = readEvent(component, index, warn)
    if (!raw) return
    let group = groups.get(raw.uid)
    if (!group) groups.set(raw.uid, (group = { overrides: [] }))
    if (raw.recurrenceId) {
      group.overrides.push(raw)
    } else {
      if (group.master) warn(`UID "${raw.uid}" 가 중복되어 나중 것만 사용함`)
      group.master = raw
    }
  })

  for (const [uid, { master, overrides }] of groups) {
    const idBase = `${calendarId}:${uid}`
    const label = master?.summary ? `"${master.summary}"` : `UID ${uid}`
    const allDay = (master ?? overrides[0]).start.isDate

    if (master && !master.cancelled) {
      const recurring = master.rrules.length > 0 || master.hasRdate
      if (master.hasRdate) warn(`${label}: RDATE 는 지원하지 않아 추가 발생일은 표시하지 않음`)
      // EXDATE 로 빠진 발생과 따로 수정된 발생은 원본에서 뺀다.
      const skip = collectKeys([...master.exdates, ...overrides.map((o) => o.recurrenceId!)], allDay)
      if (allDay) {
        const days = allDaySpan(master)
        for (const wall of occurrencesOf(master, label, days * DAY_MS)) {
          if (skip.dates.has(wall)) continue
          pushAllDay(master, undefined, recurring ? `${idBase}:${compactDate(wall)}` : idBase, wall, days)
        }
      } else {
        const sourceZone = zoneOf(master.start)
        const ms = timedDuration(master, toInstant(master.start))
        for (const wall of occurrencesOf(master, label, ms)) {
          const instant = wallToInstant(wall, sourceZone)
          if (skip.instants.has(instant) || skip.dates.has(floorDay(wall))) continue
          pushTimed(master, undefined, recurring ? `${idBase}:${compactUtc(instant)}` : idBase, instant, ms)
        }
      }
    }

    // 수정된 발생은 자기 시각으로 따로 내보낸다. 원본이 없는 경우(초대받은 한 번의 발생 등)도 그대로 표시한다.
    for (const override of overrides) {
      if (override.thisAndFuture) {
        warn(`${label}: RANGE=THISANDFUTURE 는 지원하지 않아 해당 발생 하나만 수정된 것으로 처리함`)
      }
      if (override.cancelled) continue
      pushSingle(override, master, `${idBase}:${recurrenceKey(override.recurrenceId!, allDay)}`)
    }
  }

  events.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return { events, warnings: [...warningSet] }
}
