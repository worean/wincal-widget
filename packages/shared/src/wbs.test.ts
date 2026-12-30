import { describe, expect, it } from 'vitest'
import { DEFAULT_ISSUE_HIERARCHY, type Issue, type IssueHierarchy, type IssueLink } from './types'
import {
  allowedChildTypes,
  allowedParents,
  allowedParentTypes,
  buildWbsTree,
  canBeChildOf,
  defaultChildType,
  flattenWbs,
  moveIssue,
  rollupProject,
  validateParent
} from './wbs'

let seq = 0
const issue = (id: string, over: Partial<Issue> = {}): Issue => {
  seq++
  return {
    id,
    projectId: 'p1',
    key: `WCW-${seq}`,
    type: 'task',
    title: id,
    status: 'todo',
    priority: 'medium',
    createdAt: '',
    updatedAt: '',
    ...over
  }
}

/** 'wbs id' 형태의 전위 순회 목록 */
const outline = (issues: Issue[], projectId = 'p1'): string[] =>
  flattenWbs(buildWbsTree(issues, projectId)).map((n) => `${n.wbs} ${n.issue.id}`)

const sample = (): Issue[] => [
  issue('e1', { type: 'epic' }),
  issue('s1', { type: 'story', parentId: 'e1' }),
  issue('st1', { type: 'subtask', parentId: 's1' }),
  issue('st2', { type: 'subtask', parentId: 's1' }),
  issue('t1', { parentId: 'e1' }),
  issue('e2', { type: 'epic' }),
  issue('b1', { type: 'bug' })
]

describe('계층 규칙', () => {
  it('기본 구조: 에픽은 에픽 외 모든 유형, 스토리는 일감·버그·하위 일감, 일감은 하위 일감만, 버그·하위 일감은 하위 없음', () => {
    expect(allowedChildTypes('epic')).toEqual(['story', 'task', 'bug', 'subtask'])
    expect(allowedChildTypes('story')).toEqual(['task', 'bug', 'subtask'])
    expect(allowedChildTypes('task')).toEqual(['subtask'])
    expect(allowedChildTypes('bug')).toEqual([])
    expect(allowedChildTypes('subtask')).toEqual([])

    expect(allowedParentTypes('epic')).toEqual([])
    expect(allowedParentTypes('story')).toEqual(['epic'])
    expect(allowedParentTypes('bug')).toEqual(['epic', 'story'])
    expect(allowedParentTypes('subtask')).toEqual(['epic', 'story', 'task'])

    expect(canBeChildOf('task', 'epic')).toBe(true)
    expect(canBeChildOf('subtask', 'epic')).toBe(true)
    expect(canBeChildOf('task', 'story')).toBe(true)
    expect(canBeChildOf('subtask', 'bug')).toBe(false)
    expect(canBeChildOf('task', 'task')).toBe(false)
    expect(canBeChildOf('task', 'subtask')).toBe(false)
    expect(canBeChildOf('epic', 'epic')).toBe(false)
  })

  it('유형 구조를 바꾸면 그 구조를 따른다', () => {
    const custom: IssueHierarchy = { epic: ['epic', 'story'], story: ['task'], task: ['task', 'subtask'], bug: ['subtask'], subtask: [] }
    expect(canBeChildOf('epic', 'epic', custom)).toBe(true)
    expect(canBeChildOf('task', 'task', custom)).toBe(true)
    expect(canBeChildOf('subtask', 'bug', custom)).toBe(true)
    expect(canBeChildOf('bug', 'epic', custom)).toBe(false)
    expect(allowedParentTypes('subtask', custom)).toEqual(['task', 'bug'])

    const issues = [issue('a'), issue('b', { parentId: 'a' }), issue('c', { parentId: 'b' }), issue('e', { type: 'epic' }), issue('g', { type: 'bug', parentId: 'e' })]
    // 기본 구조에서는 일감 아래 일감, 사용자 구조에서는 에픽 아래 버그가 규칙 위반이다.
    expect(outline(issues)).toEqual(['1 a', '2 b', '3 c', '4 e', '4.1 g'])
    expect(flattenWbs(buildWbsTree(issues, 'p1', { hierarchy: custom })).map((n) => `${n.wbs} ${n.issue.id}`)).toEqual([
      '1 a',
      '1.1 b',
      '1.1.1 c',
      '2 e',
      '3 g'
    ])
    expect(validateParent(issues, 'c', 'b', custom)).toBeUndefined()
    // 같은 유형끼리 겹칠 수 있어도 순환은 막는다.
    expect(validateParent(issues, 'a', 'c', custom)).toBe('cycle')
    expect(moveIssue(issues, 'g', { parentId: 'e' }, custom)).toEqual({ ok: false, reason: 'invalid-type' })
  })

  it('하위 추가의 기본 유형: 에픽은 일감, 그 외는 하위 일감, 둘 수 없으면 없다', () => {
    expect(defaultChildType('epic')).toBe('task')
    expect(defaultChildType('story')).toBe('subtask')
    expect(defaultChildType('task')).toBe('subtask')
    expect(defaultChildType('bug')).toBeUndefined()
    expect(defaultChildType('bug', { ...DEFAULT_ISSUE_HIERARCHY, bug: ['task'] })).toBe('task')
  })

  it('다른 이슈의 중복은 진척도에서 뺀다', () => {
    const issues = [issue('a', { status: 'done' }), issue('b'), issue('dup')]
    expect(rollupProject(issues, 'p1')).toMatchObject({ leafCount: 3, leafDone: 1, progress: 33 })
    const links: IssueLink[] = [{ id: 'l', type: 'duplicates', fromId: 'dup', toId: 'b' }]
    expect(rollupProject(issues, 'p1', { links })).toMatchObject({ leafCount: 2, leafDone: 1, progress: 50 })
  })

  it('상위 없이 최상위에 두는 것은 모든 유형에 허용한다', () => {
    for (const type of ['epic', 'story', 'task', 'bug', 'subtask'] as const) {
      expect(canBeChildOf(type, undefined)).toBe(true)
    }
  })
})

