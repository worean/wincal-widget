import type { CSSProperties } from 'react'
import type { CalendarEvent } from '../../../shared/types'
import { eventStart, formatTime, textOn } from '../lib/date'
import type { Segment } from '../lib/layout'

interface Props {
  segment: Segment
  color: string
  hour12: boolean
  onEdit(event: CalendarEvent): void
}

/** 월간 달력과 주간 달력 종일 영역에서 쓰는 한 줄짜리 일정 카드 */
export function EventBar({ segment, color, hour12, onEdit }: Props) {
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
    event.issue?.done && 'ev-done'
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      type="button"
      className={cls}
      style={style}
      title={[event.issue?.key, time, title].filter(Boolean).join(' ')}
      onClick={(e) => {
        e.stopPropagation()
        onEdit(event)
      }}
    >
      {!block && <span className="dot" />}
      {time && <span className="ev-time">{time}</span>}
      {event.issue && <span className="ev-key">{event.issue.key}</span>}
      <span className="ev-title">{title}</span>
    </button>
  )
}
