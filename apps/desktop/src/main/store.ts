import { app, dialog } from 'electron'
import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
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
  type IssueHierarchy,
  type IssueLink,
  type Project,
  type Settings
} from '@shared/types'
import { duplicatesToClose, LINK_ERROR_MESSAGE, statusBlockReason, validateLink } from '@shared/links'
import { validateParent } from '@shared/wbs'
import { openIssueDb, type IssueDb } from './db/issueDb'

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
const dbPath = (): string => join(app.getPath('userData'), 'wincal.db')
/** 설치본에서는 resources 폴더에, 개발 실행에서는 저장소의 prisma 폴더에 있다(apps/desktop/electron-builder.yml extraResources). */
const migrationsPath = (): string => join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'prisma', 'migrations')

let state: StoreFile | null = null

/**
 * 일감 데이터(프로젝트·이슈·연결·유형 구조)는 DB(wincal.db)에 저장한다(D-ISS-04, D-ISS-08).
 * 읽기는 메모리의 state 에서 하고, 바꿀 때마다 바뀐 것만 DB 에 쓴다. 나머지(설정, 캘린더, 로컬 일정, 창 위치)는 JSON 파일이다.
 */
let db: IssueDb | null = null
/** DB 를 열지 못했을 때의 이유. 일감을 바꾸려 하면 이 이유로 실패한다. */
let dbError: string | undefined
/**
 * DB 를 쓰기 전 버전이 JSON 파일에 저장한 일감 데이터. DB 로 옮기기 전까지 들고 있다가 JSON 을 다시 쓸 때 그대로 돌려놓는다
 * (옮기지 못했는데 파일에서 사라지는 일을 막는다).
 */
let legacy: IssueData | null = null
/** 일감을 바꾸는 작업은 한 번에 하나씩 순서대로 한다(메모리와 DB 가 어긋나지 않게). */
let queue: Promise<unknown> = Promise.resolve()

const cloneIssueData = (s: IssueData): IssueData => structuredClone({ projects: s.projects, issues: s.issues, links: s.links })

/** 일감을 바꾸고 DB 에 쓴다. DB 에 쓰지 못하면 메모리를 바꾸기 전으로 되돌리고 실패한다. */
function mutateIssues(change: (s: StoreFile) => void): Promise<IssueData> {
  const run = async (): Promise<IssueData> => {
    if (!db) throw new Error('일감 데이터베이스를 열지 못해 저장할 수 없습니다. ' + (dbError ?? ''))
    const s = get()
    const prev = cloneIssueData(s)
    try {
      change(s)
      await db.save(prev, s)
    } catch (err) {
      Object.assign(s, prev)
      throw err
    }
    return { projects: s.projects, issues: s.issues, links: s.links }
  }
  const result = queue.then(run, run)
  queue = result.catch(() => undefined)
  return result
}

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
    if (Array.isArray(raw.projects) || Array.isArray(raw.issues)) {
      legacy = {
        projects: Array.isArray(raw.projects) ? raw.projects : [],
        issues: Array.isArray(raw.issues) ? raw.issues : [],
        links: Array.isArray(raw.links) ? raw.links : []
      }
    }
    return {
      settings: { ...DEFAULT_SETTINGS, ...raw.settings },
      calendars: raw.calendars?.length ? raw.calendars : base.calendars,
      events: Array.isArray(raw.events) ? raw.events : [],
      // 일감은 DB 에서 읽는다(init). 예전 버전이 여기에 저장한 것이 있으면 DB 로 옮길 때까지 따로 들고 있는다.
      projects: [],
      issues: [],
      links: [],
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
  // 일감은 DB 에 있으므로 JSON 에 쓰지 않는다. 아직 DB 로 옮기지 못한 예전 데이터만 그대로 둔다.
  const { projects: _p, issues: _i, links: _l, ...rest } = get()
  writeFileSync(tmp, JSON.stringify(legacy ? { ...rest, ...legacy } : rest, null, 2), 'utf8')
  renameSync(tmp, file)
}

/** 예전 버전의 JSON 일감 데이터를 DB 로 옮긴다. 옮기기 전의 파일은 사본으로 남긴다. */
async function importLegacy(s: StoreFile, target: IssueDb, data: IssueData): Promise<void> {
  const file = filePath()
  if (existsSync(file)) copyFileSync(file, file + '.before-db')
  await target.save({ projects: [], issues: [], links: [] }, data)
  await target.saveHierarchy(s.settings.issueHierarchy)
  console.log(`[store] JSON 의 일감 데이터를 DB 로 옮겼습니다: 프로젝트 ${data.projects.length}, 이슈 ${data.issues.length}, 연결 ${data.links.length}`)
}

