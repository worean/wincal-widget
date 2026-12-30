export type ViewMode = 'month' | 'week'

/** 화면 테마. system 은 Windows 앱 모드를 따른다. */
export type Theme = 'dark' | 'light' | 'system'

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
  theme: Theme
  /** 새 일정을 만들 때 먼저 고를 캘린더 id. 비어 있거나 쓸 수 없는 캘린더면 자동(Google 기본 캘린더, 없으면 로컬) */
  defaultCalendarId: string
  /** 새 버전을 자동으로 확인해 받아 둘지. 꺼도 설정 화면·트레이에서 직접 확인할 수 있다. */
  autoUpdate: boolean
  /** 달력에서 숨길 이슈 유형(필터). 에픽은 기간이 길어 기본으로 숨긴다. */
  hiddenIssueTypes: IssueType[]
  /** 이슈 유형별로 하위에 둘 수 있는 유형(유형 계층 구조). 일감 관리 창에서 바꾼다. */
  issueHierarchy: IssueHierarchy
}

/** 일정의 출처. local 외에는 이후 단계에서 연동된다. */
export type CalendarKind = 'local' | 'google' | 'ical' | 'caldav' | 'issues'

export interface CalendarSource {
  id: string
  name: string
  color: string
  kind: CalendarKind
  visible: boolean
  /** 외부 캘린더의 출처. ical: http(s)/webcal 주소 또는 로컬 파일 경로, google: Google 쪽 캘린더 id */
  source?: string
  /** 일정을 만들거나 고칠 수 없는 캘린더(공휴일, 구독한 캘린더 등). google 에서만 쓴다. */
  readOnly?: boolean
  /** Google 계정의 기본 캘린더 */
  primary?: boolean
}

/** 외부 캘린더 하나의 동기화 상태 */
export interface CalendarSyncStatus {
  calendarId: string
  /** 마지막으로 성공한 시각(ISO). 한 번도 성공하지 못했으면 없다. */
  lastSuccess?: string
  /** 가장 최근 새로고침이 실패했으면 그 사유. 이때 일정은 마지막으로 받은 것이 유지된다. */
  error?: string
  /** 일부만 또는 근사로 표시한 사유(지원하지 않는 반복 규칙 등) */
  warnings: string[]
  eventCount: number
}

/** 외부 캘린더에서 받아 온 일정과 상태. 로컬 일정과 따로 저장·전달한다. */
export interface ExternalData {
  events: CalendarEvent[]
  status: CalendarSyncStatus[]
}

export interface CalendarsResult {
  calendars: CalendarSource[]
  external: ExternalData
}

/** Google 계정 연결 상태 */
export interface GoogleStatus {
  /** OAuth 클라이언트 정보(.env)가 있는지 */
  configured: boolean
  connected: boolean
  /** 일정 쓰기 권한까지 허용받았는지. 읽기 전용으로 연결했던 계정은 다시 연결해야 한다. */
  canWrite: boolean
  /** 연결된 계정(메일 주소) */
  account?: string
}

export type GoogleResult = CalendarsResult & { google: GoogleStatus }
export type GoogleConnectResult = ({ ok: true } & GoogleResult) | { ok: false; error: string }

export type AddCalendarResult = ({ ok: true } & CalendarsResult) | { ok: false; error: string }

export type CalendarPatch = Pick<CalendarSource, 'id'> & Partial<Pick<CalendarSource, 'name' | 'color' | 'visible'>>

/** Google 캘린더의 일정 색상(colorId). 이름은 Google 캘린더 화면의 이름과 같다. */
export const GOOGLE_EVENT_COLORS: { id: string; name: string; color: string }[] = [
  { id: '11', name: '토마토', color: '#d50000' },
  { id: '4', name: '플라밍고', color: '#e67c73' },
  { id: '6', name: '귤', color: '#f4511e' },
  { id: '5', name: '바나나', color: '#f6bf26' },
  { id: '2', name: '세이지', color: '#33b679' },
  { id: '10', name: '바질', color: '#0b8043' },
  { id: '7', name: '공작', color: '#039be5' },
  { id: '9', name: '블루베리', color: '#3f51b5' },
  { id: '1', name: '라벤더', color: '#7986cb' },
  { id: '3', name: '포도', color: '#8e24aa' },
  { id: '8', name: '흑연', color: '#616161' }
]

