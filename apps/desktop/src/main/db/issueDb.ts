import { PrismaClient } from '@prisma/client'
import type { Issue, IssueData, IssueHierarchy, IssueLink, Project } from '@shared/types'
import {
  diffById,
  hierarchyFromPairs,
  hierarchyToPairs,
  issueFromRow,
  issueToFields,
  linkTypeFromDb,
  linkTypeToDb,
  projectFromRow,
  projectToRow
} from './issueMap'
import { applyMigrations, type SqlRunner } from './migrate'

/**
 * 일감 데이터베이스(D-ISS-08). 프로젝트·이슈·이슈 연결·유형 구조를 SQLite 파일에 Prisma 로 읽고 쓴다.
 * 앱은 전체를 메모리에 올려 두고 쓰므로(apps/desktop/src/main/store.ts) 여기서는 "전부 읽기"와 "바뀐 것만 쓰기"만 한다.
 * 규칙 검사(상위 유형, 차단, 중복)는 store 와 packages/shared/src 가 하고, 이 계층은 저장만 한다.
 */
export interface IssueDb {
  /** 전체를 앱의 모양으로 읽는다. */
  load(): Promise<{ data: IssueData; hierarchy: IssueHierarchy }>
  /** prev 에서 next 로 바뀐 것만 한 트랜잭션으로 쓴다. 실패하면 아무것도 바뀌지 않는다. */
  save(prev: IssueData, next: IssueData): Promise<void>
  saveHierarchy(hierarchy: IssueHierarchy): Promise<void>
  close(): Promise<void>
}

/** 한 번의 저장에 허용하는 시간. 처음 JSON 에서 옮길 때 이슈가 많을 수 있어 넉넉히 둔다. */
const TX_OPTIONS = { maxWait: 10_000, timeout: 120_000 }

const need = <T>(value: T | undefined, what: string): T => {
  if (value === undefined) throw new Error('일감 데이터베이스에서 찾을 수 없습니다: ' + what)
  return value
}

