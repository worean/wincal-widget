// iCalendar(RFC 5545) 문법 해석. 순수 함수만 둔다.
// 여기서는 줄·속성·컴포넌트 구조와 값 형식까지만 다루고, 일정으로의 정규화는 icsEvents.ts 가 한다.
// 깨진 입력은 예외를 던지지 않고 해석할 수 있는 부분만 돌려준다.

export interface IcsProperty {
  /** 대문자로 맞춘 속성 이름 */
  name: string
  /** 대문자 매개변수 이름 → 값 목록 */
  params: Record<string, string[]>
  /** 이스케이프를 풀지 않은 원래 값 */
  value: string
}

export interface IcsComponent {
  /** 대문자 컴포넌트 이름 (VCALENDAR, VEVENT, ...) */
  name: string
  properties: IcsProperty[]
  children: IcsComponent[]
}

/** 접힌 줄을 펴서 내용 줄 목록으로 만든다. 줄 끝은 CRLF/LF/CR 모두 받는다. */
export function unfoldLines(text: string): string[] {
  const lines: string[] = []
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/)) {
    if ((raw.startsWith(' ') || raw.startsWith('\t')) && lines.length > 0) {
      lines[lines.length - 1] += raw.slice(1)
    } else if (raw !== '') {
      lines.push(raw)
    }
  }
  return lines
}

/** 매개변수 값의 캐럿 인코딩(RFC 6868)을 푼다. */
function decodeParamValue(value: string): string {
  return value.replace(/\^([n^'])/g, (_, c: string) => (c === 'n' ? '\n' : c === '^' ? '^' : '"'))
}

/** 내용 줄 하나를 `이름;매개변수=값:값` 으로 나눈다. 형식이 아니면 null. */
export function parseContentLine(line: string): IcsProperty | null {
  let i = 0
  while (i < line.length && line[i] !== ';' && line[i] !== ':') i++
  const name = line.slice(0, i).trim().toUpperCase()
  if (!name || i >= line.length) return null

  const params: Record<string, string[]> = {}
  while (line[i] === ';') {
    i++
    const nameStart = i
    while (i < line.length && line[i] !== '=' && line[i] !== ';' && line[i] !== ':') i++
    const paramName = line.slice(nameStart, i).trim().toUpperCase()
    const values: string[] = []
    if (line[i] === '=') {
      // 값은 쉼표로 나열되고, 따옴표 안에서는 : ; , 를 그대로 쓸 수 있다.
      do {
        i++
        if (line[i] === '"') {
          const close = line.indexOf('"', i + 1)
          if (close < 0) return null
          values.push(decodeParamValue(line.slice(i + 1, close)))
          i = close + 1
        } else {
          const valueStart = i
          while (i < line.length && line[i] !== ',' && line[i] !== ';' && line[i] !== ':') i++
          values.push(decodeParamValue(line.slice(valueStart, i)))
        }
      } while (line[i] === ',')
    }
    if (paramName) params[paramName] = [...(params[paramName] ?? []), ...values]
  }
  if (line[i] !== ':') return null
  return { name, params, value: line.slice(i + 1) }
}

/**
 * ICS 본문을 컴포넌트 트리로 만든다. 최상위 컴포넌트 목록을 돌려준다(보통 VCALENDAR 하나).
 * 닫히지 않은 컴포넌트는 파일 끝에서 닫힌 것으로 보고, 짝이 없는 END 와 해석할 수 없는 줄은 건너뛴다.
 */
export function parseIcs(text: string): IcsComponent[] {
  const roots: IcsComponent[] = []
  const stack: IcsComponent[] = []
  for (const line of unfoldLines(text)) {
    const prop = parseContentLine(line)
    if (!prop) continue
    if (prop.name === 'BEGIN') {
      const component: IcsComponent = { name: prop.value.trim().toUpperCase(), properties: [], children: [] }
      const parent = stack[stack.length - 1]
      ;(parent ? parent.children : roots).push(component)
      stack.push(component)
    } else if (prop.name === 'END') {
      const name = prop.value.trim().toUpperCase()
      let at = stack.length - 1
      while (at >= 0 && stack[at].name !== name) at--
      if (at >= 0) stack.length = at
    } else if (stack.length > 0) {
      stack[stack.length - 1].properties.push(prop)
    }
  }
  return roots
}

/** 이름이 같은 컴포넌트를 깊이와 상관없이 모두 모은다. */
export function findComponents(components: IcsComponent[], name: string): IcsComponent[] {
  const found: IcsComponent[] = []
  const visit = (list: IcsComponent[]): void => {
    for (const c of list) {
      if (c.name === name) found.push(c)
      else visit(c.children)
    }
  }
  visit(components)
  return found
}

/** TEXT 값의 이스케이프(`\n` `\,` `\;` `\\`)를 푼다. */
export function unescapeText(value: string): string {
  return value.replace(/\\([\s\S])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c))
}

/** 날짜/시각 값 하나. wall 은 적힌 연월일시분초를 그대로 UTC 로 넣은 ms(timezone.ts 의 벽시계 시각). */
export interface IcsDateValue {
  /** 시각 없이 날짜만 있는 값(VALUE=DATE) */
  isDate: boolean
  wall: number
  /** `Z` 로 끝나는 UTC 시각 */
  utc: boolean
  /** TZID 매개변수. utc 이면 무시된다. 둘 다 없으면 floating(보는 곳의 로컬 시간). */
  tzid?: string
}

const DATE_VALUE_RE = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/i

/** `YYYYMMDD` 또는 `YYYYMMDDTHHMMSS[Z]` 를 해석한다. 없는 날짜나 형식 오류는 null. */
export function parseDateValue(raw: string, tzid?: string): IcsDateValue | null {
  const m = DATE_VALUE_RE.exec(raw.trim())
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const isDate = m[4] === undefined
  const h = isDate ? 0 : Number(m[4])
  const mi = isDate ? 0 : Number(m[5])
  // 윤초(60)는 59초로 본다.
  const s = isDate || m[6] === undefined ? 0 : Math.min(Number(m[6]), 59)
  if (y < 100 || h > 23 || mi > 59) return null
  const wall = Date.UTC(y, mo - 1, d, h, mi, s)
  const check = new Date(wall)
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null
  const utc = !isDate && m[7] !== undefined
  return { isDate, wall, utc, ...(tzid && !utc && !isDate ? { tzid } : {}) }
}

/** 속성 하나에서 날짜/시각 값들을 읽는다(EXDATE 처럼 쉼표로 여러 개일 수 있다). 해석 못 한 값은 뺀다. */
export function parseDateProperty(prop: IcsProperty): IcsDateValue[] {
  const tzid = prop.params.TZID?.[0]
  const values: IcsDateValue[] = []
  for (const part of prop.value.split(',')) {
    const value = parseDateValue(part, tzid)
    if (value) values.push(value)
  }
  return values
}

const DURATION_RE = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i

/** DURATION 값(`P1D`, `PT1H30M`, `P2W` ...)을 ms 로 바꾼다. 형식 오류는 null. */
export function parseDuration(raw: string): number | null {
  const m = DURATION_RE.exec(raw.trim())
  if (!m || m.slice(2).every((part) => part === undefined)) return null
  const [w, d, h, mi, s] = m.slice(2).map((part) => Number(part ?? 0))
  const ms = (((w * 7 + d) * 24 + h) * 60 + mi) * 60_000 + s * 1000
  return m[1] === '-' ? -ms : ms
}
