import { useState } from 'react'
import { ISSUE_PRIORITY_LABEL, ISSUE_STATUS_LABEL, ISSUE_TYPE_LABEL } from '@shared/issues'
import { Icon } from '../components/Icon'
import { Due } from './Due'
import { buildListRows, parentIds, type ListRow } from './listTree'
import { Marks, type IssueMarks } from './Marks'
import type { Issue, IssuePriority, IssueStatus, IssueType, Project } from '@shared/types'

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

/**
 * 정렬할 수 있는 열. 열 너비는 내용과 무관하게 고정이고(issues.css 의 .list-table .col-*), 제목만 남는 폭을 가져간다.
 * 내용에 맞춰 너비를 정하면 값이 비었거나 검색·필터로 행이 바뀔 때마다 열이 움직인다.
 */
const COLUMNS: { key: SortKey; label: string; col: string }[] = [
  { key: 'key', label: '키', col: 'col-key' },
  { key: 'type', label: '유형', col: 'col-type' },
  { key: 'title', label: '제목', col: 'col-title' },
  { key: 'status', label: '상태', col: 'col-status' },
  { key: 'priority', label: '우선순위', col: 'col-priority' },
  { key: 'startDate', label: '시작일', col: 'col-start' },
  { key: 'dueDate', label: '기한', col: 'col-due' }
]

/** 계층 보기에서 한 단계의 들여쓰기(px). 접기 단추의 폭과 같다. */
const INDENT = 20

/** 값이 없는 칸. 비워 두면 줄이 끊겨 보여서 흐린 줄표를 둔다(읽어 주는 프로그램에는 "없음"으로 알린다). */
const Empty = () => (
  <span className="cell-empty" aria-label="없음">
    –
  </span>
)

const options = <T extends string>(labels: Record<T, string>) =>
  (Object.keys(labels) as T[]).map((value) => (
    <option key={value} value={value}>
      {labels[value]}
    </option>
  ))

/**
 * 프로젝트의 이슈 목록. 검색·필터·열 정렬을 한다.
 * 계층 보기(기본)는 상위 이슈 아래에 하위 이슈를 들여 써서 보여 주고 접을 수 있다. 끄면 계층 없이 한 줄씩 나온다.
 */
export function IssueList({ project, issues, today, marks, onOpen, onSetStatus }: Props) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<IssueStatus | ''>('')
  const [type, setType] = useState<IssueType | ''>('')
  const [priority, setPriority] = useState<IssuePriority | ''>('')
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'key', desc: false })
  const [tree, setTree] = useState(true)
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())

  const own = issues.filter((i) => i.projectId === project.id)
  const text = query.trim().toLowerCase()
  const filtering = Boolean(text || status || type || priority)

  const match = (i: Issue): boolean =>
    (!text || i.title.toLowerCase().includes(text) || i.key.toLowerCase().includes(text)) &&
    (!status || i.status === status) &&
    (!type || i.type === type) &&
    (!priority || i.priority === priority)

  const compare = (a: Issue, b: Issue): number => {
    if (sort.key === 'startDate' || sort.key === 'dueDate') {
      const [av, bv] = [a[sort.key], b[sort.key]]
      if (!av !== !bv) return av ? -1 : 1
    }
    return (COMPARE[sort.key](a, b) || COMPARE.key(a, b)) * (sort.desc ? -1 : 1)
  }

  const rows: ListRow[] = tree
    ? buildListRows(own, { match, compare, collapsed, filtering })
    : own
        .filter(match)
        .sort(compare)
        .map((issue) => ({ issue, depth: 0, hasChildren: false, expanded: false, context: false }))
  const matched = rows.filter((r) => !r.context).length

  const toggleSort = (key: SortKey): void =>
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: false }))

  const toggleRow = (id: string): void =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })

  const parents = parentIds(own)
  const anyOpen = [...parents].some((id) => !collapsed.has(id))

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
        <span className="dim filter-count">{filtering ? `${matched} / ${own.length}건` : `${own.length}건`}</span>
        <span className="filters-end">
          {/* 검색·필터 중에는 맞는 이슈가 숨지 않게 모두 펴 두므로 접기 단추를 쓸 수 없다. */}
          {tree && parents.size > 0 && (
            <button
              type="button"
              className="btn"
              data-action="toggle-all"
              disabled={filtering}
              onClick={() => setCollapsed(anyOpen ? parents : new Set())}
            >
              {anyOpen ? '모두 접기' : '모두 펼치기'}
            </button>
          )}
          <button
            type="button"
            className={`btn ${tree ? 'on' : ''}`}
            data-action="toggle-tree"
            aria-pressed={tree}
            title="상위 이슈 아래에 하위 이슈를 묶어 보여 줍니다."
            onClick={() => setTree((v) => !v)}
          >
            계층
          </button>
        </span>
      </div>

      {own.length === 0 ? (
        <p className="hint">등록된 이슈가 없습니다. "이슈 추가"로 시작하세요.</p>
      ) : (
        <div className="table-scroll table-box list-box">
          <table className={`grid list-table ${tree ? 'tree' : ''}`}>
            <thead>
              <tr>
                {COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    className={col.col}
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
                <th className="col-estimate num">추정</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ issue, depth, hasChildren, expanded, context }) => (
                <tr
                  key={issue.id}
                  className={`issue-tr status-${issue.status} type-${issue.type} ${context ? 'context-row' : ''}`}
                  data-key={issue.key}
                  data-depth={depth}
                >
                  <td className="col-key key mono-key">{issue.key}</td>
                  <td className="col-type dim">{ISSUE_TYPE_LABEL[issue.type]}</td>
                  <td className="col-title">
                    {/* 긴 제목은 한 줄로 자르고(…) 전체는 title 로 보여 준다. 배지는 잘리지 않게 제목 뒤에 따로 둔다. */}
                    <div className="title-cell" style={{ paddingLeft: depth * INDENT }}>
                      {tree &&
                        (hasChildren ? (
                          <button
                            type="button"
                            className="tree-toggle"
                            aria-expanded={expanded}
                            aria-label={`${issue.key} 하위 이슈 ${expanded ? '접기' : '펼치기'}`}
                            disabled={filtering}
                            onClick={() => toggleRow(issue.id)}
                          >
                            <Icon name={expanded ? 'chevron-down' : 'chevron-right'} size={14} />
                          </button>
                        ) : (
                          <span className="tree-toggle" aria-hidden="true" />
                        ))}
                      <button type="button" className="row-title" title={issue.title} onClick={() => onOpen(issue)}>
                        {issue.title}
                      </button>
                      <Marks id={issue.id} marks={marks} />
                    </div>
                  </td>
                  <td className="col-status">
                    <select
                      className={`status-select status-${issue.status}`}
                      aria-label={`${issue.key} 상태`}
                      value={issue.status}
                      onChange={(e) => onSetStatus(issue, e.target.value as IssueStatus)}
                    >
                      {options(ISSUE_STATUS_LABEL)}
                    </select>
                  </td>
                  <td className="col-priority dim">{ISSUE_PRIORITY_LABEL[issue.priority]}</td>
                  <td className="col-start dim date">{issue.startDate ?? <Empty />}</td>
                  <td className="col-due date dim">
                    {issue.dueDate ? (
                      <Due date={issue.dueDate} today={today} done={issue.status === 'done'} noTail />
                    ) : (
                      <Empty />
                    )}
                  </td>
                  <td className="col-estimate num dim">{issue.estimateHours ? `${issue.estimateHours}h` : <Empty />}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="hint">조건에 맞는 이슈가 없습니다.</p>}
        </div>
      )}
    </div>
  )
}
