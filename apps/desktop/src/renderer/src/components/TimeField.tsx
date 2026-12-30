import { timeFromParts, timeParts, type TimeParts } from '../lib/date'

interface Props {
  /** 폼에서 읽을 이름. 값은 항상 'HH:mm'(24시간) */
  name: string
  /** 화면에 읽어 줄 이름(시작/종료) */
  label: string
  value: string
  hour12: boolean
  onChange(value: string): void
}

const MINUTE_STEP = 5
const pad = (n: number): string => String(n).padStart(2, '0')

/**
 * 시각 입력. 브라우저의 시간 입력(type=time)은 Windows 표기를 따라가서 설정의 시간 표기와 어긋나므로
 * 설정(오전/오후 또는 24시간)에 맞춘 선택 칸으로 직접 그린다.
 */
export function TimeField({ name, label, value, hour12, onChange }: Props) {
  const parts = timeParts(value, hour12)
  const change = (patch: Partial<TimeParts>): void => onChange(timeFromParts({ ...parts, ...patch }, hour12))

  const hours = hour12 ? Array.from({ length: 12 }, (_, i) => i || 12) : Array.from({ length: 24 }, (_, i) => i)
  const minutes = Array.from({ length: 60 / MINUTE_STEP }, (_, i) => i * MINUTE_STEP)
  // 5분 단위가 아닌 기존 값(외부 캘린더 일정 등)도 그대로 보여 준다.
  if (!minutes.includes(parts.minute)) minutes.push(parts.minute)
  minutes.sort((a, b) => a - b)

  return (
    <span className="time-field">
      <input type="hidden" name={name} value={value} />
      {hour12 && (
        <select aria-label={`${label} 오전/오후`} data-part="period" value={parts.pm ? 'pm' : 'am'} onChange={(e) => change({ pm: e.target.value === 'pm' })}>
          <option value="am">오전</option>
          <option value="pm">오후</option>
        </select>
      )}
      <select aria-label={`${label} 시`} data-part="hour" value={parts.hour} onChange={(e) => change({ hour: Number(e.target.value) })}>
        {hours.map((h) => (
          <option key={h} value={h}>
            {hour12 ? h : pad(h)}
          </option>
        ))}
      </select>
      <span className="dim">:</span>
      <select aria-label={`${label} 분`} data-part="minute" value={parts.minute} onChange={(e) => change({ minute: Number(e.target.value) })}>
        {minutes.map((m) => (
          <option key={m} value={m}>
            {pad(m)}
          </option>
        ))}
      </select>
    </span>
  )
}
