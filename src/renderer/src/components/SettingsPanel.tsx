import type { ReactNode } from 'react'
import type { Settings, Theme } from '../../../shared/types'
import { formatHour } from '../lib/date'

interface Props {
  settings: Settings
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

export function SettingsPanel({ settings: s, onChange, onClose }: Props) {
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
          <input
            type="range"
            min={0.2}
            max={1}
            step={0.02}
            value={s.opacity}
            onChange={(e) => onChange({ opacity: Number(e.target.value) })}
          />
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
