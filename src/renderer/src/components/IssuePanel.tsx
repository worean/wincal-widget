import { useState, type FormEvent } from 'react'
import { ISSUE_STATUS_LABEL, ISSUE_TYPE_LABEL } from '../../../shared/issues'
import type { Issue, Project } from '../../../shared/types'
import { EVENT_COLORS } from './EventDialog'

interface Props {
  projects: Project[]
  issues: Issue[]
  onSaveProject(project: Project): void
  onNewIssue(projectId: string): void
  onEditIssue(issue: Issue): void
  onClose(): void
}

const STATUS_ORDER = { doing: 0, todo: 1, done: 2 }

/** 프로젝트와 이슈를 훑어보고 추가하는 간단한 목록 화면 */
export function IssuePanel({ projects, issues, onSaveProject, onNewIssue, onEditIssue, onClose }: Props) {
  const [adding, setAdding] = useState(projects.length === 0)
  const [name, setName] = useState('')
  const [key, setKey] = useState('')
  const [color, setColor] = useState(EVENT_COLORS[2])
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const keyTaken = projects.some((p) => p.key === key)
  const keyValid = /^[A-Z][A-Z0-9]{1,5}$/.test(key) && !keyTaken

  const addProject = (e: FormEvent): void => {
    e.preventDefault()
    if (!name.trim() || !keyValid) return
    onSaveProject({
      id: crypto.randomUUID(),
      name: name.trim(),
      key,
      color,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      visible: true,
      nextNumber: 1
    })
    setName('')
    setKey('')
    setStartDate('')
    setEndDate('')
    setAdding(false)
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog issue-panel">
        <div className="panel-head">
          <span className="dialog-title">일감</span>
          <span className="spacer" />
          <button type="button" className="btn" onClick={() => setAdding((v) => !v)}>
            프로젝트 추가
          </button>
          <button type="button" className="btn primary" onClick={onClose}>
            닫기
          </button>
        </div>

        {adding && (
          <form className="project-form" onSubmit={addProject}>
            <input
              name="projectName"
              className="grow"
              autoFocus
              placeholder="프로젝트 이름"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <input
              name="projectKey"
              className="key-input"
              placeholder="키 (예: WCW)"
              maxLength={6}
              value={key}
              onChange={(e) => setKey(e.target.value.toUpperCase())}
            />
            <label className="check">
              <span className="dim">기간</span>
              <input name="projectStart" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              <span className="dim">~</span>
              <input
                name="projectEnd"
                type="date"
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </label>
            <div className="swatches">
              {EVENT_COLORS.map((c) => (
                <button
                  type="button"
                  key={c}
                  className={`swatch ${color === c ? 'on' : ''}`}
                  style={{ background: c }}
                  aria-label={c}
                  onClick={() => setColor(c)}
                />
              ))}
            </div>
            <button type="submit" className="btn primary" disabled={!name.trim() || !keyValid}>
              추가
            </button>
            {key && !keyValid && (
              <p className="hint">
                {keyTaken ? '이미 사용 중인 키입니다.' : '키는 영문 대문자로 시작하는 2~6자의 영문·숫자입니다.'}
              </p>
            )}
          </form>
        )}

        {projects.length === 0 && !adding && <p className="hint">프로젝트를 추가하면 이슈를 등록할 수 있습니다.</p>}

        {projects.map((project) => {
          const list = issues
            .filter((i) => i.projectId === project.id)
            .sort(
              (a, b) =>
                STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
                (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
            )
          return (
            <section className="project" key={project.id}>
              <div className="project-head">
                <label className="check" title="달력에 표시">
                  <input
                    type="checkbox"
                    checked={project.visible}
                    onChange={(e) => onSaveProject({ ...project, visible: e.target.checked })}
                  />
                  <span className="dot" style={{ background: project.color }} />
                  <strong>{project.name}</strong>
                  <span className="dim">{project.key}</span>
                  {project.endDate && (
                    <span className="dim project-period">
                      {project.startDate ?? ''} ~ {project.endDate}
                    </span>
                  )}
                </label>
                <span className="spacer" />
                <button type="button" className="btn" onClick={() => onNewIssue(project.id)}>
                  이슈 추가
                </button>
              </div>
              {list.length === 0 && <p className="hint">등록된 이슈가 없습니다.</p>}
              {list.map((issue) => (
                <button
                  type="button"
                  key={issue.id}
                  className={`issue-row status-${issue.status}`}
                  onClick={() => onEditIssue(issue)}
                >
                  <span className="issue-key">{issue.key}</span>
                  <span className="issue-type">{ISSUE_TYPE_LABEL[issue.type]}</span>
                  <span className="issue-title">{issue.title}</span>
                  <span className="issue-due">{issue.dueDate ?? ''}</span>
                  <span className="issue-status">{ISSUE_STATUS_LABEL[issue.status]}</span>
                </button>
              ))}
            </section>
          )
        })}
      </div>
    </div>
  )
}
