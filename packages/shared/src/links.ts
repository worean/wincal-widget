import type { Issue, IssueLink, IssueLinkType, IssueStatus } from './types'

/**
 * 이슈 연결(D-ISS-06). 모두 순수 함수이며 입력을 바꾸지 않는다.
 *  - blocks: from 이 끝나야 to 를 시작할 수 있다.
 *  - duplicates: from 은 to(원본)의 중복이다. 원본이 끝나면 함께 끝나고 진척도에는 원본만 센다.
 *  - relates: 서로 참고만 한다(영향 없음, 방향 없음).
 */

/** 연결을 이슈 쪽에서 볼 때의 방향. out: 이 이슈가 from, in: 이 이슈가 to */
export type LinkDirection = 'out' | 'in'

/** 이슈 상세에서 고르는 관계. 유형과 방향을 합친 값이다. */
export type LinkRelation = 'blocks' | 'blocked-by' | 'duplicates' | 'duplicated-by' | 'relates'

export const LINK_RELATION_LABEL: Record<LinkRelation, string> = {
  blocks: '차단함',
  'blocked-by': '차단됨',
  duplicates: '다음의 중복',
  'duplicated-by': '중복 이슈',
  relates: '관련됨'
}

/** 화면에서 새로 고를 수 있는 관계(중복 이슈는 상대 쪽에서 "다음의 중복"으로 건다). */
export const LINK_RELATIONS: LinkRelation[] = ['blocked-by', 'blocks', 'duplicates', 'relates']

const RELATION: Record<IssueLinkType, Record<LinkDirection, LinkRelation>> = {
  blocks: { out: 'blocks', in: 'blocked-by' },
  duplicates: { out: 'duplicates', in: 'duplicated-by' },
  relates: { out: 'relates', in: 'relates' }
}

/** 이슈 issueId 에서 other 로 건 관계를 저장할 연결(id 제외)로 바꾼다. */
export function linkFromRelation(issueId: string, relation: LinkRelation, otherId: string): Omit<IssueLink, 'id'> {
  const type: IssueLinkType = relation === 'blocks' || relation === 'blocked-by' ? 'blocks' : relation === 'relates' ? 'relates' : 'duplicates'
  const incoming = relation === 'blocked-by' || relation === 'duplicated-by'
  return incoming ? { type, fromId: otherId, toId: issueId } : { type, fromId: issueId, toId: otherId }
}

export interface LinkView {
  link: IssueLink
  relation: LinkRelation
  other: Issue
}

/** 이슈에 걸린 연결을 그 이슈 쪽에서 본 관계로 돌려준다. 상대 이슈가 없는(삭제된) 연결은 뺀다. */
export function linksOf(issueId: string, issues: Issue[], links: IssueLink[]): LinkView[] {
  const byId = new Map(issues.map((i) => [i.id, i]))
  const out: LinkView[] = []
  for (const link of links) {
    const direction: LinkDirection | undefined = link.fromId === issueId ? 'out' : link.toId === issueId ? 'in' : undefined
    if (!direction) continue
    const other = byId.get(direction === 'out' ? link.toId : link.fromId)
    if (other) out.push({ link, relation: RELATION[link.type][direction], other })
  }
  return out
}

/** 연결을 만들 수 없는 이유 */
export type LinkError =
  /** 자기 자신과의 연결 */
  | 'self'
  /** 이슈가 없음 */
  | 'missing'
  /** 같은 두 이슈 사이에 같은 종류의 연결이 이미 있음(관련됨은 방향 무관) */
  | 'exists'
  /** 차단이 돌고 돌아 자신을 막게 됨, 또는 중복이 서로를 가리킴 */
  | 'cycle'
  /** 이미 다른 이슈의 중복으로 등록된 이슈 */
  | 'already-duplicate'

export const LINK_ERROR_MESSAGE: Record<LinkError, string> = {
  self: '자기 자신과는 연결할 수 없습니다.',
  missing: '연결할 이슈를 찾을 수 없습니다.',
  exists: '이미 연결된 이슈입니다.',
  cycle: '서로를 차단하거나 서로의 중복이 되는 연결은 만들 수 없습니다.',
  'already-duplicate': '이미 다른 이슈의 중복으로 등록된 이슈입니다.'
}

