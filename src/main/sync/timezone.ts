// 시간대 변환과 "벽시계 시각" 계산.
//
// 벽시계 시각(wall)은 어떤 시간대의 연·월·일·시·분·초를 그대로 UTC 인 것처럼 넣은 ms 값이다.
// 이렇게 두면 날짜 덧셈과 비교를 정수 연산으로 할 수 있고 서머타임의 영향을 받지 않는다.
// 실제 시점(instant, UTC ms)과는 wallToInstant / instantToWall 로만 오간다.
// 시간대 인자가 undefined 이면 이 PC 의 시스템 시간대를 뜻한다.

export const DAY_MS = 86_400_000

const pad = (n: number, width = 2): string => String(n).padStart(width, '0')

/** 벽시계 시각의 그날 0시 */
export function floorDay(wall: number): number {
  return Math.floor(wall / DAY_MS) * DAY_MS
}

/** 'YYYY-MM-DD' → 그날 0시의 벽시계 시각 */
export function parseDateString(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/** 'YYYY-MM-DDTHH:mm' → 벽시계 시각 */
export function parseDateTimeString(value: string): number {
  const [date, time = '00:00'] = value.split('T')
  const [h, m] = time.split(':').map(Number)
  return parseDateString(date) + (h * 60 + m) * 60_000
}

/** 벽시계 시각 → 'YYYY-MM-DD' */
export function formatDate(wall: number): string {
  const d = new Date(wall)
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

/** 벽시계 시각 → 'YYYY-MM-DDTHH:mm' (초는 버린다) */
export function formatDateTime(wall: number): string {
  const d = new Date(wall)
  return `${formatDate(wall)}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}

/** 벽시계 시각 → 'YYYYMMDD' */
export function compactDate(wall: number): string {
  return formatDate(wall).replaceAll('-', '')
}

/** 시점 → 'YYYYMMDDTHHmmssZ' */
export function compactUtc(instant: number): string {
  const d = new Date(instant)
  return `${compactDate(instant)}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
}

const formatters = new Map<string, Intl.DateTimeFormat | null>()

function formatterFor(zone: string): Intl.DateTimeFormat | null {
  let f = formatters.get(zone)
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric'
      })
    } catch {
      f = null
    }
    formatters.set(zone, f)
  }
  return f
}

/** Intl 이 아는 시간대 이름인지 */
export function isKnownZone(zone: string): boolean {
  return formatterFor(zone) !== null
}

/**
 * Outlook/Exchange 가 내보내는 Windows 시간대 이름 중 자주 쓰이는 것.
 * 전체 CLDR 표를 싣지 않으므로 여기에 없는 이름은 "알 수 없는 시간대"로 처리된다.
 */
const WINDOWS_ZONES: Record<string, string> = {
  'korea standard time': 'Asia/Seoul',
  'tokyo standard time': 'Asia/Tokyo',
  'china standard time': 'Asia/Shanghai',
  'taipei standard time': 'Asia/Taipei',
  'singapore standard time': 'Asia/Singapore',
  'se asia standard time': 'Asia/Bangkok',
  'india standard time': 'Asia/Kolkata',
  'arabian standard time': 'Asia/Dubai',
  'israel standard time': 'Asia/Jerusalem',
  'turkey standard time': 'Europe/Istanbul',
  'russian standard time': 'Europe/Moscow',
  'gmt standard time': 'Europe/London',
  'greenwich standard time': 'Atlantic/Reykjavik',
  'w. europe standard time': 'Europe/Berlin',
  'central europe standard time': 'Europe/Budapest',
  'central european standard time': 'Europe/Warsaw',
  'romance standard time': 'Europe/Paris',
  'fle standard time': 'Europe/Kiev',
  'gtb standard time': 'Europe/Bucharest',
  'e. europe standard time': 'Europe/Chisinau',
  'south africa standard time': 'Africa/Johannesburg',
  'egypt standard time': 'Africa/Cairo',
  'eastern standard time': 'America/New_York',
  'central standard time': 'America/Chicago',
  'mountain standard time': 'America/Denver',
  'us mountain standard time': 'America/Phoenix',
  'pacific standard time': 'America/Los_Angeles',
  'alaskan standard time': 'America/Anchorage',
  'hawaiian standard time': 'Pacific/Honolulu',
  'atlantic standard time': 'America/Halifax',
  'canada central standard time': 'America/Regina',
  'central standard time (mexico)': 'America/Mexico_City',
  'e. south america standard time': 'America/Sao_Paulo',
  'argentina standard time': 'America/Argentina/Buenos_Aires',
  'sa pacific standard time': 'America/Bogota',
  'aus eastern standard time': 'Australia/Sydney',
  'e. australia standard time': 'Australia/Brisbane',
  'cen. australia standard time': 'Australia/Adelaide',
  'w. australia standard time': 'Australia/Perth',
  'new zealand standard time': 'Pacific/Auckland',
  utc: 'UTC',
  'coordinated universal time': 'UTC'
}

/**
 * TZID 를 Intl 이 아는 IANA 이름으로 바꾼다. 알 수 없으면 null.
 * 1) 그대로 2) `/mozilla.org/.../Europe/Berlin` 같은 접두사를 뗀 뒤쪽 2~3마디 3) 자주 쓰는 Windows 이름.
 */
export function resolveTimeZone(tzid: string): string | null {
  const name = tzid.trim()
  if (!name) return null
  if (isKnownZone(name)) return name
  if (name.startsWith('/')) {
    const parts = name.split('/').filter(Boolean)
    for (const take of [3, 2]) {
      if (parts.length > take) {
        const tail = parts.slice(-take).join('/')
        if (isKnownZone(tail)) return tail
      }
    }
  }
  return WINDOWS_ZONES[name.toLowerCase()] ?? null
}

/** 그 시점에 zone 이 UTC 보다 앞선 정도(ms) */
function zoneOffset(zone: string, instant: number): number {
  const f = formatterFor(zone)
  if (!f) throw new RangeError(`알 수 없는 시간대: ${zone}`)
  const parts: Record<string, number> = {}
  for (const p of f.formatToParts(new Date(instant))) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value)
  }
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second)
  // 포매터는 ms 를 버리므로 시점도 초 단위로 맞춰 비교한다.
  return wall - Math.floor(instant / 1000) * 1000
}

/** 시점 → zone 의 벽시계 시각 */
export function instantToWall(instant: number, zone: string | undefined): number {
  if (zone === 'UTC') return instant
  if (zone === undefined) {
    const d = new Date(instant)
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds())
  }
  return instant + zoneOffset(zone, instant)
}

/**
 * zone 의 벽시계 시각 → 시점.
 * 서머타임으로 건너뛴 시각은 전환 전 오프셋으로 해석하고(RFC 5545), 두 번 나타나는 시각은 한쪽으로 정한다.
 */
export function wallToInstant(wall: number, zone: string | undefined): number {
  if (zone === 'UTC') return wall
  if (zone === undefined) {
    const d = new Date(wall)
    return new Date(
      d.getUTCFullYear(),
      d.getUTCMonth(),
      d.getUTCDate(),
      d.getUTCHours(),
      d.getUTCMinutes(),
      d.getUTCSeconds()
    ).getTime()
  }
  const first = wall - zoneOffset(zone, wall)
  const offset = zoneOffset(zone, first)
  if (first + offset === wall) return first
  const second = wall - offset
  return zoneOffset(zone, second) === offset ? second : first
}
