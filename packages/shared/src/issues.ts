import type { CalendarEvent, Issue, IssuePriority, IssueStatus, IssueType, Project } from './types'

export const ISSUE_TYPE_LABEL: Record<IssueType, string> = {
  epic: '에픽',
  story: '스토리',
  task: '일감',
  bug: '버그',
  subtask: '하위 일감'
}

export const ISSUE_STATUS_LABEL: Record<IssueStatus, string> = {
  backlog: '백로그',
  todo: '할 일',
  doing: '진행 중',
  done: '완료'
}

export const ISSUE_PRIORITY_LABEL: Record<IssuePriority, string> = {
  highest: '매우 높음',
  high: '높음',
  medium: '보통',
  low: '낮음',
  lowest: '매우 낮음'
}

export const issueCalendarId = (projectId: string): string => `issues:${projectId}`

/** 'YYYY-MM-DD' 의 다음 날 */
function nextDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d + 1))
  return next.toISOString().slice(0, 10)
}

/**
 * 이슈를 달력에 그릴 종일 일정으로 바꾼다(저장하지 않는 표시용 데이터).
 *  - 시작일·기한이 모두 있으면 그 기간, 하나만 있으면 그 날 하루.
 *  - 날짜가 없는 이슈, 숨긴 유형의 이슈, 표시를 끈 프로젝트의 이슈는 제외한다(유형과 프로젝트는 함께 만족해야 한다).
 *  - hiddenTypes 를 주지 않으면 에픽만 숨긴다.
 */
export function issuesToEvents(
  projects: Project[],
  issues: Issue[],
  hiddenTypes: readonly IssueType[] = ['epic']
): CalendarEvent[] {
  const visible = new Map(projects.filter((p) => p.visible).map((p) => [p.id, p]))
  const events: CalendarEvent[] = []
  for (const issue of issues) {
    const project = visible.get(issue.projectId)
    if (!project || hiddenTypes.includes(issue.type)) continue
    const first = issue.startDate ?? issue.dueDate
    const last = issue.dueDate ?? issue.startDate
    if (!first || !last) continue
    const [start, end] = first <= last ? [first, last] : [last, first]
    events.push({
      id: `issue:${issue.id}`,
      calendarId: issueCalendarId(project.id),
      title: issue.title,
      allDay: true,
      start,
      end: nextDay(end),
      color: project.color,
      issue: { id: issue.id, key: issue.key, done: issue.status === 'done' }
    })
  }
  return events
}
