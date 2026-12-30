import { describe, expect, it } from 'vitest'
import type { Issue } from '@shared/types'
import { buildListRows, parentIds, type ListTreeOptions } from './listTree'

const issue = (id: string, parentId?: string, over: Partial<Issue> = {}): Issue => ({
  id,
  projectId: 'p1',
  key: `T-${id}`,
  type: 'task',
  title: id,
  status: 'todo',
  priority: 'medium',
  createdAt: '',
  updatedAt: '',
  ...(parentId ? { parentId } : {}),
  ...over
})

const byId = (a: Issue, b: Issue): number => a.id.localeCompare(b.id)
const options = (over: Partial<ListTreeOptions> = {}): ListTreeOptions => ({
  match: () => true,
  compare: byId,
  collapsed: new Set(),
  filtering: false,
  ...over
})
const shape = (rows: ReturnType<typeof buildListRows>): string[] => rows.map((r) => `${'  '.repeat(r.depth)}${r.issue.id}`)

// a ─ a1 ─ a1x
//   └ a2
// b
const tree = [issue('b'), issue('a2', 'a'), issue('a'), issue('a1x', 'a1'), issue('a1', 'a')]

describe('buildListRows', () => {
  it('상위 아래에 하위를 깊이와 함께 펼친다', () => {
    const rows = buildListRows(tree, options())
    expect(shape(rows)).toEqual(['a', '  a1', '    a1x', '  a2', 'b'])
    expect(rows.map((r) => r.hasChildren)).toEqual([true, true, false, false, false])
    expect(rows.map((r) => r.expanded)).toEqual([true, true, false, false, false])
  })

  it('접은 이슈의 하위는 나오지 않는다', () => {
    const rows = buildListRows(tree, options({ collapsed: new Set(['a1']) }))
    expect(shape(rows)).toEqual(['a', '  a1', '  a2', 'b'])
    expect(rows[1]).toMatchObject({ hasChildren: true, expanded: false })
    expect(shape(buildListRows(tree, options({ collapsed: new Set(['a']) })))).toEqual(['a', 'b'])
  })

  it('정렬은 형제끼리만 적용한다', () => {
    const rows = buildListRows(tree, options({ compare: (a, b) => byId(b, a) }))
    expect(shape(rows)).toEqual(['b', 'a', '  a2', '  a1', '    a1x'])
  })

  it('조건에 맞는 이슈의 상위는 자리 표시로 남기고, 맞지 않는 가지는 뺀다', () => {
    const rows = buildListRows(tree, options({ match: (i) => i.id === 'a1x', filtering: true }))
    expect(shape(rows)).toEqual(['a', '  a1', '    a1x'])
    expect(rows.map((r) => r.context)).toEqual([true, true, false])
  })

  it('검색·필터 중에는 접힘을 무시한다', () => {
    const rows = buildListRows(tree, options({ match: (i) => i.id === 'a1x', filtering: true, collapsed: new Set(['a', 'a1']) }))
    expect(shape(rows)).toEqual(['a', '  a1', '    a1x'])
  })

  it('맞는 하위가 없으면 접기 단추를 두지 않는다', () => {
    const rows = buildListRows(tree, options({ match: (i) => i.id === 'a', filtering: true }))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ hasChildren: false, expanded: false, context: false })
  })

  it('상위가 목록에 없으면 최상위로 둔다', () => {
    expect(shape(buildListRows([issue('x', '없는-이슈'), issue('y', 'x')], options()))).toEqual(['x', '  y'])
  })

  it('상위 연결이 순환이어도 모든 이슈가 나온다', () => {
    const rows = buildListRows([issue('a', 'b'), issue('b', 'a'), issue('c', 'a'), issue('d', 'd')], options())
    expect(rows.map((r) => r.issue.id).sort()).toEqual(['a', 'b', 'c', 'd'])
    expect(shape(rows)).toEqual(['a', '  c', 'b', 'd'])
  })

  it('입력을 바꾸지 않는다', () => {
    const before = tree.map((i) => i.id)
    buildListRows(tree, options())
    expect(tree.map((i) => i.id)).toEqual(before)
  })
})

describe('parentIds', () => {
  it('하위 이슈가 있는 이슈만 돌려준다', () => {
    expect([...parentIds([...tree, issue('z', '없는-이슈')])].sort()).toEqual(['a', 'a1'])
  })
})
