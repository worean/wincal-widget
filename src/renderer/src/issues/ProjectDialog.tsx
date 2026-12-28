import { useState, type FormEvent } from 'react'
import type { Project } from '../../../shared/types'
import { EVENT_COLORS } from '../components/EventDialog'

interface Props {
  /** 없으면 새 프로젝트 */
  project?: Project
  projects: Project[]
  /** 삭제할 때 함께 지워지는 이슈 수 */
  issueCount: number
  onSave(project: Project): void
  onDelete(id: string): void
  onClose(): void
}

/** 프로젝트 추가·설정(이름, 기간, 색상, 달력 표시)·삭제 */
export function ProjectDialog({ project, projects, issueCount, onSave, onDelete, onClose }: Props) {
  const [name, setName] = useState(project?.name ?? '')
  const [key, setKey] = useState(project?.key ?? '')
  const [color, setColor] = useState(project?.color ?? EVENT_COLORS[2])
  const [startDate, setStartDate] = useState(project?.startDate ?? '')
  const [endDate, setEndDate] = useState(project?.endDate ?? '')
  const [visible, setVisible] = useState(project?.visible ?? true)
  const [confirming, setConfirming] = useState(false)

  const keyTaken = !project && projects.some((p) => p.key === key)
  // 키는 이미 발급된 이슈 키에 들어가므로 만든 뒤에는 바꿀 수 없다.
  const keyValid = Boolean(project) || (/^[A-Z][A-Z0-9]{1,5}$/.test(key) && !keyTaken)
  const periodValid = !startDate || !endDate || startDate <= endDate
  const valid = Boolean(name.trim()) && keyValid && periodValid

  const submit = (e: FormEvent): void => {
    e.preventDefault()
    if (!valid) return
    onSave({
      id: project?.id ?? crypto.randomUUID(),
      name: name.trim(),
      key,
      color,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      visible,
      nextNumber: project?.nextNumber ?? 1
    })
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="dialog project-dialog" onSubmit={submit}>
        <div className="dialog-title">{project ? '프로젝트 설정' : '새 프로젝트'}</div>
        <input
          name="projectName"
          className="title-input"
          autoFocus
          placeholder="프로젝트 이름"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="field-grid">
          <label>
            <span>키 (이슈 번호 앞에 붙음)</span>
            <input
              name="projectKey"
              className="text-input"
              placeholder="예: WCW"
              maxLength={6}
              disabled={Boolean(project)}
              value={key}
              onChange={(e) => setKey(e.target.value.toUpperCase())}
            />
          </label>
          <label className="check project-visible">
            <input
              name="projectVisible"
              type="checkbox"
              checked={visible}
              onChange={(e) => setVisible(e.target.checked)}
            />
            달력에 이슈 표시
          </label>
          <label>
            <span>시작일</span>
            <input name="projectStart" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </label>
          <label>
            <span>종료 목표일</span>
            <input
              name="projectEnd"
              type="date"
              min={startDate}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </label>
        </div>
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
        {key && !keyValid && (
          <p className="hint">
            {keyTaken ? '이미 사용 중인 키입니다.' : '키는 영문 대문자로 시작하는 2~6자의 영문·숫자입니다.'}
          </p>
        )}
        {!periodValid && <p className="hint">종료 목표일이 시작일보다 빠릅니다.</p>}
        {confirming && (
          <p className="hint danger-text">
            프로젝트와 이슈 {issueCount}개가 모두 삭제되며 되돌릴 수 없습니다.
          </p>
        )}
        <div className="dialog-actions">
          {project &&
            (confirming ? (
              <button type="button" className="btn danger" onClick={() => onDelete(project.id)}>
                삭제 확인
              </button>
            ) : (
              <button type="button" className="btn danger" onClick={() => setConfirming(true)}>
                프로젝트 삭제
              </button>
            ))}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            취소
          </button>
          <button type="submit" className="btn primary" disabled={!valid}>
            {project ? '저장' : '추가'}
          </button>
        </div>
      </form>
    </div>
  )
}
