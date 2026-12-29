import type { ReactNode } from 'react'
import type { CalendarSource, Settings, Theme, UpdateStatus } from '../../../shared/types'
import { canCheckUpdate, updateStatusText } from '../../../shared/update'
import { formatHour } from '../lib/date'

const OPACITY_MIN = 0.2
const OPACITY_MAX = 1

interface Props {
  settings: Settings
  /** 일정을 만들 수 있는 캘린더(기본 캘린더로 고를 수 있는 것) */
  calendars: CalendarSource[]
  update: UpdateStatus
  onCheckUpdate(): void
  onDownloadUpdate(): void
  onInstallUpdate(): void
  onChange(patch: Partial<Settings>): void
  onClose(): void
}

function Segmented<T extends string | number | boolean>({
  value,
  options,
  onChange
}: {
  value: T
  options: { value: T; label: string }[]
  onChange(v: T): void
}) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button
          type="button"
          key={String(o.value)}
          className={o.value === value ? 'on' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="set-row">
      <span className="set-label">{label}</span>
      {children}
    </div>
  )
}

export function SettingsPanel({ settings: s, calendars, update, onCheckUpdate, onDownloadUpdate, onInstallUpdate, onChange, onClose }: Props) {
  const opacityPercent = `${Math.round(s.opacity * 100)}%`
  // 지워진 캘린더가 기본으로 남아 있으면 자동으로 보여 준다(새 일정도 자동으로 고른다).
  const defaultCalendarId = calendars.some((c) => c.id === s.defaultCalendarId) ? s.defaultCalendarId : ''
  const hourSelect = (value: number, from: number, to: number, key: 'weekStartHour' | 'weekEndHour') => (
    <select value={value} onChange={(e) => onChange({ [key]: Number(e.target.value) })}>
      {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((h) => (
        <option key={h} value={h}>
          {formatHour(h, s.hour12)}
        </option>
      ))}
    </select>
  )

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog settings">
        <div className="dialog-title">설정</div>
        <Row label="테마">
          <Segmented<Theme>
            value={s.theme}
            options={[
              { value: 'dark', label: '다크' },
              { value: 'light', label: '라이트' },
              { value: 'system', label: '시스템' }
            ]}
            onChange={(theme) => onChange({ theme })}
          />
        </Row>
        <Row label="시간 표기">
          <Segmented
            value={s.hour12}
            options={[
              { value: true, label: '오전/오후' },
              { value: false, label: '24시간' }
            ]}
            onChange={(hour12) => onChange({ hour12 })}
          />
        </Row>
        <Row label="한 주의 시작">
          <Segmented<0 | 1>
            value={s.weekStart}
            options={[
              { value: 0, label: '일요일' },
              { value: 1, label: '월요일' }
            ]}
            onChange={(weekStart) => onChange({ weekStart })}
          />
        </Row>
        <Row label="주간 표시 시간">
          <Segmented
            value={s.limitWeekHours}
            options={[
              { value: true, label: '구간 지정' },
              { value: false, label: '하루 전체' }
            ]}
            onChange={(limitWeekHours) => onChange({ limitWeekHours })}
          />
        </Row>
        {s.limitWeekHours && (
          <Row label="표시 구간">
            <div className="hour-range">
              {hourSelect(s.weekStartHour, 0, s.weekEndHour - 1, 'weekStartHour')}
              <span>~</span>
              {hourSelect(s.weekEndHour, s.weekStartHour + 1, 24, 'weekEndHour')}
            </div>
          </Row>
        )}
        <Row label="새 일정 기본 캘린더">
          <select
            name="defaultCalendarId"
            className="set-select"
            title="새 일정을 만들 때 먼저 선택되는 캘린더"
            value={defaultCalendarId}
            onChange={(e) => onChange({ defaultCalendarId: e.target.value })}
          >
            <option value="">자동 (Google 기본 캘린더 우선)</option>
            {calendars.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.kind === 'local' ? ' (이 PC)' : ''}
              </option>
            ))}
          </select>
        </Row>
        <Row label="외부 캘린더 새로고침">
          <select value={s.refreshMinutes} onChange={(e) => onChange({ refreshMinutes: Number(e.target.value) })}>
            {[1, 5, 15, 30, 60].map((m) => (
              <option key={m} value={m}>
                {m}분마다
              </option>
            ))}
            {![1, 5, 15, 30, 60].includes(s.refreshMinutes) && <option value={s.refreshMinutes}>{s.refreshMinutes}분마다</option>}
          </select>
        </Row>
        <Row label="배경 불투명도">
          {/* 수치는 손잡이 위 툴팁으로 보여 준다(올려놓거나 조절하는 동안). */}
          <span
            className="range-tip"
            style={{ ['--pos' as string]: (s.opacity - OPACITY_MIN) / (OPACITY_MAX - OPACITY_MIN) }}
          >
            <input
              type="range"
              name="opacity"
              min={OPACITY_MIN}
              max={OPACITY_MAX}
              step={0.02}
              value={s.opacity}
              aria-valuetext={opacityPercent}
              onChange={(e) => onChange({ opacity: Number(e.target.value) })}
            />
            <output className="range-tip-bubble">{opacityPercent}</output>
          </span>
        </Row>
        <Row label="위치/크기 잠금">
          <input type="checkbox" checked={s.locked} onChange={(e) => onChange({ locked: e.target.checked })} />
        </Row>
        <Row label="로그인 시 자동 시작">
          <input
            type="checkbox"
            checked={s.launchAtLogin}
            onChange={(e) => onChange({ launchAtLogin: e.target.checked })}
          />
        </Row>
        <div className="set-section">
          <Row label={`버전 ${update.currentVersion}`}>
            {update.state === 'ready' ? (
              <button type="button" className="btn primary" name="updateInstall" onClick={onInstallUpdate}>
                다시 시작해 설치
              </button>
            ) : update.state === 'available' ? (
              <button type="button" className="btn" name="updateDownload" onClick={onDownloadUpdate}>
                업데이트 받기
              </button>
            ) : (
              <button type="button" className="btn" name="updateCheck" disabled={!canCheckUpdate(update)} onClick={onCheckUpdate}>
                업데이트 확인
              </button>
            )}
          </Row>
          <p className={`hint update-status ${update.state === 'error' ? 'is-error' : ''}`} role="status">
            {updateStatusText(update)}
          </p>
          <Row label="자동 업데이트">
            <input
              type="checkbox"
              name="autoUpdate"
              title="새 버전을 자동으로 확인해 받아 두고, 앱을 다시 시작할 때 설치합니다"
              checked={s.autoUpdate}
              onChange={(e) => onChange({ autoUpdate: e.target.checked })}
            />
          </Row>
        </div>
        <div className="dialog-actions">
          <span className="spacer" />
          <button type="button" className="btn primary" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>
  )
}
