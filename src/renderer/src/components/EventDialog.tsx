import { useEffect, useState, type FormEvent } from 'react'
import type { CalendarEvent } from '../../../shared/types'
import { addDays, localInput, parseLocal, ymd } from '../lib/date'

export const EVENT_COLORS = [
  '#4285f4',
  '#039be5',
  '#0b8043',
  '#f6bf26',
  '#f4511e',
  '#d50000',
  '#e67c73',
  '#8e24aa',
  '#616161'
]

interface Props {
  event: CalendarEvent
  isNew: boolean
  /** 외부 캘린더 이름. 있으면 읽기 전용으로 보여 준다. */
  readOnlyFrom?: string
  defaultColor: string
  onSave(event: CalendarEvent): void
  onDelete(id: string): void
  onClose(): void
}

export function EventDialog({ event, isNew, readOnlyFrom, defaultColor, onSave, onDelete, onClose }: Props) {
  const start = parseLocal(event.start)
  // 화면에서는 종일 일정의 종료일을 "마지막 날"(포함)로 보여 준다.
  const end = event.allDay ? addDays(parseLocal(event.end), -1) : parseLocal(event.end)

  const [title, setTitle] = useState(event.title)
  const [allDay, setAllDay] = useState(event.allDay)
  const [startDate, setStartDate] = useState(ymd(start))
  const [endDate, setEndDate] = useState(ymd(end))
  const [startTime, setStartTime] = useState(event.allDay ? '09:00' : localInput(start).slice(11))
  const [endTime, setEndTime] = useState(event.allDay ? '10:00' : localInput(end).slice(11))
  const [color, setColor] = useState(event.color)
  const [description, setDescription] = useState(event.description ?? '')

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const readOnly = readOnlyFrom !== undefined

  const submit = (e: FormEvent): void => {
    e.preventDefault()
    if (!startDate || readOnly) return
    const lastDate = endDate && endDate >= startDate ? endDate : startDate
    let range: { start: string; end: string }
    if (allDay) {
      range = { start: startDate, end: ymd(addDays(parseLocal(lastDate), 1)) }
    } else {
      const s = `${startDate}T${startTime || '09:00'}`
      let en = `${lastDate}T${endTime || '10:00'}`
      if (en <= s) en = localInput(new Date(parseLocal(s).getTime() + 3_600_000))
      range = { start: s, end: en }
    }
    onSave({
      ...event,
      ...range,
      title: title.trim(),
      allDay,
      color,
      description: description.trim() || undefined
    })
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className={`dialog event-dialog ${readOnly ? 'read-only' : ''}`} onSubmit={submit}>
        {readOnly && <p className="hint read-only-note">{readOnlyFrom} · 외부 캘린더 일정은 읽기 전용입니다.</p>}
        <fieldset className="plain-fieldset" disabled={readOnly}>
        <input
          className="title-input"
          autoFocus
          placeholder="제목 추가"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <label className="check">
          <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
          종일
        </label>
        <div className="field-row">
          <span className="field-label">시작</span>
          <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          {!allDay && <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />}
        </div>
        <div className="field-row">
          <span className="field-label">종료</span>
          <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} />
          {!allDay && <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />}
        </div>
        <div className="field-row">
          <span className="field-label">색상</span>
          <div className="swatches">
            <button
              type="button"
              className={`swatch ${color === undefined ? 'on' : ''}`}
              style={{ background: defaultColor }}
              title="캘린더 기본색"
              onClick={() => setColor(undefined)}
            >
              A
            </button>
            {EVENT_COLORS.map((c) => (
              <button
                type="button"
                key={c}
                className={`swatch ${color === c ? 'on' : ''}`}
                style={{ background: c }}
                aria-label={c}
                onClick={() => setColor(c)}
              />
            ))}
          </div>
        </div>
        <textarea
          placeholder="메모"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        </fieldset>
        <div className="dialog-actions">
          {!isNew && !readOnly && (
            <button type="button" className="btn danger" onClick={() => onDelete(event.id)}>
              삭제
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            {readOnly ? '닫기' : '취소'}
          </button>
          {!readOnly && (
            <button type="submit" className="btn primary">
              저장
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
