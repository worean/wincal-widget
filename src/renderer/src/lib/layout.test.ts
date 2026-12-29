import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../../../shared/types'
import { formatHour, formatTime, startOfWeek, timeFromParts, timeParts, ymd } from './date'
import { eventDayRange, isAllDayLike, layoutColumns, layoutWeek } from './layout'

const ev = (id: string, start: string, end: string, allDay = !start.includes('T')): CalendarEvent => ({
  id,
  calendarId: 'local',
  title: id,
  allDay,
  start,
  end
})

// 2026-12-27 은 일요일
const SUNDAY = new Date(2026, 11, 27)

describe('date', () => {
  it('주 시작 요일에 맞춰 주의 첫날을 구한다', () => {
    const wed = new Date(2026, 11, 30, 15)
    expect(ymd(startOfWeek(wed, 0))).toBe('2026-12-27')
    expect(ymd(startOfWeek(wed, 1))).toBe('2026-12-28')
    expect(ymd(startOfWeek(SUNDAY, 1))).toBe('2026-12-21')
  })

  it('12시간제/24시간제로 시각을 표시한다', () => {
    expect(formatTime(new Date(2026, 0, 1, 0, 5), true)).toBe('오전 12:05')
    expect(formatTime(new Date(2026, 0, 1, 13, 30), true)).toBe('오후 1:30')
    expect(formatTime(new Date(2026, 0, 1, 13, 30), false)).toBe('13:30')
    expect(formatHour(9, true)).toBe('오전 9시')
    expect(formatHour(20, false)).toBe('20:00')
  })

  it('시간 입력 칸의 값으로 나누고 다시 합친다', () => {
    expect(timeParts('00:05', true)).toEqual({ pm: false, hour: 12, minute: 5 })
    expect(timeParts('12:00', true)).toEqual({ pm: true, hour: 12, minute: 0 })
    expect(timeParts('13:30', true)).toEqual({ pm: true, hour: 1, minute: 30 })
    expect(timeParts('13:30', false)).toEqual({ pm: true, hour: 13, minute: 30 })
    for (const hour12 of [true, false]) {
      for (const t of ['00:00', '00:05', '09:07', '11:59', '12:00', '12:30', '13:30', '23:55']) {
        expect(timeFromParts(timeParts(t, hour12), hour12)).toBe(t)
      }
    }
    // 12시에서 오전/오후만 바꾸면 자정 ↔ 정오
    expect(timeFromParts({ pm: true, hour: 12, minute: 0 }, true)).toBe('12:00')
    expect(timeFromParts({ pm: false, hour: 12, minute: 0 }, true)).toBe('00:00')
  })
})

describe('layoutWeek', () => {
  it('종일 일정의 종료일은 exclusive로 처리한다', () => {
    const [s, e] = eventDayRange(ev('a', '2026-12-28', '2026-12-31'))
    expect(e - s).toBe(2)
  })

  it('자정에 끝나는 시간 일정은 다음 날로 넘어가지 않는다', () => {
    const [s, e] = eventDayRange(ev('a', '2026-12-28T22:00', '2026-12-29T00:00'))
    expect(e).toBe(s)
  })

  it('여러 날 일정은 걸친 날짜만큼 열을 차지하고 겹치면 다른 줄에 놓인다', () => {
    const { segments, laneCount } = layoutWeek(
      [
        ev('long', '2026-12-28', '2026-12-31'), // 월~수
        ev('mid', '2026-12-29', '2026-12-31'), // 화~수
        ev('thu', '2026-12-31T10:00', '2026-12-31T11:00') // 목
      ],
      SUNDAY
    )
    const by = Object.fromEntries(segments.map((s) => [s.event.id, s]))
    expect([by.long.startCol, by.long.endCol, by.long.lane]).toEqual([1, 3, 0])
    expect([by.mid.startCol, by.mid.endCol, by.mid.lane]).toEqual([2, 3, 1])
    expect([by.thu.startCol, by.thu.endCol, by.thu.lane]).toEqual([4, 4, 0])
    expect(by.thu.block).toBe(false)
    expect(laneCount).toBe(2)
  })

  it('주 경계를 넘는 일정은 잘라서 이어짐 표시를 한다', () => {
    const { segments } = layoutWeek([ev('x', '2026-12-25', '2027-01-05')], SUNDAY)
    expect(segments[0]).toMatchObject({ startCol: 0, endCol: 6, continuesBefore: true, continuesAfter: true })
  })

  it('해당 주와 겹치지 않는 일정은 제외한다', () => {
    expect(layoutWeek([ev('x', '2026-12-20', '2026-12-27')], SUNDAY).segments).toHaveLength(0)
  })

  it('24시간 이상인 시간 일정은 종일 영역으로 분류한다', () => {
    expect(isAllDayLike(ev('a', '2026-12-28T10:00', '2026-12-29T10:00'))).toBe(true)
    expect(isAllDayLike(ev('b', '2026-12-28T23:00', '2026-12-29T01:00'))).toBe(false)
  })
})

describe('layoutColumns', () => {
  it('겹치는 일정은 열을 나누고, 겹치지 않으면 전체 폭을 쓴다', () => {
    const placed = layoutColumns([
      { id: 'a', start: 0, end: 60 },
      { id: 'b', start: 30, end: 90 },
      { id: 'c', start: 60, end: 120 },
      { id: 'd', start: 200, end: 260 }
    ])
    const by = Object.fromEntries(placed.map((p) => [p.item.id, p]))
    expect([by.a.col, by.a.cols]).toEqual([0, 2])
    expect([by.b.col, by.b.cols]).toEqual([1, 2])
    expect([by.c.col, by.c.cols]).toEqual([0, 2])
    expect([by.d.col, by.d.cols]).toEqual([0, 1])
  })
})
