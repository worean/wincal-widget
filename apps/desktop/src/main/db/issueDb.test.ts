import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_ISSUE_HIERARCHY, type Issue, type IssueData, type Project } from '@shared/types'
import { openIssueDb, type IssueDb } from './issueDb'

// 실제 SQLite 파일에 Prisma 로 읽고 쓴다(임시 폴더).
const migrations = join(import.meta.dirname, '..', '..', '..', 'prisma', 'migrations')
const EMPTY: IssueData = { projects: [], issues: [], links: [] }

const project = (over: Partial<Project> = {}): Project => ({ id: 'p1', key: 'WCW', name: '위젯', color: '#0b8043', visible: true, nextNumber: 4, ...over })
const issue = (id: string, n: number, over: Partial<Issue> = {}): Issue => ({
  id,
  projectId: 'p1',
  key: `WCW-${n}`,
  type: 'task',
  title: `이슈 ${n}`,
  status: 'todo',
  priority: 'medium',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...over
})

let dir: string
let db: IssueDb

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'wincal-db-test-'))
  db = await openIssueDb(join(dir, 'wincal.db'), migrations)
})
afterEach(async () => {
  await db.close()
  rmSync(dir, { recursive: true, force: true })
})

const base = (): IssueData => ({
  projects: [project()],
  issues: [
    issue('e1', 1, { type: 'epic' }),
    issue('t1', 2, { parentId: 'e1', status: 'doing', dueDate: '2026-12-31', estimateHours: 2, order: 0 }),
    issue('b1', 3, { type: 'bug', status: 'backlog', priority: 'high', description: '건의 사항' })
  ],
  links: [{ id: 'l1', type: 'blocks', fromId: 't1', toId: 'b1' }]
})

describe('일감 DB', () => {
  it('새 DB 는 비어 있고 기본 유형 구조를 갖는다', async () => {
    const { data, hierarchy } = await db.load()
    expect(data).toEqual(EMPTY)
    expect(hierarchy).toEqual(DEFAULT_ISSUE_HIERARCHY)
  })

  it('저장한 내용을 그대로 다시 읽는다(상위 연결, 백로그 상태, 연결 포함)', async () => {
    await db.save(EMPTY, base())
    expect((await db.load()).data).toEqual(base())
  })

  it('파일을 닫고 다시 열어도 남아 있고, 마이그레이션을 다시 적용하지 않는다', async () => {
    await db.save(EMPTY, base())
    await db.close()
    db = await openIssueDb(join(dir, 'wincal.db'), migrations)
    expect((await db.load()).data).toEqual(base())
  })

  it('바뀐 이슈만 고친다: 상태·상위·기한', async () => {
    const prev = base()
    await db.save(EMPTY, prev)
    const next = structuredClone(prev)
    next.issues[1] = { ...next.issues[1], status: 'done', completedAt: '2026-12-20T01:00:00.000Z', updatedAt: '2026-12-20T01:00:00.000Z' }
    delete next.issues[1].parentId
    delete next.issues[1].dueDate
    await db.save(prev, next)
    expect((await db.load()).data).toEqual(next)
  })

  it('새 이슈끼리의 상하위를 한 번에 저장한다(하위가 목록에서 먼저 와도)', async () => {
    const prev: IssueData = { projects: [project()], issues: [], links: [] }
    await db.save(EMPTY, prev)
    const next: IssueData = { ...prev, issues: [issue('c1', 2, { type: 'subtask', parentId: 't9' }), issue('t9', 1)] }
    await db.save(prev, next)
    const loaded = (await db.load()).data.issues
    expect(loaded.find((i) => i.id === 'c1')?.parentId).toBe('t9')
  })

  it('이슈를 지우면 걸린 연결이 지워지고 하위 이슈는 상위 연결만 끊긴다', async () => {
    const prev = base()
    await db.save(EMPTY, prev)
    // store 가 하는 것처럼 메모리에서 먼저 정리한 모양
    const next: IssueData = {
      projects: prev.projects,
      issues: [prev.issues[1], prev.issues[2]].map((i) => (i.parentId === 'e1' ? (({ parentId: _drop, ...rest }) => rest)(i) : i)),
      links: prev.links
    }
    await db.save(prev, next)
    expect((await db.load()).data).toEqual(next)
    // 연결의 한쪽 이슈를 지우면 연결도 사라진다
    const last: IssueData = { ...next, issues: [next.issues[0]], links: [] }
    await db.save(next, last)
    expect((await db.load()).data).toEqual(last)
  })

  it('프로젝트를 지우면 그 이슈와 연결도 지워진다', async () => {
    const prev = base()
    await db.save(EMPTY, prev)
    await db.save(prev, EMPTY)
    expect((await db.load()).data).toEqual(EMPTY)
  })

  it('저장이 실패하면 아무것도 바뀌지 않는다', async () => {
    const prev = base()
    await db.save(EMPTY, prev)
    // 같은 번호의 이슈(프로젝트 안에서 번호는 하나뿐이어야 한다)와 새 이슈를 함께 저장하려 한다
    const next: IssueData = { ...prev, issues: [...prev.issues, issue('ok', 4), issue('dup', 2)] }
    await expect(db.save(prev, next)).rejects.toThrow()
    expect((await db.load()).data).toEqual(prev)
  })

  it('유형 구조를 바꿔 저장하고 다시 읽는다', async () => {
    const custom = { ...DEFAULT_ISSUE_HIERARCHY, bug: ['subtask' as const], task: [] }
    await db.saveHierarchy(custom)
    expect((await db.load()).hierarchy).toEqual(custom)
  })
})
