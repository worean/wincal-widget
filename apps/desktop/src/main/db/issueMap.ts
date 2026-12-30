import type { Issue, IssueHierarchy, IssueLinkType, IssuePriority, IssueStatus, IssueType, Project } from '@shared/types'
import { ISSUE_TYPES } from '@shared/types'

/**
 * 앱의 일감 데이터(packages/shared/src/types.ts)와 DB 행(apps/desktop/prisma/schema.prisma) 사이의 변환(D-ISS-08). 모두 순수 함수다.
 *  - 앱의 id(UUID)는 DB 의 uid 다. DB 의 정수 id 는 저장 계층 밖으로 나가지 않는다.
 *  - 날짜만 있는 값('YYYY-MM-DD')은 그 날짜의 UTC 자정으로 저장한다. 변환은 여기서만 한다.
 *  - 유형·상태·우선순위는 분류 표의 key 로 잇는다.
 */

/** 'YYYY-MM-DD' → 그 날짜의 UTC 자정 */
export function dayToDate(day: string | undefined): Date | null {
  if (!day) return null
  const date = new Date(`${day}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime())) throw new Error('날짜 형식이 잘못됐습니다: ' + day)
  return date
}

/** UTC 자정 → 'YYYY-MM-DD' */
export const dateToDay = (date: Date | null): string | undefined => (date ? date.toISOString().slice(0, 10) : undefined)

const isoToDate = (iso: string | undefined): Date | null => {
  if (!iso) return null
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date
}

const LINK_TYPE_TO_DB: Record<IssueLinkType, string> = { blocks: 'BLOCKS', duplicates: 'DUPLICATES', relates: 'RELATES_TO' }
const LINK_TYPE_FROM_DB = new Map(Object.entries(LINK_TYPE_TO_DB).map(([k, v]) => [v, k as IssueLinkType]))

export const linkTypeToDb = (type: IssueLinkType): string => LINK_TYPE_TO_DB[type]
/** 앱이 모르는 종류(다른 도구가 넣은 값)는 영향이 없는 "관련됨"으로 읽는다. */
export const linkTypeFromDb = (type: string): IssueLinkType => LINK_TYPE_FROM_DB.get(type) ?? 'relates'

/** 상태 분류 → 앱의 상태. 앱이 모르는(사용자가 DB 에 더한) 상태를 읽을 때 쓴다. */
const STATUS_BY_CATEGORY: Record<string, IssueStatus> = { BACKLOG: 'backlog', TODO: 'todo', IN_PROGRESS: 'doing', DONE: 'done' }
const STATUSES: IssueStatus[] = ['backlog', 'todo', 'doing', 'done']
const PRIORITIES: IssuePriority[] = ['highest', 'high', 'medium', 'low', 'lowest']

export function statusFromDb(row: { key: string | null; category: string }): IssueStatus {
  if (row.key && (STATUSES as string[]).includes(row.key)) return row.key as IssueStatus
  return STATUS_BY_CATEGORY[row.category] ?? 'todo'
}
export const typeFromDb = (key: string | null): IssueType => (key && (ISSUE_TYPES as string[]).includes(key) ? (key as IssueType) : 'task')
export const priorityFromDb = (key: string | null): IssuePriority =>
  key && (PRIORITIES as string[]).includes(key) ? (key as IssuePriority) : 'medium'

/** 이슈 키(<프로젝트 키>-<번호>)의 번호 */
export function issueNumber(key: string): number {
  const n = Number(key.slice(key.lastIndexOf('-') + 1))
  if (!Number.isInteger(n) || n < 1) throw new Error('이슈 키에서 번호를 읽을 수 없습니다: ' + key)
  return n
}

// ---------- 프로젝트 ----------

export interface ProjectRow {
  uid: string
  key: string
  name: string
  color: string
  visible: boolean
  nextIssueNumber: number
  plannedStartDate: Date | null
  dueDate: Date | null
}

export const projectToRow = (p: Project): ProjectRow => ({
  uid: p.id,
  key: p.key,
  name: p.name,
  color: p.color,
  visible: p.visible,
  nextIssueNumber: p.nextNumber,
  plannedStartDate: dayToDate(p.startDate),
  dueDate: dayToDate(p.endDate)
})

export function projectFromRow(row: ProjectRow): Project {
  const project: Project = { id: row.uid, key: row.key, name: row.name, color: row.color, visible: row.visible, nextNumber: row.nextIssueNumber }
  const start = dateToDay(row.plannedStartDate)
  const end = dateToDay(row.dueDate)
  if (start) project.startDate = start
  if (end) project.endDate = end
  return project
}

// ---------- 이슈 ----------

/** 다른 표를 가리키지 않는 이슈 칸 */
export interface IssueFields {
  uid: string
  issueNumber: number | null
  title: string
  description: string | null
  plannedStartDate: Date | null
  dueDate: Date | null
  actualEndDate: Date | null
  estimatedHours: number | null
  loggedHours: number | null
  order: number | null
  createdAt: Date
  updatedAt: Date
}

export function issueToFields(issue: Issue): IssueFields {
  const created = isoToDate(issue.createdAt) ?? new Date()
  return {
    uid: issue.id,
    issueNumber: issueNumber(issue.key),
    title: issue.title,
    description: issue.description ?? null,
    plannedStartDate: dayToDate(issue.startDate),
    dueDate: dayToDate(issue.dueDate),
    actualEndDate: isoToDate(issue.completedAt),
    estimatedHours: issue.estimateHours ?? null,
    loggedHours: issue.spentHours ?? null,
    order: issue.order ?? null,
    createdAt: created,
    updatedAt: isoToDate(issue.updatedAt) ?? created
  }
}

/** 읽을 때 필요한, 이슈가 가리키는 행들의 값 */
export interface IssueRefs {
  projectUid: string
  projectKey: string
  typeKey: string | null
  status: { key: string | null; category: string }
  priorityKey: string | null
  parentUid: string | null
}

/** 값이 없는 칸은 키 자체를 두지 않는다(JSON 으로 저장하던 때와 같은 모양). */
export function issueFromRow(row: IssueFields, refs: IssueRefs): Issue {
  const status = statusFromDb(refs.status)
  const issue: Issue = {
    id: row.uid,
    projectId: refs.projectUid,
    key: `${refs.projectKey}-${row.issueNumber ?? 0}`,
    type: typeFromDb(refs.typeKey),
    title: row.title,
    status,
    priority: priorityFromDb(refs.priorityKey),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  }
  if (row.description !== null) issue.description = row.description
  const start = dateToDay(row.plannedStartDate)
  const due = dateToDay(row.dueDate)
  if (start) issue.startDate = start
  if (due) issue.dueDate = due
  if (refs.parentUid !== null) issue.parentId = refs.parentUid
  if (row.estimatedHours !== null) issue.estimateHours = row.estimatedHours
  if (row.loggedHours !== null) issue.spentHours = row.loggedHours
  if (row.order !== null) issue.order = row.order
  if (status === 'done' && row.actualEndDate) issue.completedAt = row.actualEndDate.toISOString()
  return issue
}

// ---------- 유형 구조 ----------

/** 유형 구조를 (상위, 하위) 쌍으로 편다. 같은 쌍은 한 번만. */
export function hierarchyToPairs(hierarchy: IssueHierarchy): [IssueType, IssueType][] {
  const pairs: [IssueType, IssueType][] = []
  for (const parent of ISSUE_TYPES) {
    for (const child of new Set(hierarchy[parent] ?? [])) if (ISSUE_TYPES.includes(child)) pairs.push([parent, child])
  }
  return pairs
}

/** (상위 key, 하위 key) 쌍 → 유형 구조. 앱이 모르는 유형의 쌍은 버린다. */
export function hierarchyFromPairs(pairs: [string | null, string | null][]): IssueHierarchy {
  const out = Object.fromEntries(ISSUE_TYPES.map((t) => [t, [] as IssueType[]])) as IssueHierarchy
  const known = (key: string | null): key is IssueType => key !== null && (ISSUE_TYPES as string[]).includes(key)
  for (const [parent, child] of pairs) if (known(parent) && known(child)) out[parent].push(child)
  for (const t of ISSUE_TYPES) out[t] = ISSUE_TYPES.filter((c) => out[t].includes(c))
  return out
}

// ---------- 바뀐 것 찾기 ----------

export interface Diff<T> {
  /** 새로 생긴 것 */
  added: T[]
  /** 내용이 달라진 것 */
  changed: T[]
  /** 없어진 것의 id */
  removed: string[]
}

/** id 로 맞춰 본 차이. 내용 비교는 JSON 으로 한다(값이 없는 키는 없는 것으로 본다). */
export function diffById<T extends { id: string }>(prev: T[], next: T[]): Diff<T> {
  const before = new Map(prev.map((x) => [x.id, JSON.stringify(x)]))
  const after = new Set(next.map((x) => x.id))
  const added: T[] = []
  const changed: T[] = []
  for (const item of next) {
    const old = before.get(item.id)
    if (old === undefined) added.push(item)
    else if (old !== JSON.stringify(item)) changed.push(item)
  }
  return { added, changed, removed: prev.filter((x) => !after.has(x.id)).map((x) => x.id) }
}

