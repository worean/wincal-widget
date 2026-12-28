import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // 에이전트 작업 공간(.claude/worktrees)과 빌드 결과물의 테스트는 실행하지 않는다.
    exclude: [...configDefaults.exclude, '.claude/**', 'out/**', 'dist/**']
  }
})
