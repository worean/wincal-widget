import { describe, expect, it } from 'vitest'
import { buildBriefing } from './briefing'
import type { CalendarEvent, Issue, Project } from './types'

const TODAY = '2026-12-29'

const project = (over: Partial<Project> = {}): Project => ({
  id: 'p1',
  key: 'WCW',
  name: '위젯',
  color: '#0b8043',
  visible: true,
  nextNumber: 1,
  ...over
})

let seq = 0
const issue = (over: Partial<Issue>): Issue => {
  seq++
  return {
    id: `i${seq}`,
    projectId: 'p1',
    key: `WCW-${seq}`,
    type: 'task',
    title: `작업 ${seq}`,
    status: 'todo',
    priority: 'medium',
    createdAt: '',
    updatedAt: '',
    ...over
  }
}

const event = (id: string, start: string, end: string): CalendarEvent => ({
  id,
  calendarId: 'local',
  title: id,
  allDay: !start.includes('T'),
  start,
  end
})

const ids = (list: { issue: Issue }[]): string[] => list.map((x) => x.issue.id)

describe('buildBriefing: 이슈 분류', () => {
  it('지연, 오늘 기한, 진행 중으로 나누고 한 이슈는 한 목록에만 들어간다', () => {
    const issues = [
      issue({ id: 'late', dueDate: '2026-12-27' }),
      issue({ id: 'lateDoing', dueDate: '2026-12-28', status: 'doing' }),
      issue({ id: 'today', dueDate: TODAY }),
      issue({ id: 'todayDoing', dueDate: TODAY, status: 'doing' }),
      issue({ id: 'doing', dueDate: '2027-01-03', status: 'doing' }),
      issue({ id: 'doingNoDue', status: 'doing' }),
      issue({ id: 'future', dueDate: '2027-01-03' }),
      issue({ id: 'doneLate', dueDate: '2026-12-20', status: 'done' })
    ]
    const b = buildBriefing([project()], issues, [], TODAY)
    expect(ids(b.overdue)).toEqual(['late', 'lateDoing'])
    expect(ids(b.dueToday)).toEqual(['today', 'todayDoing'])
    expect(ids(b.doing)).toEqual(['doing', 'doingNoDue'])
  })

  it('모든 목록은 우선순위가 높은 이슈가 먼저 오고, 같으면 기한이 빠른 순이다', () => {
    const issues = [
      issue({ id: 'low', dueDate: TODAY, priority: 'low' }),
      issue({ id: 'top', dueDate: TODAY, priority: 'highest' }),
      // 더 오래 지났어도 우선순위가 낮으면 뒤로 간다
      issue({ id: 'oldLowest', dueDate: '2026-12-01', priority: 'lowest' }),
      issue({ id: 'lateHigh', dueDate: '2026-12-28', priority: 'high' }),
      issue({ id: 'lateHighOlder', dueDate: '2026-12-20', priority: 'high' }),
      issue({ id: 'doingSoonLow', status: 'doing', dueDate: '2026-12-30', priority: 'low' }),
      issue({ id: 'doingNoDueHigh', status: 'doing', priority: 'high' }),
      issue({ id: 'doingLaterHigh', status: 'doing', dueDate: '2027-01-10', priority: 'high' })
    ]
    const b = buildBriefing([project()], issues, [], TODAY)
    expect(ids(b.dueToday)).toEqual(['top', 'low'])
    expect(ids(b.overdue)).toEqual(['lateHighOlder', 'lateHigh', 'oldLowest'])
    expect(ids(b.doing)).toEqual(['doingLaterHigh', 'doingNoDueHigh', 'doingSoonLow'])
  })

  it('오늘 완료한 이슈는 완료 표시로 각 목록의 끝에 남고, 그 전에 완료한 이슈는 빠진다', () => {
    const at = (y: number, m: number, d: number, h: number): string => new Date(y, m - 1, d, h).toISOString()
    const doneToday = { status: 'done' as const, completedAt: at(2026, 12, 29, 0) }
    const issues = [
      issue({ id: 'doneLateTop', dueDate: '2026-12-27', priority: 'highest', ...doneToday }),
      issue({ id: 'late', dueDate: '2026-12-28', priority: 'low' }),
      issue({ id: 'doneDueToday', dueDate: TODAY, ...doneToday }),
      issue({ id: 'doneNoDue', ...doneToday }),
      issue({ id: 'doneFuture', dueDate: '2027-01-05', status: 'done', completedAt: at(2026, 12, 29, 23) }),
      issue({ id: 'doing', status: 'doing', priority: 'lowest' }),
      issue({ id: 'doneYesterday', dueDate: TODAY, status: 'done', completedAt: at(2026, 12, 28, 23) }),
      issue({ id: 'doneNoTime', dueDate: TODAY, status: 'done' }),
      issue({ id: 'doneEpic', type: 'epic', dueDate: TODAY, ...doneToday })
    ]
    const b = buildBriefing([project()], issues, [], TODAY)
    expect(b.overdue.map((x) => [x.issue.id, Boolean(x.done)])).toEqual([['late', false], ['doneLateTop', true]])
    expect(b.dueToday.map((x) => [x.issue.id, Boolean(x.done)])).toEqual([['doneDueToday', true]])
    expect(b.doing.map((x) => [x.issue.id, Boolean(x.done)])).toEqual([['doing', false], ['doneFuture', true], ['doneNoDue', true]])
  })

  it('에픽과 프로젝트가 없는 이슈는 제외한다', () => {
    const issues = [issue({ type: 'epic', dueDate: TODAY }), issue({ projectId: 'gone', dueDate: TODAY })]
    expect(buildBriefing([project()], issues, [], TODAY).dueToday).toEqual([])
  })
})

