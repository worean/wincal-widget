// E2E 실행기. 빌드된 앱을 임시 데이터 폴더로 실제 실행해서 시나리오를 수행하고
// 단계별 결과(results.json)와 화면 캡처(screenshots/)를 남긴다.
//   사용: npm run e2e -- <시나리오 이름> [결과 폴더]     (기본 결과 폴더: reports/latest/<시나리오>)
//   시나리오: apps/desktop/e2e/<이름>.mjs 가 ({ day, filesDir }) => ({ seed, seedCache?, runs, checkSaved? }) 를 default export 한다.
import electronPath from 'electron'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const name = process.argv[2]
const available = readdirSync(here)
  .filter((f) => f.endsWith('.mjs') && f !== 'index.mjs')
  .map((f) => f.replace(/\.mjs$/, ''))
if (!available.includes(name)) {
  console.error(`시나리오를 지정하세요: ${available.join(', ')}`)
  process.exit(2)
}
// 결과 폴더는 저장소 루트 기준이다. 폴더를 직접 주면 명령을 실행한 위치(npm 이 INIT_CWD 로 알려 준다) 기준으로 읽는다.
const repoRoot = resolve(here, '..', '..', '..')
const outDir = process.argv[3]
  ? resolve(process.env.INIT_CWD ?? process.cwd(), process.argv[3])
  : join(repoRoot, 'reports', 'latest', name)

const pad = (n) => String(n).padStart(2, '0')
/** 오늘 기준 offset 일 뒤의 'YYYY-MM-DD' */
const day = (offset) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const userData = mkdtempSync(join(tmpdir(), 'wincal-e2e-'))
// 시나리오가 쓸 임시 파일 폴더(앱 데이터 폴더와 분리)
const filesDir = join(userData, 'files')
mkdirSync(filesDir)

const { default: scenario } = await import(pathToFileURL(join(here, `${name}.mjs`)).href)
const { seed, seedCache, runs, checkSaved } = scenario({ day, filesDir })
const dataFile = join(userData, 'wincal-data.json')
writeFileSync(dataFile, JSON.stringify(seed ?? {}))
// 외부 캘린더에서 이미 받아 둔 일정(로그인 없이 Google 일정 화면을 확인할 때 쓴다)
if (seedCache) writeFileSync(join(userData, 'wincal-external-cache.json'), JSON.stringify(seedCache))
rmSync(join(outDir, 'screenshots'), { recursive: true, force: true })
mkdirSync(join(outDir, 'screenshots'), { recursive: true })

const results = []
for (const { label, steps } of runs) {
  const dir = join(userData, `out-${label}`)
  const file = join(userData, `${label}.json`)
  writeFileSync(file, JSON.stringify({ outDir: dir, steps }))
  const r = spawnSync(electronPath, ['.'], {
    env: { ...process.env, WINCAL_USER_DATA: userData, WINCAL_E2E: file },
    encoding: 'utf8',
    timeout: 120_000
  })
  if (r.stderr?.trim()) console.error(r.stderr.trim())
  const stepResults = JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8'))
  steps.forEach((step, i) => {
    const res = stepResults[i] ?? { name: step.name, pass: false, error: '실행되지 않음' }
    results.push({ ...res, checked: 'expect' in step, expect: step.expect })
    if (step.shot && stepResults[i]) {
      writeFileSync(join(outDir, 'screenshots', step.shot), readFileSync(join(dir, step.shot)))
    }
  })
}

if (checkSaved) {
  // 설정·캘린더·로컬 일정은 JSON 파일에, 일감(프로젝트·이슈·연결)은 DB 에 있다. 앱이 끝내기 전에 DB 에서 다시 읽어 남긴 파일을 합쳐 준다.
  const issuesFile = join(userData, 'wincal-issues-saved.json')
  const savedIssues = existsSync(issuesFile) ? JSON.parse(readFileSync(issuesFile, 'utf8')) : {}
  const check = checkSaved({ ...JSON.parse(readFileSync(dataFile, 'utf8')), ...savedIssues })
  results.push({ ...check, checked: true, pass: JSON.stringify(check.value) === JSON.stringify(check.expect) })
}

writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2))
rmSync(userData, { recursive: true, force: true })

const checks = results.filter((r) => r.checked)
const failed = results.filter((r) => !r.pass)
for (const r of results) {
  if (!r.checked && r.pass) continue
  console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}`)
  if (!r.pass) {
    console.log(`      기대: ${JSON.stringify(r.expect)}\n      실제: ${JSON.stringify(r.value)} ${r.error ?? ''}`)
  }
}
console.log(`\n[${name}] 검증 ${checks.length}건 중 ${checks.filter((r) => r.pass).length}건 통과, 실패 ${failed.length}건 → ${outDir}`)
process.exit(failed.length ? 1 : 0)
