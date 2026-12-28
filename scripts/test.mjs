// vitest 실행 래퍼.
// Windows 에서 작업 폴더의 드라이브 문자가 소문자(d:\...)이면 vitest 가 모듈을 두 번 불러
// "Cannot read properties of undefined (reading 'config')" 로 모든 테스트가 실패한다.
// (VS Code 터미널이 소문자 드라이브로 열리는 경우가 있다.) 드라이브 문자를 대문자로 맞춰 실행한다.
import { spawnSync } from 'node:child_process'

const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase())
const args = process.argv.slice(2)
const result = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', ...(args.length ? args : ['run'])], {
  cwd,
  stdio: 'inherit'
})
process.exit(result.status ?? 1)
