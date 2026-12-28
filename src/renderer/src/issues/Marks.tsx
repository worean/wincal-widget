import { blockedIds, duplicateIds } from '../../../shared/links'
import type { Issue, IssueLink } from '../../../shared/types'

/** 이슈 연결에서 나온 표시(목록·보드·WBS 공용) */
export interface IssueMarks {
  /** 끝나지 않은 차단 이슈가 있음 */
  blocked: Set<string>
  /** 다른 이슈의 중복 */
  duplicate: Set<string>
}

export function buildMarks(issues: Issue[], links: IssueLink[]): IssueMarks {
  return { blocked: blockedIds(issues, links), duplicate: duplicateIds(links) }
}

/** 제목 옆에 붙이는 연결 배지 */
export function Marks({ id, marks }: { id: string; marks: IssueMarks }) {
  return (
    <>
      {marks.blocked.has(id) && (
        <span className="badge mark-blocked" title="먼저 끝나야 하는 이슈가 남아 있어 진행할 수 없습니다.">
          차단됨
        </span>
      )}
      {marks.duplicate.has(id) && (
        <span className="badge mark-duplicate" title="다른 이슈의 중복이라 진척도에 넣지 않습니다.">
          중복
        </span>
      )}
    </>
  )
}
