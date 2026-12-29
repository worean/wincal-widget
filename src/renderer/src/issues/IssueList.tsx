import { useState } from 'react'
import { ISSUE_PRIORITY_LABEL, ISSUE_STATUS_LABEL, ISSUE_TYPE_LABEL } from '../../../shared/issues'
import { Icon } from '../components/Icon'
import { Due } from './Due'
import { Marks, type IssueMarks } from './Marks'
import type { Issue, IssuePriority, IssueStatus, IssueType, Project } from '../../../shared/types'

interface Props {
  project: Project
  issues: Issue[]
  /** 'YYYY-MM-DD' */
  today: string
  marks: IssueMarks
  onOpen(issue: Issue): void
  onSetStatus(issue: Issue, status: IssueStatus): void
}

type SortKey = 'key' | 'type' | 'title' | 'status' | 'priority' | 'startDate' | 'dueDate'

const TYPE_ORDER: Record<IssueType, number> = { epic: 0, story: 1, task: 2, bug: 3, subtask: 4 }
const STATUS_ORDER: Record<IssueStatus, number> = { backlog: 0, todo: 1, doing: 2, done: 3 }
const PRIORITY_ORDER: Record<IssuePriority, number> = { highest: 0, high: 1, medium: 2, low: 3, lowest: 4 }

const keyNumber = (key: string): number => Number(key.slice(key.lastIndexOf('-') + 1)) || 0

/** 오름차순 비교. 날짜가 없는 이슈는 정렬 방향과 무관하게 뒤로 보내려고 따로 처리한다. */
const COMPARE: Record<SortKey, (a: Issue, b: Issue) => number> = {
  key: (a, b) => keyNumber(a.key) - keyNumber(b.key),
  type: (a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type],
  title: (a, b) => a.title.localeCompare(b.title, 'ko'),
  status: (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status],
  priority: (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority],
  startDate: (a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''),
  dueDate: (a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '')
}

const COLUMNS: { key: SortKey; label: string; wide?: boolean }[] = [
  { key: 'key', label: '키' },
  { key: 'type', label: '유형' },
  { key: 'title', label: '제목', wide: true },
  { key: 'status', label: '상태' },
  { key: 'priority', label: '우선순위' },
  { key: 'startDate', label: '시작일' },
  { key: 'dueDate', label: '기한' }
]

const options = <T extends string>(labels: Record<T, string>) =>
  (Object.keys(labels) as T[]).map((value) => (
    <option key={value} value={value}>
      {labels[value]}
    </option>
  ))

/** 프로젝트의 이슈를 계층 없이 한 줄씩 보여 주는 목록. 검색·필터·열 정렬을 한다. */
export function IssueList({ project, issues, today, marks, onOpen, onSetStatus }: Props) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<IssueStatus | ''>('')
  const [type, setType] = useState<IssueType | ''>('')
  const [priority, setPriority] = useState<IssuePriority | ''>('')
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'key', desc: false })

  const own = issues.filter((i) => i.projectId === project.id)
  const parentKey = new Map(own.map((i) => [i.id, i.key]))
  const text = query.trim().toLowerCase()
  const filtering = Boolean(text || status || type || priority)

  const shown = own
    .filter(
      (i) =>
        (!text || i.title.toLowerCase().includes(text) || i.key.toLowerCase().includes(text)) &&
        (!status || i.status === status) &&
        (!type || i.type === type) &&
        (!priority || i.priority === priority)
    )
    .sort((a, b) => {
      if (sort.key === 'startDate' || sort.key === 'dueDate') {
        const [av, bv] = [a[sort.key], b[sort.key]]
        if (!av !== !bv) return av ? -1 : 1
      }
      return (COMPARE[sort.key](a, b) || COMPARE.key(a, b)) * (sort.desc ? -1 : 1)
    })

  const toggleSort = (key: SortKey): void =>
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: false }))

  return (
    <div className="wbs">
      <div className="filters">
        <input
          name="issueSearch"
          className="text-input grow"
          placeholder="제목·키 검색"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select name="filterStatus" value={status} onChange={(e) => setStatus(e.target.value as IssueStatus | '')}>
          <option value="">모든 상태</option>
          {options(ISSUE_STATUS_LABEL)}
        </select>
        <select name="filterType" value={type} onChange={(e) => setType(e.target.value as IssueType | '')}>
          <option value="">모든 유형</option>
          {options(ISSUE_TYPE_LABEL)}
        </select>
        <select
          name="filterPriority"
          value={priority}
          onChange={(e) => setPriority(e.target.value as IssuePriority | '')}
        >
          <option value="">모든 우선순위</option>
          {options(ISSUE_PRIORITY_LABEL)}
        </select>
        <span className="dim filter-count">
          {filtering ? `${shown.length} / ${own.length}건` : `${own.length}건`}
        </span>
      </div>

      {own.length === 0 ? (
        <p className="hint">등록된 이슈가 없습니다. "이슈 추가"로 시작하세요.</p>
      ) : (
        <div className="table-scroll table-box">
          <table className="grid list-table">
            <thead>
              <tr>
                {COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    className={col.wide ? 'wide-col' : ''}
                    aria-sort={sort.key === col.key ? (sort.desc ? 'descending' : 'ascending') : 'none'}
                  >
                    <button type="button" className="sort-btn" data-sort={col.key} onClick={() => toggleSort(col.key)}>
                      {col.label}
                      <span className="sort-mark">
                        {sort.key === col.key && <Icon name={sort.desc ? 'arrow-down' : 'arrow-up'} size={12} />}
                      </span>
                    </button>
                  </th>
                ))}
                <th>상위 이슈</th>
                <th className="num">추정</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((issue) => {
                return (
                  <tr key={issue.id} className={`issue-tr status-${issue.status} type-${issue.type}`} data-key={issue.key}>
                    <td className="key mono-key">{issue.key}</td>
                    <td className="dim">{ISSUE_TYPE_LABEL[issue.type]}</td>
                    <td>
                      <button type="button" className="row-title" onClick={() => onOpen(issue)}>
                        {issue.title}
                      </button>
                      <Marks id={issue.id} marks={marks} />
                    </td>
                    <td>
                      <select
                        className={`status-select status-${issue.status}`}
                        aria-label={`${issue.key} 상태`}
                        value={issue.status}
                        onChange={(e) => onSetStatus(issue, e.target.value as IssueStatus)}
                      >
                        {options(ISSUE_STATUS_LABEL)}
                      </select>
                    </td>
                    <td className="dim">{ISSUE_PRIORITY_LABEL[issue.priority]}</td>
                    <td className="dim date">{issue.startDate ?? ''}</td>
                    <td className="date dim">
                      <Due date={issue.dueDate} today={today} done={issue.status === 'done'} />
                    </td>
                    <td className="key mono-key">{(issue.parentId && parentKey.get(issue.parentId)) ?? ''}</td>
                    <td className="num dim">{issue.estimateHours ? `${issue.estimateHours}h` : ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {shown.length === 0 && <p className="hint">조건에 맞는 이슈가 없습니다.</p>}
        </div>
      )}
    </div>
  )
}
