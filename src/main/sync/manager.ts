// 외부 캘린더 새로고침·캐시 관리 (D-SYNC-02).
// 캘린더 목록(주소 포함)은 store 가, 받아 온 일정과 동기화 상태는 여기의 캐시 파일이 가진다.
import { app, powerMonitor } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type {
  AddCalendarResult,
  CalendarEvent,
  CalendarSource,
  CalendarSyncStatus,
  ExternalData,
  GoogleConnectResult,
  GoogleEventDraft,
  GoogleResult,
  GoogleWriteResult
} from '../../shared/types'
import { store } from '../store'
import { googleAccount } from './googleAccount'
import { IcsProvider } from './ics'
import type { CalendarProvider, DateRange } from './provider'

interface CacheEntry {
  events: CalendarEvent[]
  status: CalendarSyncStatus
}

const cacheFile = (): string => join(app.getPath('userData'), 'wincal-external-cache.json')

let cache: Map<string, CacheEntry> | null = null
let onChange: (data: ExternalData) => void = () => {}
let timer: NodeJS.Timeout | undefined
let running: Promise<void> | null = null

function entries(): Map<string, CacheEntry> {
  if (cache) return cache
  cache = new Map()
  try {
    if (existsSync(cacheFile())) {
      const raw = JSON.parse(readFileSync(cacheFile(), 'utf8')) as Record<string, CacheEntry>
      for (const [id, entry] of Object.entries(raw)) {
        if (Array.isArray(entry?.events) && entry.status) cache.set(id, entry)
      }
    }
  } catch (err) {
    // 캐시는 다시 받아 오면 되므로 읽지 못하면 비운 채로 시작한다.
    console.warn('[sync] 캐시를 읽지 못했습니다:', err)
  }
  return cache
}

function saveCache(): void {
  const file = cacheFile()
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(Object.fromEntries(entries())), 'utf8')
  renameSync(tmp, file)
}

const externalCalendars = (): CalendarSource[] =>
  store.data().calendars.filter((c) => (c.kind === 'ical' || c.kind === 'google') && c.source)

const providerFor = (calendar: CalendarSource): CalendarProvider =>
  calendar.kind === 'google'
    ? googleAccount.provider()
    : new IcsProvider({ id: calendar.id, kind: 'ical', name: calendar.name, source: calendar.source! })

const pad = (n: number): string => String(n).padStart(2, '0')
const ymd = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** 조회 범위: 이번 달 기준 6개월 전 1일 ~ 12개월 뒤 1일 */
function fetchRange(): DateRange {
  const now = new Date()
  return {
    start: ymd(new Date(now.getFullYear(), now.getMonth() - 6, 1)),
    end: ymd(new Date(now.getFullYear(), now.getMonth() + 12, 1))
  }
}

const errorText = (err: unknown): string => (err instanceof Error ? err.message : String(err))

/** 캘린더 하나를 받아 온다. 실패하면 마지막으로 받은 일정을 그대로 두고 오류만 기록한다(R-SYNC-06). */
async function fetchOne(calendar: CalendarSource): Promise<CacheEntry> {
  const previous = entries().get(calendar.id)
  try {
    const { events, warnings } = await providerFor(calendar).fetchEvents(calendar.id, fetchRange())
    return {
      events,
      status: {
        calendarId: calendar.id,
        lastSuccess: new Date().toISOString(),
        warnings,
        eventCount: events.length
      }
    }
  } catch (err) {
    return {
      events: previous?.events ?? [],
      status: {
        calendarId: calendar.id,
        lastSuccess: previous?.status.lastSuccess,
        warnings: previous?.status.warnings ?? [],
        eventCount: previous?.events.length ?? 0,
        error: errorText(err)
      }
    }
  }
}

function data(): ExternalData {
  const all = entries()
  const live = externalCalendars()
    .map((c) => all.get(c.id))
    .filter((e): e is CacheEntry => Boolean(e))
  return { events: live.flatMap((e) => e.events), status: live.map((e) => e.status) }
}

async function refresh(): Promise<ExternalData> {
  // 새로고침이 겹치면 진행 중인 것을 기다린다.
  if (!running) {
    running = (async () => {
      const calendars = externalCalendars()
      const results = await Promise.all(calendars.map(fetchOne))
      // 기다리는 동안 삭제된 캘린더의 결과는 버린다.
      const alive = new Set(externalCalendars().map((c) => c.id))
      calendars.forEach((c, i) => {
        if (alive.has(c.id)) entries().set(c.id, results[i])
      })
      if (calendars.length) {
        saveCache()
        onChange(data())
      }
    })().finally(() => {
      running = null
    })
  }
  await running
  return data()
}