describe('validateParent', () => {
  const issues = [...sample(), issue('x1', { type: 'epic', projectId: 'p2' })]

  it('가능하면 undefined, 아니면 이유를 돌려준다', () => {
    expect(validateParent(issues, 'b1', 'e2')).toBeUndefined()
    expect(validateParent(issues, 'b1', undefined)).toBeUndefined()
    expect(validateParent(issues, 'st1', null)).toBeUndefined()
    expect(validateParent(issues, 'nope', 'e1')).toBe('not-found')
    expect(validateParent(issues, 'b1', 'nope')).toBe('missing')
    expect(validateParent(issues, 'b1', 'x1')).toBe('cross-project')
    expect(validateParent(issues, 'b1', 'b1')).toBe('cycle')
    expect(validateParent(issues, 'e1', 'st1')).toBe('cycle')
    expect(validateParent(issues, 'st1', 'b1')).toBe('invalid-type')
    expect(validateParent(issues, 'e2', 'e1')).toBe('invalid-type')
  })

  it('이미 순환이 있는 데이터에서도 끝난다', () => {
    const loop = [issue('a', { parentId: 'b' }), issue('b', { parentId: 'a' }), issue('c', { type: 'subtask' })]
    expect(validateParent(loop, 'c', 'a')).toBeUndefined()
    expect(validateParent(loop, 'a', 'b')).toBe('cycle')
  })

  it('allowedParents 는 고를 수 있는 상위 이슈만 돌려준다', () => {
    expect(allowedParents(issues, 'b1').map((i) => i.id)).toEqual(['e1', 's1', 'e2'])
    expect(allowedParents(issues, 'st1').map((i) => i.id)).toEqual(['e1', 's1', 't1', 'e2'])
    expect(allowedParents(issues, 'e1')).toEqual([])
  })
})

