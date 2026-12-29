import { useEffect, useState, type FormEvent } from 'react'
import {
  GOOGLE_EVENT_COLORS,
  LOCAL_CALENDAR_ID,
  type CalendarEvent,
  type CalendarSource,
  type EventReminder,
  type EventTransparency,
  type EventVisibility,
  type GoogleEventDraft,
  type RecurringScope,
  type RepeatPreset
} from '../../../shared/types'
import { addDays, localInput, parseLocal, ymd } from '../lib/date'
import { TimeField } from './TimeField'

/** 로컬 캘린더·iCal 캘린더에서 고르는 색 */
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

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

const REMINDERS: { value: EventReminder; label: string }[] = [
  { value: 'default', label: '캘린더 기본 알림' },
  { value: 'none', label: '알림 없음' },
  { value: 0, label: '정시' },
  { value: 5, label: '5분 전' },
  { value: 10, label: '10분 전' },
  { value: 30, label: '30분 전' },
  { value: 60, label: '1시간 전' },
  { value: 1440, label: '1일 전' }
]

function reminderLabel(minutes: number): string {
  if (minutes % 1440 === 0) return `${minutes / 1440}일 전`
  if (minutes % 60 === 0) return `${minutes / 60}시간 전`
  return `${minutes}분 전`
}

interface Props {
  event: CalendarEvent
  isNew: boolean
  /** 외부 캘린더 이름. 있으면 읽기 전용으로 보여 준다. */
  readOnlyFrom?: string
  /** 일정을 만들 수 있는 캘린더(로컬과, 쓸 수 있는 Google 캘린더) */
  calendars: CalendarSource[]
  /** 설정의 시간 표기 */
  hour12: boolean
  /** 설정의 기본 캘린더. 비어 있거나 고를 수 없는 캘린더면 자동으로 고른다. */
  defaultCalendarId: string
  onSave(event: CalendarEvent): void
  onDelete(id: string): void
  /** 실패하면 사유를 돌려준다. */
  onSaveGoogle(draft: GoogleEventDraft): Promise<string | undefined>
  onDeleteGoogle(target: Pick<GoogleEventDraft, 'calendarId' | 'eventId' | 'recurringEventId' | 'scope'>): Promise<string | undefined>
  onClose(): void
}

/**
 * 일정 추가·편집. 항목은 Google 캘린더의 일정 편집 화면을 따른다:
 * 제목, 날짜·시간, 종일, 반복, 위치, 알림, 캘린더, 색상, 바쁨/한가함, 공개 설정, 설명.
 * 로컬 캘린더에는 Google 전용 항목(반복·알림·바쁨·공개 설정)이 없다.
 */
