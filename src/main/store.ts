import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  DEFAULT_CALENDARS,
  DEFAULT_SETTINGS,
  type AppData,
  type CalendarEvent,
  type Issue,
  type IssueData,
  type Project,
  type Settings
} from '../shared/types'

export interface WindowBounds {
  x: number
  y: number
  width: number
  height: number
}

interface StoreFile extends AppData {
  window?: WindowBounds
}

const filePath = (): string => join(app.getPath('userData'), 'wincal-data.json')

let state: StoreFile | null = null

function read(): StoreFile {
  const base: StoreFile = {
    settings: { ...DEFAULT_SETTINGS },
    calendars: DEFAULT_CALENDARS.map((c) => ({ ...c })),
    events: [],
    projects: [],
    issues: []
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
      window: raw.window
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
  data(): AppData {
    const { settings, calendars, events, projects, issues } = get()
    return { settings, calendars, events, projects, issues }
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
    const { projects, issues } = get()
    return { projects, issues }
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
    const s = get()
    const now = new Date().toISOString()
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
    if (next.status === 'done') next.completedAt = prev?.completedAt ?? now
    else delete next.completedAt
    if (prev) s.issues[i] = next
    else s.issues.push(next)
    persist()
    return this.issueData()
  },
  deleteIssue(id: string): IssueData {
    const s = get()
    // 하위 이슈는 지우지 않고 상위 연결만 끊는다.
    s.issues = s.issues
      .filter((x) => x.id !== id)
      .map((x) => (x.parentId === id ? { ...x, parentId: undefined } : x))
    persist()
    return this.issueData()
  },
  windowBounds(): WindowBounds | undefined {
    return get().window
  },
  setWindowBounds(bounds: WindowBounds): void {
    get().window = bounds
    persist()
  }
}