describe('buildWbsTree: 구조와 번호', () => {
  it('parentId 로 트리를 만들고 위치에서 WBS 번호를 계산한다', () => {
    expect(outline(sample())).toEqual(['1 e1', '1.1 s1', '1.1.1 st1', '1.1.2 st2', '1.2 t1', '2 e2', '3 b1'])
    const tree = buildWbsTree(sample(), 'p1')
    expect(tree.byId.get('st2')).toMatchObject({ wbs: '1.1.2', depth: 2 })
    expect(tree.byId.get('e1')!.children.map((c) => c.issue.id)).toEqual(['s1', 't1'])
  })

  it('다른 프로젝트의 이슈는 넣지 않는다', () => {
    const issues = [...sample(), issue('o1', { projectId: 'p2' })]
    expect(outline(issues).some((l) => l.endsWith('o1'))).toBe(false)
    expect(outline(issues, 'p2')).toEqual(['1 o1'])
    expect(outline(issues, 'none')).toEqual([])
  })

  it('order 가 있으면 그 순서, 없으면 순서 있는 이슈 뒤에 키 번호순으로 둔다', () => {
    const issues = [
      issue('a', { key: 'WCW-10' }),
      issue('b', { key: 'WCW-9' }),
      issue('c', { key: 'WCW-11', order: 1 }),
      issue('d', { key: 'WCW-12', order: 0 }),
      issue('e', { key: 'WCW-2', order: 1 })
    ]
    // d(0) → e(1, 키 2) → c(1, 키 11) → b(키 9) → a(키 10)
    expect(outline(issues)).toEqual(['1 d', '2 e', '3 c', '4 b', '5 a'])
    // 입력 순서가 달라도 결과는 같다
    expect(outline([...issues].reverse())).toEqual(['1 d', '2 e', '3 c', '4 b', '5 a'])
  })

  it('order 가 숫자가 아니면 없는 것으로 본다', () => {
    const issues = [issue('a', { key: 'WCW-1', order: Number.NaN }), issue('b', { key: 'WCW-2', order: 5 })]
    expect(outline(issues)).toEqual(['1 b', '2 a'])
  })

  it('입력을 바꾸지 않는다', () => {
    const issues = sample()
    const before = JSON.stringify(issues)
    buildWbsTree(issues, 'p1')
    expect(JSON.stringify(issues)).toBe(before)
  })
})

describe('buildWbsTree: 잘못된 데이터', () => {
  const detached = (issues: Issue[]): Record<string, string | undefined> =>
    Object.fromEntries(flattenWbs(buildWbsTree(issues, 'p1')).map((n) => [n.issue.id, n.detached]))

  it('없는 상위를 가리키면 최상위에 둔다', () => {
    const issues = [issue('a', { parentId: 'gone' }), issue('s', { type: 'subtask', parentId: 'a' })]
    expect(outline(issues)).toEqual(['1 a', '1.1 s'])
    expect(detached(issues)).toEqual({ a: 'missing', s: undefined })
  })

  it('다른 프로젝트의 상위를 가리키면 최상위에 둔다', () => {
    const issues = [issue('x', { type: 'epic', projectId: 'p2' }), issue('a', { parentId: 'x' })]
    expect(outline(issues)).toEqual(['1 a'])
    expect(detached(issues)).toEqual({ a: 'cross-project' })
  })

  it('자기 자신을 상위로 가리키면 최상위에 둔다', () => {
    const issues = [issue('a', { parentId: 'a' })]
    expect(outline(issues)).toEqual(['1 a'])
    expect(detached(issues)).toEqual({ a: 'cycle' })
  })

  it('순환에 든 이슈는 모두 최상위에 두고, 순환에 매달린 이슈는 유효하면 그대로 둔다', () => {
    const issues = [
      issue('a', { parentId: 'c' }),
      issue('b', { parentId: 'a' }),
      issue('c', { parentId: 'b' }),
      issue('s', { type: 'subtask', parentId: 'a' })
    ]
    expect(outline(issues)).toEqual(['1 a', '1.1 s', '2 b', '3 c'])
    expect(detached(issues)).toEqual({ a: 'cycle', b: 'cycle', c: 'cycle', s: undefined })
  })

  it('유형 규칙을 어긴 연결은 버리고 최상위에 둔다(그 이슈의 하위는 유지)', () => {
    const issues = [
      issue('e', { type: 'epic' }),
      issue('t', { parentId: 'e' }),
      issue('t2', { parentId: 't' }), // 일감 아래 일감
      issue('s', { type: 'subtask', parentId: 't2' }),
      issue('s2', { type: 'subtask', parentId: 'e' }), // 에픽 바로 아래 하위 일감(허용)
      issue('e2', { type: 'epic', parentId: 'e' }) // 에픽 아래 에픽
    ]
    expect(outline(issues)).toEqual(['1 e', '1.1 t', '1.2 s2', '2 t2', '2.1 s', '3 e2'])
    expect(detached(issues)).toMatchObject({ t2: 'invalid-type', s2: undefined, e2: 'invalid-type', s: undefined })
  })

  it('상위가 없는 하위 일감도 최상위에 정상으로 둔다', () => {
    const issues = [issue('s', { type: 'subtask' })]
    expect(detached(issues)).toEqual({ s: undefined })
  })

  it('id 가 겹치면 먼저 나온 것만 쓴다', () => {
    const issues = [issue('a', { title: '첫째' }), issue('a', { title: '둘째' })]
    const tree = buildWbsTree(issues, 'p1')
    expect(tree.roots).toHaveLength(1)
    expect(tree.roots[0].issue.title).toBe('첫째')
  })

  it('긴 순환이 있어도 끝난다', () => {
    const n = 500
    const issues = Array.from({ length: n }, (_, i) => issue(`n${i}`, { parentId: `n${(i + 1) % n}` }))
    const tree = buildWbsTree(issues, 'p1')
    expect(tree.roots).toHaveLength(n)
    expect(tree.rollup.leafCount).toBe(n)
  })
})