export function EventDialog({
  event,
  isNew,
  readOnlyFrom,
  calendars,
  hour12,
  defaultCalendarId,
  onSave,
  onDelete,
  onSaveGoogle,
  onDeleteGoogle,
  onClose
}: Props) {
  const start = parseLocal(event.start)
  // 화면에서는 종일 일정의 종료일을 "마지막 날"(포함)로 보여 준다.
  const end = event.allDay ? addDays(parseLocal(event.end), -1) : parseLocal(event.end)
  const info = event.google

  // 새 일정은 설정한 기본 캘린더에, 정하지 않았으면 Google 기본 캘린더(없으면 로컬 캘린더)에 만든다.
  const [calendarId, setCalendarId] = useState(() =>
    isNew
      ? (
          calendars.find((c) => c.id === defaultCalendarId) ??
          calendars.find((c) => c.primary) ??
          calendars.find((c) => c.kind === 'google') ??
          calendars[0]
        )?.id ?? event.calendarId
      : event.calendarId
  )
  const [title, setTitle] = useState(event.title)
  const [allDay, setAllDay] = useState(event.allDay)
  const [startDate, setStartDate] = useState(ymd(start))
  const [endDate, setEndDate] = useState(ymd(end))
  const [startTime, setStartTime] = useState(event.allDay ? '09:00' : localInput(start).slice(11))
  const [endTime, setEndTime] = useState(event.allDay ? '10:00' : localInput(end).slice(11))
  const [repeat, setRepeat] = useState<RepeatPreset>('none')
  const [location, setLocation] = useState(event.location ?? '')
  const [reminders, setReminders] = useState<EventReminder>(info?.reminders ?? 'default')
  const [colorId, setColorId] = useState(info?.colorId)
  const [color, setColor] = useState(event.color)
  const [transparency, setTransparency] = useState<EventTransparency>(info?.transparency ?? 'opaque')
  const [visibility, setVisibility] = useState<EventVisibility>(info?.visibility ?? 'default')
  const [description, setDescription] = useState(event.description ?? '')
  const [scope, setScope] = useState<RecurringScope>('this')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const readOnly = readOnlyFrom !== undefined
  const calendar = calendars.find((c) => c.id === calendarId)
  const isGoogle = calendar ? calendar.kind === 'google' : Boolean(info)
  const recurring = Boolean(info?.recurringEventId)
  const calendarColor = calendar?.color ?? '#4285f4'
  const startDay = parseLocal(startDate || ymd(start))

  const range = (): { start: string; end: string } => {
    const lastDate = endDate && endDate >= startDate ? endDate : startDate
    if (allDay) return { start: startDate, end: ymd(addDays(parseLocal(lastDate), 1)) }
    const s = `${startDate}T${startTime || '09:00'}`
    let en = `${lastDate}T${endTime || '10:00'}`
    if (en <= s) en = localInput(new Date(parseLocal(s).getTime() + 3_600_000))
    return { start: s, end: en }
  }

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!startDate || readOnly || busy) return
    if (!isGoogle) {
      onSave({
        ...event,
        ...range(),
        calendarId: LOCAL_CALENDAR_ID,
        title: title.trim(),
        allDay,
        color,
        location: location.trim() || undefined,
        description: description.trim() || undefined
      })
      return
    }
    setBusy(true)
    setError('')
    const failure = await onSaveGoogle({
      calendarId,
      eventId: info?.eventId,
      recurringEventId: info?.recurringEventId,
      scope: recurring ? scope : undefined,
      ...range(),
      title: title.trim(),
      allDay,
      location: location.trim(),
      description: description.trim(),
      colorId,
      // 이미 반복 중인 일정의 규칙은 바꾸지 않는다.
      repeat: recurring ? undefined : isNew || repeat !== 'none' ? repeat : undefined,
      reminders,
      transparency,
      visibility
    })
    setBusy(false)
    if (failure) setError(failure)
  }

  const remove = async (): Promise<void> => {
    if (!isGoogle) return onDelete(event.id)
    setBusy(true)
    setError('')
    const failure = await onDeleteGoogle({
      calendarId,
      eventId: info?.eventId,
      recurringEventId: info?.recurringEventId,
      scope: recurring ? scope : undefined
    })
    setBusy(false)
    if (failure) setError(failure)
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className={`dialog event-dialog ${readOnly ? 'read-only' : ''}`} onSubmit={(e) => void submit(e)}>
        {readOnly && <p className="hint read-only-note">{readOnlyFrom} · 이 캘린더의 일정은 읽기 전용입니다.</p>}
        <fieldset className="plain-fieldset" disabled={readOnly || busy}>
          <input
            className="title-input"
            autoFocus
            placeholder="제목 추가"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <div className="field-row">
            <span className="field-label">시작</span>
            <input type="date" name="startDate" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            {!allDay && <TimeField name="startTime" label="시작" value={startTime} hour12={hour12} onChange={setStartTime} />}
            <label className="check">
              <input type="checkbox" name="allDay" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
              종일
            </label>
          </div>
          <div className="field-row">
            <span className="field-label">종료</span>
            <input type="date" name="endDate" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} />
            {!allDay && <TimeField name="endTime" label="종료" value={endTime} hour12={hour12} onChange={setEndTime} />}
          </div>
          {isGoogle && (
            <div className="field-row">
              <span className="field-label">반복</span>
              {recurring ? (
                <span className="dim">반복 일정 (반복 규칙은 Google 캘린더에서 바꿉니다)</span>
              ) : (
                <select name="repeat" className="grow" value={repeat} onChange={(e) => setRepeat(e.target.value as RepeatPreset)}>
                  <option value="none">반복 안함</option>
                  <option value="daily">매일</option>
                  <option value="weekly">매주 {WEEKDAYS[startDay.getDay()]}요일</option>
                  <option value="monthly">매월 {startDay.getDate()}일</option>
                  <option value="yearly">
                    매년 {startDay.getMonth() + 1}월 {startDay.getDate()}일
                  </option>
                  <option value="weekdays">주중 매일(월~금)</option>
                </select>
              )}
            </div>
          )}
          <div className="field-row">
            <span className="field-label">위치</span>
            <input
              name="location"
              className="grow text-field"
              placeholder="위치 추가"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>
          {isGoogle && (
            <div className="field-row">
              <span className="field-label">알림</span>
              <select
                name="reminders"
                className="grow"
                value={String(reminders)}
                onChange={(e) => setReminders(/^\d+$/.test(e.target.value) ? Number(e.target.value) : (e.target.value as 'default' | 'none'))}
              >
                {REMINDERS.map((r) => (
                  <option key={String(r.value)} value={String(r.value)}>
                    {r.label}
                  </option>
                ))}
                {typeof reminders === 'number' && !REMINDERS.some((r) => r.value === reminders) && (
                  <option value={String(reminders)}>{reminderLabel(reminders)}</option>
                )}
              </select>
            </div>
          )}
          <div className="field-row">
            <span className="field-label">캘린더</span>
            <span className="dot" style={{ background: calendarColor }} />
            {/* 다른 캘린더로 옮기기는 지원하지 않는다. */}
            <select name="calendarId" className="grow" value={calendarId} disabled={!isNew} onChange={(e) => setCalendarId(e.target.value)}>
              {!calendar && <option value={calendarId}>{readOnlyFrom ?? calendarId}</option>}
              {calendars.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.kind === 'local' ? ' (이 PC)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            <span className="field-label">색상</span>
            <div className="swatches">
              <button
                type="button"
                className={`swatch ${(isGoogle ? colorId : color) === undefined ? 'on' : ''}`}
                style={{ background: calendarColor }}
                title="캘린더 색상"
                onClick={() => (isGoogle ? setColorId(undefined) : setColor(undefined))}
              >
                A
              </button>
              {isGoogle
                ? GOOGLE_EVENT_COLORS.map((c) => (
                    <button
                      type="button"
                      key={c.id}
                      className={`swatch ${colorId === c.id ? 'on' : ''}`}
                      style={{ background: c.color }}
                      title={c.name}
                      aria-label={c.name}
                      onClick={() => setColorId(c.id)}
                    />
                  ))
                : EVENT_COLORS.map((c) => (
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
          {isGoogle && (
            <div className="field-row">
              <span className="field-label">표시</span>
              <select name="transparency" className="grow" value={transparency} onChange={(e) => setTransparency(e.target.value as EventTransparency)}>
                <option value="opaque">바쁨</option>
                <option value="transparent">한가함</option>
              </select>
              <select name="visibility" className="grow" value={visibility} onChange={(e) => setVisibility(e.target.value as EventVisibility)}>
                <option value="default">기본 공개 설정</option>
                <option value="public">전체 공개</option>
                <option value="private">비공개</option>
              </select>
            </div>
          )}
          <textarea
            name="description"
            placeholder="설명 추가"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          {recurring && !readOnly && (
            <div className="field-row scope-row" role="radiogroup" aria-label="반복 일정 적용 범위">
              <span className="field-label">적용</span>
              <label className="check">
                <input type="radio" name="scope" checked={scope === 'this'} onChange={() => setScope('this')} />이 일정
              </label>
              <label className="check">
                <input type="radio" name="scope" checked={scope === 'all'} onChange={() => setScope('all')} />
                모든 일정
              </label>
            </div>
          )}
        </fieldset>
        {error && <p className="cal-error event-error">{error}</p>}
        <div className="dialog-actions">
          {!isNew && !readOnly && (
            <button type="button" className="btn danger" disabled={busy} onClick={() => void remove()}>
              삭제
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            {readOnly ? '닫기' : '취소'}
          </button>
          {!readOnly && (
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? '저장 중…' : '저장'}
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
