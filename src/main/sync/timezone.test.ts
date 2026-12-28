import { describe, expect, it } from 'vitest'
import {
  compactDate,
  compactUtc,
  formatDate,
  formatDateTime,
  instantToWall,
  parseDateString,
  resolveTimeZone,
  wallToInstant
} from './timezone'

const HOUR = 3_600_000

describe('resolveTimeZone', () => {
  it('IANA 이름은 그대로 쓴다', () => {
    expect(resolveTimeZone('Asia/Seoul')).toBe('Asia/Seoul')
    expect(resolveTimeZone(' America/New_York ')).toBe('America/New_York')
  })

  it('경로 접두사가 붙은 이름에서 IANA 이름을 찾는다', () => {
    expect(resolveTimeZone('/mozilla.org/20050126_1/Europe/Berlin')).toBe('Europe/Berlin')
    expect(resolveTimeZone('/freeassociation.sourceforge.net/America/Argentina/Buenos_Aires')).toBe(
      'America/Argentina/Buenos_Aires'
    )
  })

  it('자주 쓰는 Windows 이름을 바꾼다', () => {
    expect(resolveTimeZone('Korea Standard Time')).toBe('Asia/Seoul')
    expect(resolveTimeZone('pacific standard time')).toBe('America/Los_Angeles')
  })

  it('알 수 없는 이름은 null', () => {
    expect(resolveTimeZone('Mars/Olympus')).toBeNull()
    expect(resolveTimeZone('Customized Time Zone')).toBeNull()
    expect(resolveTimeZone('')).toBeNull()
  })
})

describe('벽시계 시각 ↔ 시점', () => {
  it('서머타임이 없는 시간대', () => {
    const wall = Date.UTC(2026, 0, 5, 9)
    expect(wallToInstant(wall, 'Asia/Seoul')).toBe(wall - 9 * HOUR)
    expect(instantToWall(wall - 9 * HOUR, 'Asia/Seoul')).toBe(wall)
  })

  it('서머타임 전후로 오프셋이 달라진다 (뉴욕, 2026-03-08 시작)', () => {
    expect(wallToInstant(Date.UTC(2026, 2, 7, 9), 'America/New_York')).toBe(Date.UTC(2026, 2, 7, 14))
    expect(wallToInstant(Date.UTC(2026, 2, 8, 1), 'America/New_York')).toBe(Date.UTC(2026, 2, 8, 6))
    expect(wallToInstant(Date.UTC(2026, 2, 8, 4), 'America/New_York')).toBe(Date.UTC(2026, 2, 8, 8))
    expect(wallToInstant(Date.UTC(2026, 2, 8, 9), 'America/New_York')).toBe(Date.UTC(2026, 2, 8, 13))
    expect(instantToWall(Date.UTC(2026, 6, 1, 12), 'America/New_York')).toBe(Date.UTC(2026, 6, 1, 8))
  })

  it('건너뛴 시각은 전환 전 오프셋으로 해석한다', () => {
    // 02:30 은 없는 시각 → EST(-5) 로 보면 07:30Z = 03:30 EDT
    expect(wallToInstant(Date.UTC(2026, 2, 8, 2, 30), 'America/New_York')).toBe(Date.UTC(2026, 2, 8, 7, 30))
  })

  it('UTC 는 그대로', () => {
    expect(wallToInstant(123_000, 'UTC')).toBe(123_000)
    expect(instantToWall(123_000, 'UTC')).toBe(123_000)
  })

  it('시간대를 생략하면 시스템 시간대를 쓴다', () => {
    // 이 PC 의 시간대가 무엇이든 성립하도록 Date 의 로컬 해석과 비교한다.
    const wall = Date.UTC(2026, 0, 5, 9, 30)
    const instant = new Date(2026, 0, 5, 9, 30).getTime()
    expect(wallToInstant(wall, undefined)).toBe(instant)
    expect(instantToWall(instant, undefined)).toBe(wall)
  })
})

describe('형식', () => {
  it('벽시계 시각을 앱의 날짜 문자열로 바꾼다', () => {
    const wall = Date.UTC(2026, 0, 5, 9, 7, 59)
    expect(formatDate(wall)).toBe('2026-01-05')
    expect(formatDateTime(wall)).toBe('2026-01-05T09:07')
    expect(compactDate(wall)).toBe('20260105')
    expect(compactUtc(wall)).toBe('20260105T090759Z')
    expect(parseDateString('2026-01-05')).toBe(Date.UTC(2026, 0, 5))
  })
})
