import { describe, expect, it } from 'vitest'
import { issuesToEvents } from './issues'
import type { Issue, Project } from './types'

const project = (over: Partial<Project> = {}): Project => ({
  id: 'p1',
  key: 'WCW',
  name: '위젯',
  color: '#0b8043',
  visible: true,
  nextNumber: 1,
  ...over
})

const issue = (over: Partial<Issue>): Issue => ({
  id: 'i1',
  projectId: 'p1',
  key: 'WCW-1',
  type: 'task',
  title: '작업',
  status: 'todo',
  priority: 'medium',
  createdAt: '',
  updatedAt: '',
  ...over
})

describe('issuesToEvents', () => {
  it('시작일과 기한이 있으면 그 기간의 종일 일정이 된다(종료는 exclusive)', () => {
    const [e] = issuesToEvents([project()], [issue({ startDate: '2026-12-28', dueDate: '2026-12-31' })])
    expect(e).toMatchObject({
      id: 'issue:i1',
      calendarId: 'issues:p1',
      allDay: true,
      start: '2026-12-28',
      end: '2027-01-01',
      color: '#0b8043',
      issue: { id: 'i1', key: 'WCW-1', done: false }
    })
  })

  it('날짜가 하나만 있으면 그 날 하루짜리 일정이 된다', () => {
    const events = issuesToEvents(
      [project()],
      [issue({ id: 'a', dueDate: '2026-12-30' }), issue({ id: 'b', startDate: '2026-02-28' })]
    )
    expect(events.map((e) => [e.start, e.end])).toEqual([
      ['2026-12-30', '2026-12-31'],
      ['2026-02-28', '2026-03-01']
    ])
  })

  it('시작일이 기한보다 늦게 입력돼도 기간을 바로잡는다', () => {
    const [e] = issuesToEvents([project()], [issue({ startDate: '2026-12-31', dueDate: '2026-12-29' })])
    expect([e.start, e.end]).toEqual(['2026-12-29', '2027-01-01'])
  })

  it('날짜 없는 이슈, 에픽, 표시를 끈 프로젝트의 이슈는 제외한다', () => {
    const issues = [
      issue({ id: 'a' }),
      issue({ id: 'b', type: 'epic', dueDate: '2026-12-30' }),
      issue({ id: 'c', projectId: 'p2', dueDate: '2026-12-30' })
    ]
    expect(issuesToEvents([project(), project({ id: 'p2', visible: false })], issues)).toEqual([])
  })

  it('완료된 이슈는 done 으로 표시한다', () => {
    const [e] = issuesToEvents([project()], [issue({ status: 'done', dueDate: '2026-12-30' })])
    expect(e.issue?.done).toBe(true)
  })
})
