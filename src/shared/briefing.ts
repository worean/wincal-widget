import type { CalendarEvent, Issue, Project } from './types'
import { blockedIds } from './links'
import { rollupProject, type WbsOptions } from './wbs'

export interface ProjectSummary {
  project: Project
  /** 진척도에 들어가는 말단 이슈 수(하위 이슈가 있는 이슈와 하위가 없는 에픽 제외) */
  total: number
  /** 그중 완료된 수 */
  done: number
  /** 0~100 정수. 말단 이슈의 추정 시간 가중 평균(추정이 없으면 가중치 1). 이슈가 없으면 0 */
  progress: number
  /** 종료 목표일까지 남은 일수(오늘이 목표일이면 0, 지났으면 음수). 목표일이 없으면 undefined */
  daysLeft?: number
  /** 진척도가 기간 경과율보다 낮거나, 목표일이 지났는데 끝나지 않음 */
  delayed: boolean
}

export interface BriefingIssue {
  issue: Issue
  project: Project
  /** 끝나지 않은 차단 이슈가 있어 진행할 수 없음 */
  blocked?: boolean
  /** 오늘 완료한 이슈(완료 표시로 목록 끝에 남긴다) */
  done?: boolean
}

/**
 * 이슈 목록은 모두 우선순위 높은 순(같으면 기한 빠른 순, 키 번호순)이고,
 * 오늘 완료한 이슈는 같은 순서로 남은 이슈 뒤에 둔다.
 */
export interface Briefing {
  projects: ProjectSummary[]
  /** 기한이 지난 이슈 */
  overdue: BriefingIssue[]
  /** 오늘이 기한인 이슈 */
  dueToday: BriefingIssue[]
  /** 진행 중인 이슈 중 위 두 목록에 없는 것. 오늘 완료한 이슈 중 위 두 목록에 없는 것도 여기에 남는다. */
  doing: BriefingIssue[]
  /** 오늘에 걸친 달력 일정(종일 먼저, 시작 시각순). 이슈에서 만든 일정은 넣지 않는다. */
  events: CalendarEvent[]
}

const dayNumber = (date: string): number => {
  const [y, m, d] = date.split('-').map(Number)
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
}

/** ISO 시각(완료 시각 등)의 로컬 날짜 'YYYY-MM-DD'. 해석할 수 없으면 빈 문자열 */
const localDay = (iso: string): string => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const PRIORITY_ORDER ={ highest: 0, high: 1, medium: 2, low: 3, lowest: 4 }

function summarize(project: Project, issues: Issue[], today: string, opts: WbsOptions): ProjectSummary {
  // 진척도는 WBS 말단 이슈의 가중 평균(D-PLAN-02). 추정 시간이 없으면 완료 수 / 전체 수와 같다.
  const rollup = rollupProject(issues, project.id, opts)
  const { leafCount: total, leafDone: done, progress } = rollup
  const finished = total > 0 && done === total
  const summary: ProjectSummary = { project, total, done, progress, delayed: false }

  if (project.endDate) {
    const end = dayNumber(project.endDate)
    const now = dayNumber(today)
    summary.daysLeft = end - now
    if (!finished) {
      if (now > end) {
        summary.delayed = true
      } else if (project.startDate) {
        const start = dayNumber(project.startDate)
        const elapsed = end > start ? Math.min(1, Math.max(0, (now - start) / (end - start))) : 1
        summary.delayed = progress < Math.floor(elapsed * 100)
      }
    }
  }
  return summary
}

/**
 * 오늘 할 일 브리핑을 만든다. 규칙만으로 계산하며 저장하지 않는다.
 * @param today 'YYYY-MM-DD' (로컬 날짜)
 * @param events 달력 일정(이슈에서 변환된 일정이 섞여 있어도 걸러 낸다)
 */
export function buildBriefing(
  projects: Project[],
  issues: Issue[],
  events: CalendarEvent[],
  today: string,
  opts: WbsOptions = {}
): Briefing {
  const projectOf = new Map(projects.map((p) => [p.id, p]))
  const blocked = blockedIds(issues, opts.links ?? [])
  const isDone = (i: Issue): boolean => i.status === 'done'
  const wrap = (issue: Issue): BriefingIssue => ({
    issue,
    project: projectOf.get(issue.projectId)!,
    ...(isDone(issue) ? { done: true } : blocked.has(issue.id) ? { blocked: true } : {})
  })
  const byPriority = (a: Issue, b: Issue): number =>
    PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
    a.key.localeCompare(b.key, undefined, { numeric: true })

  // 끝나지 않은 이슈와, 오늘 완료해서 완료 표시로 남길 이슈. 백로그는 진행이 결정되지 않아 넣지 않는다.
  const shown = issues.filter(
    (i) =>
      i.type !== 'epic' &&
      i.status !== 'backlog' &&
      projectOf.has(i.projectId) &&
      (!isDone(i) || (i.completedAt !== undefined && localDay(i.completedAt) === today))
  )
  const sectionOf = (i: Issue): 'overdue' | 'dueToday' | 'doing' | undefined => {
    if (i.dueDate && i.dueDate < today) return 'overdue'
    if (i.dueDate === today) return 'dueToday'
    return i.status === 'todo' ? undefined : 'doing'
  }
  const section = (kind: ReturnType<typeof sectionOf>): BriefingIssue[] =>
    shown
      .filter((i) => sectionOf(i) === kind)
      .sort((a, b) => Number(isDone(a)) - Number(isDone(b)) || byPriority(a, b))
      .map(wrap)

  const todayEvents = events
    .filter((e) => {
      if (e.issue) return false
      if (e.allDay) return e.start <= today && e.end > today
      // 시간 일정: 오늘 0시 이후에 끝나고 내일 0시 전에 시작
      return e.start.slice(0, 10) <= today && e.end > `${today}T00:00`
    })
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start))

  return {
    projects: projects.map((p) => summarize(p, issues, today, opts)),
    overdue: section('overdue'),
    dueToday: section('dueToday'),
    doing: section('doing'),
    events: todayEvents
  }
}