/** DB 파일을 열고, 아직 적용하지 않은 마이그레이션을 적용한다. */
export async function openIssueDb(file: string, migrationsDir: string): Promise<IssueDb> {
  const prisma = new PrismaClient({ datasources: { db: { url: 'file:' + file.replace(/\\/g, '/') } } })
  try {
    const applied = await applyMigrations(
      prisma,
      (run) => prisma.$transaction((tx) => run(tx as unknown as SqlRunner), TX_OPTIONS),
      migrationsDir
    )
    if (applied.length) console.log('[db] 마이그레이션 적용:', applied.join(', '))
  } catch (err) {
    await prisma.$disconnect().catch(() => undefined)
    throw err
  }

  // 앱의 id(uid) → DB 의 정수 id. load 와 save 가 채운다.
  const projectIds = new Map<string, number>()
  const issueIds = new Map<string, number>()
  // 분류 표의 key → id. 앱이 실행 중에는 바뀌지 않는다.
  let lookups: { type: Map<string, number>; status: Map<string, number>; priority: Map<string, number> } | undefined

  async function loadLookups(): Promise<NonNullable<typeof lookups>> {
    if (lookups) return lookups
    const [types, statuses, priorities] = await Promise.all([
      prisma.issueType.findMany({ select: { id: true, key: true } }),
      prisma.issueStatus.findMany({ select: { id: true, key: true } }),
      prisma.issuePriority.findMany({ select: { id: true, key: true } })
    ])
    const byKey = (rows: { id: number; key: string | null }[]): Map<string, number> =>
      new Map(rows.filter((r) => r.key !== null).map((r) => [r.key!, r.id]))
    lookups = { type: byKey(types), status: byKey(statuses), priority: byKey(priorities) }
    return lookups
  }

  return {
    async load() {
      const [projects, issues, links, pairs] = await Promise.all([
        prisma.project.findMany({ orderBy: { id: 'asc' } }),
        prisma.issue.findMany({
          orderBy: { id: 'asc' },
          include: { type: { select: { key: true } }, status: { select: { key: true, category: true } }, priority: { select: { key: true } } }
        }),
        prisma.issueLink.findMany({ orderBy: { id: 'asc' } }),
        prisma.issueTypeHierarchy.findMany({ select: { parentType: { select: { key: true } }, childType: { select: { key: true } } } })
      ])
      projectIds.clear()
      issueIds.clear()
      for (const p of projects) projectIds.set(p.uid, p.id)
      for (const i of issues) issueIds.set(i.uid, i.id)
      const projectById = new Map(projects.map((p) => [p.id, p]))
      const issueUid = new Map(issues.map((i) => [i.id, i.uid]))

      const data: IssueData = {
        projects: projects.map(projectFromRow),
        issues: issues.map((row): Issue => {
          const project = need(projectById.get(row.projectId), `프로젝트 ${row.projectId}`)
          return issueFromRow(row, {
            projectUid: project.uid,
            projectKey: project.key,
            typeKey: row.type.key,
            status: row.status,
            priorityKey: row.priority.key,
            parentUid: row.parentId === null ? null : (issueUid.get(row.parentId) ?? null)
          })
        }),
        links: links.map(
          (l): IssueLink => ({
            id: l.uid,
            type: linkTypeFromDb(l.type),
            fromId: need(issueUid.get(l.sourceIssueId), `이슈 ${l.sourceIssueId}`),
            toId: need(issueUid.get(l.targetIssueId), `이슈 ${l.targetIssueId}`)
          })
        )
      }
      return { data, hierarchy: hierarchyFromPairs(pairs.map((p) => [p.parentType.key, p.childType.key])) }
    },

    async save(prev, next) {
      const dp = diffById<Project>(prev.projects, next.projects)
      const di = diffById<Issue>(prev.issues, next.issues)
      const dl = diffById<IssueLink>(prev.links, next.links)
      const touched = [dp, di, dl].some((d) => d.added.length || d.changed.length || d.removed.length)
      if (!touched) return

      const keys = await loadLookups()
      // 이 트랜잭션에서 새로 만든 행의 id. 끝까지 성공한 뒤에만 projectIds·issueIds 에 합친다.
      const newProjects = new Map<string, number>()
      const newIssues = new Map<string, number>()
      const projectId = (uid: string): number => need(newProjects.get(uid) ?? projectIds.get(uid), `프로젝트 ${uid}`)
      const issueId = (uid: string): number => need(newIssues.get(uid) ?? issueIds.get(uid), `이슈 ${uid}`)
      const refs = (issue: Issue): { typeId: number; statusId: number; priorityId: number } => ({
        typeId: need(keys.type.get(issue.type), `이슈 유형 ${issue.type}`),
        statusId: need(keys.status.get(issue.status), `상태 ${issue.status}`),
        priorityId: need(keys.priority.get(issue.priority), `우선순위 ${issue.priority}`)
      })

      await prisma.$transaction(async (tx) => {
        // 지우기: 연결 → 이슈 → 프로젝트. 이슈를 지우면 하위 이슈의 상위 연결은 DB 가 끊는다(앱의 동작과 같다).
        if (dl.removed.length) await tx.issueLink.deleteMany({ where: { uid: { in: dl.removed } } })
        if (di.removed.length) await tx.issue.deleteMany({ where: { uid: { in: di.removed } } })
        if (dp.removed.length) await tx.project.deleteMany({ where: { uid: { in: dp.removed } } })

        for (const p of dp.added) {
          const row = await tx.project.create({ data: projectToRow(p), select: { id: true } })
          newProjects.set(p.id, row.id)
        }
        for (const p of dp.changed) await tx.project.update({ where: { uid: p.id }, data: projectToRow(p) })

        // 새 이슈는 상위 없이 먼저 만들고, 상위 연결은 모두 만든 뒤에 건다(새 이슈끼리 상하위일 수 있다).
        for (const i of di.added) {
          const row = await tx.issue.create({
            data: { ...issueToFields(i), ...refs(i), projectId: projectId(i.projectId) },
            select: { id: true }
          })
          newIssues.set(i.id, row.id)
        }
        for (const i of di.added) {
          if (i.parentId !== undefined) await tx.issue.update({ where: { uid: i.id }, data: { parentId: issueId(i.parentId), updatedAt: issueToFields(i).updatedAt } })
        }
        for (const i of di.changed) {
          await tx.issue.update({
            where: { uid: i.id },
            data: { ...issueToFields(i), ...refs(i), parentId: i.parentId === undefined ? null : issueId(i.parentId) }
          })
        }

        for (const l of dl.added) {
          await tx.issueLink.create({
            data: { uid: l.id, type: linkTypeToDb(l.type), sourceIssueId: issueId(l.fromId), targetIssueId: issueId(l.toId) }
          })
        }
        // 연결은 지우고 새로 만들 뿐 고치지 않는다. 그래도 내용이 달라졌으면 그대로 반영한다.
        for (const l of dl.changed) {
          await tx.issueLink.update({
            where: { uid: l.id },
            data: { type: linkTypeToDb(l.type), sourceIssueId: issueId(l.fromId), targetIssueId: issueId(l.toId) }
          })
        }
      }, TX_OPTIONS)

      for (const uid of di.removed) issueIds.delete(uid)
      for (const uid of dp.removed) projectIds.delete(uid)
      for (const [uid, id] of newProjects) projectIds.set(uid, id)
      for (const [uid, id] of newIssues) issueIds.set(uid, id)
    },

    async saveHierarchy(hierarchy) {
      const keys = await loadLookups()
      const rows = hierarchyToPairs(hierarchy).map(([parent, child]) => ({
        parentTypeId: need(keys.type.get(parent), `이슈 유형 ${parent}`),
        childTypeId: need(keys.type.get(child), `이슈 유형 ${child}`)
      }))
      await prisma.$transaction([prisma.issueTypeHierarchy.deleteMany({}), prisma.issueTypeHierarchy.createMany({ data: rows })])
    },

    close: () => prisma.$disconnect()
  }
}
