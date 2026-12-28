import type { CSSProperties, PointerEvent } from 'react'
import type { CalendarEvent } from '../../../shared/types'
import { eventStart, formatTime, textOn } from '../lib/date'
import type { DragMode } from '../lib/eventDrag'
import type { Segment } from '../lib/layout'

interface Props {
  segment: Segment
  color: string
  hour12: boolean
  onEdit(event: CalendarEvent): void
  /** 있으면 끌어서 옮기거나(move) 양 끝을 끌어 길이를 바꿀 수 있다. */
  onDrag?(mode: DragMode, e: PointerEvent): void
  /** 지금 끌고 있는 일정 */
  dragging?: boolean
}

/** 월간 달력과 주간 달력 종일 영역에서 쓰는 한 줄짜리 일정 카드 */
export function EventBar({ segment, color, hour12, onEdit, onDrag, dragging }: Props) {
  const { event, block, continuesBefore, continuesAfter, startCol, endCol, lane } = segment
  const title = event.title || '(제목 없음)'
  const time = event.allDay || continuesBefore ? '' : formatTime(eventStart(event), hour12)

  const style: CSSProperties = {
    gridColumn: `${startCol + 1} / ${endCol + 2}`,
    gridRow: lane + 1,
    ['--c' as string]: color,
    color: block ? textOn(color) : undefined
  }
  const cls = [
    'ev',
    block ? 'ev-block' : 'ev-dot',
    continuesBefore && 'cont-l',
    continuesAfter && 'cont-r',
    event.issue && 'ev-issue',
    event.issue?.done && 'ev-done',
    onDrag && 'movable',
    dragging && 'dragging'
  ]
    .filter(Boolean)
    .join(' ')

  const grip = (mode: DragMode) => (e: PointerEvent): void => {
    e.stopPropagation()
    if (e.button === 0) onDrag?.(mode, e)
  }

  return (
    <button
      type="button"
      className={cls}
      style={style}
      title={[event.issue?.key, time, title].filter(Boolean).join(' ')}
      onPointerDown={onDrag && ((e) => e.button === 0 && onDrag('move', e))}
      onClick={(e) => {
        e.stopPropagation()
        onEdit(event)
      }}
    >
      {onDrag && block && !continuesBefore && <span className="ev-grip ev-grip-l" onPointerDown={grip('start')} />}
      {onDrag && block && !continuesAfter && <span className="ev-grip ev-grip-r" onPointerDown={grip('end')} />}
      {!block && <span className="dot" />}
      {time && <span className="ev-time">{time}</span>}
      {event.issue && <span className="ev-key">{event.issue.key}</span>}
      <span className="ev-title">{title}</span>
    </button>
  )
}
