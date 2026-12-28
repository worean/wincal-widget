import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { CalendarEvent, Settings } from '../../../shared/types'
import { addDays, dayIndex, sameDay, startOfWeek, WEEKDAYS } from '../lib/date'
import { cellAt, cellRange, trackPointer } from '../lib/dragSelect'
import type { DragMode, EventRange } from '../lib/eventDrag'
import { layoutWeek } from '../lib/layout'
import { useEventDrag } from '../lib/useEventDrag'
import { EventBar } from './EventBar'

const HEAD_H = 28 // 날짜 숫자 영역
const LANE_H = 22 // 일정 한 줄 높이(간격 포함)

export interface ViewProps {
  anchor: Date
  now: Date
  events: CalendarEvent[]
  settings: Settings
  colorOf(event: CalendarEvent): string
  /** end 는 exclusive. 생략하면 종일은 하루, 시간 일정은 1시간. */
  onCreate(start: Date, allDay: boolean, end?: Date): void
  onEdit(event: CalendarEvent): void
  /** 끌어서 옮기거나 길이를 바꿀 수 있는 일정인지 */
  canMove(event: CalendarEvent): boolean
  /** 끌어서 바꾼 기간을 저장한다. */
  onMove(event: CalendarEvent, range: EventRange): void
  onShowDay(day: Date): void
}

export function MonthView({ anchor, now, events, settings, colorOf, onCreate, onEdit, canMove, onMove, onShowDay }: ViewProps) {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  const gridStart = startOfWeek(first, settings.weekStart)
  const daysInMonth = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate()
  const weeks = Math.ceil((dayIndex(first) - dayIndex(gridStart) + daysInMonth) / 7)

  const bodyRef = useRef<HTMLDivElement>(null)
  const [bodyHeight, setBodyHeight] = useState(0)
  useEffect(() => {
    const el = bodyRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setBodyHeight(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // 날짜 칸을 끌어 여러 날을 고른다(칸 번호는 달력 첫 칸부터 센다).
  const [sel, setSel] = useState<{ anchor: number; current: number } | null>(null)
  const cellFromPoint = (x: number, y: number): number => {
    const body = bodyRef.current
    if (!body) return 0
    const rows = [...body.children]
    const found = rows.findIndex((r) => y < r.getBoundingClientRect().bottom)
    const row = found < 0 ? rows.length - 1 : found
    const rect = body.getBoundingClientRect()
    return row * 7 + cellAt((x - rect.left) / rect.width, 7)
  }
  const startSelect = (index: number, e: ReactPointerEvent): void => {
    if (e.button !== 0) return
    let current = index
    setSel({ anchor: index, current })
    trackPointer({
      move: (ev) => {
        current = cellFromPoint(ev.clientX, ev.clientY)
        setSel({ anchor: index, current })
      },
      end: (cancelled) => {
        setSel(null)
        // 한 칸만 눌렀으면 칸의 클릭이 처리한다.
        if (cancelled || current === index) return
        const { from, to } = cellRange(index, current)
        onCreate(addDays(gridStart, from), true, addDays(gridStart, to + 1))
      }
    })
  }
  const selected = sel && cellRange(sel.anchor, sel.current)

  // 일정 카드를 끌어 날짜를 옮기거나 양 끝을 끌어 기간을 바꾼다(날짜 칸 단위).
  const eventDrag = useEventDrag(events, onMove)
  const startEventDrag = (event: CalendarEvent, mode: DragMode, e: ReactPointerEvent): void => {
    const from = cellFromPoint(e.clientX, e.clientY)
    eventDrag.begin(event, mode, (ev) => ({ days: cellFromPoint(ev.clientX, ev.clientY) - from }))
  }

  const maxLanes = Math.max(1, Math.floor((bodyHeight / weeks - HEAD_H) / LANE_H))

  return (
    <div className="month">
      <div className="dow-row">
        {Array.from({ length: 7 }, (_, i) => {
          const dow = (settings.weekStart + i) % 7
          return (
            <div key={dow} className={`dow dow-${dow}`}>
              {WEEKDAYS[dow]}
            </div>
          )
        })}
      </div>
      <div className="month-weeks" ref={bodyRef}>
        {Array.from({ length: weeks }, (_, w) => {
          const weekStart = addDays(gridStart, w * 7)
          const { segments, laneCount } = layoutWeek(eventDrag.shown, weekStart)
          // 다 못 그리면 마지막 줄을 "+N개" 표시용으로 비워 둔다.
          const limit = laneCount > maxLanes ? maxLanes - 1 : maxLanes
          const hidden = Array<number>(7).fill(0)
          for (const s of segments) {
            if (s.lane < limit) continue
            for (let c = s.startCol; c <= s.endCol; c++) hidden[c]++
          }
          return (
            <div className="month-week" key={w}>
              <div className="month-cells">
                {Array.from({ length: 7 }, (_, i) => {
                  const day = addDays(weekStart, i)
                  const cls = [
                    'day-cell',
                    `dow-${day.getDay()}`,
                    day.getMonth() !== anchor.getMonth() && 'other-month',
                    sameDay(day, now) && 'today',
                    selected && w * 7 + i >= selected.from && w * 7 + i <= selected.to && 'selecting',
                    selected?.from === w * 7 + i && 'sel-start',
                    selected?.to === w * 7 + i && 'sel-end'
                  ]
                    .filter(Boolean)
                    .join(' ')
                  return (
                    <div
                      key={i}
                      className={cls}
                      onPointerDown={(e) => startSelect(w * 7 + i, e)}
                      onClick={() => onCreate(day, true)}
                    >
                      <span className="day-num">
                        {day.getDate() === 1 ? `${day.getMonth() + 1}월 1일` : day.getDate()}
                      </span>
                    </div>
                  )
                })}
              </div>
              <div className="lanes month-lanes" style={{ gridAutoRows: `${LANE_H - 2}px` }}>
                {segments
                  .filter((s) => s.lane < limit)
                  .map((s) => (
                    <EventBar
                      key={s.event.id}
                      segment={s}
                      color={colorOf(s.event)}
                      hour12={settings.hour12}
                      onEdit={onEdit}
                      onDrag={canMove(s.event) ? (mode, e) => startEventDrag(s.event, mode, e) : undefined}
                      dragging={eventDrag.draggingId === s.event.id}
                    />
                  ))}
                {hidden.map(
                  (n, col) =>
                    n > 0 && (
                      <button
                        type="button"
                        key={`more-${col}`}
                        className="ev more"
                        style={{ gridColumn: col + 1, gridRow: limit + 1 }}
                        onClick={() => onShowDay(addDays(weekStart, col))}
                      >
                        +{n}개 더보기
                      </button>
                    )
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
