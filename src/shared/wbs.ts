import { duplicateIds } from './links'
import { DEFAULT_ISSUE_HIERARCHY, ISSUE_TYPES, type Issue, type IssueHierarchy, type IssueLink, type IssueType } from './types'

/**
 * WBS 트리와 진척도 롤업(D-PLAN-01, D-PLAN-02, D-ISS-01).
 * 모두 순수 함수이며 입력을 바꾸지 않는다. 값은 저장하지 않고 조회할 때마다 계산한다.
 */

/** 계층과 진척도 계산에 쓰는 설정. 생략하면 기본 유형 구조, 연결 없음 */
export interface WbsOptions {
  hierarchy?: IssueHierarchy
  /** 중복으로 등록된 이슈를 진척도에서 빼는 데 쓴다. */
  links?: IssueLink[]
}

/** 이 유형의 이슈 아래에 둘 수 있는 하위 유형 */
export function allowedChildTypes(type: IssueType, hierarchy: IssueHierarchy = DEFAULT_ISSUE_HIERARCHY): IssueType[] {
  const allowed = hierarchy[type] ?? []
  return ISSUE_TYPES.filter((t) => allowed.includes(t))
}

/** 이 유형의 이슈가 가질 수 있는 상위 이슈 유형 */
export function allowedParentTypes(type: IssueType, hierarchy: IssueHierarchy = DEFAULT_ISSUE_HIERARCHY): IssueType[] {
  return ISSUE_TYPES.filter((t) => hierarchy[t]?.includes(type))
}

/** "하위 추가"로 만들 때의 기본 유형. 에픽 아래는 일감, 그 외는 하위 일감을 먼저 고른다. 둘 수 없으면 undefined */
export function defaultChildType(type: IssueType, hierarchy: IssueHierarchy = DEFAULT_ISSUE_HIERARCHY): IssueType | undefined {
  const allowed = allowedChildTypes(type, hierarchy)
  const preferred: IssueType = type === 'epic' ? 'task' : 'subtask'
  return allowed.includes(preferred) ? preferred : allowed[0]
}

/**
 * 유형 규칙만으로 상하위가 가능한지 본다. 상위 유형의 하위 목록에 있어야 한다.
 * 상위 없이 최상위에 두는 것은 모든 유형에 허용한다.
 */
export function canBeChildOf(
  childType: IssueType,
  parentType: IssueType | undefined,
  hierarchy: IssueHierarchy = DEFAULT_ISSUE_HIERARCHY
): boolean {
  if (parentType === undefined) return true
  return hierarchy[parentType]?.includes(childType) ?? false
}

/** 상위 연결을 쓸 수 없는 이유 */
export type ParentError =
  /** 이슈 자체가 없음 */
  | 'not-found'
  /** 상위 이슈가 없음(삭제됨) */
  | 'missing'
  /** 상위 이슈가 다른 프로젝트에 있음 */
  | 'cross-project'
  /** 자기 자신이거나 자신의 하위 이슈를 상위로 삼음 */
  | 'cycle'
  /** 유형 계층 규칙 위반 */
  | 'invalid-type'

/** 저장된 parentId 를 따라 올라가다 start 로 돌아오면 순환이다. 다른 순환에 빠져도 멈춘다. */
function reaches(fromId: string | undefined, targetId: string, byId: Map<string, Issue>): boolean {
  const seen = new Set<string>()
  let cur = fromId === undefined ? undefined : byId.get(fromId)
  while (cur && !seen.has(cur.id)) {
    if (cur.id === targetId) return true
    seen.add(cur.id)
    cur = cur.parentId === undefined ? undefined : byId.get(cur.parentId)
  }
  return false
}

/** id 가 겹치면 먼저 나온 것만 쓴다. */
function indexById(issues: Issue[]): Map<string, Issue> {
  const map = new Map<string, Issue>()
  for (const issue of issues) if (!map.has(issue.id)) map.set(issue.id, issue)
  return map
}

/**
 * issueId 를 parentId 아래에 둘 수 있는지 검사한다. 가능하면 undefined, 아니면 이유.
 * parentId 가 undefined/null 이면 최상위로 옮기는 것이며 항상 가능하다.
 */
export function validateParent(
  issues: Issue[],
  issueId: string,
  parentId: string | null | undefined,
  hierarchy: IssueHierarchy = DEFAULT_ISSUE_HIERARCHY
): ParentError | undefined {
  const byId = indexById(issues)
  const issue = byId.get(issueId)
  if (!issue) return 'not-found'
  if (parentId === undefined || parentId === null) return undefined
  const parent = byId.get(parentId)
  if (!parent) return 'missing'
  if (parent.projectId !== issue.projectId) return 'cross-project'
  if (parent.id === issue.id || reaches(parent.parentId, issue.id, byId)) return 'cycle'
  if (!canBeChildOf(issue.type, parent.type, hierarchy)) return 'invalid-type'
  return undefined
}

