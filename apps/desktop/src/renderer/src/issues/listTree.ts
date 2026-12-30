import type { Issue } from '@shared/types'

/** 목록 보기의 한 줄 */
export interface ListRow {
  issue: Issue
  /** 0 이 최상위 */
  depth: number
  /** 지금 조건에서 보이는 하위 이슈가 있는지(접기 단추를 둘지) */
  hasChildren: boolean
  expanded: boolean
  /** 조건에는 맞지 않지만 하위 이슈가 맞아서 자리를 알려 주려고 남긴 상위 이슈 */
  context: boolean
}

export interface ListTreeOptions {
  /** 검색·필터에 맞는 이슈인지 */
  match(issue: Issue): boolean
  /** 형제끼리의 순서(열 정렬). 계층을 넘어 섞지 않는다 */
  compare(a: Issue, b: Issue): number
  /** 접은 이슈의 id */
  collapsed: ReadonlySet<string>
  /** 검색·필터 중이면 접힘을 무시하고 모두 편다(맞는 이슈가 접힌 곳에 숨지 않게) */
  filtering: boolean
}

/**
 * 이슈를 상위·하위 순서로 펼친 목록(계층 보기)을 만든다. 순수 함수이며 입력을 바꾸지 않는다.
 * - 상위 이슈가 목록에 없거나(다른 프로젝트, 삭제됨) 상위 연결이 순환이면 최상위로 둔다. 어떤 이슈도 목록에서 사라지지 않게 하기 위해서다.
 * - 조건에 맞지 않는 이슈도 하위에 맞는 이슈가 있으면 남긴다(context).
 */
export function buildListRows(issues: Issue[], options: ListTreeOptions): ListRow[] {
  const byId = new Map(issues.map((i) => [i.id, i]))

  const parentOf = (issue: Issue): string | undefined => {
    const parent = issue.parentId
    if (!parent || !byId.has(parent)) return undefined
    // 위로 올라가다 자신으로 돌아오면 순환이다.
    const seen = new Set<string>([issue.id])
    for (let at: string | undefined = parent; at; at = byId.get(at)?.parentId) {
      if (at === issue.id) return undefined
      if (seen.has(at) || !byId.has(at)) break
      seen.add(at)
    }
    return parent
  }

  const children = new Map<string | undefined, Issue[]>()
  for (const issue of issues) {
    const parent = parentOf(issue)
    children.set(parent, [...(children.get(parent) ?? []), issue])
  }

  const visibleMemo = new Map<string, boolean>()
  const visible = (issue: Issue): boolean => {
    const known = visibleMemo.get(issue.id)
    if (known !== undefined) return known
    const result = options.match(issue) || (children.get(issue.id) ?? []).some(visible)
    visibleMemo.set(issue.id, result)
    return result
  }

  const rows: ListRow[] = []
  const emit = (parent: string | undefined, depth: number): void => {
    const kids = (children.get(parent) ?? []).filter(visible).sort(options.compare)
    for (const issue of kids) {
      const hasChildren = (children.get(issue.id) ?? []).some(visible)
      const expanded = hasChildren && (options.filtering || !options.collapsed.has(issue.id))
      rows.push({ issue, depth, hasChildren, expanded, context: !options.match(issue) })
      if (expanded) emit(issue.id, depth + 1)
    }
  }
  emit(undefined, 0)
  return rows
}

/** 하위 이슈가 있는 이슈의 id("모두 접기"에 쓴다) */
export function parentIds(issues: Issue[]): Set<string> {
  const ids = new Set(issues.map((i) => i.id))
  return new Set(issues.map((i) => i.parentId).filter((id): id is string => Boolean(id) && ids.has(id as string)))
}