describe('진척도 롤업', () => {
  it('말단은 완료면 100% 아니면 0%', () => {
    const tree = buildWbsTree([issue('a', { status: 'done' }), issue('b', { status: 'doing' }), issue('c')], 'p1')
    expect(tree.byId.get('a')!.rollup.progress).toBe(100)
    expect(tree.byId.get('b')!.rollup.progress).toBe(0)
    expect(tree.byId.get('c')!.rollup.progress).toBe(0)
  })

  it('추정이 없으면 말단 이슈 수 기준(가중치 1)으로 계산한다', () => {
    const issues = sample().map((i) => (i.id === 'st1' || i.id === 'b1' ? { ...i, status: 'done' as const } : i))
    const tree = buildWbsTree(issues, 'p1')
    // 말단: st1(완료), st2, t1, b1(완료). e2 는 하위 없는 에픽이라 제외
    expect(tree.byId.get('s1')!.rollup).toMatchObject({ progress: 50, leafCount: 2, leafDone: 1 })
    expect(tree.byId.get('e1')!.rollup).toMatchObject({ progress: 33, leafCount: 3, leafDone: 1 })
    expect(tree.byId.get('e2')!.rollup).toMatchObject({ progress: 0, leafCount: 0, weight: 0 })
    expect(tree.rollup).toMatchObject({ progress: 50, leafCount: 4, leafDone: 2, weight: 4, doneWeight: 2 })
    expect(rollupProject(issues, 'p1')).toEqual(tree.rollup)
  })

  it('가중치는 말단의 추정 시간, 없으면 1', () => {
    const issues = [
      issue('e', { type: 'epic' }),
      issue('big', { parentId: 'e', estimateHours: 8, status: 'done' }),
      issue('small', { parentId: 'e', estimateHours: 2 }),
      issue('none', { parentId: 'e' }),
      issue('free', { status: 'done' })
    ]
    const tree = buildWbsTree(issues, 'p1')
    expect(tree.byId.get('e')!.rollup).toMatchObject({ progress: 73, weight: 11, doneWeight: 8 }) // 8 / 11
    expect(tree.rollup).toMatchObject({ progress: 75, weight: 12, doneWeight: 9 }) // 9 / 12
  })

  it('하위가 있는 이슈는 자신의 상태·추정이 아니라 하위 말단으로 계산한다', () => {
    const issues = [
      issue('s', { type: 'story', status: 'done', estimateHours: 100 }),
      issue('a', { type: 'subtask', parentId: 's', estimateHours: 1, status: 'done' }),
      issue('b', { type: 'subtask', parentId: 's', estimateHours: 3 })
    ]
    const tree = buildWbsTree(issues, 'p1')
    expect(tree.byId.get('s')!.rollup).toMatchObject({ progress: 25, weight: 4, leafCount: 2 })
    expect(tree.rollup.progress).toBe(25)
  })

  it('0 이하이거나 숫자가 아닌 추정은 없는 것으로 본다', () => {
    const issues = [
      issue('a', { estimateHours: 0, status: 'done' }),
      issue('b', { estimateHours: -5 }),
      issue('c', { estimateHours: Number.NaN }),
      issue('d', { estimateHours: Number.POSITIVE_INFINITY })
    ]
    expect(rollupProject(issues, 'p1')).toMatchObject({ progress: 25, weight: 4, estimateHours: 0 })
  })

  it('이슈가 없거나 에픽만 있으면 0%', () => {
    expect(rollupProject([], 'p1')).toMatchObject({ progress: 0, weight: 0, leafCount: 0 })
    expect(rollupProject([issue('e', { type: 'epic', status: 'done' })], 'p1')).toMatchObject({ progress: 0, leafCount: 0 })
  })

  it('잘못된 연결로 최상위에 올라온 이슈도 프로젝트 진척도에 한 번씩만 들어간다', () => {
    const issues = [
      issue('a', { parentId: 'b', status: 'done' }),
      issue('b', { parentId: 'a' }),
      issue('c', { parentId: 'gone' }),
      issue('d', { parentId: 'd', status: 'done' })
    ]
    expect(rollupProject(issues, 'p1')).toMatchObject({ progress: 50, leafCount: 4, leafDone: 2 })
  })
})

