import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checksum, listMigrations, splitSql } from './migrate'

const dir = join(import.meta.dirname, '..', '..', '..', 'prisma', 'migrations')

describe('splitSql', () => {
  it('주석 줄을 버리고 줄 끝의 ; 에서 나눈다', () => {
    const sql = '-- CreateTable\nCREATE TABLE "A" (\n  "id" INTEGER\n);\n\n-- 설명; 여기서 끊지 않는다\nINSERT INTO "A" VALUES\n  (1),\n  (2);\n'
    expect(splitSql(sql)).toEqual(['CREATE TABLE "A" (\n  "id" INTEGER\n)', 'INSERT INTO "A" VALUES\n  (1),\n  (2)'])
  })
  it('줄 중간의 ; 에서는 나누지 않는다(문자열 안의 ;)', () => {
    expect(splitSql(`INSERT INTO "A" VALUES ('a; b');\r\nSELECT 1;`)).toEqual([`INSERT INTO "A" VALUES ('a; b')`, 'SELECT 1'])
  })
  it('실제 마이그레이션: 표 21개와 기본 행을 넣는 문장 5개', () => {
    const init = splitSql(readFileSync(join(dir, '20261230000000_init', 'migration.sql'), 'utf8'))
    expect(init.filter((s) => s.startsWith('CREATE TABLE'))).toHaveLength(21)
    expect(init.every((s) => /^CREATE (TABLE|UNIQUE INDEX|INDEX) /.test(s))).toBe(true)
    const seed = splitSql(readFileSync(join(dir, '20261230000100_seed_defaults', 'migration.sql'), 'utf8'))
    expect(seed).toHaveLength(5)
    expect(seed.every((s) => s.startsWith('INSERT INTO'))).toBe(true)
  })
})

describe('마이그레이션 목록', () => {
  it('이름순으로 돌려준다(초기 표가 기본 행보다 먼저)', () => {
    expect(listMigrations(dir).slice(0, 2)).toEqual(['20261230000000_init', '20261230000100_seed_defaults'])
  })
  it('폴더가 없으면 오류로 알린다', () => {
    expect(() => listMigrations(join(dir, '없는-폴더'))).toThrow()
  })
  it('체크섬은 파일의 SHA-256 이다(Prisma 가 기록하는 값과 같다)', () => {
    expect(checksum(readFileSync(join(dir, '20261230000000_init', 'migration.sql')))).toBe(
      'a291dce18e25c9bedae85ce960de61fd518318e98e14ebedc9b7883ed75ea273'
    )
  })
})
