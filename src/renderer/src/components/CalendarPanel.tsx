import { useState, type FormEvent } from 'react'
import type { CalendarKind, CalendarPatch, CalendarSource, CalendarSyncStatus, GoogleStatus } from '../../../shared/types'
import { formatTime } from '../lib/date'
import { EVENT_COLORS } from './EventDialog'

interface Props {
  calendars: CalendarSource[]
  status: CalendarSyncStatus[]
  now: Date
  hour12: boolean
  google: GoogleStatus
  /** 연결에 실패하면 사유를 돌려준다. 성공하면 undefined */
  onConnectGoogle(): Promise<string | undefined>
  onDisconnectGoogle(): Promise<void>
  /** 추가에 실패하면 사유를 돌려준다. 성공하면 undefined */
  onAddIcs(input: { source: string; name?: string; color: string }): Promise<string | undefined>
  onUpdate(patch: CalendarPatch): void
  onRemove(id: string): void
  onRefresh(): Promise<void>
  onClose(): void
}

const KIND_LABEL: Record<CalendarKind, string> = {
  local: '로컬',
  google: 'Google',
  ical: 'iCal',
  caldav: 'CalDAV',
  issues: '일감'
}

function syncedAt(iso: string, now: Date, hour12: boolean): string {
  const at = new Date(iso)
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000)
  if (minutes < 1) return '방금 동기화'
  if (minutes < 60) return `${minutes}분 전 동기화`
  const sameDay = at.toDateString() === now.toDateString()
  return `${sameDay ? '' : `${at.getMonth() + 1}월 ${at.getDate()}일 `}${formatTime(at, hour12)} 동기화`
}