describe('시간 합계 롤업', () => {
  it('추정은 하위 합계를 쓰고, 하위에 추정이 없을 때만 자신의 값을 쓴다', () => {
    const issues = [
      issue('e', { type: 'epic', estimateHours: 50 }),
      issue('s', { type: 'story', parentId: 'e', estimateHours: 10 }),
      issue('a', { type: 'subtask', parentId: 's', estimateHours: 3 }),
      issue('b', { type: 'subtask', parentId: 's', estimateHours: 4 }),
      issue('t', { parentId: 'e', estimateHours: 5 }),
      issue('own', { type: 'story', estimateHours: 6 }),
      issue('c', { type: 'subtask', parentId: 'own' }),
      issue('lone', { type: 'epic', estimateHours: 20 })
    ]
    const tree = buildWbsTree(issues, 'p1')
    expect(tree.byId.get('s')!.rollup.estimateHours).toBe(7)
    expect(tree.byId.get('e')!.rollup.estimateHours).toBe(12)
    expect(tree.byId.get('own')!.rollup.estimateHours).toBe(6)
    // 하위 없는 에픽의 추정은 합계에는 들어가지만 진척도 가중치에는 들어가지 않는다
    expect(tree.byId.get('lone')!.rollup).toMatchObject({ estimateHours: 20, weight: 0 })
    expect(tree.rollup.estimateHours).toBe(38)
  })

  it('소요 시간은 자신과 하위를 모두 더한다', () => {
    const issues = [
      issue('e', { type: 'epic', spentHours: 1 }),
      issue('s', { type: 'story', parentId: 'e', spentHours: 2 }),
      issue('a', { type: 'subtask', parentId: 's', spentHours: 0.5 }),
      issue('b', { type: 'subtask', parentId: 's' }),
      issue('bad', { spentHours: -3 })
    ]
    const tree = buildWbsTree(issues, 'p1')
    expect(tree.byId.get('s')!.rollup.spentHours).toBe(2.5)
    expect(tree.byId.get('e')!.rollup.spentHours).toBe(3.5)
    expect(tree.rollup.spentHours).toBe(3.5)
  })
})

