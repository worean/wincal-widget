import { describe, expect, it } from 'vitest'
import type { UpdateStatus } from './types'
import { canCheckUpdate, reduceUpdate, updateStatusText, type UpdateEvent } from './update'

const NOW = '2026-12-29T10:00:00.000Z'
const start: UpdateStatus = { state: 'idle', currentVersion: '0.1.0' }
const run = (events: UpdateEvent[], from = start): UpdateStatus => events.reduce((s, e) => reduceUpdate(s, e, NOW), from)

describe('reduceUpdate', () => {
  it('확인 → 최신이면 확인 시각을 남긴다', () => {
    expect(run([{ type: 'checking' }])).toEqual({ state: 'checking', currentVersion: '0.1.0', checkedAt: undefined })
    expect(run([{ type: 'checking' }, { type: 'not-available' }])).toEqual({ state: 'latest', currentVersion: '0.1.0', checkedAt: NOW })
  })

  it('새 버전 → 받는 중(비율) → 설치 준비', () => {
    const available = run([{ type: 'checking' }, { type: 'available', version: '0.2.0' }])
    expect(available).toMatchObject({ state: 'available', version: '0.2.0', checkedAt: NOW })
    const downloading = run([{ type: 'download-started' }, { type: 'progress', percent: 41.6 }], available)
    expect(downloading).toMatchObject({ state: 'downloading', version: '0.2.0', percent: 42 })
    expect(run([{ type: 'progress', percent: 140 }], available).percent).toBe(100)
    const ready = run([{ type: 'downloaded', version: '0.2.0' }], downloading)
    expect(ready).toMatchObject({ state: 'ready', version: '0.2.0' })
    expect(ready.percent).toBeUndefined()
  })

  it('받아 둔 뒤에는 다시 확인하거나 오류가 나도 설치 준비 상태를 유지한다', () => {
    const ready = run([{ type: 'available', version: '0.2.0' }, { type: 'downloaded', version: '0.2.0' }])
    expect(run([{ type: 'checking' }, { type: 'not-available' }, { type: 'error', message: 'x' }], ready)).toBe(ready)
    // 더 새 버전을 받으면 그 버전으로 바뀐다
    expect(run([{ type: 'downloaded', version: '0.3.0' }], ready).version).toBe('0.3.0')
  })

  it('오류는 첫 줄만 남기고, 이전 오류·비율은 다음 상태로 넘어가지 않는다', () => {
    const failed = run([{ type: 'checking' }, { type: 'error', message: 'net::ERR_INTERNET_DISCONNECTED\nheaders: {...}' }])
    expect(failed).toMatchObject({ state: 'error', error: 'net::ERR_INTERNET_DISCONNECTED' })
    expect(run([{ type: 'error', message: 'a'.repeat(500) }]).error).toHaveLength(161)
    expect(run([{ type: 'error', message: '' }]).error).toBe('알 수 없는 오류')
    expect(run([{ type: 'checking' }], failed).error).toBeUndefined()
    // 받다가 실패해도 어느 버전이었는지는 남는다
    expect(run([{ type: 'available', version: '0.2.0' }, { type: 'download-started' }, { type: 'error', message: '끊김' }])).toMatchObject({
      state: 'error',
      version: '0.2.0'
    })
  })
})

describe('canCheckUpdate', () => {
  it('진행 중이거나 받아 둔 경우, 설치본이 아닌 경우에는 확인하지 않는다', () => {
    const can = (state: UpdateStatus['state']): boolean => canCheckUpdate({ state, currentVersion: '0.1.0' })
    expect((['idle', 'latest', 'error', 'available'] as const).map(can)).toEqual([true, true, true, true])
    expect((['unsupported', 'checking', 'downloading', 'ready'] as const).map(can)).toEqual([false, false, false, false])
  })
})

describe('updateStatusText', () => {
  it('상태마다 문구를 만든다', () => {
    const text = (s: Partial<UpdateStatus>): string => updateStatusText({ state: 'idle', currentVersion: '0.1.0', ...s })
    expect(text({ state: 'latest' })).toBe('최신 버전입니다.')
    expect(text({ state: 'downloading', version: '0.2.0', percent: 42 })).toBe('새 버전 0.2.0 받는 중… 42%')
    expect(text({ state: 'ready', version: '0.2.0' })).toContain('다시 시작하면 설치됩니다')
    expect(text({ state: 'error', error: '끊김' })).toBe('업데이트를 확인하지 못했습니다: 끊김')
  })
})
