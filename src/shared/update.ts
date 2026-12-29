import type { UpdateStatus } from './types'

/** 업데이트 엔진(electron-updater)이 알려 주는 일 */
export type UpdateEvent =
  | { type: 'checking' }
  | { type: 'available'; version: string }
  | { type: 'not-available' }
  | { type: 'download-started' }
  | { type: 'progress'; percent: number }
  | { type: 'downloaded'; version: string }
  | { type: 'error'; message: string }

const ERROR_MAX = 160

/** 오류 메시지의 첫 줄만 남긴다(HTTP 응답 머리글 같은 긴 내용이 이어질 수 있다). */
function shortError(message: string): string {
  const line = message.split('\n')[0].trim() || '알 수 없는 오류'
  return line.length > ERROR_MAX ? `${line.slice(0, ERROR_MAX)}…` : line
}

/**
 * 업데이트 상태 전이. 상태만 계산하고 부수 효과는 없다.
 * @param now 확인을 마친 시각으로 기록할 ISO 문자열
 */
export function reduceUpdate(status: UpdateStatus, event: UpdateEvent, now: string): UpdateStatus {
  const base: UpdateStatus = { state: status.state, currentVersion: status.currentVersion, checkedAt: status.checkedAt }
  // 받아 둔 버전이 있으면 그 뒤의 확인 결과·오류로 "설치 준비됨"을 잃지 않는다.
  if (status.state === 'ready' && event.type !== 'downloaded') return status
  switch (event.type) {
    case 'checking':
      return { ...base, state: 'checking' }
    case 'available':
      return { ...base, state: 'available', version: event.version, checkedAt: now }
    case 'not-available':
      return { ...base, state: 'latest', checkedAt: now }
    case 'download-started':
      return { ...base, state: 'downloading', version: status.version, percent: 0 }
    case 'progress':
      return { ...base, state: 'downloading', version: status.version, percent: Math.max(0, Math.min(100, Math.round(event.percent))) }
    case 'downloaded':
      return { ...base, state: 'ready', version: event.version }
    case 'error':
      return { ...base, state: 'error', version: status.version, error: shortError(event.message) }
  }
}

/** 지금 확인을 시작해도 되는 상태인지(진행 중이거나 이미 받아 둔 경우에는 하지 않는다) */
export function canCheckUpdate(status: UpdateStatus): boolean {
  return status.state === 'idle' || status.state === 'latest' || status.state === 'error' || status.state === 'available'
}

/** 설정 화면에 보여 줄 상태 문구 */
export function updateStatusText(status: UpdateStatus): string {
  const v = status.version ?? ''
  switch (status.state) {
    case 'unsupported':
      return '설치한 앱에서만 업데이트를 확인합니다.'
    case 'idle':
      return '아직 확인하지 않았습니다.'
    case 'checking':
      return '새 버전을 확인하는 중…'
    case 'latest':
      return '최신 버전입니다.'
    case 'available':
      return `새 버전 ${v} 이(가) 있습니다.`
    case 'downloading':
      return `새 버전 ${v} 받는 중… ${status.percent ?? 0}%`
    case 'ready':
      return `새 버전 ${v} 을(를) 받았습니다. 다시 시작하면 설치됩니다.`
    case 'error':
      return `업데이트를 확인하지 못했습니다: ${status.error ?? ''}`
  }
}
