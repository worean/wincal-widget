import { useEffect, useRef, useState } from 'react'
import type { CalendarEvent, Settings } from '../../../shared/types'
import { addDays, dayIndex, sameDay, startOfWeek, WEEKDAYS } from '../lib/date'
import { layoutWeek } from '../lib/layout'
import { EventBar } from './EventBar'

const HEAD_H = 28 // 날짜 숫자 영역
const LANE_H = 22 // 일정 한 줄 높이(간격 포함)

export interface ViewProps {
  anchor: Date
  now: Date
  events: CalendarEvent[]
  settings: Settings
  colorOf(event: CalendarEvent): string
  onCreate(start: Date, allDay: boolean): void
  onEdit(event: CalendarEvent): void
  onShowDay(day: Date): void
}

export function MonthView({ anchor, now, events, settings, colorOf, onCreate, onEdit, onShowDay }: ViewProps) {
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
          const { segments, laneCount } = layoutWeek(events, weekStart)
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
                    sameDay(day, now) && 'today'
                  ]
                    .filter(Boolean)
                    .join(' ')
                  return (
                    <div key={i} className={cls} onClick={() => onCreate(day, true)}>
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
