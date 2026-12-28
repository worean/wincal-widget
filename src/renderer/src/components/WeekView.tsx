import type { MouseEvent } from 'react'
import type { CalendarEvent } from '../../../shared/types'
import { addDays, eventEnd, eventStart, formatHour, formatTime, sameDay, startOfWeek, textOn, WEEKDAYS } from '../lib/date'
import { isAllDayLike, layoutColumns, layoutWeek } from '../lib/layout'
import { EventBar } from './EventBar'
import type { ViewProps } from './MonthView'

const MIN_EVENT_MS = 30 * 60_000

export function WeekView({ anchor, now, events, settings, colorOf, onCreate, onEdit }: ViewProps) {
  const weekStart = startOfWeek(anchor, settings.weekStart)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  const limited = settings.limitWeekHours && settings.weekEndHour > settings.weekStartHour
  const h0 = limited ? settings.weekStartHour : 0
  const h1 = limited ? settings.weekEndHour : 24
  const hours = h1 - h0

  const allDay = layoutWeek(events.filter(isAllDayLike), weekStart)
  const timed = events.filter((e) => !isAllDayLike(e))

  const createAt = (day: Date, e: MouseEvent<HTMLDivElement>): void => {
    const rect = e.currentTarget.getBoundingClientRect()
    const frac = Math.min(0.999, Math.max(0, (e.clientY - rect.top) / rect.height))
    const minutes = Math.floor((h0 * 60 + frac * hours * 60) / 30) * 30
    onCreate(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes), false)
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
          <div className="allday-cells">
            {days.map((day) => (
              <div key={day.getTime()} className="allday-cell" onClick={() => onCreate(day, true)} />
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
              />
            ))}
          </div>
        </div>
      </div>

      <div className="week-row week-body">
        <div className="gutter hours">
          {Array.from({ length: hours }, (_, i) => (
            <div key={i} className="hour-label">
              {i > 0 && <span>{formatHour(h0 + i, settings.hour12)}</span>}
            </div>
          ))}
        </div>
        {days.map((day) => {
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
            <div key={day.getTime()} className="day-col" onClick={(e) => createAt(day, e)}>
              {Array.from({ length: hours }, (_, i) => (
                <div key={i} className="hour-line" />
              ))}
              {layoutColumns(items).map(({ item, col, cols }) => {
                const color = colorOf(item.event)
                return (
                  <button
                    type="button"
                    key={item.event.id}
                    className="tev"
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
