import { useEffect, useState, type FormEvent } from 'react'
import { ISSUE_TYPE_LABEL } from '../../../shared/issues'
import { DEFAULT_ISSUE_HIERARCHY, ISSUE_TYPES, type IssueHierarchy, type IssueType } from '../../../shared/types'

interface Props {
  hierarchy: IssueHierarchy
  onSave(hierarchy: IssueHierarchy): void
  onClose(): void
}

/** 유형 구조 설정: 유형마다 하위에 둘 수 있는 유형을 고른다(모든 프로젝트에 적용). */
export function HierarchyDialog({ hierarchy, onSave, onClose }: Props) {
  const [draft, setDraft] = useState<IssueHierarchy>(hierarchy)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const toggle = (parent: IssueType, child: IssueType): void =>
    setDraft((d) => {
      const list = d[parent] ?? []
      return { ...d, [parent]: list.includes(child) ? list.filter((t) => t !== child) : ISSUE_TYPES.filter((t) => t === child || list.includes(t)) }
    })

  const submit = (e: FormEvent): void => {
    e.preventDefault()
    onSave(draft)
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="dialog hierarchy-dialog" onSubmit={submit}>
        <div className="dialog-title">유형 구조</div>
        <p className="hint">행의 유형 아래에 둘 수 있는 하위 유형을 고릅니다. 아무것도 고르지 않은 유형에는 하위 이슈를 둘 수 없습니다.</p>
        <table className="grid hierarchy-table">
          <thead>
            <tr>
              <th>상위 유형</th>
              {ISSUE_TYPES.map((child) => (
                <th key={child}>{ISSUE_TYPE_LABEL[child]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ISSUE_TYPES.map((parent) => (
              <tr key={parent} data-parent={parent}>
                <th scope="row">{ISSUE_TYPE_LABEL[parent]}</th>
                {ISSUE_TYPES.map((child) => (
                  <td key={child}>
                    <input
                      type="checkbox"
                      name={`h-${parent}-${child}`}
                      aria-label={`${ISSUE_TYPE_LABEL[parent]} 아래에 ${ISSUE_TYPE_LABEL[child]}`}
                      checked={draft[parent]?.includes(child) ?? false}
                      onChange={() => toggle(parent, child)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">구조를 바꿔 더는 맞지 않게 된 상위 연결은 지우지 않고, WBS 에서 최상위에 "상위 연결 오류"로 표시합니다.</p>
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={() => setDraft(DEFAULT_ISSUE_HIERARCHY)}>
            기본값
          </button>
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
