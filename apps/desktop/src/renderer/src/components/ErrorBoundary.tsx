import { Component, type ErrorInfo, type ReactNode } from 'react'

/** 무엇이든 화면에 보여 줄 수 있는 글로 바꾼다. */
export function describeError(error: unknown): { message: string; detail: string } {
  if (error instanceof Error) {
    return { message: `${error.name}: ${error.message}`, detail: error.stack ?? '' }
  }
  if (typeof error === 'string') return { message: error, detail: '' }
  try {
    return { message: JSON.stringify(error) ?? String(error), detail: '' }
  } catch {
    return { message: String(error), detail: '' }
  }
}

/** 화면을 그릴 수 없을 때 빈 창 대신 보여 주는 오류 화면 */
export function ErrorScreen({ title, error, extra }: { title: string; error: unknown; extra?: string }) {
  const { message, detail } = describeError(error)
  const text = [message, detail, extra].filter(Boolean).join('\n\n')
  return (
    <div className="error-screen" role="alert">
      <div className="error-title">{title}</div>
      <div className="error-message">{message}</div>
      {(detail || extra) && <pre className="error-detail">{[detail, extra].filter(Boolean).join('\n\n')}</pre>}
      <div className="error-actions">
        <button type="button" className="btn" onClick={() => void navigator.clipboard.writeText(text)}>
          오류 내용 복사
        </button>
        <button type="button" className="btn primary" onClick={() => location.reload()}>
          다시 불러오기
        </button>
      </div>
    </div>
  )
}

interface State {
  /** 화면을 그리다 난 오류: 화면 전체를 오류 화면으로 바꾼다. */
  fatal: { error: unknown; stack: string } | null
  /** 클릭 처리·저장 같은 화면 밖 오류: 화면은 두고 아래에 알림만 띄운다. */
  notices: { id: number; message: string }[]
}

/**
 * 앱 전체를 감싼다.
 * - 렌더링 오류는 React 가 화면을 통째로 비우므로 오류 화면으로 바꿔 보여 준다.
 * - 이벤트 처리기·Promise 에서 난 오류는 React 가 잡지 못하므로 window 이벤트로 받아 알림으로 보여 준다.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { fatal: null, notices: [] }
  private nextId = 1

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { fatal: { error, stack: '' } }
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('[renderer] 화면 오류', error, info.componentStack)
    this.setState({ fatal: { error, stack: info.componentStack ?? '' } })
  }

  componentDidMount(): void {
    window.addEventListener('error', this.onError)
    window.addEventListener('unhandledrejection', this.onRejection)
  }

  componentWillUnmount(): void {
    window.removeEventListener('error', this.onError)
    window.removeEventListener('unhandledrejection', this.onRejection)
  }

  private onError = (e: ErrorEvent): void => {
    // 이미지 같은 리소스 로드 실패는 error 가 비어 있고 message 도 없다.
    if (!e.error && !e.message) return
    this.notify(e.error ?? e.message)
  }

  private onRejection = (e: PromiseRejectionEvent): void => this.notify(e.reason)

  private notify(error: unknown): void {
    const { message } = describeError(error)
    this.setState((s) => {
      // 같은 오류가 반복되면 한 번만 보여 준다.
      if (s.notices.some((n) => n.message === message)) return null
      return { notices: [...s.notices.slice(-2), { id: this.nextId++, message }] }
    })
  }

  private dismiss(id: number): void {
    this.setState((s) => ({ notices: s.notices.filter((n) => n.id !== id) }))
  }

  render(): ReactNode {
    const { fatal, notices } = this.state
    if (fatal) {
      return <ErrorScreen title="화면을 표시하지 못했습니다" error={fatal.error} extra={fatal.stack.trim()} />
    }
    return (
      <>
        {this.props.children}
        {notices.length > 0 && (
          <div className="error-notices">
            {notices.map((n) => (
              <div key={n.id} className="error-notice" role="alert">
                <span className="error-notice-text">{n.message}</span>
                <button type="button" className="btn" onClick={() => this.dismiss(n.id)}>
                  닫기
                </button>
              </div>
            ))}
          </div>
        )}
      </>
    )
  }
}
