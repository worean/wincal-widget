import { app } from 'electron'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  DEFAULT_CALENDARS,
  DEFAULT_SETTINGS,
  type AppData,
  type CalendarEvent,
  type CalendarPatch,
  type CalendarSource,
  LOCAL_CALENDAR_ID,
  type Issue,
  type IssueData,
  type IssueLink,
  type Project,
  type Settings
} from '../shared/types'
import { duplicatesToClose, LINK_ERROR_MESSAGE, statusBlockReason, validateLink } from '../shared/links'
import { validateParent } from '../shared/wbs'

export interface WindowBounds {
  x: number
  y: number
  width: number
  height: number
}

interface StoreFile extends Omit<AppData, 'external' | 'google' | 'update'> {
  window?: WindowBounds
  /** 일감 관리 창의 위치·크기 */
  issueWindow?: WindowBounds
}

const filePath = (): string => join(app.getPath('userData'), 'wincal-data.json')

let state: StoreFile | null = null

/** 이슈 하나를 상태에 반영한다(저장은 호출한 쪽에서). 키·프로젝트·생성 시각은 main 이 관리한다. */
function putIssue(s: StoreFile, issue: Issue, now: string): void {
  const i = s.issues.findIndex((x) => x.id === issue.id)
  const prev = i >= 0 ? s.issues[i] : undefined
  const next: Issue = { ...issue, updatedAt: now }
  if (prev) {
    next.key = prev.key
    next.projectId = prev.projectId
    next.createdAt = prev.createdAt
  } else {
    const project = s.projects.find((p) => p.id === issue.projectId)
    if (!project) throw new Error('프로젝트를 찾을 수 없습니다: ' + issue.projectId)
    next.key = project.key + '-' + project.nextNumber++
    next.createdAt = now
  }
  // 차단된 이슈는 진행 중·완료로 바꾸지 않는다(D-ISS-06). 화면이 먼저 막고 이유를 보여 주므로 방어용이다.
  if (statusBlockReason(next, prev?.status, next.status, s.issues, s.links)) next.status = prev?.status ?? 'todo'
  if (next.status === 'done') next.completedAt = prev?.completedAt ?? now
  else delete next.completedAt
  if (prev) s.issues[i] = next
  else s.issues.push(next)
  // 계층 규칙(D-ISS-01)을 어기는 상위 연결은 저장하지 않는다. 화면은 허용되는 상위만 고르게 하므로 방어용이다.
  if (next.parentId !== undefined && validateParent(s.issues, next.id, next.parentId, s.settings.issueHierarchy)) delete next.parentId
  if (next.status === 'done' && prev?.status !== 'done') closeDuplicates(s, next.id, now)
}

/** 원본이 완료되면 그 중복으로 등록된 이슈도 완료한다(D-ISS-06). */
function closeDuplicates(s: StoreFile, originalId: string, now: string): void {
  for (const dup of duplicatesToClose(originalId, s.issues, s.links)) {
    const i = s.issues.findIndex((x) => x.id === dup.id)
    s.issues[i] = { ...dup, status: 'done', completedAt: now, updatedAt: now }
  }
}

/** 지워진 이슈에 걸려 있던 연결을 없앤다. */
function dropDanglingLinks(s: StoreFile): void {
  const ids = new Set(s.issues.map((x) => x.id))
  s.links = s.links.filter((l) => ids.has(l.fromId) && ids.has(l.toId))
}

function read(): StoreFile {
  const base: StoreFile = {
    settings: { ...DEFAULT_SETTINGS },
    calendars: DEFAULT_CALENDARS.map((c) => ({ ...c })),
    events: [],
    projects: [],
    issues: [],
    links: []
  }
  const file = filePath()
  if (!existsSync(file)) return base
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as Partial<StoreFile>
    return {
      settings: { ...DEFAULT_SETTINGS, ...raw.settings },
      calendars: raw.calendars?.length ? raw.calendars : base.calendars,
      events: Array.isArray(raw.events) ? raw.events : [],
      projects: Array.isArray(raw.projects) ? raw.projects : [],
      issues: Array.isArray(raw.issues) ? raw.issues : [],
      links: Array.isArray(raw.links) ? raw.links : [],
      window: raw.window,
      issueWindow: raw.issueWindow
    }
  } catch (err) {
    // 손상된 파일은 덮어쓰지 않도록 따로 보관한다.
    console.warn('[store] 데이터 파일을 읽지 못했습니다:', err)
    try {
      renameSync(file, `${file}.broken-${Date.now()}`)
    } catch {
      /* ignore */
    }
    return base
  }
}

function get(): StoreFile {
  if (!state) state = read()
  return state
}

function persist(): void {
  const file = filePath()
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(get(), null, 2), 'utf8')
  renameSync(tmp, file)
}

