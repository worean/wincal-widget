import { describe, expect, it } from 'vitest'
import {
  blockedIds,
  duplicateIds,
  duplicatesToClose,
  linkFromRelation,
  linksOf,
  openBlockers,
  statusBlockReason,
  validateLink
} from './links'
import type { Issue, IssueLink, IssueLinkType } from './types'

const issue = (id: string, over: Partial<Issue> = {}): Issue => ({
  id,
  projectId: 'p1',
  key: `WCW-${id}`,
  type: 'task',
  title: id,
  status: 'todo',
  priority: 'medium',
  createdAt: '',
  updatedAt: '',
  ...over
})
const link = (type: IssueLinkType, fromId: string, toId: string): IssueLink => ({ id: `${type}:${fromId}>${toId}`, type, fromId, toId })

const issues = [issue('a'), issue('b'), issue('c', { status: 'done' }), issue('d', { projectId: 'p2' })]

describe('validateLink', () => {
  it('자기 자신, 없는 이슈, 이미 있는 연결을 거부한다', () => {
    expect(validateLink(issues, [], { type: 'blocks', fromId: 'a', toId: 'a' })).toBe('self')
    expect(validateLink(issues, [], { type: 'blocks', fromId: 'a', toId: 'gone' })).toBe('missing')
    expect(validateLink(issues, [link('blocks', 'a', 'b')], { type: 'blocks', fromId: 'a', toId: 'b' })).toBe('exists')
    // 관련됨은 방향이 없다.
    expect(validateLink(issues, [link('relates', 'a', 'b')], { type: 'relates', fromId: 'b', toId: 'a' })).toBe('exists')
  })
  it('종류가 다르면 같은 두 이슈를 다시 연결할 수 있고, 프로젝트가 달라도 된다', () => {
    expect(validateLink(issues, [link('relates', 'a', 'b')], { type: 'blocks', fromId: 'a', toId: 'b' })).toBeUndefined()
    expect(validateLink(issues, [], { type: 'blocks', fromId: 'a', toId: 'd' })).toBeUndefined()
  })
  it('서로를 차단하게 되는 연결을 거부한다(여러 단계 포함)', () => {
    const links = [link('blocks', 'a', 'b'), link('blocks', 'b', 'c')]
    expect(validateLink(issues, links, { type: 'blocks', fromId: 'b', toId: 'a' })).toBe('cycle')
    expect(validateLink(issues, links, { type: 'blocks', fromId: 'c', toId: 'a' })).toBe('cycle')
    expect(validateLink(issues, links, { type: 'blocks', fromId: 'a', toId: 'c' })).toBeUndefined()
  })
  it('한 이슈는 하나의 원본에만 중복으로 등록할 수 있다', () => {
    const links = [link('duplicates', 'a', 'b')]
    expect(validateLink(issues, links, { type: 'duplicates', fromId: 'a', toId: 'c' })).toBe('already-duplicate')
    expect(validateLink(issues, links, { type: 'duplicates', fromId: 'b', toId: 'a' })).toBe('cycle')
    expect(validateLink(issues, links, { type: 'duplicates', fromId: 'c', toId: 'b' })).toBeUndefined()
  })
})

describe('관계 보기', () => {
  it('이슈 쪽에서 본 관계로 바꾸고, 다시 연결로 되돌린다', () => {
    const links = [link('blocks', 'a', 'b'), link('duplicates', 'b', 'c'), link('relates', 'd', 'b'), link('blocks', 'gone', 'b')]
    expect(linksOf('b', issues, links).map((v) => `${v.relation} ${v.other.id}`)).toEqual(['blocked-by a', 'duplicates c', 'relates d'])
    expect(linksOf('c', issues, links).map((v) => `${v.relation} ${v.other.id}`)).toEqual(['duplicated-by b'])
    expect(linkFromRelation('b', 'blocked-by', 'a')).toEqual({ type: 'blocks', fromId: 'a', toId: 'b' })
    expect(linkFromRelation('b', 'blocks', 'a')).toEqual({ type: 'blocks', fromId: 'b', toId: 'a' })
    expect(linkFromRelation('b', 'duplicates', 'c')).toEqual({ type: 'duplicates', fromId: 'b', toId: 'c' })
  })
})

describe('차단', () => {
  const links = [link('blocks', 'a', 'b'), link('blocks', 'c', 'b'), link('blocks', 'c', 'a')]
  it('끝나지 않은 차단 이슈만 막는다', () => {
    expect(openBlockers('b', issues, links).map((i) => i.id)).toEqual(['a'])
    expect(openBlockers('a', issues, links)).toEqual([]) // c 는 완료
    expect([...blockedIds(issues, links)]).toEqual(['b'])
  })
  it('차단된 이슈는 진행 중·완료로 바꿀 수 없다', () => {
    expect(statusBlockReason(issues[1], 'todo', 'doing', issues, links)).toContain('WCW-a')
    expect(statusBlockReason(issues[1], 'todo', 'done', issues, links)).toContain('차단됨')
    expect(statusBlockReason(issues[1], 'doing', 'todo', issues, links)).toBeUndefined()
    // 이미 그 상태였다면 그대로 저장할 수 있다(다른 필드 편집).
    expect(statusBlockReason(issues[1], 'doing', 'doing', issues, links)).toBeUndefined()
    expect(statusBlockReason(issues[0], 'todo', 'done', issues, links)).toBeUndefined()
  })
  it('차단 이슈가 끝나면 풀린다', () => {
    const done = issues.map((i) => (i.id === 'a' ? { ...i, status: 'done' as const } : i))
    expect(statusBlockReason(done[1], 'todo', 'doing', done, links)).toBeUndefined()
    expect(blockedIds(done, links).size).toBe(0)
  })
})

describe('중복', () => {
  it('원본이 끝나면 끝나지 않은 중복(중복의 중복 포함)을 함께 닫는다', () => {
    const list = [issue('o'), issue('d1'), issue('d2', { status: 'done' }), issue('d3'), issue('x')]
    const links = [link('duplicates', 'd1', 'o'), link('duplicates', 'd2', 'o'), link('duplicates', 'd3', 'd1'), link('relates', 'x', 'o')]
    expect(duplicatesToClose('o', list, links).map((i) => i.id).sort()).toEqual(['d1', 'd3'])
    expect(duplicatesToClose('x', list, links)).toEqual([])
    expect([...duplicateIds(links)].sort()).toEqual(['d1', 'd2', 'd3'])
  })
})