/** 캘린더 목록(표시·색상·삭제), Google 계정 연결, iCal 캘린더 추가 */
export function CalendarPanel({
  calendars,
  status,
  now,
  hour12,
  google,
  onConnectGoogle,
  onDisconnectGoogle,
  onAddIcs,
  onUpdate, onRemove, onRefresh, onClose }: Props) {
  const [source, setSource] = useState('')
  const [name, setName] = useState('')
  const [color, setColor] = useState(EVENT_COLORS[4])
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [googleError, setGoogleError] = useState('')
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)

  const connect = async (): Promise<void> => {
    setConnecting(true)
    setGoogleError('')
    const failure = await onConnectGoogle()
    setConnecting(false)
    if (failure) setGoogleError(failure)
  }
  const disconnect = async (): Promise<void> => {
    setConfirmDisconnect(false)
    await onDisconnectGoogle()
  }

  const statusOf = new Map(status.map((s) => [s.calendarId, s]))
  const hasExternal = calendars.some((c) => c.kind !== 'local')

  const add = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!source.trim() || adding) return
    setAdding(true)
    setError('')
    const failure = await onAddIcs({ source, name: name.trim() || undefined, color })
    setAdding(false)
    if (failure) {
      setError(failure)
      return
    }
    setSource('')
    setName('')
  }

  const refresh = async (): Promise<void> => {
    setRefreshing(true)
    await onRefresh()
    setRefreshing(false)
  }

  const pickFile = async (): Promise<void> => {
    const path = await window.api.pickIcsFile()
    if (path) setSource(path)
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog issue-panel calendar-panel">
        <div className="panel-head">
          <span className="dialog-title">캘린더</span>
          <span className="spacer" />
          {hasExternal && (
            <button type="button" className="btn" disabled={refreshing} onClick={() => void refresh()}>
              {refreshing ? '새로고침 중…' : '새로고침'}
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            닫기
          </button>
        </div>

        {calendars.map((calendar) => {
          const st = statusOf.get(calendar.id)
          return (
            <section className="cal-row" key={calendar.id}>
              <div className="project-head">
                <label className="check" title="달력에 표시">
                  <input
                    type="checkbox"
                    checked={calendar.visible}
                    onChange={(e) => onUpdate({ id: calendar.id, visible: e.target.checked })}
                  />
                  <span className="dot" style={{ background: calendar.color }} />
                  <strong className="cal-name">{calendar.name}</strong>
                  <span className="dim">{KIND_LABEL[calendar.kind]}</span>
                </label>
                <span className="spacer" />
                {/* Google 캘린더는 계정 단위로 연결을 해제한다. 하나만 숨기려면 체크를 끈다. */}
                {calendar.kind !== 'local' &&
                  calendar.kind !== 'google' &&
                  (confirmRemove === calendar.id ? (
                    <>
                      <button type="button" className="btn danger" onClick={() => onRemove(calendar.id)}>
                        삭제 확인
                      </button>
                      <button type="button" className="btn" onClick={() => setConfirmRemove('')}>
                        취소
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn" onClick={() => setConfirmRemove(calendar.id)}>
                      삭제
                    </button>
                  ))}
              </div>
              {calendar.source && (
                <p className="hint cal-source" title={calendar.source}>
                  {calendar.source}
                </p>
              )}
              {st && (
                <p className="hint cal-status">
                  {st.lastSuccess ? syncedAt(st.lastSuccess, now, hour12) : '아직 동기화되지 않음'} · 일정 {st.eventCount}개
                </p>
              )}
              {st?.error && (
                <p className="cal-error">새로고침 실패: {st.error} (마지막으로 받은 일정을 표시 중)</p>
              )}
              {st && st.warnings.length > 0 && (
                <details className="cal-warnings">
                  <summary>일부만 표시된 일정 {st.warnings.length}건</summary>
                  <ul>
                    {st.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          )
        })}

        <section className="project-form google-form">
          <strong className="cal-form-title">Google 캘린더</strong>
          {!google.configured ? (
            <p className="hint">Google 클라이언트 정보가 없습니다. 프로젝트의 .env 에 클라이언트 ID 와 보안 비밀을 넣고 다시 빌드하세요.</p>
          ) : google.connected ? (
            <>
              <span className="grow google-account">{google.account ?? '연결됨'}</span>
              <button type="button" className="btn" disabled={connecting} onClick={() => void connect()}>
                {connecting ? '로그인 대기 중…' : '캘린더 목록 다시 받기'}
              </button>
              {confirmDisconnect ? (
                <>
                  <button type="button" className="btn danger" onClick={() => void disconnect()}>
                    해제 확인
                  </button>
                  <button type="button" className="btn" onClick={() => setConfirmDisconnect(false)}>
                    취소
                  </button>
                </>
              ) : (
                <button type="button" className="btn" onClick={() => setConfirmDisconnect(true)}>
                  연결 해제
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" className="btn" disabled={connecting} onClick={() => void connect()}>
                {connecting ? '브라우저에서 로그인 대기 중…' : 'Google 계정 연결'}
              </button>
              {connecting && (
                <button type="button" className="btn" onClick={() => window.api.cancelGoogleConnect()}>
                  취소
                </button>
              )}
            </>
          )}
          {google.connected && !google.canWrite && (
            <p className="cal-error">
              지금 연결은 읽기 전용입니다. 일정을 추가·수정하려면 "캘린더 목록 다시 받기"로 다시 로그인해 권한을 허용하세요.
            </p>
          )}
          {googleError && <p className="cal-error">연결하지 못했습니다: {googleError}</p>}
          {google.configured && (
            <p className="hint">기본 브라우저에서 로그인합니다. 여기서 만든 일정은 Google 캘린더에 저장되고, 일감(이슈)은 내보내지 않습니다.</p>
          )}
        </section>

        <form className="project-form cal-form" onSubmit={(e) => void add(e)}>
          <strong className="cal-form-title">iCal 캘린더 추가</strong>
          <input
            name="icsSource"
            className="grow"
            placeholder="주소(https://, webcal://) 또는 .ics 파일 경로"
            value={source}
            onChange={(e) => setSource(e.target.value)}
          />
          <button type="button" className="btn" onClick={() => void pickFile()}>
            파일 선택
          </button>
          <input
            name="icsName"
            className="grow"
            placeholder="이름 (비우면 캘린더의 이름 사용)"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="swatches">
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
          <button type="submit" className="btn primary" disabled={!source.trim() || adding}>
            {adding ? '확인 중…' : '추가'}
          </button>
          {error && <p className="cal-error">추가하지 못했습니다: {error}</p>}
          <p className="hint">외부 캘린더는 읽기 전용이며 설정한 주기로 자동 새로고침됩니다.</p>
        </form>
      </div>
    </div>
  )
}
