import type { ProjectSummary } from '../../../shared/briefing'
import { ISSUE_PRIORITY_LABEL, ISSUE_STATUS_LABEL, ISSUE_TYPE_LABEL } from '../../../shared/issues'
import type { Issue } from '../../../shared/types'
import { Due } from './Due'
import { dday } from './IssueApp'

interface Props {
  summaries: ProjectSummary[]
  issues: Issue[]
  /** 'YYYY-MM-DD' */
  today: string
  onSelectProject(id: string): void
  onOpenIssue(issue: Issue): void
  onAddProject(): void
}

/** 전체 현황: 프로젝트별 진척·기간·상태 분포와, 모든 프로젝트의 남은 이슈를 기한순으로 보여 준다. */
export function Overview({ summaries, issues, today, onSelectProject, onOpenIssue, onAddProject }: Props) {
  const projectOf = new Map(summaries.map((s) => [s.project.id, s.project]))
  // 에픽은 묶음이라 할 일 목록에서 뺀다. 백로그는 진행이 결정되지 않아 뺀다. 기한 없는 이슈는 뒤로 보낸다.
  const open = issues
    .filter((i) => i.status !== 'done' && i.status !== 'backlog' && i.type !== 'epic' && projectOf.has(i.projectId))
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || a.key.localeCompare(b.key))

  return (
    <div className="overview">
      <header className="project-header">
        <h1>전체 현황</h1>
        <span className="dim">{today}</span>
      </header>

      {summaries.length === 0 ? (
        <div className="empty">
          <p>프로젝트를 추가하면 이슈를 등록하고 진척도를 볼 수 있습니다.</p>
          <button type="button" className="btn primary" onClick={onAddProject}>
            프로젝트 추가
          </button>
        </div>
      ) : (
        <>
          <div className="table-box overview-projects">
          <table className="grid">
            <thead>
              <tr>
                <th>프로젝트</th>
                <th>기간</th>
                <th>남은 기간</th>
                <th className="wide-col">진척도</th>
                <th className="num">백로그</th>
                <th className="num">할 일</th>
                <th className="num">진행 중</th>
                <th className="num">완료</th>
                <th className="num">기한 지남</th>
              </tr>
            </thead>
            <tbody>
              {summaries.map(({ project, total, done, progress, daysLeft, delayed }) => {
                const own = issues.filter((i) => i.projectId === project.id && i.type !== 'epic')
                const count = (status: Issue['status']): number => own.filter((i) => i.status === status).length
                const overdue = own.filter((i) => i.status !== 'done' && i.dueDate && i.dueDate < today).length
                return (
                  <tr key={project.id} className="clickable" onClick={() => onSelectProject(project.id)}>
                    <td>
                      <span className="cell-flex">
                        <span className="dot" style={{ background: project.color }} />
                        <strong>{project.name}</strong>
                        <span className="dim mono-key">{project.key}</span>
                        {delayed && <span className="badge">지연</span>}
                      </span>
                    </td>
                    <td className="dim">
                      {project.startDate || project.endDate
                        ? `${project.startDate ?? ''} ~ ${project.endDate ?? ''}`
                        : '-'}
                    </td>
                    <td>{daysLeft === undefined ? '-' : dday(daysLeft)}</td>
                    <td>
                      <span className="cell-flex">
                        <span className="progress">
                          <div className={progress === 100 ? 'is-done' : undefined} style={{ width: `${progress}%` }} />
                        </span>
                        <span className="overview-progress">
                          {done}/{total} · {progress}%
                        </span>
                      </span>
                    </td>
                    <td className="num">{count('backlog')}</td>
                    <td className="num">{count('todo')}</td>
                    <td className="num">{count('doing')}</td>
                    <td className="num">{count('done')}</td>
                    <td className={`num ${overdue ? 'late' : ''}`}>{overdue}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>

          <h2 className="section-title">
            남은 이슈 <span className="dim">{open.length}</span>
          </h2>
          {open.length === 0 ? (
            <p className="hint">남은 이슈가 없습니다.</p>
          ) : (
            <div className="table-box overview-issues">
            <table className="grid">
              <thead>
                <tr>
                  <th>키</th>
                  <th>프로젝트</th>
                  <th>유형</th>
                  <th className="wide-col">제목</th>
                  <th>상태</th>
                  <th>우선순위</th>
                  <th>기한</th>
                </tr>
              </thead>
              <tbody>
                {open.map((issue) => {
                  const project = projectOf.get(issue.projectId)!
                  return (
                    <tr key={issue.id} className="clickable" onClick={() => onOpenIssue(issue)}>
                      <td className="key mono-key">{issue.key}</td>
                      <td>
                        <span className="cell-flex">
                          <span className="dot" style={{ background: project.color }} />
                          {project.name}
                        </span>
                      </td>
                      <td className="dim">{ISSUE_TYPE_LABEL[issue.type]}</td>
                      <td className="issue-cell-title">{issue.title}</td>
                      <td className={`status-text status-${issue.status}`}>{ISSUE_STATUS_LABEL[issue.status]}</td>
                      <td className="dim">{ISSUE_PRIORITY_LABEL[issue.priority]}</td>
                      <td className="dim">{issue.dueDate ? <Due date={issue.dueDate} today={today} /> : '-'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          )}
        </>
      )}
    </div>
  )
}
