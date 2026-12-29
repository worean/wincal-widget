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
}

/**
 * 기한 표시. 디자인 시스템의 공통 규칙을 따른다: 3일 이내는 warning, 지나면 날짜와 "D+n 초과"를 danger 로.
 * 색만으로 알리지 않도록 지난 기한에는 글자를 함께 붙인다. 일감 관리 창과 위젯 브리핑이 함께 쓴다.
 */
export function Due({ date, today, done, short, tailOnly }: Props) {
  if (!date) return null
  const left = dayNumber(date) - dayNumber(today)
  const late = !done && left < 0
  const tone = done ? '' : late ? 'due-danger' : left <= 3 ? 'due-warning' : ''
  return (
    <span className={`due ${tone}`}>
      {!(tailOnly && late) && (short ? date.slice(5) : date)}
      {late && <span className="due-tail">D+{-left} 초과</span>}
    </span>
  )
}