/** 알림: 캘린더 기본값, 없음, 또는 시작 몇 분 전 */
export type EventReminder = 'default' | 'none' | number
export type EventTransparency = 'opaque' | 'transparent'
export type EventVisibility = 'default' | 'public' | 'private'
/** 새 일정에서 고를 수 있는 반복 */
export type RepeatPreset = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'weekdays'
/** 반복 일정을 고치거나 지울 때의 범위 */
export type RecurringScope = 'this' | 'all'

/** Google 일정에만 있는 값 */
export interface GoogleEventInfo {
  eventId: string
  /** 반복 일정의 한 회차이면 원본 일정의 id */
  recurringEventId?: string
  colorId?: string
  reminders: EventReminder
  transparency: EventTransparency
  visibility: EventVisibility
}

/** Google 캘린더에 만들거나 고칠 일정. 시각 형식은 CalendarEvent 와 같다. */
export interface GoogleEventDraft {
  /** 앱의 캘린더 id (google/...) */
  calendarId: string
  /** 있으면 수정, 없으면 새 일정 */
  eventId?: string
  recurringEventId?: string
  /** 반복 일정의 회차를 고칠 때만 쓴다. 기본 this */
  scope?: RecurringScope
  title: string
  allDay: boolean
  start: string
  end: string
  location: string
  description: string
  /** 비우면 캘린더 색 */
  colorId?: string
  /** 반복이 없는 일정에만 줄 수 있다. 이미 반복 중인 일정의 규칙은 바꾸지 않는다. */
  repeat?: RepeatPreset
  reminders: EventReminder
  transparency: EventTransparency
  visibility: EventVisibility
}

export type GoogleWriteResult = { ok: true; external: ExternalData } | { ok: false; error: string }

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
  location?: string
  /** Google 캘린더 일정이면 채워진다. */
  google?: GoogleEventInfo
  /** 이슈에서 만들어진 일정이면 채워진다(저장되지 않고 표시용으로만 생성). */
  issue?: { id: string; key: string; done: boolean }
}

export type IssueType = 'epic' | 'story' | 'task' | 'bug' | 'subtask'
/** 화면에 나열하는 순서 */
export const ISSUE_TYPES: IssueType[] = ['epic', 'story', 'task', 'bug', 'subtask']

/** 상위 유형 → 그 아래에 둘 수 있는 하위 유형. 빈 배열이면 하위 이슈를 둘 수 없다. */
export type IssueHierarchy = Record<IssueType, IssueType[]>

export const DEFAULT_ISSUE_HIERARCHY: IssueHierarchy = {
  epic: ['story', 'task', 'bug', 'subtask'],
  story: ['task', 'bug', 'subtask'],
  task: ['subtask'],
  bug: [],
  subtask: []
}

/** blocks: from 이 끝나야 to 를 시작할 수 있다. duplicates: from 은 to 의 중복이다. relates: 서로 참고(방향 없음) */
export type IssueLinkType = 'blocks' | 'duplicates' | 'relates'

/** 이슈 사이의 연결. 프로젝트가 달라도 걸 수 있다. */
export interface IssueLink {
  /** 새 연결은 빈 문자열로 보내면 main 이 부여한다. */
  id: string
  type: IssueLinkType
  fromId: string
  toId: string
}

/**
 * backlog: 개발 결정이 나지 않은 이슈(진행할지 확정되지 않음). 단순한 요구사항·건의는 여기에 기록만 한다.
 * todo: 개발이 결정되어 진행할 이슈. 백로그의 이슈는 개발이 결정되면 todo 로 바꾼다.
 */
export type IssueStatus = 'backlog' | 'todo' | 'doing' | 'done'
/** 워크플로 순서(보드의 칸 순서) */
export const ISSUE_STATUSES: IssueStatus[] = ['backlog', 'todo', 'doing', 'done']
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
  links: IssueLink[]
}

/**
 * 앱 업데이트 상태(GitHub 릴리스 기준).
 * unsupported: 설치본이 아니라 확인하지 않음 · idle: 아직 확인 전 · latest: 최신 ·
 * available: 새 버전 있음(받기 전) · downloading: 받는 중 · ready: 받아 둠(다시 시작하면 설치)
 */
export type UpdateState = 'unsupported' | 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'error'

export interface UpdateStatus {
  state: UpdateState
  currentVersion: string
  /** 새 버전(available·downloading·ready) */
  version?: string
  /** 받은 비율 0~100(downloading) */
  percent?: number
  /** 확인·받기에 실패한 사유(error) */
  error?: string
  /** 마지막으로 확인을 마친 시각(ISO) */
  checkedAt?: string
}

