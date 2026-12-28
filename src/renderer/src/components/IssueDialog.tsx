import { useEffect, useState, type FormEvent } from 'react'
import { ISSUE_PRIORITY_LABEL, ISSUE_STATUS_LABEL, ISSUE_TYPE_LABEL } from '../../../shared/issues'
import type { Issue, IssuePriority, IssueStatus, IssueType, Project } from '../../../shared/types'

interface Props {
  issue: Issue
  isNew: boolean
  projects: Project[]
  onSave(issue: Issue): void
  onDelete(id: string): void
  onClose(): void
}

function options<T extends string>(labels: Record<T, string>) {
  return (Object.keys(labels) as T[]).map((value) => (
    <option key={value} value={value}>
      {labels[value]}
    </option>
  ))
}

export function IssueDialog({ issue, isNew, projects, onSave, onDelete, onClose }: Props) {
  const [draft, setDraft] = useState(issue)
  const patch = (p: Partial<Issue>): void => setDraft((d) => ({ ...d, ...p }))

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const submit = (e: FormEvent): void => {
    e.preventDefault()
    if (!draft.title.trim()) return
    onSave({
      ...draft,
      title: draft.title.trim(),
      description: draft.description?.trim() || undefined,
      startDate: draft.startDate || undefined,
      dueDate: draft.dueDate || undefined
    })
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="dialog issue-dialog" onSubmit={submit}>
        <div className="dialog-title">{isNew ? '새 이슈' : issue.key}</div>
        <input
          name="title"
          className="title-input"
          autoFocus
          required
          placeholder="무엇을 해야 하나요?"
          value={draft.title}
          onChange={(e) => patch({ title: e.target.value })}
        />
        <div className="field-grid">
          <label>
            <span>프로젝트</span>
            <select
              name="projectId"
              value={draft.projectId}
              disabled={!isNew}
              onChange={(e) => patch({ projectId: e.target.value })}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.key})
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>유형</span>
            <select name="type" value={draft.type} onChange={(e) => patch({ type: e.target.value as IssueType })}>
              {options(ISSUE_TYPE_LABEL)}
            </select>
          </label>
          <label>
            <span>상태</span>
            <select
              name="status"
              value={draft.status}
              onChange={(e) => patch({ status: e.target.value as IssueStatus })}
            >
              {options(ISSUE_STATUS_LABEL)}
            </select>
          </label>
          <label>
            <span>우선순위</span>
            <select
              name="priority"
              value={draft.priority}
              onChange={(e) => patch({ priority: e.target.value as IssuePriority })}
            >
              {options(ISSUE_PRIORITY_LABEL)}
            </select>
          </label>
          <label>
            <span>시작일</span>
            <input
              name="startDate"
              type="date"
              value={draft.startDate ?? ''}
              onChange={(e) => patch({ startDate: e.target.value })}
            />
          </label>
          <label>
            <span>기한</span>
            <input
              name="dueDate"
              type="date"
              value={draft.dueDate ?? ''}
              onChange={(e) => patch({ dueDate: e.target.value })}
            />
          </label>
        </div>
        <textarea
          name="description"
          placeholder="설명"
          rows={2}
          value={draft.description ?? ''}
          onChange={(e) => patch({ description: e.target.value })}
        />
        <div className="dialog-actions">
          {!isNew && (
            <button type="button" className="btn danger" onClick={() => onDelete(issue.id)}>
              삭제
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            취소
          </button>
          <button type="submit" className="btn primary">
            저장
          </button>
        </div>
      </form>
    </div>
  )
}
