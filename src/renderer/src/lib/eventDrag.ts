// 기존 일정을 끌어 옮기거나 가장자리를 끌어 길이를 바꿀 때의 새 기간 계산과 공통 처리.
import type { CalendarEvent } from '../../../shared/types'
import { localInput, parseLocal, ymd } from './date'

/** 끄는 방식: 통째로 옮기기, 시작 쪽 가장자리, 종료 쪽 가장자리 */
export type DragMode = 'move' | 'start' | 'end'

export interface EventRange {
  start: string
  end: string
}

/** 시간 일정의 최소 길이(분)이자 시간표에서 끌 때의 단위 */
export const DRAG_STEP_MIN = 15

/** 로컬 달력 기준으로 날짜·분을 더한다(시계가 바뀌는 날에도 시각이 유지된다). */
function shift(value: string, allDay: boolean, days: number, minutes: number): string {
  const d = parseLocal(value)
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, d.getHours(), d.getMinutes() + (allDay ? 0 : minutes))
  return allDay ? ymd(next) : localInput(next)
}

/**
 * 일정을 끈 만큼 바꾼 새 기간을 돌려준다(종료는 exclusive 그대로).
 * move 는 길이를 유지한 채 옮기고, start/end 는 그 쪽 끝만 바꾼다.
 * 끝을 반대쪽 끝 너머로 끌면 최소 길이(종일 1일, 시간 일정 15분)에서 멈춘다.
 */
export function dragEvent(event: CalendarEvent, mode: DragMode, days: number, minutes = 0): EventRange {
  const { allDay } = event
  if (mode === 'move') {
    return { start: shift(event.start, allDay, days, minutes), end: shift(event.end, allDay, days, minutes) }
  }
  const min: [number, number] = allDay ? [1, 0] : [0, DRAG_STEP_MIN]
  if (mode === 'start') {
    const latest = shift(event.end, allDay, -min[0], -min[1])
    const start = shift(event.start, allDay, days, minutes)
    return { start: start < latest ? start : latest, end: event.end }
  }
  const earliest = shift(event.start, allDay, min[0], min[1])
  const end = shift(event.end, allDay, days, minutes)
  return { start: event.start, end: end > earliest ? end : earliest }
}

/** 끌기를 끝낸 직후에 따라오는 클릭 한 번을 삼킨다(일정 편집 창이 열리지 않게). */
export function swallowNextClick(): void {
  const stop = (e: MouseEvent): void => {
    e.stopPropagation()
    e.preventDefault()
  }
  window.addEventListener('click', stop, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0)
}