/** issue 의 상위로 고를 수 있는 이슈 목록(상위 이슈 선택 UI 용). */
export function allowedParents(issues: Issue[], issueId: string, hierarchy: IssueHierarchy = DEFAULT_ISSUE_HIERARCHY): Issue[] {
  return [...indexById(issues).values()].filter((p) => validateParent(issues, issueId, p.id, hierarchy) === undefined)
}

export interface WbsRollup {
  /** 0~100 정수. 가중치가 0(말단 작업 없음)이면 0 */
  progress: number
  /** 하위 말단 이슈 가중치 합 */
  weight: number
  /** 완료된 말단 이슈 가중치 합 */
  doneWeight: number
  /** 진척도에 들어가는 말단 이슈 수(하위가 없는 에픽 제외) */
  leafCount: number
  leafDone: number
  /** 추정 시간 합계(시간) */
  estimateHours: number
  /** 소요 시간 합계(시간) */
  spentHours: number
}

export interface WbsNode {
  issue: Issue
  /** 트리 위치에서 계산한 WBS 번호. 예: '1.2.3' */
  wbs: string
  /** 최상위 0 */
  depth: number
  children: WbsNode[]
  /** 저장된 상위 연결을 쓸 수 없어 최상위로 올린 이유. 정상이면 없다. */
  detached?: Exclude<ParentError, 'not-found'>
  rollup: WbsRollup
}

export interface WbsTree {
  roots: WbsNode[]
  byId: Map<string, WbsNode>
  /** 프로젝트 전체 롤업 */
  rollup: WbsRollup
}

/** 유효한 시간 값(유한한 양수)만 인정한다. */
const hours = (value: number | undefined): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0

const keyNumber = (key: string): number => {
  const n = Number(key.slice(key.lastIndexOf('-') + 1))
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER
}

const hasOrder = (issue: Issue): boolean => typeof issue.order === 'number' && Number.isFinite(issue.order)

/** 형제 정렬: order 가 있는 이슈가 먼저(오름차순), 없거나 같으면 키 번호 → 생성 시각 → id */
function compareSiblings(a: Issue, b: Issue): number {
  const ao = hasOrder(a)
  const bo = hasOrder(b)
  if (ao !== bo) return ao ? -1 : 1
  return (
    (ao && bo ? a.order! - b.order! : 0) ||
    keyNumber(a.key) - keyNumber(b.key) ||
    a.createdAt.localeCompare(b.createdAt) ||
    a.id.localeCompare(b.id)
  )
}

function finishRollup(weight: number, doneWeight: number, rest: Omit<WbsRollup, 'progress' | 'weight' | 'doneWeight'>): WbsRollup {
  return { progress: weight > 0 ? Math.round((doneWeight / weight) * 100) : 0, weight, doneWeight, ...rest }
}

function sumRollups(list: WbsRollup[]): WbsRollup {
  let weight = 0
  let doneWeight = 0
  const rest = { leafCount: 0, leafDone: 0, estimateHours: 0, spentHours: 0 }
  for (const r of list) {
    weight += r.weight
    doneWeight += r.doneWeight
    rest.leafCount += r.leafCount
    rest.leafDone += r.leafDone
    rest.estimateHours += r.estimateHours
    rest.spentHours += r.spentHours
  }
  return finishRollup(weight, doneWeight, rest)
}

function rollupNode(issue: Issue, children: WbsNode[], duplicate: boolean): WbsRollup {
  const estimate = hours(issue.estimateHours)
  const spent = hours(issue.spentHours)
  if (children.length === 0) {
    // 하위가 없는 에픽은 묶음일 뿐 작업이 아니므로 진척도에 넣지 않는다(시간 합계에는 넣는다).
    // 다른 이슈의 중복도 넣지 않는다(원본만 센다). 백로그는 진행할지 정해지지 않았으므로 넣지 않는다.
    const counted = issue.type !== 'epic' && !duplicate && issue.status !== 'backlog'
    const weight = counted ? estimate || 1 : 0
    const done = counted && issue.status === 'done'
    return finishRollup(weight, done ? weight : 0, {
      leafCount: counted ? 1 : 0,
      leafDone: done ? 1 : 0,
      estimateHours: estimate,
      spentHours: spent
    })
  }
  const sum = sumRollups(children.map((c) => c.rollup))
  return {
    ...sum,
    // 하위에 추정이 있으면 그 합을 쓰고(이중 계산 방지), 없으면 자신의 추정을 쓴다.
    estimateHours: sum.estimateHours > 0 ? sum.estimateHours : estimate,
    // 상위 이슈에 직접 기록한 시간도 실제로 쓴 시간이므로 더한다.
    spentHours: sum.spentHours + spent
  }
}

/**
 * 프로젝트의 이슈 목록으로 WBS 트리를 만든다.
 * 잘못된 상위 연결(없는 상위, 다른 프로젝트, 순환, 유형 규칙 위반)은 버리고 그 이슈를 최상위에 둔다.
 * @param issues 전체 이슈(다른 프로젝트 이슈가 섞여 있어도 된다)
 */
