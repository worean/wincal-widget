import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * 앱이 직접 적용하는 마이그레이션(D-ISS-08).
 * 설치본에는 prisma 명령(스키마 엔진)이 없으므로 `apps/desktop/prisma/migrations/<이름>/migration.sql` 을 읽어 순서대로 실행한다.
 * 적용 기록은 Prisma 와 같은 `_prisma_migrations` 표에 같은 형식(이름, 파일의 SHA-256)으로 남겨,
 * 개발할 때 `prisma migrate status` 가 같은 DB 를 그대로 읽을 수 있게 한다.
 */

/** SQL 을 실행하는 쪽. PrismaClient 가 이 모양을 만족한다. */
export interface SqlRunner {
  $executeRawUnsafe(sql: string, ...values: unknown[]): Promise<unknown>
  $queryRawUnsafe<T = unknown>(sql: string, ...values: unknown[]): Promise<T>
}

/** 마이그레이션 파일을 문장 단위로 나눈다. `--` 주석 줄은 버리고, 줄 끝의 `;` 에서 끊는다. */
export function splitSql(sql: string): string[] {
  const body = sql
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n')
  return body
    .split(/;[ \t]*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export const checksum = (content: string | Buffer): string => createHash('sha256').update(content).digest('hex')

/** 폴더 이름순(= 만든 순서)의 마이그레이션 이름 */
export function listMigrations(dir: string): string[] {
  if (!existsSync(dir)) throw new Error('마이그레이션 폴더가 없습니다: ' + dir)
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(dir, e.name, 'migration.sql')))
    .map((e) => e.name)
    .sort()
}

const CREATE_RECORDS = `CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id"                    TEXT PRIMARY KEY NOT NULL,
    "checksum"              TEXT NOT NULL,
    "finished_at"           DATETIME,
    "migration_name"        TEXT NOT NULL,
    "logs"                  TEXT,
    "rolled_back_at"        DATETIME,
    "started_at"            DATETIME NOT NULL DEFAULT current_timestamp,
    "applied_steps_count"   INTEGER UNSIGNED NOT NULL DEFAULT 0
)`

/**
 * 아직 적용하지 않은 마이그레이션을 순서대로 적용하고 그 이름들을 돌려준다.
 * 하나가 실패하면 그 마이그레이션에서 실행한 문장을 되돌리고 오류를 던진다(다음 실행 때 다시 시도한다).
 * @param transaction 여러 문장을 한 트랜잭션으로 실행하는 함수(PrismaClient.$transaction)
 */
export async function applyMigrations(
  db: SqlRunner,
  transaction: (run: (tx: SqlRunner) => Promise<void>) => Promise<void>,
  dir: string
): Promise<string[]> {
  await db.$executeRawUnsafe(CREATE_RECORDS)
  const rows = await db.$queryRawUnsafe<{ migration_name: string }[]>(
    `SELECT "migration_name" FROM "_prisma_migrations" WHERE "finished_at" IS NOT NULL AND "rolled_back_at" IS NULL`
  )
  const done = new Set(rows.map((r) => r.migration_name))
  const applied: string[] = []
  for (const name of listMigrations(dir)) {
    if (done.has(name)) continue
    const content = readFileSync(join(dir, name, 'migration.sql'))
    const statements = splitSql(content.toString('utf8'))
    const started = Date.now()
    await transaction(async (tx) => {
      for (const statement of statements) {
        // PRAGMA 는 결과 행을 돌려줘서 execute 로 실행하면 오류가 난다.
        if (/^pragma\b/i.test(statement)) await tx.$queryRawUnsafe(statement)
        else await tx.$executeRawUnsafe(statement)
      }
      await tx.$executeRawUnsafe(
        `INSERT INTO "_prisma_migrations" ("id", "checksum", "finished_at", "migration_name", "started_at", "applied_steps_count") VALUES (?, ?, ?, ?, ?, 1)`,
        randomUUID(),
        checksum(content),
        Date.now(),
        name,
        started
      )
    })
    applied.push(name)
  }
  return applied
}
