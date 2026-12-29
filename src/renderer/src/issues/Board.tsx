import { useState } from 'react'
import { ISSUE_PRIORITY_LABEL, ISSUE_STATUS_LABEL, ISSUE_TYPE_LABEL } from '../../../shared/issues'
import { ISSUE_STATUSES, type Issue, type IssueStatus, type Project } from '../../../shared/types'
import { Icon } from '../components/Icon'
import { Due } from './Due'
import { Marks, type IssueMarks } from './Marks'

interface Props {
  project: Project
  issues: Issue[]
  marks: IssueMarks
  /** 'YYYY-MM-DD' */
  today: string
  onOpen(issue: Issue): void
  onSetStatus(issue: Issue, status: IssueStatus): void
}

const COLUMNS = ISSUE_STATUSES
const PRIORITY_ORDER = { highest: 0, high: 1, medium: 2, low: 3, lowest: 4 }

/** 칸반 보드: 상태별 열에 이슈 카드를 두고, 끌어 놓거나 좌우 버튼으로 상태를 바꾼다. */
export function Board({ project, issues, marks, today, onOpen, onSetStatus }: Props) {
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<IssueStatus | null>(null)

  // 에픽은 작업이 아니라 묶음이라 보드에 올리지 않는다.
  const own = issues.filter((i) => i.projectId === project.id && i.type !== 'epic')
  const parentKey = new Map(issues.map((i) => [i.id, i.key]))

  const drop = (status: IssueStatus): void => {
    const issue = own.find((i) => i.id === dragging)
    if (issue && issue.status !== status) onSetStatus(issue, status)
    setDragging(null)
    setOver(null)
  }

  return (
    <div className="board">
      {COLUMNS.map((status, col) => {
        const cards = own
          .filter((i) => i.status === status)
          .sort(
            (a, b) =>
              PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
              (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
              a.key.localeCompare(b.key, undefined, { numeric: true })
          )
        return (
          <section
            key={status}
            className={`board-col col-${status} ${over === status ? 'drop-target' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setOver(status)
            }}
            onDragLeave={() => setOver((v) => (v === status ? null : v))}
            onDrop={() => drop(status)}
          >
            <h2 className="board-head">
              <span className="board-dot" />
              <span className="board-title">{ISSUE_STATUS_LABEL[status]}</span> <span className="count">{cards.length}</span>
            </h2>
            <div className="board-cards">
              {cards.map((issue) => (
                <article
                  key={issue.id}
                  className={`card ${dragging === issue.id ? 'dragging' : ''}`}
                  data-key={issue.key}
                  draggable
                  onDragStart={() => setDragging(issue.id)}
                  onDragEnd={() => {
                    setDragging(null)
                    setOver(null)
                  }}
                >
                  <button type="button" className="card-open" onClick={() => onOpen(issue)}>
                    <span className="card-eyebrow">
                      <span className="mono-key">{issue.key}</span>
                      <span>{ISSUE_TYPE_LABEL[issue.type]}</span>
                    </span>
                    <span className="card-title">{issue.title}</span>
                    <span className="card-meta">
                      <span className={`priority-${issue.priority}`}>{ISSUE_PRIORITY_LABEL[issue.priority]}</span>
                      <Marks id={issue.id} marks={marks} />
                      {issue.parentId && parentKey.has(issue.parentId) && (
                        <span className="mono-key">{parentKey.get(issue.parentId)}</span>
                      )}
                      <Due date={issue.dueDate} today={today} done={status === 'done'} short />
                    </span>
                  </button>
                  <span className="card-move">
                    {col > 0 && (
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`${issue.key} ${ISSUE_STATUS_LABEL[COLUMNS[col - 1]]}(으)로`}
                        title={`${ISSUE_STATUS_LABEL[COLUMNS[col - 1]]}(으)로`}
                        onClick={() => onSetStatus(issue, COLUMNS[col - 1])}
                      >
                        <Icon name="chevron-left" size={14} />
                      </button>
                    )}
                    {col < COLUMNS.length - 1 && (
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`${issue.key} ${ISSUE_STATUS_LABEL[COLUMNS[col + 1]]}(으)로`}
                        title={`${ISSUE_STATUS_LABEL[COLUMNS[col + 1]]}(으)로`}
                        onClick={() => onSetStatus(issue, COLUMNS[col + 1])}
                      >
                        <Icon name="chevron-right" size={14} />
                      </button>
                    )}
                  </span>
                </article>
              ))}
              {cards.length === 0 && <p className="board-empty">없음</p>}
            </div>
          </section>
        )
      })}
    </div>
  )
}
