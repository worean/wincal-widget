import { useMemo, useState } from 'react'
import type { CalendarEvent } from '../../../shared/types'
import { trackPointer } from './dragSelect'
import { dragEvent, swallowNextClick, type DragMode, type EventRange } from './eventDrag'

/**
 * 일정 카드를 끌어 옮기거나 길이를 바꾸는 동작의 공통 부분.
 * 끄는 동안에는 바뀐 기간을 적용한 일정 목록(shown)을 돌려줘 달력이 그 자리에 미리 그린다.
 * 놓으면 기간이 실제로 바뀐 경우에만 onMove 를 부른다. Esc 는 취소.
 */
export function useEventDrag(
  events: CalendarEvent[],
  onMove: (event: CalendarEvent, range: EventRange) => void
): {
  shown: CalendarEvent[]
  draggingId: string | undefined
  /** delta 는 누른 지점에서 지금 포인터까지의 이동량(날짜 칸 수, 분)을 돌려준다. */
  begin(event: CalendarEvent, mode: DragMode, delta: (e: PointerEvent) => { days: number; minutes?: number }): void
} {
  const [drag, setDrag] = useState<({ id: string } & EventRange) | null>(null)
  const shown = useMemo(
    () => (drag ? events.map((e) => (e.id === drag.id ? { ...e, start: drag.start, end: drag.end } : e)) : events),
    [events, drag]
  )

  return {
    shown,
    draggingId: drag?.id,
    begin(event, mode, delta) {
      let range: EventRange | null = null
      trackPointer({
        move: (e) => {
          const { days, minutes = 0 } = delta(e)
          // 칸을 벗어나기 전까지는 클릭으로 본다.
          if (!range && days === 0 && minutes === 0) return
          range = dragEvent(event, mode, days, minutes)
          setDrag({ id: event.id, ...range })
        },
        end: (cancelled) => {
          setDrag(null)
          if (!range) return
          swallowNextClick()
          if (!cancelled && (range.start !== event.start || range.end !== event.end)) onMove(event, range)
        }
      })
    }
  }
}
