import { useMemo } from 'react'
import { ISSUE_PRIORITY_LABEL, ISSUE_STATUS_LABEL, ISSUE_TYPE_LABEL } from '../../../shared/issues'
import type { Issue, IssueHierarchy, IssueLink, IssueStatus, IssueType, Project } from '../../../shared/types'
import { Icon } from '../components/Icon'
import { Due } from './Due'
import { buildWbsTree, defaultChildType, moveIssue, type WbsNode } from '../../../shared/wbs'
import { Marks, type IssueMarks } from './Marks'

interface Props {
  project: Project
  issues: Issue[]
  hierarchy: IssueHierarchy
  links: IssueLink[]
  marks: IssueMarks
  /** 'YYYY-MM-DD' */
  today: string
  onOpen(issue: Issue): void
  onSetStatus(issue: Issue, status: IssueStatus): void
  onAddChild(parent: Issue, type: IssueType): void
  /** 순서를 바꿔 값이 달라진 이슈들 */
  onMove(changed: Issue[]): void
}

interface Row {
  node: WbsNode
  /** 트리에서의 형제 목록과 그 안에서의 위치(순서 바꾸기에 쓴다) */
  siblings: WbsNode[]
  index: number
  parentId?: string
}

const DETACHED_REASON: Record<NonNullable<WbsNode['detached']>, string> = {
  missing: '상위 이슈가 삭제되어 최상위에 표시합니다.',
  'cross-project': '상위 이슈가 다른 프로젝트에 있어 최상위에 표시합니다.',
  cycle: '상위 연결이 서로 물려 있어 최상위에 표시합니다.',
  'invalid-type': '유형 계층 규칙에 맞지 않는 상위라 최상위에 표시합니다.'
}

const options = <T extends string>(labels: Record<T, string>) =>
  (Object.keys(labels) as T[]).map((value) => (
    <option key={value} value={value}>
      {labels[value]}
    </option>
  ))

/** 프로젝트의 이슈를 WBS 트리 순서의 표로 보여 준다(번호·계층·진척도·순서 변경). 검색·필터는 목록 보기에 있다. */
export function WbsTable({ project, issues, hierarchy, links, marks, today, onOpen, onSetStatus, onAddChild, onMove }: Props) {
  const tree = useMemo(() => buildWbsTree(issues, project.id, { hierarchy, links }), [issues, project.id, hierarchy, links])
  const rows = useMemo(() => {
    const out: Row[] = []
    const walk = (siblings: WbsNode[], parentId?: string): void =>
      siblings.forEach((node, index) => {
        out.push({ node, siblings, index, parentId })
        walk(node.children, node.issue.id)
      })
    walk(tree.roots)
    return out
  }, [tree])

  const move = (row: Row, dir: -1 | 1): void => {
    // moveIssue 의 위치는 자신을 뺀 형제 목록 기준이다.
    const result = moveIssue(issues, row.node.issue.id, { parentId: row.parentId, index: row.index + dir }, hierarchy)
    if (result.ok) onMove(result.changed)
  }

  return (
    <div className="wbs">
      {rows.length === 0 ? (
        <p className="hint">등록된 이슈가 없습니다. "이슈 추가"로 시작하세요.</p>
      ) : (
        <div className="table-scroll table-box">
          <table className="grid wbs-table">
            <thead>
              <tr>
                <th>WBS</th>
                <th>키</th>
                <th>유형</th>
                <th className="wide-col">제목</th>
                <th>상태</th>
                <th>우선순위</th>
                <th>시작일</th>
                <th>기한</th>
                <th className="num">추정</th>
                <th className="num">소요</th>
                <th>진척도</th>
                <th aria-label="동작" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const { node, siblings, index } = row
                const { issue, rollup } = node
                const childType = defaultChildType(issue.type, hierarchy)
                return (
                  <tr key={issue.id} className={`issue-tr wbs-row status-${issue.status} type-${issue.type}`} data-key={issue.key}>
                    <td className="wbs-no">{node.wbs}</td>
                    <td className="key mono-key">{issue.key}</td>
                    <td className="dim">{ISSUE_TYPE_LABEL[issue.type]}</td>
                    <td>
                      <button
                        type="button"
                        className="row-title wbs-title"
                        style={{ paddingLeft: node.depth * 18 }}
                        onClick={() => onOpen(issue)}
                      >
                        {issue.title}
                      </button>
                      <Marks id={issue.id} marks={marks} />
                      {node.detached && (
                        <span className="badge" title={DETACHED_REASON[node.detached]}>
                          상위 연결 오류
                        </span>
                      )}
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
                    <td className="num dim">{rollup.estimateHours ? `${rollup.estimateHours}h` : ''}</td>
                    <td className="num dim">{rollup.spentHours ? `${rollup.spentHours}h` : ''}</td>
                    <td>
                      {/* 하위가 있는 이슈만 하위로부터 계산한 진척도를 보여 준다. */}
                      {node.children.length > 0 && (
                        <span className="cell-flex">
                          <span className="progress">
                            <div className={rollup.progress === 100 ? 'is-done' : undefined} style={{ width: `${rollup.progress}%` }} />
                          </span>
                          <span className="wbs-progress">{rollup.progress}%</span>
                        </span>
                      )}
                    </td>
                    <td className="row-actions">
                      <>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`${issue.key} 위로`}
                            title="위로"
                            disabled={index === 0}
                            onClick={() => move(row, -1)}
                          >
                            <Icon name="chevron-up" size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`${issue.key} 아래로`}
                            title="아래로"
                            disabled={index === siblings.length - 1}
                            onClick={() => move(row, 1)}
                          >
                            <Icon name="chevron-down" size={14} />
                          </button>
                      </>
                      {childType && (
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`${issue.key} 하위 추가`}
                          title="하위 이슈 추가"
                          onClick={() => onAddChild(issue, childType)}
                        >
                          <Icon name="plus" size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
