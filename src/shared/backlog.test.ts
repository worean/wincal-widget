import { describe, expect, it } from 'vitest'
import { buildBriefing } from './briefing'
import { statusBlockReason } from './links'
import type { Issue, IssueLink, Project } from './types'
import { rollupProject } from './wbs'

// 백로그(R-ISS-17): 진행할지 정해지지 않은 이슈라 진척도와 브리핑에 넣지 않는다.
const project: Project = { id: 'p1', key: 'WCW', name: '위젯', color: '#000', visible: true, nextNumber: 9 }
const issue = (id: string, n: number, over: Partial<Issue> = {}): Issue => ({
  id,
  projectId: 'p1',
  key: `WCW-${n}`,
  type: 'task',
  title: id,
  status: 'todo',
  priority: 'medium',
  createdAt: '',
  updatedAt: '',
  ...over
})

describe('백로그', () => {
  it('진척도 계산에서 빠진다', () => {
    const issues = [issue('a', 1, { status: 'done' }), issue('b', 2), issue('c', 3, { status: 'backlog' })]
    const rollup = rollupProject(issues, 'p1')
    expect([rollup.leafDone, rollup.leafCount, rollup.progress]).toEqual([1, 2, 50])
  })
  it('할 일로 바꾸면 진척도에 들어간다', () => {
    const issues = [issue('a', 1, { status: 'done' }), issue('b', 2), issue('c', 3, { status: 'todo' })]
    expect(rollupProject(issues, 'p1').leafCount).toBe(3)
  })
  it('추정 시간은 합계에 남는다', () => {
    expect(rollupProject([issue('c', 3, { status: 'backlog', estimateHours: 4 })], 'p1').estimateHours).toBe(4)
  })
  it('기한이 지났거나 오늘이어도 브리핑에 나오지 않는다', () => {
    const issues = [
      issue('late', 1, { status: 'backlog', dueDate: '2026-12-01' }),
      issue('today', 2, { status: 'backlog', dueDate: '2026-12-30' }),
      issue('real', 3, { dueDate: '2026-12-01' })
    ]
    const briefing = buildBriefing([project], issues, [], '2026-12-30')
    expect(briefing.overdue.map((b) => b.issue.id)).toEqual(['real'])
    expect(briefing.dueToday).toEqual([])
  })
  it('차단된 이슈도 백로그로는 옮길 수 있다', () => {
    const issues = [issue('blocker', 1), issue('target', 2)]
    const links: IssueLink[] = [{ id: 'l', type: 'blocks', fromId: 'blocker', toId: 'target' }]
    expect(statusBlockReason(issues[1], 'todo', 'backlog', issues, links)).toBeUndefined()
    expect(statusBlockReason(issues[1], 'backlog', 'doing', issues, links)).toBeDefined()
  })
})