describe('moveIssue', () => {
  const changedOf = (result: ReturnType<typeof moveIssue>): Record<string, [string | undefined, number | undefined]> => {
    if (!result.ok) throw new Error(`이동 실패: ${result.reason}`)
    return Object.fromEntries(result.changed.map((i) => [i.id, [i.parentId, i.order]]))
  }
  const apply = (issues: Issue[], result: ReturnType<typeof moveIssue>): Issue[] => {
    if (!result.ok) throw new Error(`이동 실패: ${result.reason}`)
    const byId = new Map(result.changed.map((i) => [i.id, i]))
    return issues.map((i) => byId.get(i.id) ?? i)
  }

  it('같은 상위 안에서 순서를 바꾸면 형제의 order 를 다시 매긴다', () => {
    const issues = sample()
    const result = moveIssue(issues, 'b1', { index: 0 })
    expect(changedOf(result)).toEqual({ b1: [undefined, 0], e1: [undefined, 1], e2: [undefined, 2] })
    expect(outline(apply(issues, result)).filter((l) => !l.includes('.'))).toEqual(['1 b1', '2 e1', '3 e2'])
  })

  it('다른 상위로 옮기면 parentId 와 order 가 바뀐다', () => {
    const issues = sample()
    const result = moveIssue(issues, 'b1', { parentId: 'e1', index: 1 })
    expect(changedOf(result)).toEqual({ s1: ['e1', 0], b1: ['e1', 1], t1: ['e1', 2] })
    expect(outline(apply(issues, result))).toEqual(['1 e1', '1.1 s1', '1.1.1 st1', '1.1.2 st2', '1.2 b1', '1.3 t1', '2 e2'])
  })

  it('index 를 생략하거나 범위를 넘으면 맨 뒤, 음수면 맨 앞에 둔다', () => {
    const issues = sample()
    expect(changedOf(moveIssue(issues, 't1', { parentId: 'e2' }))).toEqual({ t1: ['e2', 0] })
    expect(changedOf(moveIssue(issues, 'st1', { parentId: 's1', index: 99 }))).toEqual({ st2: ['s1', 0], st1: ['s1', 1] })
    expect(changedOf(moveIssue(issues, 'st2', { parentId: 's1', index: -1 }))).toEqual({ st2: ['s1', 0], st1: ['s1', 1] })
  })

  it('최상위로 꺼낼 수 있다(parentId null/undefined)', () => {
    const issues = sample()
    const result = moveIssue(issues, 't1', { parentId: null, index: 1 })
    expect(changedOf(result)).toEqual({ e1: [undefined, 0], t1: [undefined, 1], e2: [undefined, 2], b1: [undefined, 3] })
    expect(outline(apply(issues, result)).filter((l) => !l.includes('.'))).toEqual(['1 e1', '2 t1', '3 e2', '4 b1'])
  })

  it('이미 그 자리이고 order 가 매겨져 있으면 바뀐 이슈가 없다', () => {
    const issues = [issue('a', { order: 0 }), issue('b', { order: 1 })]
    expect(moveIssue(issues, 'b', { index: 1 })).toEqual({ ok: true, changed: [] })
  })

  it('입력을 바꾸지 않고 새 객체를 돌려준다', () => {
    const issues = sample()
    const before = JSON.stringify(issues)
    const result = moveIssue(issues, 'b1', { parentId: 'e1', index: 0 })
    expect(JSON.stringify(issues)).toBe(before)
    if (!result.ok) throw new Error('이동 실패')
    for (const c of result.changed) expect(issues).not.toContain(c)
  })

  it('계층 규칙을 어기는 이동을 거부한다', () => {
    const issues = [...sample(), issue('x', { type: 'epic', projectId: 'p2' })]
    expect(moveIssue(issues, 'st1', { parentId: 'b1' })).toEqual({ ok: false, reason: 'invalid-type' })
    expect(moveIssue(issues, 't1', { parentId: 'b1' })).toEqual({ ok: false, reason: 'invalid-type' })
    expect(moveIssue(issues, 'e2', { parentId: 'e1' })).toEqual({ ok: false, reason: 'invalid-type' })
    expect(moveIssue(issues, 'b1', { parentId: 'x' })).toEqual({ ok: false, reason: 'cross-project' })
    expect(moveIssue(issues, 'b1', { parentId: 'gone' })).toEqual({ ok: false, reason: 'missing' })
    expect(moveIssue(issues, 'gone', { index: 0 })).toEqual({ ok: false, reason: 'not-found' })
  })

  it('순환이 생기는 이동을 거부한다', () => {
    const issues = sample()
    expect(moveIssue(issues, 's1', { parentId: 's1' })).toEqual({ ok: false, reason: 'cycle' })
    expect(moveIssue(issues, 's1', { parentId: 'st1' })).toEqual({ ok: false, reason: 'cycle' })
    expect(moveIssue(issues, 'e1', { parentId: 'st2' })).toEqual({ ok: false, reason: 'cycle' })
  })

  it('잘못된 연결로 최상위에 보이던 이슈를 최상위로 옮기면 연결이 정리된다', () => {
    const issues = [issue('a', { order: 0 }), issue('lost', { parentId: 'gone' }), issue('loop', { parentId: 'loop' })]
    const result = moveIssue(issues, 'lost', { index: 0 })
    // loop 는 순서만 바뀌고 저장된 parentId 는 건드리지 않는다
    expect(changedOf(result)).toEqual({ lost: [undefined, 0], a: [undefined, 1], loop: ['loop', 2] })
    const tree = buildWbsTree(apply(issues, result), 'p1')
    expect(tree.byId.get('lost')!.detached).toBeUndefined()
    expect(tree.roots.map((n) => n.issue.id)).toEqual(['lost', 'a', 'loop'])
  })
})
