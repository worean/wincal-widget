// ICS 제공자 (R-SYNC-03): http(s)/webcal 주소나 로컬 파일의 .ics 를 읽어 일정으로 돌려준다.
// 문법 해석은 icsParser.ts, 일정 정규화와 반복 전개는 icsEvents.ts / recurrence.ts 에 있다.
import { readFile, stat } from 'node:fs/promises'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseIcs, unescapeText, type IcsComponent } from './icsParser'
import { icsToEvents } from './icsEvents'
import {
  ProviderError,
  assertDateRange,
  type CalendarProvider,
  type DateRange,
  type FetchEventsResult,
  type IcsAccountConfig,
  type ProviderCalendar
} from './provider'

export interface IcsProviderOptions {
  /** 주소 요청과 본문 수신, 또는 파일 읽기 전체에 적용하는 제한 시간(ms). 기본 15초. */
  timeoutMs?: number
  /** 받을 수 있는 최대 크기(바이트). 기본 20MB. */
  maxBytes?: number
  /** 결과를 표시할 IANA 시간대. 생략하면 시스템 시간대. */
  timeZone?: string
  /** 요청에 쓸 fetch. 생략하면 전역 fetch (프록시를 따르려면 Electron 의 net.fetch 를 넘긴다). */
  fetch?: typeof globalThis.fetch
}

const DEFAULT_TIMEOUT_MS = 15_000
const DEFAULT_MAX_BYTES = 20 * 1024 * 1024

type Source = { type: 'url'; url: URL } | { type: 'file'; path: string }

/** 출처 문자열을 주소 또는 파일 경로로 구분한다. webcal(s) 는 http(s) 로 바꾼다. */
export function resolveIcsSource(source: string): Source {
  const text = source.trim()
  if (!text) throw new ProviderError('config', 'ICS 주소나 파일 경로가 비어 있습니다.')
  const scheme = /^([a-z][a-z0-9+.-]+):\/\//i.exec(text)?.[1].toLowerCase()
  if (!scheme) return { type: 'file', path: text }
  if (scheme === 'file') {
    try {
      return { type: 'file', path: fileURLToPath(text) }
    } catch (cause) {
      throw new ProviderError('config', 'file:// 주소를 파일 경로로 바꿀 수 없습니다.', { cause })
    }
  }
  // webcal 주소에는 비밀 토큰이 들어 있는 경우가 많으므로 평문 http 가 아니라 https 로 요청한다.
  const schemes: Record<string, string> = { http: 'http', https: 'https', webcal: 'https', webcals: 'https' }
  const httpScheme = schemes[scheme]
  if (!httpScheme) throw new ProviderError('config', `지원하지 않는 주소 형식입니다: ${scheme}://`)
  try {
    return { type: 'url', url: new URL(`${httpScheme}${text.slice(scheme.length)}`) }
  } catch (cause) {
    throw new ProviderError('config', 'ICS 주소 형식이 잘못되었습니다.', { cause })
  }
}

/**
 * 받은 바이트를 문자열로 바꾼다(UTF-8, BOM 제거).
 * 접힌 줄이 여러 바이트 문자의 중간에서 나뉜 경우가 있어, 디코딩 전에 바이트 단위로 먼저 편다.
 */
export function decodeIcs(bytes: Uint8Array): string {
  const out = new Uint8Array(bytes.length)
  let n = 0
  for (let i = 0; i < bytes.length; i++) {
    const fold = bytes[i] === 0x0d && bytes[i + 1] === 0x0a ? 2 : bytes[i] === 0x0a ? 1 : 0
    if (fold && (bytes[i + fold] === 0x20 || bytes[i + fold] === 0x09)) {
      i += fold
      continue
    }
    out[n++] = bytes[i]
  }
  return new TextDecoder('utf-8').decode(out.subarray(0, n))
}

const tooLarge = (maxBytes: number): ProviderError =>
  new ProviderError('too-large', `ICS 가 너무 큽니다(최대 ${Math.round(maxBytes / 1024 / 1024)}MB).`)

async function loadUrl(url: URL, fetchFn: typeof globalThis.fetch, signal: AbortSignal, maxBytes: number) {
  // 주소에는 비밀 토큰이 들어 있을 수 있으므로 오류 문구에는 호스트만 쓴다.
  const host = url.host
  let response: Response
  try {
    response = await fetchFn(url, { signal, redirect: 'follow', headers: { Accept: 'text/calendar, text/plain, */*' } })
  } catch (cause) {
    if (signal.aborted) throw cause
    throw new ProviderError('network', `${host} 에 연결할 수 없습니다.`, { cause })
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined)
    if (response.status === 401 || response.status === 403) {
      throw new ProviderError('auth', `${host} 가 접근을 거부했습니다(HTTP ${response.status}).`)
    }
    if (response.status === 404 || response.status === 410) {
      throw new ProviderError('not-found', `${host} 에서 ICS 를 찾을 수 없습니다(HTTP ${response.status}).`)
    }
    throw new ProviderError('http', `${host} 가 오류를 돌려주었습니다(HTTP ${response.status}).`)
  }
  if (Number(response.headers.get('content-length') ?? 0) > maxBytes) {
    await response.body?.cancel().catch(() => undefined)
    throw tooLarge(maxBytes)
  }
  try {
    if (!response.body) return new Uint8Array(await response.arrayBuffer())
    // 크기 제한을 넘으면 끝까지 받지 않고 끊는다.
    const chunks: Uint8Array[] = []
    let total = 0
    const reader = response.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined)
        throw tooLarge(maxBytes)
      }
      chunks.push(value)
    }
    const bytes = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.byteLength
    }
    return bytes
  } catch (cause) {
    if (cause instanceof ProviderError || signal.aborted) throw cause
    throw new ProviderError('network', `${host} 에서 받는 중 연결이 끊겼습니다.`, { cause })
  }
}

