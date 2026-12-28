import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ISSUE_PRIORITY_LABEL, ISSUE_STATUS_LABEL, ISSUE_TYPE_LABEL } from '../../../shared/issues'
import { allowedParents } from '../../../shared/wbs'
import type { Issue, IssuePriority, IssueStatus, IssueType, Project } from '../../../shared/types'

interface Props {
  issue: Issue
  isNew: boolean
  projects: Project[]
  /** 상위 이슈 후보를 고르기 위한 전체 이슈 */
  issues: Issue[]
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

/** 빈 칸은 없음, 0 이하나 숫자가 아닌 값도 없음으로 저장한다. */
const hoursValue = (text: string): number | undefined => {
  const n = Number(text)
  return text.trim() !== '' && Number.isFinite(n) && n > 0 ? n : undefined
}

export function IssueDialog({ issue, isNew, projects, issues, onSave, onDelete, onClose }: Props) {
  const [draft, setDraft] = useState(issue)
  const patch = (p: Partial<Issue>): void => setDraft((d) => ({ ...d, ...p }))

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // 유형 계층 규칙(D-ISS-01)에 맞는 같은 프로젝트의 이슈만 상위로 고를 수 있다.
  const parents = useMemo(
    () => allowedParents([...issues.filter((i) => i.id !== draft.id), draft], draft.id),
    [issues, draft]
  )
  // 유형이나 프로젝트를 바꿔 더는 허용되지 않는 상위는 연결을 끊는다.
  const parentId = parents.some((p) => p.id === draft.parentId) ? draft.parentId : undefined

  const submit = (e: FormEvent): void => {
    e.preventDefault()
    if (!draft.title.trim()) return
    onSave({
      ...draft,
      title: draft.title.trim(),
      parentId,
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
          <label>
            <span>추정 시간(h)</span>
            <input
              name="estimateHours"
              type="number"
              min="0"
              step="0.5"
              value={draft.estimateHours ?? ''}
              onChange={(e) => patch({ estimateHours: hoursValue(e.target.value) })}
            />
          </label>
          <label>
            <span>소요 시간(h)</span>
            <input
              name="spentHours"
              type="number"
              min="0"
              step="0.5"
              value={draft.spentHours ?? ''}
              onChange={(e) => patch({ spentHours: hoursValue(e.target.value) })}
            />
          </label>
          <label className="wide">
            <span>상위 이슈</span>
            <select
              name="parentId"
              value={parentId ?? ''}
              disabled={parents.length === 0}
              onChange={(e) => patch({ parentId: e.target.value || undefined })}
            >
              <option value="">{parents.length === 0 ? '고를 수 있는 상위 이슈 없음' : '없음'}</option>
              {parents.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.key} {p.title}
                </option>
              ))}
            </select>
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