export const syncManager = {
  /** 앱 시작 시 한 번 호출한다. 변경이 생기면 onChanged 로 알린다. */
  init(onChanged: (data: ExternalData) => void): void {
    onChange = onChanged
    // 절전에서 깨어나면 주기를 기다리지 않고 바로 갱신한다.
    powerMonitor.on('resume', () => void refresh())
    this.schedule(store.settings().refreshMinutes)
    void refresh()
  },

  /** 자동 새로고침 주기를 (다시) 설정한다. */
  schedule(minutes: number): void {
    clearInterval(timer)
    const ms = Math.max(1000, (Number.isFinite(minutes) && minutes > 0 ? minutes : 5) * 60_000)
    timer = setInterval(() => void refresh(), ms)
  },

  data,
  refresh,

  /** ICS 주소/파일을 먼저 받아 보고, 성공했을 때만 캘린더로 등록한다. */
  async addIcs(input: { source: string; name?: string; color: string }): Promise<AddCalendarResult> {
    const source = input.source.trim().replace(/^"(.*)"$/, '$1')
    if (!source) return { ok: false, error: '주소 또는 파일 경로를 입력하세요.' }
    if (externalCalendars().some((c) => c.kind === 'ical' && c.source === source)) {
      return { ok: false, error: '이미 추가된 캘린더입니다.' }
    }
    const id = `ical-${crypto.randomUUID()}`
    try {
      const provider = new IcsProvider({ id, kind: 'ical', name: input.name, source })
      const [info] = await provider.listCalendars()
      const { events, warnings } = await provider.fetchEvents(id, fetchRange())
      const calendars = store.addCalendar({
        id,
        name: info.name,
        color: input.color,
        kind: 'ical',
        visible: true,
        source
      })
      entries().set(id, {
        events,
        status: { calendarId: id, lastSuccess: new Date().toISOString(), warnings, eventCount: events.length }
      })
      saveCache()
      return { ok: true, calendars, external: data() }
    } catch (err) {
      return { ok: false, error: errorText(err) }
    }
  },

  /** 브라우저 로그인 → 계정의 캘린더를 모두 등록 → 첫 동기화까지 한다. */
  async connectGoogle(): Promise<GoogleConnectResult> {
    try {
      const list = await googleAccount.connect()
      const calendars = store.replaceCalendars(
        'google',
        list.map((c) => ({
          id: c.id,
          name: c.name,
          color: c.color ?? '#4285f4',
          kind: 'google' as const,
          // Google 캘린더 화면에서 체크해 둔 캘린더만 처음부터 표시한다.
          visible: c.selected || c.primary,
          source: c.remoteId,
          readOnly: c.readOnly,
          primary: c.primary
        }))
      )
      const external = await refresh()
      return { ok: true, calendars, external, google: googleAccount.status() }
    } catch (err) {
      return { ok: false, error: errorText(err) }
    }
  },

/** Google 일정을 만들거나 고친 뒤 바로 다시 받아 화면에 반영한다. */
  async saveGoogleEvent(draft: GoogleEventDraft): Promise<GoogleWriteResult> {
    try {
      await googleAccount.provider().saveEvent(draft, Intl.DateTimeFormat().resolvedOptions().timeZone)
      return { ok: true, external: await refresh() }
    } catch (err) {
      return { ok: false, error: errorText(err) }
    }
  },

  async deleteGoogleEvent(
    target: Pick<GoogleEventDraft, 'calendarId' | 'eventId' | 'recurringEventId' | 'scope'>
  ): Promise<GoogleWriteResult> {
    try {
      await googleAccount.provider().deleteEvent(target)
      return { ok: true, external: await refresh() }
    } catch (err) {
      return { ok: false, error: errorText(err) }
    }
  },

  cancelGoogleConnect(): void {
    googleAccount.cancelConnect()
  },

  async disconnectGoogle(): Promise<GoogleResult> {
    await googleAccount.disconnect()
    const ids = store.data().calendars.filter((c) => c.kind === 'google').map((c) => c.id)
    const calendars = store.replaceCalendars('google', [])
    for (const id of ids) entries().delete(id)
    if (entries().size) saveCache()
    else rmSync(cacheFile(), { force: true })
    return { calendars, external: data(), google: googleAccount.status() }
  },

  remove(id: string): { calendars: CalendarSource[]; external: ExternalData } {
    const calendars = store.removeCalendar(id)
    if (entries().delete(id)) {
      if (entries().size) saveCache()
      else rmSync(cacheFile(), { force: true })
    }
    return { calendars, external: data() }
  }
}