export const store = {
  /**
   * DB 를 열어 일감 데이터를 메모리에 올린다. 다른 함수를 쓰기 전에 한 번 부른다.
   * DB 를 열지 못해도 앱은 뜬다(달력은 동작한다). 일감은 비어 보이고, 바꾸려 하면 이유와 함께 실패한다.
   */
  async init(): Promise<void> {
    const s = get()
    try {
      mkdirSync(dirname(dbPath()), { recursive: true })
      const opened = await openIssueDb(dbPath(), migrationsPath())
      let loaded = await opened.load()
      if (legacy) {
        // DB 가 비어 있을 때만 옮긴다. 이미 데이터가 있으면 DB 가 최신이므로 예전 파일의 내용은 사본으로만 남긴다.
        if (loaded.data.projects.length === 0 && loaded.data.issues.length === 0) {
          await importLegacy(s, opened, legacy)
          loaded = await opened.load()
        } else if (existsSync(filePath())) {
          copyFileSync(filePath(), filePath() + '.before-db')
        }
        legacy = null
        Object.assign(s, loaded.data)
        s.settings = { ...s.settings, issueHierarchy: loaded.hierarchy }
        persist()
      } else {
        Object.assign(s, loaded.data)
        s.settings = { ...s.settings, issueHierarchy: loaded.hierarchy }
      }
      db = opened
    } catch (err) {
      dbError = err instanceof Error ? err.message : String(err)
      console.error('[store] 일감 데이터베이스를 열지 못했습니다:', err)
      dialog.showErrorBox('WinCal 위젯', '일감 데이터베이스를 열지 못했습니다. 달력은 계속 쓸 수 있지만 일감은 보이지 않고 저장되지 않습니다.\n\n' + dbError)
    }
  },
  /** 유형 구조를 DB 에 쓴다(설정의 issueHierarchy 가 바뀌었을 때). */
  async saveHierarchy(hierarchy: IssueHierarchy): Promise<void> {
    if (!db) throw new Error('일감 데이터베이스를 열지 못해 저장할 수 없습니다. ' + (dbError ?? ''))
    await db.saveHierarchy(hierarchy)
  },
  /** DB 에 실제로 저장된 일감 데이터를 다시 읽는다(화면 검증용). */
  async readSavedIssues(): Promise<IssueData | null> {
    return db ? (await db.load()).data : null
  },
  async close(): Promise<void> {
    await db?.close()
    db = null
  },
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
  saveProject(project: Project): Promise<IssueData> {
    return mutateIssues((s) => {
      const i = s.projects.findIndex((p) => p.id === project.id)
      if (i >= 0) {
        // 키와 번호 카운터는 이미 발급된 이슈 키와 어긋나지 않도록 바꾸지 않는다.
        const { key, nextNumber } = s.projects[i]
        s.projects[i] = { ...project, key, nextNumber }
      } else {
        s.projects.push({ ...project, key: project.key.toUpperCase(), nextNumber: 1 })
      }
    })
  },
  saveIssue(issue: Issue): Promise<IssueData> {
    return mutateIssues((s) => putIssue(s, issue, new Date().toISOString()))
  },
  /** 이미 있는 이슈 여러 개를 한 번에 고친다(순서·상위 변경). 없는 id 는 건너뛴다. */
  saveIssues(issues: Issue[]): Promise<IssueData> {
    return mutateIssues((s) => {
      const now = new Date().toISOString()
      for (const issue of issues) if (s.issues.some((x) => x.id === issue.id)) putIssue(s, issue, now)
    })
  },
  /** 프로젝트를 지우면 그 프로젝트의 이슈도 함께 지운다. */
  deleteProject(id: string): Promise<IssueData> {
    return mutateIssues((s) => {
      s.projects = s.projects.filter((p) => p.id !== id)
      s.issues = s.issues.filter((x) => x.projectId !== id)
      dropDanglingLinks(s)
    })
  },
  deleteIssue(id: string): Promise<IssueData> {
    return mutateIssues((s) => {
      // 하위 이슈는 지우지 않고 상위 연결만 끊는다.
      s.issues = s.issues
        .filter((x) => x.id !== id)
        .map((x) => (x.parentId === id ? { ...x, parentId: undefined } : x))
      dropDanglingLinks(s)
    })
  },
  /** 이슈 연결을 추가한다. 만들 수 없는 연결이면 이유와 함께 실패한다. */
  saveIssueLink(link: Omit<IssueLink, 'id'>): Promise<IssueData> {
    return mutateIssues((s) => {
      const error = validateLink(s.issues, s.links, link)
      if (error) throw new Error(LINK_ERROR_MESSAGE[error])
      s.links.push({ id: randomUUID(), type: link.type, fromId: link.fromId, toId: link.toId })
      // 이미 끝난 이슈의 중복으로 등록하면 바로 완료한다.
      if (link.type === 'duplicates' && s.issues.find((x) => x.id === link.toId)?.status === 'done') {
        closeDuplicates(s, link.toId, new Date().toISOString())
      }
    })
  },
  deleteIssueLink(id: string): Promise<IssueData> {
    return mutateIssues((s) => {
      s.links = s.links.filter((l) => l.id !== id)
    })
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
