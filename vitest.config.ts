import { resolve } from 'node:path'
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  // 앱과 서버가 함께 쓰는 코드(packages/shared)의 별칭. 각 앱의 tsconfig·빌드 설정과 같은 값이다.
  resolve: { alias: { '@shared': resolve(__dirname, 'packages/shared/src') } },
  test: {
    // 에이전트 작업 공간(.claude/worktrees)과 빌드 결과물의 테스트는 실행하지 않는다.
    exclude: [...configDefaults.exclude, '.claude/**', '**/out/**', '**/dist/**']
  }
})
