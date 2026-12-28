import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../../../shared/types'
import { dragEvent } from './eventDrag'

const ev = (start: string, end: string, allDay: boolean): CalendarEvent => ({
  id: 'e',
  calendarId: 'local',
  title: '',
  allDay,
  start,
  end
})
const allDay = ev('2026-12-29', '2026-12-31', true) // 29~30일(2일)
const timed = ev('2026-12-29T14:00', '2026-12-29T15:00', false)

describe('dragEvent: 옮기기', () => {
  it('종일 일정은 길이를 유지한 채 날짜만 옮긴다', () => {
    expect(dragEvent(allDay, 'move', 3)).toEqual({ start: '2027-01-01', end: '2027-01-03' })
    expect(dragEvent(allDay, 'move', -29)).toEqual({ start: '2026-11-30', end: '2026-12-02' })
  })
  it('종일 일정은 분 이동을 무시한다', () => {
    expect(dragEvent(allDay, 'move', 0, 90)).toEqual({ start: '2026-12-29', end: '2026-12-31' })
  })
  it('시간 일정은 날짜와 시각을 함께 옮긴다', () => {
    expect(dragEvent(timed, 'move', 1, 90)).toEqual({ start: '2026-12-30T15:30', end: '2026-12-30T16:30' })
    expect(dragEvent(timed, 'move', 0, -45)).toEqual({ start: '2026-12-29T13:15', end: '2026-12-29T14:15' })
  })
  it('월간에서 날짜만 옮기면 시각은 그대로다', () => {
    expect(dragEvent(timed, 'move', -2)).toEqual({ start: '2026-12-27T14:00', end: '2026-12-27T15:00' })
  })
  it('자정을 넘겨 옮기면 날짜가 바뀐다', () => {
    expect(dragEvent(ev('2026-12-31T23:00', '2026-12-31T23:30', false), 'move', 0, 60)).toEqual({
      start: '2027-01-01T00:00',
      end: '2027-01-01T00:30'
    })
  })
})

describe('dragEvent: 길이 바꾸기', () => {
  it('종료 쪽을 끌면 종료만 바뀐다', () => {
    expect(dragEvent(allDay, 'end', 2)).toEqual({ start: '2026-12-29', end: '2027-01-02' })
    expect(dragEvent(timed, 'end', 0, 90)).toEqual({ start: '2026-12-29T14:00', end: '2026-12-29T16:30' })
  })
  it('시작 쪽을 끌면 시작만 바뀐다', () => {
    expect(dragEvent(allDay, 'start', -1)).toEqual({ start: '2026-12-28', end: '2026-12-31' })
    expect(dragEvent(timed, 'start', 0, 30)).toEqual({ start: '2026-12-29T14:30', end: '2026-12-29T15:00' })
  })
  it('종일 일정은 하루보다 짧아지지 않는다', () => {
    expect(dragEvent(allDay, 'end', -5)).toEqual({ start: '2026-12-29', end: '2026-12-30' })
    expect(dragEvent(allDay, 'start', 5)).toEqual({ start: '2026-12-30', end: '2026-12-31' })
  })
  it('시간 일정은 15분보다 짧아지지 않는다', () => {
    expect(dragEvent(timed, 'end', 0, -120)).toEqual({ start: '2026-12-29T14:00', end: '2026-12-29T14:15' })
    expect(dragEvent(timed, 'start', 0, 120)).toEqual({ start: '2026-12-29T14:45', end: '2026-12-29T15:00' })
  })
  it('여러 날에 걸친 시간 일정은 날짜 단위로 늘릴 수 있다', () => {
    const long = ev('2026-12-29T10:00', '2026-12-31T10:00', false)
    expect(dragEvent(long, 'end', 1)).toEqual({ start: '2026-12-29T10:00', end: '2027-01-01T10:00' })
  })
})