export function buildWbsTree(issues: Issue[], projectId: string, opts: WbsOptions = {}): WbsTree {
  const hierarchy = opts.hierarchy ?? DEFAULT_ISSUE_HIERARCHY
  const duplicates = duplicateIds(opts.links ?? [])
  const all = indexById(issues)
  const own = [...all.values()].filter((i) => i.projectId === projectId)
  const ownById = new Map(own.map((i) => [i.id, i]))

  const childrenOf = new Map<string, Issue[]>()
  const rootIssues: Issue[] = []
  const detached = new Map<string, WbsNode['detached']>()
  for (const issue of own) {
    let reason: WbsNode['detached']
    if (issue.parentId !== undefined && issue.parentId !== null) {
      const parent = all.get(issue.parentId)
      if (!parent) reason = 'missing'
      else if (parent.projectId !== projectId) reason = 'cross-project'
      else if (parent.id === issue.id || reaches(parent.parentId, issue.id, ownById)) reason = 'cycle'
      else if (!canBeChildOf(issue.type, parent.type, hierarchy)) reason = 'invalid-type'
      if (!reason) {
        const list = childrenOf.get(parent!.id)
        if (list) list.push(issue)
        else childrenOf.set(parent!.id, [issue])
        continue
      }
      detached.set(issue.id, reason)
    }
    rootIssues.push(issue)
  }

  const byId = new Map<string, WbsNode>()
  // 순환하는 상위 연결은 위에서 떼어 냈으므로 재귀가 끝난다(유형 구조가 같은 유형끼리의 중첩을 허용해도 마찬가지).
  const build = (list: Issue[], prefix: string, depth: number): WbsNode[] =>
    [...list].sort(compareSiblings).map((issue, index) => {
      const wbs = `${prefix}${index + 1}`
      const children = build(childrenOf.get(issue.id) ?? [], `${wbs}.`, depth + 1)
      const node: WbsNode = { issue, wbs, depth, children, rollup: rollupNode(issue, children, duplicates.has(issue.id)) }
      const reason = detached.get(issue.id)
      if (reason) node.detached = reason
      byId.set(issue.id, node)
      return node
    })

  const roots = build(rootIssues, '', 0)
  return { roots, byId, rollup: sumRollups(roots.map((r) => r.rollup)) }
}

/** 트리를 화면에 그리는 순서(전위 순회)로 편다. */
export function flattenWbs(tree: WbsTree): WbsNode[] {
  const out: WbsNode[] = []
  const walk = (nodes: WbsNode[]): void => {
    for (const node of nodes) {
      out.push(node)
      walk(node.children)
    }
  }
  walk(tree.roots)
  return out
}

/** 프로젝트 전체 진척도·시간 합계 */
export function rollupProject(issues: Issue[], projectId: string, opts: WbsOptions = {}): WbsRollup {
  return buildWbsTree(issues, projectId, opts).rollup
}

export interface MoveTarget {
  /** 새 상위 이슈. undefined/null 이면 최상위 */
  parentId?: string | null
  /** 새 형제들(자신 제외) 사이에서의 위치(0 부터). 생략하거나 범위를 넘으면 맨 뒤 */
  index?: number
}

export type MoveResult = { ok: true; changed: Issue[] } | { ok: false; reason: ParentError }

/**
 * 이슈의 순서·상위를 바꾼다(끌어 옮기기). 입력은 바꾸지 않고, parentId 나 order 가 달라진
 * 이슈만 새 객체로 돌려준다(그대로 저장하면 된다). 옮겨 갈 곳의 형제는 0 부터 다시 번호를 매긴다.
 * 계층 규칙을 어기거나 순환이 생기는 이동은 거부한다.
 */
export function moveIssue(
  issues: Issue[],
  issueId: string,
  target: MoveTarget,
  hierarchy: IssueHierarchy = DEFAULT_ISSUE_HIERARCHY
): MoveResult {
  const parentId = target.parentId ?? undefined
  const error = validateParent(issues, issueId, parentId, hierarchy)
  if (error) return { ok: false, reason: error }

  const issue = indexById(issues).get(issueId)!
  const tree = buildWbsTree(issues, issue.projectId, { hierarchy })
  // 화면에 보이는 형제(잘못된 연결로 최상위에 올라온 이슈 포함)를 기준으로 순서를 매긴다.
  const siblingNodes = parentId === undefined ? tree.roots : (tree.byId.get(parentId)?.children ?? [])
  const siblings = siblingNodes.map((n) => n.issue).filter((i) => i.id !== issueId)
  const max = siblings.length
  const index =
    typeof target.index === 'number' && Number.isFinite(target.index)
      ? Math.min(max, Math.max(0, Math.trunc(target.index)))
      : max
  siblings.splice(index, 0, issue)

  const changed: Issue[] = []
  siblings.forEach((sibling, order) => {
    const moved = sibling.id === issueId
    const nextParent = moved ? parentId : sibling.parentId
    if (sibling.order === order && (sibling.parentId ?? undefined) === nextParent) return
    changed.push({ ...sibling, parentId: nextParent, order })
  })
  return { ok: true, changed }
}
