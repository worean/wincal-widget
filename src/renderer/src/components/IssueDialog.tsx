import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ISSUE_PRIORITY_LABEL, ISSUE_STATUS_LABEL, ISSUE_TYPE_LABEL } from '../../../shared/issues'
import {
  LINK_ERROR_MESSAGE,
  LINK_RELATION_LABEL,
  LINK_RELATIONS,
  linkFromRelation,
  linksOf,
  openBlockers,
  statusBlockReason,
  validateLink,
  type LinkRelation
} from '../../../shared/links'
import { allowedParents } from '../../../shared/wbs'
import type { Issue, IssueHierarchy, IssueLink, IssuePriority, IssueStatus, IssueType, Project } from '../../../shared/types'
import { Icon } from './Icon'

interface Props {
  issue: Issue
  isNew: boolean
  projects: Project[]
  /** 상위 이슈 후보를 고르기 위한 전체 이슈 */
  issues: Issue[]
  /** 유형 구조(상위로 고를 수 있는 이슈를 정한다) */
  hierarchy: IssueHierarchy
  links: IssueLink[]
  /** 연결은 이슈 저장과 별개로 바로 반영된다. */
  onAddLink(link: Omit<IssueLink, 'id'>): void
  onRemoveLink(id: string): void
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

export function IssueDialog({ issue, isNew, projects, issues, hierarchy, links, onAddLink, onRemoveLink, onSave, onDelete, onClose }: Props) {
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
    () => allowedParents([...issues.filter((i) => i.id !== draft.id), draft], draft.id, hierarchy),
    [issues, draft, hierarchy]
  )
  // 유형이나 프로젝트를 바꿔 더는 허용되지 않는 상위는 연결을 끊는다.
  const parentId = parents.some((p) => p.id === draft.parentId) ? draft.parentId : undefined

  // 연결(D-ISS-06): 저장된 이슈에만 걸 수 있다.
  const linked = useMemo(() => linksOf(issue.id, issues, links), [issue.id, issues, links])
  const blockers = useMemo(() => openBlockers(issue.id, issues, links), [issue.id, issues, links])
  const [relation, setRelation] = useState<LinkRelation>('blocked-by')
  const [targetId, setTargetId] = useState('')
  const projectKey = new Map(projects.map((p) => [p.id, p.key]))
  // 고른 관계로 연결할 수 있는 이슈만 보여 준다.
  const targets = issues
    .filter((i) => i.id !== issue.id && !validateLink(issues, links, linkFromRelation(issue.id, relation, i.id)))
    .sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }))
  const [linkError, setLinkError] = useState('')
  const addLink = (): void => {
    const link = linkFromRelation(issue.id, relation, targetId)
    const error = validateLink(issues, links, link)
    setLinkError(error ? LINK_ERROR_MESSAGE[error] : '')
    if (error) return
    onAddLink(link)
    setTargetId('')
  }
  // 연결 때문에 저장된 상태가 바뀌면(끝난 이슈의 중복으로 등록 → 완료) 편집 중인 값도 맞춘다.
  const storedStatus = issues.find((i) => i.id === issue.id)?.status
  useEffect(() => {
    if (storedStatus) setDraft((d) => (d.status === storedStatus ? d : { ...d, status: storedStatus }))
  }, [storedStatus])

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
              {(Object.keys(ISSUE_STATUS_LABEL) as IssueStatus[]).map((s) => (
                // 차단된 이슈는 진행 중·완료로 바꿀 수 없다.
                <option key={s} value={s} disabled={Boolean(statusBlockReason(issue, isNew ? undefined : issue.status, s, issues, links))}>
                  {ISSUE_STATUS_LABEL[s]}
                </option>
              ))}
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
        {blockers.length > 0 && (
          <p className="hint link-blocked">
            차단됨: {blockers.map((b) => b.key).join(', ')} 이(가) 끝나야 진행 중·완료로 바꿀 수 있습니다.
          </p>
        )}
        {!isNew && (
          <div className="links">
            <span className="links-title">연결된 이슈</span>
            {linked.map(({ link, relation: rel, other }) => (
              <div className="link-row" key={link.id} data-relation={rel} data-key={other.key}>
                <span className="link-relation">{LINK_RELATION_LABEL[rel]}</span>
                <span className="mono-key">{other.key}</span>
                <span className={`link-title status-${other.status}`}>{other.title}</span>
                <span className="dim">{ISSUE_STATUS_LABEL[other.status]}</span>
                <button type="button" className="icon-btn" aria-label={`${other.key} 연결 해제`} title="연결 해제" onClick={() => onRemoveLink(link.id)}>
                  <Icon name="x" size={14} />
                </button>
              </div>
            ))}
            <div className="link-add">
              <select
                name="linkRelation"
                aria-label="연결 종류"
                value={relation}
                onChange={(e) => {
                  setRelation(e.target.value as LinkRelation)
                  setTargetId('')
                  setLinkError('')
                }}
              >
                {LINK_RELATIONS.map((r) => (
                  <option key={r} value={r}>
                    {LINK_RELATION_LABEL[r]}
                  </option>
                ))}
              </select>
              <select name="linkTarget" aria-label="연결할 이슈" value={targetId} onChange={(e) => setTargetId(e.target.value)}>
                <option value="">{targets.length ? '이슈 선택' : '연결할 수 있는 이슈 없음'}</option>
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.key} {t.title}
                    {t.projectId !== issue.projectId ? ` (${projectKey.get(t.projectId) ?? ''})` : ''}
                  </option>
                ))}
              </select>
              <button type="button" className="btn" name="linkAdd" disabled={!targetId} onClick={addLink}>
                연결
              </button>
            </div>
            {linkError && <p className="form-error">{linkError}</p>}
          </div>
        )}
        <textarea
          name="description"
          placeholder="설명"
          rows={8}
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
