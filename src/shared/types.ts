export type ViewMode = 'month' | 'week'

export interface Settings {
  view: ViewMode
  /** true: 오전/오후 12시간제, false: 24시간제 */
  hour12: boolean
  /** 0: 일요일 시작, 1: 월요일 시작 */
  weekStart: 0 | 1
  /** 주간 달력에서 weekStartHour~weekEndHour 구간만 표시 */
  limitWeekHours: boolean
  weekStartHour: number
  weekEndHour: number
  /** 위젯 배경 불투명도 (0.2 ~ 1) */
  opacity: number
  /** 위치/크기 잠금 */
  locked: boolean
  launchAtLogin: boolean
  /** 오늘 할 일 브리핑 패널 표시 */
  showBriefing: boolean
  /** 외부 캘린더 새로고침 주기(분) */
  refreshMinutes: number
}

/** 일정의 출처. local 외에는 이후 단계에서 연동된다. */
export type CalendarKind = 'local' | 'google' | 'ical' | 'caldav' | 'issues'

export interface CalendarSource {
  id: string
  name: string
  color: string
  kind: CalendarKind
  visible: boolean
}

export interface CalendarEvent {
  id: string
  calendarId: string
  title: string
  allDay: boolean
  /** 종일: 'YYYY-MM-DD', 시간 지정: 'YYYY-MM-DDTHH:mm' (로컬 시간) */
  start: string
  /** 끝은 포함하지 않는다(exclusive). 종일 일정은 마지막 날의 다음 날짜. */
  end: string
  color?: string
  description?: string
  /** 이슈에서 만들어진 일정이면 채워진다(저장되지 않고 표시용으로만 생성). */
  issue?: { id: string; key: string; done: boolean }
}

export type IssueType = 'epic' | 'story' | 'task' | 'bug' | 'subtask'
export type IssueStatus = 'todo' | 'doing' | 'done'
export type IssuePriority = 'highest' | 'high' | 'medium' | 'low' | 'lowest'

export interface Project {
  id: string
  /** 이슈 키 접두사 (예: WCW) */
  key: string
  name: string
  color: string
  /** 프로젝트 기간 (YYYY-MM-DD, 종료 목표일 포함). 남은 기간과 지연 판정에 쓴다. */
  startDate?: string
  endDate?: string
  /** 달력에 이 프로젝트의 이슈를 표시할지 */
  visible: boolean
  /** 다음에 부여할 이슈 번호. 삭제해도 줄어들지 않는다. */
  nextNumber: number
}

export interface Issue {
  id: string
  projectId: string
  /** <프로젝트 키>-<번호>. 새 이슈는 빈 문자열로 보내면 main 이 부여한다. */
  key: string
  type: IssueType
  title: string
  description?: string
  status: IssueStatus
  priority: IssuePriority
  /** YYYY-MM-DD */
  startDate?: string
  /** YYYY-MM-DD (포함) */
  dueDate?: string
  parentId?: string
  /** 추정 시간(시간 단위). 진척도 가중치로 쓴다. 없으면 가중치 1 */
  estimateHours?: number
  /** 소요 시간(시간 단위) */
  spentHours?: number
  /** 같은 상위 이슈 아래 형제 간 순서(작을수록 앞). 없으면 순서 있는 이슈 뒤에 키 번호순 */
  order?: number
  createdAt: string
  updatedAt: string
  completedAt?: string
}

export interface IssueData {
  projects: Project[]
  issues: Issue[]
}

export interface AppData extends IssueData {
  settings: Settings
  calendars: CalendarSource[]
  events: CalendarEvent[]
}

export interface Api {
  load(): Promise<AppData>
  updateSettings(patch: Partial<Settings>): Promise<Settings>
  saveEvent(event: CalendarEvent): Promise<CalendarEvent[]>
  deleteEvent(id: string): Promise<CalendarEvent[]>
  saveProject(project: Project): Promise<IssueData>
  saveIssue(issue: Issue): Promise<IssueData>
  deleteIssue(id: string): Promise<IssueData>
  resizeWindow(width: number, height: number): void
  onSettingsChanged(cb: (settings: Settings) => void): () => void
}

export const DEFAULT_SETTINGS: Settings = {
  view: 'month',
  hour12: true,
  weekStart: 0,
  limitWeekHours: true,
  weekStartHour: 9,
  weekEndHour: 20,
  opacity: 0.72,
  locked: false,
  launchAtLogin: false,
  showBriefing: true,
  refreshMinutes: 5
}

export const LOCAL_CALENDAR_ID = 'local'

export const DEFAULT_CALENDARS: CalendarSource[] = [
  { id: LOCAL_CALENDAR_ID, name: '내 캘린더', color: '#4285f4', kind: 'local', visible: true }
]
