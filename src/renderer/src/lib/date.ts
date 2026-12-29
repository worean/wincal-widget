import type { CalendarEvent } from '../../../shared/types'

export const DAY_MS = 86_400_000
export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

const pad = (n: number): string => String(n).padStart(2, '0')

export const ymd = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const localInput = (d: Date): string => `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`

/** 'YYYY-MM-DD' 또는 'YYYY-MM-DDTHH:mm' 을 로컬 시간 Date로 변환 */
export function parseLocal(s: string): Date {
  const [date, time] = s.split('T')
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time ? time.split(':').map(Number) : [0, 0]
  return new Date(y, m - 1, d, hh, mm)
}

export const startOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate())

export const addDays = (d: Date, n: number): Date =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes())

export const addMonths = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth() + n, 1)

/** 서머타임과 무관하게 날짜를 일 단위 정수로 변환 */
export const dayIndex = (d: Date): number =>
  Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS)

export const sameDay = (a: Date, b: Date): boolean => dayIndex(a) === dayIndex(b)

export function startOfWeek(d: Date, weekStart: 0 | 1): Date {
  const diff = (d.getDay() - weekStart + 7) % 7
  return addDays(startOfDay(d), -diff)
}

export const eventStart = (e: CalendarEvent): Date => parseLocal(e.start)
export const eventEnd = (e: CalendarEvent): Date => parseLocal(e.end)

/** '오전 9:30' / '09:30' */
export function formatTime(d: Date, hour12: boolean): string {
  const h = d.getHours()
  const m = pad(d.getMinutes())
  if (!hour12) return `${pad(h)}:${m}`
  return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${m}`
}

/** 주간 달력 시간 눈금: '오전 9시' / '09:00' */
export function formatHour(h: number, hour12: boolean): string {
  if (!hour12) return `${pad(h % 24)}:00`
  const hh = h % 24
  return `${hh < 12 ? '오전' : '오후'} ${hh % 12 || 12}시`
}

export interface TimeParts {
  /** 12시간제에서만 의미가 있다 */
  pm: boolean
  /** 12시간제 1~12, 24시간제 0~23 */
  hour: number
  minute: number
}

/** 'HH:mm' 을 시간 입력 칸(오전/오후·시·분)의 값으로 나눈다. */
export function timeParts(value: string, hour12: boolean): TimeParts {
  const [h = 0, minute = 0] = value.split(':').map(Number)
  return { pm: h >= 12, hour: hour12 ? h % 12 || 12 : h, minute }
}

/** timeParts 의 반대: 입력 칸의 값을 'HH:mm' 으로 합친다. */
export function timeFromParts({ pm, hour, minute }: TimeParts, hour12: boolean): string {
  const h = hour12 ? (hour % 12) + (pm ? 12 : 0) : hour
  return `${pad(h)}:${pad(minute)}`
}

/** 배경색 위에 올릴 글자색(밝은 배경이면 어두운 글자) */
export function textOn(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return (r * 299 + g * 587 + b * 114) / 1000 > 165 ? '#1f1f1f' : '#ffffff'
}
