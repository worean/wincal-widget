import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { IssueApp } from './issues/IssueApp'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* 같은 화면 묶음을 두 창이 쓴다: 위젯(기본)과 일감 관리 창(#issues) */}
    {location.hash === '#issues' ? <IssueApp /> : <App />}
  </StrictMode>
)
