import { useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import type { CalendarEvent } from '../../../shared/types'
import { addDays, eventEnd, eventStart, formatHour, formatTime, sameDay, startOfWeek, textOn, WEEKDAYS } from '../lib/date'
import { cellAt, cellRange, minuteRange, trackPointer } from '../lib/dragSelect'
import { DRAG_STEP_MIN, type DragMode } from '../lib/eventDrag'
import { useEventDrag } from '../lib/useEventDrag'
import { isAllDayLike, layoutColumns, layoutWeek } from '../lib/layout'
import { EventBar } from './EventBar'
import type { ViewProps } from './MonthView'

const MIN_EVENT_MS = 30 * 60_000

export function WeekView({ anchor, now, events: allEvents, settings, colorOf, onCreate, onEdit, canMove, onMove }: ViewProps) {
  const eventDrag = useEventDrag(allEvents, onMove)
  const events = eventDrag.shown
  const weekStart = startOfWeek(anchor, settings.weekStart)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  const limited = settings.limitWeekHours && settings.weekEndHour > settings.weekStartHour
  const h0 = limited ? settings.weekStartHour : 0
  const h1 = limited ? settings.weekEndHour : 24
  const hours = h1 - h0

  const allDay = layoutWeek(events.filter(isAllDayLike), weekStart)
  const timed = events.filter((e) => !isAllDayLike(e))

  const at = (day: Date, minutes: number): Date => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes)

  // 종일 칸을 끌어 여러 날을 고른다.
  const alldayRef = useRef<HTMLDivElement>(null)
  const [daySel, setDaySel] = useState<{ anchor: number; current: number } | null>(null)
  const startDaySelect = (index: number, e: ReactPointerEvent): void => {
    if (e.button !== 0) return
    let current = index
    setDaySel({ anchor: index, current })
    trackPointer({
      move: (ev) => {
        const rect = alldayRef.current?.getBoundingClientRect()
        if (!rect) return
        current = cellAt((ev.clientX - rect.left) / rect.width, 7)
        setDaySel({ anchor: index, current })
      },
      end: (cancelled) => {
        setDaySel(null)
        if (cancelled || current === index) return
        const { from, to } = cellRange(index, current)
        onCreate(days[from], true, addDays(days[to], 1))
      }
    })
  }
  const daySelected = daySel && cellRange(daySel.anchor, daySel.current)

  // 시간표를 위아래로 끌어 시간 구간을 고른다(한 날짜 안에서만).
  const [timeSel, setTimeSel] = useState<{ day: number; start: number; end: number } | null>(null)
  /** 끌어서 일정을 만든 직후의 클릭(같은 칸에서 떼면 발생)을 무시한다. */
  const skipClick = useRef(false)
  const startTimeSelect = (index: number, e: ReactPointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0 || (e.target as Element).closest('.tev')) return
    const rect = e.currentTarget.getBoundingClientRect()
    const minuteAt = (y: number): number => h0 * 60 + ((y - rect.top) / rect.height) * hours * 60
    const anchor = minuteAt(e.clientY)
    const range = (y: number): { start: number; end: number } => minuteRange(anchor, minuteAt(y), h0 * 60, h1 * 60)
    let current = range(e.clientY)
    let moved = false
    trackPointer({
      move: (ev) => {
        const next = range(ev.clientY)
        // 다른 칸으로 넘어가야 끌기로 본다(제자리 클릭은 1시간 일정).
        if (!moved && next.end - next.start === current.end - current.start && next.start === current.start) return
        moved = true
        current = next
        setTimeSel({ day: index, ...current })
      },
      end: (cancelled) => {
        setTimeSel(null)
        if (!moved) return
        skipClick.current = true
        setTimeout(() => (skipClick.current = false), 0)
        if (!cancelled) onCreate(at(days[index], current.start), false, at(days[index], current.end))
      }
    })
  }

  // 종일 영역의 일정 카드: 가로로 끌어 날짜를 옮기거나 기간을 바꾼다.
  const startBarDrag = (event: CalendarEvent, mode: DragMode, e: ReactPointerEvent): void => {
    const col = (x: number): number => {
      const rect = alldayRef.current?.getBoundingClientRect()
      return rect ? cellAt((x - rect.left) / rect.width, 7) : 0
    }
    const from = col(e.clientX)
    eventDrag.begin(event, mode, (ev) => ({ days: col(ev.clientX) - from }))
  }

  // 시간표의 일정: 끌어서 시각·요일을 옮기고, 위아래 가장자리를 끌어 길이를 바꾼다(15분 단위).
  const bodyRef = useRef<HTMLDivElement>(null)
  const startBlockDrag = (event: CalendarEvent, mode: DragMode, e: ReactPointerEvent): void => {
    if (e.button !== 0) return
    const point = (x: number, y: number): { day: number; minute: number } => {
      const rects = [...(bodyRef.current?.querySelectorAll('.day-col') ?? [])].map((c) => c.getBoundingClientRect())
      if (!rects.length) return { day: 0, minute: 0 }
      const found = rects.findIndex((r) => x < r.right)
      return { day: found < 0 ? rects.length - 1 : found, minute: ((y - rects[0].top) / rects[0].height) * hours * 60 }
    }
    const from = point(e.clientX, e.clientY)
    eventDrag.begin(event, mode, (ev) => {
      const to = point(ev.clientX, ev.clientY)
      return {
        days: mode === 'move' ? to.day - from.day : 0,
        minutes: Math.round((to.minute - from.minute) / DRAG_STEP_MIN) * DRAG_STEP_MIN
      }
    })
  }

  const createAt = (day: Date, e: MouseEvent<HTMLDivElement>): void => {
    if (skipClick.current) return
    const rect = e.currentTarget.getBoundingClientRect()
    const frac = Math.min(0.999, Math.max(0, (e.clientY - rect.top) / rect.height))
    const minutes = Math.floor((h0 * 60 + frac * hours * 60) / 30) * 30
    onCreate(at(day, minutes), false)
  }

  return (
    <div className="week">
      <div className="week-row week-head">
        <div className="gutter" />
        {days.map((day) => (
          <div key={day.getTime()} className={`week-day dow-${day.getDay()} ${sameDay(day, now) ? 'today' : ''}`}>
            <span className="week-dow">{WEEKDAYS[day.getDay()]}</span>
            <span className="day-num">{day.getDate()}</span>
          </div>
        ))}
      </div>

      <div className="week-row week-allday">
        <div className="gutter gutter-label">종일</div>
        <div className="allday-area">
          <div className="allday-cells" ref={alldayRef}>
            {days.map((day, i) => (
              <div
                key={day.getTime()}
                className={`allday-cell ${daySelected && i >= daySelected.from && i <= daySelected.to ? 'selecting' : ''} ${daySelected?.from === i ? 'sel-start' : ''} ${daySelected?.to === i ? 'sel-end' : ''}`}
                onPointerDown={(e) => startDaySelect(i, e)}
                onClick={() => onCreate(day, true)}
              />
            ))}
          </div>
          <div className="lanes" style={{ gridAutoRows: '20px' }}>
            {allDay.segments.map((s) => (
              <EventBar
                key={s.event.id}
                segment={{ ...s, block: true }}
                color={colorOf(s.event)}
                hour12={settings.hour12}
                onEdit={onEdit}
                onDrag={canMove(s.event) ? (mode, e) => startBarDrag(s.event, mode, e) : undefined}
                dragging={eventDrag.draggingId === s.event.id}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="week-row week-body" ref={bodyRef}>
        <div className="gutter hours">
          {Array.from({ length: hours }, (_, i) => (
            <div key={i} className="hour-label">
              {i > 0 && <span>{formatHour(h0 + i, settings.hour12)}</span>}
            </div>
          ))}
        </div>
        {days.map((day, dayIdx) => {
          const rangeStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h0).getTime()
          const rangeEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h1).getTime()
          const span = rangeEnd - rangeStart
          const items = timed.flatMap((event) => {
            const s = eventStart(event).getTime()
            const e = Math.max(eventEnd(event).getTime(), s + MIN_EVENT_MS)
            const start = Math.max(s, rangeStart)
            const end = Math.min(e, rangeEnd)
            return end > start ? [{ event, start, end }] : []
          })
          const nowMs = now.getTime()
          return (
            <div
              key={day.getTime()}
              className="day-col"
              onPointerDown={(e) => startTimeSelect(dayIdx, e)}
              onClick={(e) => createAt(day, e)}
            >
              {Array.from({ length: hours }, (_, i) => (
                <div key={i} className="hour-line" />
              ))}
              {layoutColumns(items).map(({ item, col, cols }) => {
                const color = colorOf(item.event)
                const movable = canMove(item.event)
                const grip = (mode: DragMode) => (e: ReactPointerEvent): void => {
                  e.stopPropagation()
                  startBlockDrag(item.event, mode, e)
                }
                return (
                  <button
                    type="button"
                    key={item.event.id}
                    className={`tev ${movable ? 'movable' : ''} ${eventDrag.draggingId === item.event.id ? 'dragging' : ''}`}
                    onPointerDown={movable ? (e) => startBlockDrag(item.event, 'move', e) : undefined}
                    style={{
                      top: `${((item.start - rangeStart) / span) * 100}%`,
                      height: `${((item.end - item.start) / span) * 100}%`,
                      left: `${(col / cols) * 100}%`,
                      width: `${100 / cols}%`,
                      background: color,
                      color: textOn(color)
                    }}
                    title={`${formatTime(eventStart(item.event), settings.hour12)} – ${formatTime(eventEnd(item.event), settings.hour12)} ${item.event.title}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      onEdit(item.event)
                    }}
                  >
                    {movable && eventStart(item.event).getTime() >= rangeStart && (
                      <span className="tev-grip tev-grip-t" onPointerDown={grip('start')} />
                    )}
                    {movable && eventEnd(item.event).getTime() <= rangeEnd && (
                      <span className="tev-grip tev-grip-b" onPointerDown={grip('end')} />
                    )}
                    <span className="tev-inner">
                      <span className="tev-title">{item.event.title || '(제목 없음)'}</span>
                    <span className="tev-time">
                      {formatTime(eventStart(item.event), settings.hour12)} –{' '}
                      {formatTime(eventEnd(item.event), settings.hour12)}
                    </span>
                    </span>
                  </button>
                )
              })}
              {timeSel?.day === dayIdx && (
                <div
                  className="drag-select"
                  style={{
                    top: `${((timeSel.start - h0 * 60) / (hours * 60)) * 100}%`,
                    height: `${((timeSel.end - timeSel.start) / (hours * 60)) * 100}%`
                  }}
                >
                  {formatTime(at(day, timeSel.start), settings.hour12)} – {formatTime(at(day, timeSel.end), settings.hour12)}
                </div>
              )}
              {sameDay(day, now) && nowMs >= rangeStart && nowMs < rangeEnd && (
                <div className="now-line" style={{ top: `${((nowMs - rangeStart) / span) * 100}%` }} />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
