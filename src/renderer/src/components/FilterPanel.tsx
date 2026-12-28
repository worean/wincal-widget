import { useEffect, useRef } from 'react'
import { ISSUE_TYPE_LABEL } from '../../../shared/issues'
import type { CalendarSource, IssueType, Project } from '../../../shared/types'

/** 필터에 나오는 이슈 유형 순서 */
export const FILTER_ISSUE_TYPES: IssueType[] = ['task', 'bug', 'story', 'subtask', 'epic']

interface Props {
  calendars: CalendarSource[]
  projects: Project[]
  hiddenIssueTypes: IssueType[]
  onToggleCalendar(calendar: CalendarSource): void
  onToggleProject(project: Project): void
  onToggleIssueType(type: IssueType): void
  /** 캘린더·프로젝트·유형(에픽 제외)을 모두 표시로 되돌린다. */
  onReset(): void
  onClose(): void
}

/**
 * 달력에 무엇을 보일지 고른다. 세 기준은 겹쳐서 적용된다:
 * 고른 캘린더의 일정 + (고른 프로젝트의, 고른 유형의 이슈).
 */
export function FilterPanel({
  calendars,
  projects,
  hiddenIssueTypes,
  onToggleCalendar,
  onToggleProject,
  onToggleIssueType,
  onReset,
  onClose
}: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    // 패널 밖을 누르면 닫는다. 필터 버튼을 다시 누른 경우는 버튼이 직접 닫는다.
    const onDown = (e: MouseEvent): void => {
      const target = e.target as HTMLElement
      if (!ref.current?.contains(target) && !target.closest('.filter-toggle')) onClose()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onDown)
    }
  }, [onClose])

  return (
    <div className="filter-panel" ref={ref} role="dialog" aria-label="달력 필터">
      <section className="filter-group" data-group="calendar">
        <h2 className="filter-title">캘린더</h2>
        {calendars.map((c) => (
          <label key={c.id} className="check filter-item">
            <input type="checkbox" checked={c.visible} onChange={() => onToggleCalendar(c)} />
            <span className="dot" style={{ background: c.color }} />
            <span className="filter-name">{c.name}</span>
          </label>
        ))}
      </section>
      <section className="filter-group" data-group="type">
        <h2 className="filter-title">이슈 유형</h2>
        {FILTER_ISSUE_TYPES.map((type) => (
          <label key={type} className="check filter-item">
            <input type="checkbox" checked={!hiddenIssueTypes.includes(type)} onChange={() => onToggleIssueType(type)} />
            <span className="filter-name">{ISSUE_TYPE_LABEL[type]}</span>
          </label>
        ))}
      </section>
      <section className="filter-group" data-group="project">
        <h2 className="filter-title">프로젝트</h2>
        {projects.length === 0 && <p className="hint">프로젝트가 없습니다.</p>}
        {projects.map((p) => (
          <label key={p.id} className="check filter-item">
            <input type="checkbox" checked={p.visible} onChange={() => onToggleProject(p)} />
            <span className="dot" style={{ background: p.color }} />
            <span className="filter-name">{p.name}</span>
            <span className="mono-key dim">{p.key}</span>
          </label>
        ))}
      </section>
      <div className="filter-foot">
        <p className="hint">고른 캘린더의 일정과, 고른 프로젝트·유형의 이슈를 함께 표시합니다.</p>
        <button type="button" className="btn" onClick={onReset}>
          모두 표시
        </button>
      </div>
    </div>
  )
}
