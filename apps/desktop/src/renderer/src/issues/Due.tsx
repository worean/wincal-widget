const dayNumber = (date: string): number => {
  const [y, m, d] = date.split('-').map(Number)
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
}

interface Props {
  /** 'YYYY-MM-DD' */
  date?: string
  today: string
  /** 완료된 이슈는 기한 경고를 내지 않는다 */
  done?: boolean
  /** 월-일만 표시(카드처럼 좁은 곳) */
  short?: boolean
  /** 지난 기한은 날짜 없이 "D+n 초과"만 표시(브리핑처럼 제목 자리가 좁은 곳) */
  tailOnly?: boolean
  /** 지난 기한에도 "D+n 초과"를 붙이지 않고 날짜만 표시(일감 관리 창). 지난 일수는 마우스를 올리면 보인다 */
  noTail?: boolean
}

/**
 * 기한 표시. 디자인 시스템의 공통 규칙을 따른다: 3일 이내는 warning, 지나면 날짜와 "D+n 초과"를 danger 로.
 * 위젯 브리핑은 지난 기한에 "D+n 초과"를 붙이고, 일감 관리 창은 날짜만 danger 로 칠한다(noTail. 표의 기한 열을 날짜 폭으로 맞추기 위해서다).
 * 일감 관리 창과 위젯 브리핑이 함께 쓴다.
 */
export function Due({ date, today, done, short, tailOnly, noTail }: Props) {
  if (!date) return null
  const left = dayNumber(date) - dayNumber(today)
  const late = !done && left < 0
  const tone = done ? '' : late ? 'due-danger' : left <= 3 ? 'due-warning' : ''
  return (
    <span className={`due ${tone}`} title={late && noTail ? `기한이 ${-left}일 지났습니다` : undefined}>
      {!(tailOnly && late) && (short ? date.slice(5) : date)}
      {late && !noTail && <span className="due-tail">D+{-left} 초과</span>}
    </span>
  )
}