/** from 에서 같은 종류의 연결을 따라가 target 에 닿는지 */
function reaches(from: string, target: string, type: IssueLinkType, links: IssueLink[]): boolean {
  const seen = new Set<string>()
  const queue = [from]
  while (queue.length) {
    const cur = queue.pop()!
    if (cur === target) return true
    if (seen.has(cur)) continue
    seen.add(cur)
    for (const l of links) if (l.type === type && l.fromId === cur) queue.push(l.toId)
  }
  return false
}

/** 새 연결을 만들 수 있는지 검사한다. 가능하면 undefined. */
export function validateLink(issues: Issue[], links: IssueLink[], link: Omit<IssueLink, 'id'>): LinkError | undefined {
  const { type, fromId, toId } = link
  if (fromId === toId) return 'self'
  const ids = new Set(issues.map((i) => i.id))
  if (!ids.has(fromId) || !ids.has(toId)) return 'missing'
  const same = links.filter((l) => l.type === type)
  if (same.some((l) => (l.fromId === fromId && l.toId === toId) || (type === 'relates' && l.fromId === toId && l.toId === fromId))) {
    return 'exists'
  }
  if (type === 'relates') return undefined
  if (reaches(toId, fromId, type, links)) return 'cycle'
  if (type === 'duplicates' && same.some((l) => l.fromId === fromId)) return 'already-duplicate'
  return undefined
}

/** 이 이슈를 막고 있는, 아직 끝나지 않은 이슈들 */
export function openBlockers(issueId: string, issues: Issue[], links: IssueLink[]): Issue[] {
  const byId = new Map(issues.map((i) => [i.id, i]))
  return links
    .filter((l) => l.type === 'blocks' && l.toId === issueId)
    .map((l) => byId.get(l.fromId))
    .filter((i): i is Issue => i !== undefined && i.status !== 'done')
}

/** 끝나지 않은 차단 이슈가 있는 이슈 id 집합(목록·보드 표시용) */
export function blockedIds(issues: Issue[], links: IssueLink[]): Set<string> {
  const open = new Set(issues.filter((i) => i.status !== 'done').map((i) => i.id))
  return new Set(links.filter((l) => l.type === 'blocks' && open.has(l.fromId)).map((l) => l.toId))
}

/**
 * 상태를 next 로 바꿀 수 없으면 그 이유를 돌려준다.
 * 차단된 이슈는 진행 중·완료로 바꿀 수 없다(이미 그 상태였다면 그대로 둘 수는 있다).
 */
export function statusBlockReason(
  issue: Pick<Issue, 'id'>,
  prev: IssueStatus | undefined,
  next: IssueStatus,
  issues: Issue[],
  links: IssueLink[]
): string | undefined {
  if (next === 'backlog' || next === 'todo' || next === prev) return undefined
  const blockers = openBlockers(issue.id, issues, links)
  if (!blockers.length) return undefined
  return `차단됨: ${blockers.map((b) => b.key).join(', ')} 이(가) 끝나야 진행할 수 있습니다.`
}

/** 다른 이슈의 중복으로 등록된 이슈 id 집합. 진척도에서 뺀다. */
export function duplicateIds(links: IssueLink[]): Set<string> {
  return new Set(links.filter((l) => l.type === 'duplicates').map((l) => l.fromId))
}

/** 원본이 완료될 때 함께 완료할, 아직 끝나지 않은 중복 이슈들(중복의 중복 포함) */
export function duplicatesToClose(originalId: string, issues: Issue[], links: IssueLink[]): Issue[] {
  const byId = new Map(issues.map((i) => [i.id, i]))
  const out: Issue[] = []
  const seen = new Set<string>([originalId])
  const queue = [originalId]
  while (queue.length) {
    const cur = queue.pop()!
    for (const l of links) {
      if (l.type !== 'duplicates' || l.toId !== cur || seen.has(l.fromId)) continue
      seen.add(l.fromId)
      queue.push(l.fromId)
      const dup = byId.get(l.fromId)
      if (dup && dup.status !== 'done') out.push(dup)
    }
  }
  return out
}
