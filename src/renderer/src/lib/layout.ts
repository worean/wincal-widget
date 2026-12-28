import type { CalendarEvent } from '../../../shared/types'
import { DAY_MS, dayIndex, eventEnd, eventStart } from './date'

export interface Segment {
  event: CalendarEvent
  /** 주 안에서의 열(0~days-1), endCol 포함 */
  startCol: number
  endCol: number
  lane: number
  /** 이전/다음 주로 이어지는 일정인지 */
  continuesBefore: boolean
  continuesAfter: boolean
  /** 색이 채워진 막대로 그릴지(종일·여러 날 일정). 아니면 점+시간 형태 */
  block: boolean
}

/** 일정이 걸쳐 있는 첫날/마지막 날(일 단위 정수, 둘 다 포함) */
export function eventDayRange(e: CalendarEvent): [number, number] {
  const start = eventStart(e)
  const end = eventEnd(e)
  const first = dayIndex(start)
  if (end.getTime() <= start.getTime()) return [first, first]
  // end는 exclusive이므로 1ms 앞을 마지막 날로 본다.
  return [first, Math.max(first, dayIndex(new Date(end.getTime() - 1)))]
}

/** 주간 달력 상단(종일 영역)에 올릴 일정: 종일이거나 24시간 이상 */
export function isAllDayLike(e: CalendarEvent): boolean {
  return e.allDay || eventEnd(e).getTime() - eventStart(e).getTime() >= DAY_MS
}

/**
 * 한 주(또는 연속된 days일)에 걸친 일정을 막대(segment)로 만들고
 * 서로 겹치지 않게 줄(lane)을 배정한다. 구글 캘린더의 월간 보기 방식.
 */
export function layoutWeek(
  events: CalendarEvent[],
  weekStart: Date,
  days = 7
): { segments: Segment[]; laneCount: number } {
  const first = dayIndex(weekStart)
  const last = first + days - 1

  const items = events
    .map((event) => {
      const [s, e] = eventDayRange(event)
      return { event, s, e, t: eventStart(event).getTime() }
    })
    .filter((it) => it.e >= first && it.s <= last)
    .sort(
      (a, b) =>
        Math.max(a.s, first) - Math.max(b.s, first) ||
        b.e - b.s - (a.e - a.s) ||
        Number(b.event.allDay) - Number(a.event.allDay) ||
        a.t - b.t ||
        a.event.title.localeCompare(b.event.title)
    )

  const laneEnds: number[] = []
  const segments: Segment[] = items.map(({ event, s, e }) => {
    const startCol = Math.max(s, first) - first
    const endCol = Math.min(e, last) - first
    let lane = laneEnds.findIndex((end) => end < startCol)
    if (lane === -1) lane = laneEnds.length
    laneEnds[lane] = endCol
    return {
      event,
      startCol,
      endCol,
      lane,
      continuesBefore: s < first,
      continuesAfter: e > last,
      block: event.allDay || s !== e
    }
  })

  return { segments, laneCount: laneEnds.length }
}

export interface Placed<T> {
  item: T
  col: number
  cols: number
}

/**
 * 하루 시간표에서 겹치는 일정을 나란히 배치한다.
 * 서로 겹치는 일정 묶음마다 필요한 만큼 열을 나눈다.
 */
export function layoutColumns<T extends { start: number; end: number }>(items: T[]): Placed<T>[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end)
  const result: Placed<T>[] = []
  let cluster: Placed<T>[] = []
  let colEnds: number[] = []
  let clusterEnd = -Infinity

  const flush = (): void => {
    for (const p of cluster) p.cols = colEnds.length
    result.push(...cluster)
    cluster = []
    colEnds = []
  }

  for (const item of sorted) {
    if (cluster.length && item.start >= clusterEnd) flush()
    let col = colEnds.findIndex((end) => end <= item.start)
    if (col === -1) col = colEnds.length
    colEnds[col] = item.end
    clusterEnd = cluster.length ? Math.max(clusterEnd, item.end) : item.end
    cluster.push({ item, col, cols: 1 })
  }
  flush()
  return result
}
