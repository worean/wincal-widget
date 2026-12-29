import { describe, expect, it } from 'vitest'
import { DEFAULT_ISSUE_HIERARCHY, type Issue, type Project } from '../../shared/types'
import {
  dateToDay,
  dayToDate,
  diffById,
  hierarchyFromPairs,
  hierarchyToPairs,
  issueFromRow,
  issueNumber,
  issueToFields,
  linkTypeFromDb,
  linkTypeToDb,
  priorityFromDb,
  projectFromRow,
  projectToRow,
  statusFromDb,
  typeFromDb
} from './issueMap'

const issue = (over: Partial<Issue> = {}): Issue => ({
  id: 'i1',
  projectId: 'p1',
  key: 'WCW-12',
  type: 'task',
  title: '주간 보기',
  status: 'todo',
  priority: 'medium',
  createdAt: '2026-12-01T03:04:05.678Z',
  updatedAt: '2026-12-02T03:04:05.678Z',
  ...over
})

const refs = { projectUid: 'p1', projectKey: 'WCW', typeKey: 'task', status: { key: 'todo', category: 'TODO' }, priorityKey: 'medium', parentUid: null }

describe('날짜 변환', () => {
  it("'YYYY-MM-DD' 는 그 날짜의 UTC 자정으로 저장하고 같은 날짜로 돌아온다", () => {
    const date = dayToDate('2026-12-30')!
    expect(date.toISOString()).toBe('2026-12-30T00:00:00.000Z')
    expect(dateToDay(date)).toBe('2026-12-30')
  })
  it('값이 없으면 null/undefined', () => {
    expect(dayToDate(undefined)).toBeNull()
    expect(dateToDay(null)).toBeUndefined()
  })
  it('해석할 수 없는 날짜는 저장하지 않고 오류로 알린다', () => {
    expect(() => dayToDate('내일')).toThrow()
  })
})

describe('프로젝트 변환', () => {
  it('모든 값이 왕복 후 그대로다', () => {
    const p: Project = { id: 'p1', key: 'WCW', name: '위젯', color: '#0b8043', visible: false, nextNumber: 7, startDate: '2026-12-01', endDate: '2026-12-31' }
    expect(projectFromRow(projectToRow(p))).toEqual(p)
  })
  it('기간이 없는 프로젝트는 기간 키를 두지 않는다', () => {
    const p: Project = { id: 'p2', key: 'DOC', name: '문서', color: '#8e24aa', visible: true, nextNumber: 1 }
    const back = projectFromRow(projectToRow(p))
    expect(back).toEqual(p)
    expect('startDate' in back).toBe(false)
  })
})

describe('이슈 변환', () => {
  it('모든 값이 왕복 후 그대로다', () => {
    const full = issue({
      description: '설명',
      status: 'done',
      startDate: '2026-12-10',
      dueDate: '2026-12-20',
      parentId: 'i0',
      estimateHours: 3.5,
      spentHours: 0,
      order: 2,
      completedAt: '2026-12-19T10:00:00.000Z'
    })
    const back = issueFromRow(issueToFields(full), { ...refs, status: { key: 'done', category: 'DONE' }, parentUid: 'i0' })
    expect(back).toEqual(full)
  })
  it('값이 없는 칸은 키 자체가 없다', () => {
    const back = issueFromRow(issueToFields(issue()), refs)
    expect(back).toEqual(issue())
    expect(Object.keys(back)).not.toContain('parentId')
    expect(Object.keys(back)).not.toContain('dueDate')
  })
  it('키의 번호를 저장하고 프로젝트 키와 합쳐 되살린다', () => {
    expect(issueToFields(issue()).issueNumber).toBe(12)
    expect(issueNumber('A-B-3')).toBe(3)
    expect(() => issueNumber('WCW-x')).toThrow()
  })
  it('완료가 아닌 이슈에는 완료 시각을 돌려주지 않는다', () => {
    const fields = { ...issueToFields(issue()), actualEndDate: new Date('2026-12-19T10:00:00.000Z') }
    expect(issueFromRow(fields, refs).completedAt).toBeUndefined()
  })
  it('생성 시각이 비어 있으면(예전 데이터) 저장할 때의 시각으로 채운다', () => {
    const fields = issueToFields(issue({ createdAt: '', updatedAt: '' }))
    expect(Number.isNaN(fields.createdAt.getTime())).toBe(false)
    expect(fields.updatedAt).toEqual(fields.createdAt)
  })
})

describe('분류 값', () => {
  it('앱이 아는 key 는 그대로 읽는다', () => {
    expect(statusFromDb({ key: 'backlog', category: 'BACKLOG' })).toBe('backlog')
    expect(typeFromDb('bug')).toBe('bug')
    expect(priorityFromDb('highest')).toBe('highest')
  })
  it('앱이 모르는 상태는 분류로 읽는다', () => {
    expect(statusFromDb({ key: null, category: 'IN_PROGRESS' })).toBe('doing')
    expect(statusFromDb({ key: 'review', category: 'DONE' })).toBe('done')
    expect(statusFromDb({ key: null, category: '?' })).toBe('todo')
  })
  it('앱이 모르는 유형·우선순위는 기본값으로 읽는다', () => {
    expect(typeFromDb(null)).toBe('task')
    expect(priorityFromDb('urgent')).toBe('medium')
  })
  it('연결 종류', () => {
    expect(linkTypeToDb('blocks')).toBe('BLOCKS')
    expect(linkTypeFromDb('RELATES_TO')).toBe('relates')
    expect(linkTypeFromDb('DUPLICATES')).toBe('duplicates')
    expect(linkTypeFromDb('IS_BLOCKED_BY')).toBe('relates')
  })
})

describe('유형 구조', () => {
  it('쌍으로 펴고 다시 모으면 그대로다', () => {
    const pairs = hierarchyToPairs(DEFAULT_ISSUE_HIERARCHY)
    expect(pairs).toHaveLength(8)
    expect(hierarchyFromPairs(pairs)).toEqual(DEFAULT_ISSUE_HIERARCHY)
  })
  it('겹친 쌍과 모르는 유형은 버린다', () => {
    expect(hierarchyToPairs({ ...DEFAULT_ISSUE_HIERARCHY, bug: ['subtask', 'subtask'] }).filter(([p]) => p === 'bug')).toEqual([['bug', 'subtask']])
    expect(hierarchyFromPairs([['epic', 'task'], [null, 'task'], ['epic', 'custom']]).epic).toEqual(['task'])
  })
})

describe('diffById', () => {
  const a = { id: 'a', v: 1 }
  const b = { id: 'b', v: 1 }
  it('새로 생긴 것, 달라진 것, 없어진 것을 나눈다', () => {
    expect(diffById([a, b], [{ id: 'a', v: 2 }, { id: 'c', v: 1 }])).toEqual({ added: [{ id: 'c', v: 1 }], changed: [{ id: 'a', v: 2 }], removed: ['b'] })
  })
  it('값이 undefined 인 키는 없는 것과 같다', () => {
    expect(diffById<{ id: string; v: number; x?: number }>([a], [{ id: 'a', v: 1, x: undefined }])).toEqual({ added: [], changed: [], removed: [] })
  })
})