export const store = {
  /** 외부 일정(external)은 sync/manager 가 채운다. */
  data(): Omit<AppData, 'external' | 'google' | 'update'> {
    const { settings, calendars, events, projects, issues, links } = get()
    return { settings, calendars, events, projects, issues, links }
  },
  addCalendar(calendar: CalendarSource): CalendarSource[] {
    const s = get()
    s.calendars.push(calendar)
    persist()
    return s.calendars
  },
  /** 한 종류의 외부 캘린더 목록을 통째로 바꾼다. 이미 있던 캘린더의 표시 여부·색·이름은 유지한다. */
  replaceCalendars(kind: CalendarSource['kind'], next: CalendarSource[]): CalendarSource[] {
    const s = get()
    const old = new Map(s.calendars.filter((c) => c.kind === kind).map((c) => [c.id, c]))
    s.calendars = [
      ...s.calendars.filter((c) => c.kind !== kind),
      ...next.map((c) => {
        const prev = old.get(c.id)
        return prev ? { ...c, name: prev.name, color: prev.color, visible: prev.visible } : c
      })
    ]
    persist()
    return s.calendars
  },
  updateCalendar(patch: CalendarPatch): CalendarSource[] {
    const s = get()
    s.calendars = s.calendars.map((c) => (c.id === patch.id ? { ...c, ...patch } : c))
    persist()
    return s.calendars
  },
  /** 기본 로컬 캘린더는 지울 수 없다. */
  removeCalendar(id: string): CalendarSource[] {
    const s = get()
    if (id !== LOCAL_CALENDAR_ID) {
      s.calendars = s.calendars.filter((c) => c.id !== id)
      persist()
    }
    return s.calendars
  },
  settings(): Settings {
    return get().settings
  },
  updateSettings(patch: Partial<Settings>): Settings {
    const s = get()
    s.settings = { ...s.settings, ...patch }
    persist()
    return s.settings
  },
  saveEvent(event: CalendarEvent): CalendarEvent[] {
    const s = get()
    const i = s.events.findIndex((e) => e.id === event.id)
    if (i >= 0) s.events[i] = event
    else s.events.push(event)
    persist()
    return s.events
  },
  deleteEvent(id: string): CalendarEvent[] {
    const s = get()
    s.events = s.events.filter((e) => e.id !== id)
    persist()
    return s.events
  },
  issueData(): IssueData {
    const { projects, issues, links } = get()
    return { projects, issues, links }
  },
  saveProject(project: Project): IssueData {
    const s = get()
    const i = s.projects.findIndex((p) => p.id === project.id)
    if (i >= 0) {
      // 키와 번호 카운터는 이미 발급된 이슈 키와 어긋나지 않도록 바꾸지 않는다.
      const { key, nextNumber } = s.projects[i]
      s.projects[i] = { ...project, key, nextNumber }
    } else {
      s.projects.push({ ...project, key: project.key.toUpperCase(), nextNumber: 1 })
    }
    persist()
    return this.issueData()
  },
  saveIssue(issue: Issue): IssueData {
    putIssue(get(), issue, new Date().toISOString())
    persist()
    return this.issueData()
  },
  /** 이미 있는 이슈 여러 개를 한 번에 고친다(순서·상위 변경). 없는 id 는 건너뛴다. */
  saveIssues(issues: Issue[]): IssueData {
    const s = get()
    const now = new Date().toISOString()
    for (const issue of issues) if (s.issues.some((x) => x.id === issue.id)) putIssue(s, issue, now)
    persist()
    return this.issueData()
  },
  /** 프로젝트를 지우면 그 프로젝트의 이슈도 함께 지운다. */
  deleteProject(id: string): IssueData {
    const s = get()
    s.projects = s.projects.filter((p) => p.id !== id)
    s.issues = s.issues.filter((x) => x.projectId !== id)
    dropDanglingLinks(s)
    persist()
    return this.issueData()
  },
  deleteIssue(id: string): IssueData {
    const s = get()
    // 하위 이슈는 지우지 않고 상위 연결만 끊는다.
    s.issues = s.issues
      .filter((x) => x.id !== id)
      .map((x) => (x.parentId === id ? { ...x, parentId: undefined } : x))
    dropDanglingLinks(s)
    persist()
    return this.issueData()
  },
  /** 이슈 연결을 추가한다. 만들 수 없는 연결이면 이유와 함께 실패한다. */
  saveIssueLink(link: Omit<IssueLink, 'id'>): IssueData {
    const s = get()
    const error = validateLink(s.issues, s.links, link)
    if (error) throw new Error(LINK_ERROR_MESSAGE[error])
    s.links.push({ id: randomUUID(), type: link.type, fromId: link.fromId, toId: link.toId })
    // 이미 끝난 이슈의 중복으로 등록하면 바로 완료한다.
    if (link.type === 'duplicates' && s.issues.find((x) => x.id === link.toId)?.status === 'done') {
      closeDuplicates(s, link.toId, new Date().toISOString())
    }
    persist()
    return this.issueData()
  },
  deleteIssueLink(id: string): IssueData {
    const s = get()
    s.links = s.links.filter((l) => l.id !== id)
    persist()
    return this.issueData()
  },
  windowBounds(): WindowBounds | undefined {
    return get().window
  },
  setWindowBounds(bounds: WindowBounds): void {
    get().window = bounds
    persist()
  },
  issueWindowBounds(): WindowBounds | undefined {
    return get().issueWindow
  },
  setIssueWindowBounds(bounds: WindowBounds): void {
    get().issueWindow = bounds
    persist()
  }
}