describe('buildBriefing: 오늘 일정', () => {
  it('오늘에 걸친 일정만, 종일 먼저 시작 시각순으로 고른다', () => {
    const events = [
      event('afternoon', `${TODAY}T14:00`, `${TODAY}T15:00`),
      event('morning', `${TODAY}T09:00`, `${TODAY}T10:00`),
      event('allday', '2026-12-28', '2026-12-30'),
      event('overnight', '2026-12-28T22:00', `${TODAY}T01:00`),
      event('endedYesterday', '2026-12-27', TODAY),
      event('endedAtMidnight', '2026-12-28T22:00', `${TODAY}T00:00`),
      event('tomorrow', '2026-12-30T09:00', '2026-12-30T10:00'),
      { ...event('fromIssue', TODAY, '2026-12-30'), issue: { id: 'x', key: 'WCW-1', done: false } }
    ]
    const b = buildBriefing([], [], events, TODAY)
    expect(b.events.map((e) => e.id)).toEqual(['allday', 'overnight', 'morning', 'afternoon'])
  })
})

describe('buildBriefing: 프로젝트 요약', () => {
  const issues = [
    issue({ status: 'done' }),
    issue({}),
    issue({}),
    issue({}),
    issue({ type: 'epic' }),
    issue({ projectId: 'other', status: 'done' })
  ]

  it('진척도는 에픽을 뺀 이슈 중 완료 비율이다', () => {
    const [s] = buildBriefing([project()], issues, [], TODAY).projects
    expect(s).toMatchObject({ total: 4, done: 1, progress: 25, delayed: false })
    expect(s.daysLeft).toBeUndefined()
  })

  it('남은 기간을 계산하고, 진척도가 기간 경과율보다 낮으면 지연이다', () => {
    const half = project({ startDate: '2026-12-19', endDate: '2027-01-08' }) // 20일 중 10일 경과
    const [s] = buildBriefing([half], issues, [], TODAY).projects
    expect(s).toMatchObject({ daysLeft: 10, delayed: true })

    const early = project({ startDate: '2026-12-27', endDate: '2027-01-16' }) // 20일 중 2일 경과
    expect(buildBriefing([early], issues, [], TODAY).projects[0].delayed).toBe(false)
  })

  it('목표일이 지났는데 끝나지 않았으면 지연, 모두 끝났으면 지연이 아니다', () => {
    const past = project({ endDate: '2026-12-20' })
    expect(buildBriefing([past], issues, [], TODAY).projects[0]).toMatchObject({ daysLeft: -9, delayed: true })
    const allDone = [issue({ status: 'done' })]
    expect(buildBriefing([past], allDone, [], TODAY).projects[0].delayed).toBe(false)
  })

  it('추정 시간이 있으면 진척도는 추정 시간 가중 평균이다(없으면 가중치 1)', () => {
    const weighted = [
      issue({ status: 'done', estimateHours: 6 }),
      issue({ estimateHours: 2 }),
      issue({ status: 'done' }),
      issue({})
    ]
    // (6 + 1) / (6 + 2 + 1 + 1) = 70%
    expect(buildBriefing([project()], weighted, [], TODAY).projects[0]).toMatchObject({ total: 4, done: 2, progress: 70 })
  })

  it('하위 이슈가 있는 이슈는 세지 않고 말단 이슈로만 계산한다', () => {
    const tree = [
      issue({ id: 'epic', type: 'epic' }),
      issue({ id: 'story', type: 'story', parentId: 'epic', status: 'done' }),
      issue({ type: 'subtask', parentId: 'story', status: 'done' }),
      issue({ type: 'subtask', parentId: 'story' }),
      issue({ parentId: 'epic' })
    ]
    // 말단: 하위 일감 2개 + 일감 1개. 상위 스토리의 상태(완료)는 반영하지 않는다.
    expect(buildBriefing([project()], tree, [], TODAY).projects[0]).toMatchObject({ total: 3, done: 1, progress: 33 })
  })

  it('가중 진척도가 기간 경과율보다 낮으면 지연이고, 반올림으로 100%가 돼도 남은 이슈가 있으면 끝난 것이 아니다', () => {
    const half = project({ startDate: '2026-12-19', endDate: '2027-01-08' }) // 50% 경과
    const ahead = [issue({ status: 'done', estimateHours: 8 }), issue({ estimateHours: 2 })]
    expect(buildBriefing([half], ahead, [], TODAY).projects[0]).toMatchObject({ progress: 80, delayed: false })
    const behind = [issue({ status: 'done', estimateHours: 2 }), issue({ estimateHours: 8 })]
    expect(buildBriefing([half], behind, [], TODAY).projects[0]).toMatchObject({ progress: 20, delayed: true })

    const past = project({ endDate: '2026-12-20' })
    const almost = [issue({ status: 'done', estimateHours: 999 }), issue({ estimateHours: 1 })]
    expect(buildBriefing([past], almost, [], TODAY).projects[0]).toMatchObject({ progress: 100, delayed: true })
  })

  it('이슈가 없는 프로젝트는 진척도 0%', () => {
    expect(buildBriefing([project()], [], [], TODAY).projects[0]).toMatchObject({ total: 0, progress: 0 })
  })
})