export interface AppData extends IssueData {
  settings: Settings
  update: UpdateStatus
  calendars: CalendarSource[]
  events: CalendarEvent[]
  external: ExternalData
  google: GoogleStatus
}

export interface Api {
  load(): Promise<AppData>
  updateSettings(patch: Partial<Settings>): Promise<Settings>
  saveEvent(event: CalendarEvent): Promise<CalendarEvent[]>
  deleteEvent(id: string): Promise<CalendarEvent[]>
  saveProject(project: Project): Promise<IssueData>
  saveIssue(issue: Issue): Promise<IssueData>
  deleteIssue(id: string): Promise<IssueData>
  /** 프로젝트와 그 프로젝트의 이슈를 모두 지운다. */
  deleteProject(id: string): Promise<IssueData>
  /** 여러 이슈를 한 번에 저장한다(순서·상위 변경). 모두 이미 있는 이슈여야 한다. */
  saveIssues(issues: Issue[]): Promise<IssueData>
  /** 이슈 연결을 추가한다. 만들 수 없는 연결(자기 자신, 중복, 순환)이면 거부한다. */
  saveIssueLink(link: Omit<IssueLink, 'id'>): Promise<IssueData>
  deleteIssueLink(id: string): Promise<IssueData>
  /** 일감 관리 창을 연다(이미 열려 있으면 앞으로 가져온다). */
  openIssueWindow(): void
  /** 어느 창에서든 프로젝트·이슈가 바뀌면 호출된다. */
  onIssuesChanged(cb: (data: IssueData) => void): () => void
  addIcsCalendar(input: { source: string; name?: string; color: string }): Promise<AddCalendarResult>
  updateCalendar(patch: CalendarPatch): Promise<CalendarSource[]>
  removeCalendar(id: string): Promise<CalendarsResult>
  refreshCalendars(): Promise<ExternalData>
  /** 기본 브라우저에서 Google 로그인을 진행하고 끝날 때까지 기다린다(최대 5분). */
  connectGoogle(): Promise<GoogleConnectResult>
  /** 진행 중인 Google 로그인 대기를 그만둔다. */
  cancelGoogleConnect(): void
  /** Google 연결을 끊고 그 계정의 캘린더를 모두 지운다. */
  disconnectGoogle(): Promise<GoogleResult>
  /** Google 캘린더에 일정을 만들거나 고친 뒤 새로 받은 외부 일정을 돌려준다. */
  saveGoogleEvent(draft: GoogleEventDraft): Promise<GoogleWriteResult>
  deleteGoogleEvent(target: Pick<GoogleEventDraft, 'calendarId' | 'eventId' | 'recurringEventId' | 'scope'>): Promise<GoogleWriteResult>
  /** 파일 선택 창을 띄워 .ics 파일 경로를 고른다. 취소하면 null */
  pickIcsFile(): Promise<string | null>
  onExternalChanged(cb: (data: ExternalData) => void): () => void
  /** 새 버전이 있는지 지금 확인한다. 자동 업데이트가 켜져 있으면 이어서 받는다. */
  checkForUpdate(): Promise<UpdateStatus>
  /** 확인된 새 버전을 받는다. */
  downloadUpdate(): void
  /** 받아 둔 새 버전을 설치하고 앱을 다시 시작한다. */
  installUpdate(): void
  onUpdateChanged(cb: (status: UpdateStatus) => void): () => void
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
  refreshMinutes: 5,
  theme: 'dark',
  defaultCalendarId: '',
  autoUpdate: true,
  hiddenIssueTypes: ['epic'],
  issueHierarchy: DEFAULT_ISSUE_HIERARCHY
}

export const LOCAL_CALENDAR_ID = 'local'

export const DEFAULT_CALENDARS: CalendarSource[] = [
  { id: LOCAL_CALENDAR_ID, name: '내 캘린더', color: '#4285f4', kind: 'local', visible: true }
]

/** 백엔드 서버의 상태 확인 응답(GET /api/health). 앱이 서버에 연결되는지 볼 때 쓴다. */
export interface ServerHealth {
  ok: true
  /** 서버 패키지 이름 */
  name: string
  /** 서버 버전(apps/server/package.json) */
  version: string
  /** 서버 시각(ISO) */
  time: string
}
