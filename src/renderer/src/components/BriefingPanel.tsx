import type { Briefing, BriefingIssue } from '../../../shared/briefing'
import { ISSUE_PRIORITY_LABEL } from '../../../shared/issues'
import type { CalendarEvent, Issue } from '../../../shared/types'
import { Due } from '../issues/Due'
import { formatTime, parseLocal, WEEKDAYS, ymd } from '../lib/date'

interface Props {
  briefing: Briefing
  now: Date
  hour12: boolean
  onComplete(issue: Issue): void
  /** 오늘 완료한 이슈의 체크를 풀었을 때 */
  onReopen(issue: Issue): void
  onOpenIssue(issue: Issue): void
  onOpenEvent(event: CalendarEvent): void
}

function dday(daysLeft: number): string {
  if (daysLeft === 0) return 'D-Day'
  return daysLeft > 0 ? `D-${daysLeft}` : `D+${-daysLeft}`
}

/** 오늘 할 일 브리핑: 프로젝트 요약 → 지연 → 오늘 기한 → 진행 중 → 오늘 일정 */
export function BriefingPanel({ briefing, now, hour12, onComplete, onReopen, onOpenIssue, onOpenEvent }: Props) {
  const today = ymd(now)
  const { projects, overdue, dueToday, doing, events } = briefing
  const nothing = !overdue.length && !dueToday.length && !doing.length && !events.length

  const issueSection = (kind: string, title: string, list: BriefingIssue[]) =>
    list.length > 0 && (
      <section className={`brief-section brief-${kind}`}>
        <h3>
          {/* 남은 수만 센다. 오늘 완료한 이슈는 취소선으로 목록 끝에 남는다. */}
          {title} <span className="count">{list.filter((x) => !x.done).length}</span>
        </h3>
        {list.map(({ issue, project, blocked, done }) => (
          <div className={`brief-row ${done ? 'is-done' : ''}`} key={issue.id}>
            <input
              type="checkbox"
              title={
                done
                  ? '완료됨 · 체크를 풀면 진행 중으로 되돌립니다'
                  : blocked
                    ? '차단됨: 먼저 끝나야 하는 이슈가 남아 있습니다'
                    : '완료 처리'
              }
              disabled={blocked}
              aria-label={`${issue.key} 완료 처리`}
              checked={Boolean(done)}
              onChange={() => (done ? onReopen(issue) : onComplete(issue))}
            />
            <button
              type="button"
              className="brief-open"
              title={`${issue.key} ${issue.title} · 우선순위 ${ISSUE_PRIORITY_LABEL[issue.priority]}${done ? ' · 완료' : ''}`}
              onClick={() => onOpenIssue(issue)}
            >
              <span className="dot" style={{ background: project.color }} />
              <span className="brief-key">{issue.key}</span>
              <span className="brief-title">{issue.title}</span>
              {blocked && <span className="brief-blocked">차단됨</span>}
              <Due date={issue.dueDate} today={today} done={done} short tailOnly />
            </button>
          </div>
        ))}
      </section>
    )

  return (
    <aside className="briefing">
      <header className="brief-head">
        <strong>오늘 할 일</strong>
        <span className="dim">
          {now.getMonth() + 1}월 {now.getDate()}일 {WEEKDAYS[now.getDay()]}요일
        </span>
      </header>

      {projects.length > 0 && (
        <section className="brief-projects">
          {projects.map(({ project, total, done, progress, daysLeft, delayed }) => (
            <div className="brief-project" key={project.id}>
              <div className="brief-project-line">
                <span className="dot" style={{ background: project.color }} />
                <span className="brief-project-name">{project.name}</span>
                {delayed && <span className="badge">지연</span>}
                {daysLeft !== undefined && <span className="brief-dday">{dday(daysLeft)}</span>}
              </div>
              <div className="brief-project-line">
                <div className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                  <div className={progress === 100 ? 'is-done' : undefined} style={{ width: `${progress}%` }} />
                </div>
                <span className="brief-progress-text">
                  {done}/{total} · {progress}%
                </span>
              </div>
            </div>
          ))}
        </section>
      )}

      <div className="brief-body">
        {issueSection('overdue', '지연', overdue)}
        {issueSection('today', '오늘 기한', dueToday)}
        {issueSection('doing', '진행 중', doing)}
        {events.length > 0 && (
          <section className="brief-section brief-events">
            <h3>
              오늘 일정 <span className="count">{events.length}</span>
            </h3>
            {events.map((event) => (
              <button type="button" className="brief-open brief-event" key={event.id} onClick={() => onOpenEvent(event)}>
                <span className="brief-time">
                  {event.allDay
                    ? '종일'
                    : event.start.slice(0, 10) === today
                      ? formatTime(parseLocal(event.start), hour12)
                      : '계속'}
                </span>
                <span className="brief-title">{event.title || '(제목 없음)'}</span>
              </button>
            ))}
          </section>
        )}
        {nothing && <p className="hint">오늘 할 일과 일정이 없습니다.</p>}
      </div>
    </aside>
  )
}
