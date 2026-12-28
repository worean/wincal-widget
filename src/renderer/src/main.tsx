import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ErrorBoundary, ErrorScreen } from './components/ErrorBoundary'
import { applyCachedTheme } from './lib/theme'
import './styles.css'

applyCachedTheme()
const root = createRoot(document.getElementById('root')!)
const isIssueWindow = location.hash === '#issues'
if (isIssueWindow) document.documentElement.dataset.window = 'issues'

// 화면 모듈은 동적으로 불러온다. 모듈을 불러오다 실패해도(구문 오류, 없는 export 등)
// 빈 창이 아니라 오류 화면을 보여 주기 위해서다.
// 같은 화면 묶음을 두 창이 쓴다: 위젯(기본)과 일감 관리 창(#issues)
const load = isIssueWindow
  ? import('./issues/IssueApp').then((m) => m.IssueApp)
  : import('./App').then((m) => m.App)

load.then(
  (Screen) =>
    root.render(
      <StrictMode>
        <ErrorBoundary>
          <Screen />
        </ErrorBoundary>
      </StrictMode>
    ),
  (error: unknown) => {
    console.error('[renderer] 화면 모듈 로드 실패', error)
    root.render(<ErrorScreen title="화면을 불러오지 못했습니다" error={error} />)
  }
)