async function loadFile(path: string, signal: AbortSignal, maxBytes: number): Promise<Uint8Array> {
  const name = basename(path)
  try {
    const info = await stat(path)
    if (!info.isFile()) throw new ProviderError('not-found', `ICS 파일이 아닙니다: ${name}`)
    if (info.size > maxBytes) throw tooLarge(maxBytes)
    return await readFile(path, { signal })
  } catch (cause) {
    if (cause instanceof ProviderError || signal.aborted) throw cause
    const code = (cause as NodeJS.ErrnoException).code
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new ProviderError('not-found', `ICS 파일을 찾을 수 없습니다: ${name}`, { cause })
    }
    throw new ProviderError('io', `ICS 파일을 읽을 수 없습니다: ${name}${code ? ` (${code})` : ''}`, { cause })
  }
}

/** 출처에서 ICS 본문을 읽어 문자열로 돌려준다. 실패하면 ProviderError. */
export async function loadIcs(source: string, options: IcsProviderOptions = {}): Promise<string> {
  const resolved = resolveIcsSource(source)
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const bytes =
      resolved.type === 'url'
        ? await loadUrl(resolved.url, options.fetch ?? globalThis.fetch, controller.signal, maxBytes)
        : await loadFile(resolved.path, controller.signal, maxBytes)
    return decodeIcs(bytes)
  } catch (cause) {
    if (cause instanceof ProviderError) throw cause
    if (controller.signal.aborted) {
      const where = resolved.type === 'url' ? resolved.url.host : basename(resolved.path)
      throw new ProviderError('timeout', `${where} 응답이 ${Math.round(timeoutMs / 100) / 10}초 안에 오지 않았습니다.`, {
        cause
      })
    }
    throw cause
  } finally {
    clearTimeout(timer)
  }
}

/** 본문을 파싱해 VCALENDAR 목록을 돌려준다. 달력이 아니면 ProviderError('parse'). */
export function parseCalendars(text: string): IcsComponent[] {
  const calendars = parseIcs(text).filter((c) => c.name === 'VCALENDAR')
  if (calendars.length === 0) {
    throw new ProviderError('parse', 'iCalendar 형식이 아닙니다(BEGIN:VCALENDAR 가 없음). 주소가 로그인 화면 등을 돌려주는지 확인하세요.')
  }
  return calendars
}

export class IcsProvider implements CalendarProvider {
  readonly kind = 'ical' as const
  readonly accountId: string

  constructor(
    private readonly config: IcsAccountConfig,
    private readonly options: IcsProviderOptions = {}
  ) {
    this.accountId = config.id
  }

  private async load(): Promise<IcsComponent[]> {
    return parseCalendars(await loadIcs(this.config.source, this.options))
  }

  /** 출처 하나가 캘린더 하나다. 이름은 설정값 → 파일의 X-WR-CALNAME → 호스트/파일 이름 순으로 정한다. */
  async listCalendars(): Promise<ProviderCalendar[]> {
    const calendars = await this.load()
    let name = this.config.name?.trim()
    if (!name) {
      const prop = calendars.flatMap((c) => c.properties).find((p) => p.name === 'X-WR-CALNAME')
      name = prop ? unescapeText(prop.value).trim() : ''
    }
    if (!name) {
      const source = resolveIcsSource(this.config.source)
      name = source.type === 'url' ? source.url.host : basename(source.path)
    }
    return [{ id: this.config.id, name, ...(this.config.color ? { color: this.config.color } : {}), readOnly: true }]
  }

  /** 호출할 때마다 출처를 다시 읽는다. 캐시와 주기는 스케줄러(D-SYNC-02)가 맡는다. */
  async fetchEvents(calendarId: string, range: DateRange): Promise<FetchEventsResult> {
    if (calendarId !== this.config.id) {
      throw new ProviderError('config', `이 ICS 계정에 없는 캘린더입니다: ${calendarId}`)
    }
    assertDateRange(range)
    return icsToEvents(await this.load(), { calendarId, range, timeZone: this.options.timeZone })
  }
}
