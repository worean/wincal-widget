// 외부 캘린더 제공자(provider) 공통 인터페이스 (D-SYNC-01).
// Google / ICS / CalDAV 가 각각 구현한다. 제공자는 결과를 앱의 CalendarEvent 로 정규화해 돌려준다.
import type { CalendarEvent, CalendarKind } from '../../shared/types'

/** 외부에서 가져오는 캘린더 종류 */
export type ProviderKind = Extract<CalendarKind, 'google' | 'ical' | 'caldav'>

/** 조회 기간. 로컬 날짜 `YYYY-MM-DD`, end 는 exclusive. */
export interface DateRange {
  start: string
  end: string
}

/** 제공자가 알려 주는 캘린더 하나 */
export interface ProviderCalendar {
  /**
   * 앱 전체에서 유일한 캘린더 id. `CalendarSource.id` 와 `CalendarEvent.calendarId` 로 그대로 쓴다.
   * 계정에 캘린더가 하나뿐이면 계정 id, 여러 개면 `<계정 id>/<원격 캘린더 id>` 로 만든다.
   */
  id: string
  name: string
  /** 원격에서 정한 색. 없으면 앱이 정한다. */
  color?: string
  /** 1차 범위에서는 모든 외부 캘린더가 읽기 전용이다. */
  readOnly: boolean
}

export interface FetchEventsResult {
  /** 기간과 겹치는 일정. 반복 일정은 발생일마다 하나씩 전개돼 있다. */
  events: CalendarEvent[]
  /** 일정을 일부만/근사로 표시했을 때의 사유(지원하지 않는 반복 규칙 등). 오류는 예외로 던진다. */
  warnings: string[]
}

export interface CalendarProvider {
  readonly kind: ProviderKind
  /** 이 제공자가 담당하는 계정 id */
  readonly accountId: string
  /** 캘린더 목록 조회 */
  listCalendars(): Promise<ProviderCalendar[]>
  /** 기간 내 일정 조회. 실패하면 ProviderError 를 던진다. */
  fetchEvents(calendarId: string, range: DateRange): Promise<FetchEventsResult>
}

/** 계정 설정의 공통 부분. 제공자별 설정은 이것을 확장한다. */
export interface ProviderAccountBase {
  /** 앱이 부여하는 계정 id. `:` 를 포함하지 않는다(일정 id 구분자). */
  id: string
  kind: ProviderKind
  /** 사용자가 붙인 표시 이름 */
  name?: string
}

/** ICS 계정: 주소 하나 또는 파일 하나가 캘린더 하나다. */
export interface IcsAccountConfig extends ProviderAccountBase {
  kind: 'ical'
  /** `http(s)://`, `webcal(s)://` 주소 또는 로컬 파일 경로(`file://` 포함) */
  source: string
  color?: string
}

/** 이후 Google / CalDAV 설정 타입을 여기에 합친다. */
export type ProviderAccountConfig = IcsAccountConfig

export type ProviderErrorCode =
  /** 설정이 잘못됨(주소 형식, 모르는 캘린더 id, 잘못된 기간) */
  | 'config'
  /** 연결 실패 */
  | 'network'
  | 'timeout'
  /** 인증 필요/만료 (HTTP 401·403) */
  | 'auth'
  /** 주소나 파일이 없음 */
  | 'not-found'
  /** 그 밖의 HTTP 오류 */
  | 'http'
  /** 파일 읽기 실패 */
  | 'io'
  | 'too-large'
  /** 받은 내용을 해석할 수 없음 */
  | 'parse'

/**
 * 제공자 오류. message 는 사용자에게 보여 줄 수 있는 한국어 문장이며,
 * 비밀 토큰이 들어 있을 수 있는 주소 전체는 담지 않는다.
 */
export class ProviderError extends Error {
  readonly code: ProviderErrorCode

  constructor(code: ProviderErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'ProviderError'
    this.code = code
  }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** 기간 형식을 검사한다. 잘못되면 ProviderError('config'). */
export function assertDateRange(range: DateRange): void {
  if (!DATE_RE.test(range.start) || !DATE_RE.test(range.end) || range.start >= range.end) {
    throw new ProviderError('config', `조회 기간이 잘못되었습니다: ${range.start} ~ ${range.end}`)
  }
}
