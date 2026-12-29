import { useCallback, useEffect, useMemo, useState, type PointerEvent } from 'react'
import { buildBriefing } from '../../shared/briefing'
import { statusBlockReason } from '../../shared/links'
import { issuesToEvents } from '../../shared/issues'
import {
  LOCAL_CALENDAR_ID,
  type AppData,
  type CalendarEvent,
  type CalendarPatch,
  type GoogleEventDraft,
  type Issue,
  type IssueData,
  type IssueType,
  type Project,
  type Settings
} from '../../shared/types'
import { IssueDialog } from './components/IssueDialog'
import { Icon } from './components/Icon'
import { BriefingPanel } from './components/BriefingPanel'
import { CalendarPanel } from './components/CalendarPanel'
import { EventDialog } from './components/EventDialog'
import { FILTER_ISSUE_TYPES, FilterPanel } from './components/FilterPanel'
import { MonthView } from './components/MonthView'
import type { EventRange } from './lib/eventDrag'
import { SettingsPanel } from './components/SettingsPanel'
import { WeekView } from './components/WeekView'
import { addDays, addMonths, localInput, startOfWeek, ymd } from './lib/date'
import { useTheme } from './lib/theme'

const FALLBACK_COLOR = '#4285f4'

interface Editing {
  event: CalendarEvent
  isNew: boolean
  /** 외부 캘린더 일정이면 그 캘린더 이름(읽기 전용으로 연다) */
  readOnlyFrom?: string
}

export function App() {
  const [data, setData] = useState<AppData | null>(null)
  const [anchor, setAnchor] = useState(() => new Date())
  const [now, setNow] = useState(() => new Date())
  const [editing, setEditing] = useState<Editing | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [showCalendars, setShowCalendars] = useState(false)
  const [showFilter, setShowFilter] = useState(false)
  const [issueEditing, setIssueEditing] = useState<{ issue: Issue; isNew: boolean } | null>(null)
  /** 끌어서 옮긴 일정의 새 기간. 저장이 끝날 때까지 달력에 먼저 반영한다(Google 저장은 시간이 걸린다). */
  const [moved, setMoved] = useState<Record<string, EventRange>>({})

  useEffect(() => {
    void window.api.load().then(setData)
    const offSettings = window.api.onSettingsChanged((settings) => setData((d) => (d ? { ...d, settings } : d)))
    // 외부 캘린더가 새로고침되면 main 이 알려 준다.
    const offExternal = window.api.onExternalChanged((external) => setData((d) => (d ? { ...d, external } : d)))
    // 일감 관리 창에서 바꾼 프로젝트·이슈도 여기로 온다.
    const offIssues = window.api.onIssuesChanged((next) => setData((d) => (d ? { ...d, ...next } : d)))
    const offUpdate = window.api.onUpdateChanged((update) => setData((d) => (d ? { ...d, update } : d)))
    return () => {
      offSettings()
      offExternal()
      offIssues()
      offUpdate()
    }
  }, [])

  // 현재 시각 표시선과 "오늘" 강조를 갱신한다.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setData((d) => (d ? { ...d, settings: { ...d.settings, ...patch } } : d))
    void window.api.updateSettings(patch)
  }, [])

  const calendarColors = useMemo(
    () => new Map(data?.calendars.map((c) => [c.id, c.color])),
    [data?.calendars]
  )
  const events = useMemo(() => {
    if (!data) return []
    const visible = new Set(data.calendars.filter((c) => c.visible).map((c) => c.id))
    // 이슈는 표시용 일정으로 바꿔 일반 일정과 함께 그린다.
    return [
      ...[...data.events, ...data.external.events]
        .filter((e) => visible.has(e.calendarId))
        .map((e) => (moved[e.id] ? { ...e, ...moved[e.id] } : e)),
      ...issuesToEvents(data.projects, data.issues, data.settings.hiddenIssueTypes)
    ]
  }, [data, moved])

  const today = ymd(now)
  const briefing = useMemo(
    () =>
      data
        ? buildBriefing(data.projects, data.issues, events, today, { hierarchy: data.settings.issueHierarchy, links: data.links })
        : null,
    [data, events, today]
  )

  const closeFilter = useCallback(() => setShowFilter(false), [])
  const closeEditing = useCallback(() => setEditing(null), [])
  const closeIssueEditing = useCallback(() => setIssueEditing(null), [])

  useTheme(data?.settings.theme)

  if (!data) return null
  const { settings } = data

  /** 일정을 만들 수 있는 캘린더: 로컬과, 쓸 수 있는 Google 캘린더 */
  const writableCalendars = data.calendars.filter((c) => c.kind === 'local' || (c.kind === 'google' && !c.readOnly))

  const colorOf = (e: CalendarEvent): string => e.color ?? calendarColors.get(e.calendarId) ?? FALLBACK_COLOR

  const move = (dir: -1 | 1): void =>
    setAnchor((a) => (settings.view === 'month' ? addMonths(a, dir) : addDays(a, dir * 7)))

  const title = (): string => {
    if (settings.view === 'month') return `${anchor.getFullYear()}년 ${anchor.getMonth() + 1}월`
    const s = startOfWeek(anchor, settings.weekStart)
    const e = addDays(s, 6)
    const head = `${s.getFullYear()}년 ${s.getMonth() + 1}월`
    if (s.getMonth() === e.getMonth()) return head
    return `${head} – ${s.getFullYear() === e.getFullYear() ? '' : `${e.getFullYear()}년 `}${e.getMonth() + 1}월`
  }

  const create = (start: Date, allDay: boolean, end?: Date): void => {
    const range = allDay
      ? { start: ymd(start), end: ymd(end ?? addDays(start, 1)) }
      : { start: localInput(start), end: localInput(end ?? new Date(start.getTime() + 3_600_000)) }
    setEditing({
      isNew: true,
      event: { id: crypto.randomUUID(), calendarId: LOCAL_CALENDAR_ID, title: '', allDay, ...range }
    })
  }

  const save = async (event: CalendarEvent): Promise<void> => {
    const next = await window.api.saveEvent(event)
    setData((d) => (d ? { ...d, events: next } : d))
    setEditing(null)
  }

  const remove = async (id: string): Promise<void> => {
    const next = await window.api.deleteEvent(id)
    setData((d) => (d ? { ...d, events: next } : d))
    setEditing(null)
  }

  const saveGoogleEvent = async (draft: GoogleEventDraft): Promise<string | undefined> => {
    const result = await window.api.saveGoogleEvent(draft)
    if (!result.ok) return result.error
    setData((d) => (d ? { ...d, external: result.external } : d))
    setEditing(null)
    return undefined
  }
  const deleteGoogleEvent = async (target: Parameters<typeof window.api.deleteGoogleEvent>[0]): Promise<string | undefined> => {
    const result = await window.api.deleteGoogleEvent(target)
    if (!result.ok) return result.error
    setData((d) => (d ? { ...d, external: result.external } : d))
    setEditing(null)
    return undefined
  }

  const applyIssueData = (next: IssueData): void => {
    setData((d) => (d ? { ...d, ...next } : d))
    setIssueEditing(null)
  }
  const saveIssue = async (issue: Issue): Promise<void> => {
    // 차단된 이슈를 진행 중·완료로 바꾸려 하면 이유를 알림으로 보여 준다(ErrorBoundary).
    const prev = data.issues.find((i) => i.id === issue.id)?.status
    const reason = statusBlockReason(issue, prev, issue.status, data.issues, data.links)
    if (reason) throw new Error(reason)
    applyIssueData(await window.api.saveIssue(issue))
  }
  // 연결은 이슈 상세를 닫지 않고 바로 반영한다.
  const applyLinks = (next: IssueData): void => setData((d) => (d ? { ...d, ...next } : d))
  const removeIssue = async (id: string): Promise<void> => applyIssueData(await window.api.deleteIssue(id))

  /** 로컬 캘린더와, 쓸 수 있는 Google 캘린더의 일정만 고칠 수 있다(이슈 카드와 외부 구독 일정은 아니다). */
  const canEdit = (event: CalendarEvent): boolean => {
    if (event.issue) return false
    const calendar = data.calendars.find((c) => c.id === event.calendarId)
    return calendar?.kind === 'local' || Boolean(calendar?.kind === 'google' && !calendar.readOnly && event.google)
  }

  /** 달력에서 끌어 옮기거나 길이를 바꾼 일정을 저장한다. 실패하면 원래 자리로 돌아가고 오류 알림이 뜬다. */
  const moveEvent = (event: CalendarEvent, range: EventRange): void => {
    setMoved((m) => ({ ...m, [event.id]: range }))
    const info = event.google
    const saving = info
      ? window.api
          .saveGoogleEvent({
            calendarId: event.calendarId,
            eventId: info.eventId,
            recurringEventId: info.recurringEventId,
            // 반복 일정은 끈 회차만 바꾼다.
            scope: info.recurringEventId ? 'this' : undefined,
            ...range,
            title: event.title,
            allDay: event.allDay,
            location: event.location ?? '',
            description: event.description ?? '',
            colorId: info.colorId,
            reminders: info.reminders,
            transparency: info.transparency,
            visibility: info.visibility
          })
          .then((result) => {
            if (!result.ok) throw new Error(`일정을 옮기지 못했습니다: ${result.error}`)
            setData((d) => (d ? { ...d, external: result.external } : d))
          })
      : window.api.saveEvent({ ...event, ...range }).then((next) => setData((d) => (d ? { ...d, events: next } : d)))
    // 오류는 잡지 않는다: ErrorBoundary 가 창 아래에 알림으로 보여 준다.
    void saving.finally(() =>
      setMoved((m) => {
        const rest = { ...m }
        delete rest[event.id]
        return rest
      })
    )
  }

  /** 달력 카드를 눌렀을 때: 이슈 카드면 이슈 상세, 아니면 일정 편집 */
  const openEvent = (event: CalendarEvent): void => {
    const issue = event.issue && data.issues.find((i) => i.id === event.issue?.id)
    if (issue) return setIssueEditing({ issue, isNew: false })
    if (event.issue) return
    const calendar = data.calendars.find((c) => c.id === event.calendarId)
    const editable = canEdit(event)
    setEditing({ event, isNew: false, readOnlyFrom: editable ? undefined : (calendar?.name ?? '외부 캘린더') })
  }

  const addIcs = async (input: { source: string; name?: string; color: string }): Promise<string | undefined> => {
    const result = await window.api.addIcsCalendar(input)
    if (!result.ok) return result.error
    setData((d) => (d ? { ...d, calendars: result.calendars, external: result.external } : d))
    return undefined
  }
  const connectGoogle = async (): Promise<string | undefined> => {
    const result = await window.api.connectGoogle()
    if (!result.ok) return result.error
    const { calendars, external, google } = result
    setData((d) => (d ? { ...d, calendars, external, google } : d))
    return undefined
  }
  const disconnectGoogle = async (): Promise<void> => {
    const { calendars, external, google } = await window.api.disconnectGoogle()
    setData((d) => (d ? { ...d, calendars, external, google } : d))
  }
  const updateCalendar = async (patch: CalendarPatch): Promise<void> => {
    const calendars = await window.api.updateCalendar(patch)
    setData((d) => (d ? { ...d, calendars } : d))
  }
  const removeCalendar = async (id: string): Promise<void> => {
    const { calendars, external } = await window.api.removeCalendar(id)
    setData((d) => (d ? { ...d, calendars, external } : d))
  }
  const refreshCalendars = async (): Promise<void> => {
    const external = await window.api.refreshCalendars()
    setData((d) => (d ? { ...d, external } : d))
  }

  // 필터: 캘린더와 프로젝트는 각자의 표시 여부를, 이슈 유형은 설정을 쓴다(따로 겹치는 상태를 두지 않는다).
  const hiddenTypes = settings.hiddenIssueTypes
  /** 숨긴 것의 수. 에픽은 기본으로 숨기므로 세지 않는다. */
  const filterCount =
    data.calendars.filter((c) => !c.visible).length +
    data.projects.filter((p) => !p.visible).length +
    hiddenTypes.filter((t) => t !== 'epic').length
  const toggleIssueType = (type: IssueType): void =>
    updateSettings({
      hiddenIssueTypes: hiddenTypes.includes(type)
        ? hiddenTypes.filter((t) => t !== type)
        : FILTER_ISSUE_TYPES.filter((t) => t === type || hiddenTypes.includes(t))
    })
  const toggleProject = (project: Project): void => {
    void window.api.saveProject({ ...project, visible: !project.visible }).then((next) => setData((d) => (d ? { ...d, ...next } : d)))
  }
  const resetFilter = (): void => {
    updateSettings({ hiddenIssueTypes: ['epic'] })
    for (const c of data.calendars) if (!c.visible) void updateCalendar({ id: c.id, visible: true })
    for (const p of data.projects) if (!p.visible) toggleProject(p)
  }

  const startResize = (e: PointerEvent<HTMLDivElement>): void => {
    const el = e.currentTarget
    const origin = { x: e.screenX, y: e.screenY, w: window.innerWidth, h: window.innerHeight }
    el.setPointerCapture(e.pointerId)
    const onMove = (ev: globalThis.PointerEvent): void =>
      window.api.resizeWindow(origin.w + ev.screenX - origin.x, origin.h + ev.screenY - origin.y)
    const onUp = (): void => {
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
    }
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
  }

  const viewProps = {
    anchor,
    now,
    events,
    settings,
    colorOf,
    onCreate: create,
    onEdit: openEvent,
    canMove: canEdit,
    onMove: moveEvent,
    onShowDay: (day: Date) => {
      setAnchor(day)
      updateSettings({ view: 'week' })
    }
  }

  return (
    <div
      className={`widget ${settings.locked ? 'locked' : ''}`}
      style={{ ['--alpha' as string]: settings.opacity }}
    >
      <header className="toolbar">
        <button type="button" className="btn" onClick={() => setAnchor(new Date())}>
          오늘
        </button>
        <button type="button" className="icon-btn" aria-label="이전" onClick={() => move(-1)}>
          <Icon name="chevron-left" />
        </button>
        <button type="button" className="icon-btn" aria-label="다음" onClick={() => move(1)}>
          <Icon name="chevron-right" />
        </button>
        <h1 className="title">{title()}</h1>
        <span className="spacer" />
        <div className="segmented">
          <button
            type="button"
            className={settings.view === 'month' ? 'on' : ''}
            onClick={() => updateSettings({ view: 'month' })}
          >
            월
          </button>
          <button
            type="button"
            className={settings.view === 'week' ? 'on' : ''}
            onClick={() => updateSettings({ view: 'week' })}
          >
            주
          </button>
        </div>
        <button
          type="button"
          className={`btn ${settings.showBriefing ? 'on' : ''}`}
          aria-pressed={settings.showBriefing}
          onClick={() => updateSettings({ showBriefing: !settings.showBriefing })}
        >
          브리핑
        </button>
        <button
          type="button"
          className={`btn filter-toggle ${showFilter || filterCount > 0 ? 'on' : ''}`}
          aria-expanded={showFilter}
          title="달력에 표시할 캘린더·이슈 고르기"
          onClick={() => setShowFilter((v) => !v)}
        >
          <Icon name="filter" size={14} />
          필터{filterCount > 0 && <span className="filter-count-badge">{filterCount}</span>}
        </button>
        <button type="button" className="btn" onClick={() => setShowCalendars(true)}>
          캘린더
        </button>
        <button
          type="button"
          className="btn"
          title="일감 관리 창 열기"
          onClick={() => window.api.openIssueWindow()}
        >
          일감
        </button>
        {data.update.state === 'ready' && (
          <button
            type="button"
            className="btn on update-ready"
            title={`새 버전 ${data.update.version ?? ''} 을(를) 받았습니다. 설정에서 다시 시작하면 설치됩니다.`}
            onClick={() => setShowSettings(true)}
          >
            <Icon name="download" size={14} />
            업데이트
          </button>
        )}
        <button type="button" className="icon-btn" aria-label="설정" onClick={() => setShowSettings(true)}>
          <Icon name="settings" />
        </button>
      </header>

      <div className="body">
        {settings.view === 'month' ? <MonthView {...viewProps} /> : <WeekView {...viewProps} />}
        {settings.showBriefing && briefing && (
          <BriefingPanel
            briefing={briefing}
            now={now}
            hour12={settings.hour12}
            onComplete={(issue) => void saveIssue({ ...issue, status: 'done' })}
            onReopen={(issue) => void saveIssue({ ...issue, status: 'doing' })}
            onOpenIssue={(issue) => setIssueEditing({ issue, isNew: false })}
            onOpenEvent={openEvent}
          />
        )}
      </div>

      {showFilter && (
        <FilterPanel
          calendars={data.calendars}
          projects={data.projects}
          hiddenIssueTypes={settings.hiddenIssueTypes}
          onToggleCalendar={(c) => void updateCalendar({ id: c.id, visible: !c.visible })}
          onToggleProject={toggleProject}
          onToggleIssueType={toggleIssueType}
          onReset={resetFilter}
          onClose={closeFilter}
        />
      )}

      {!settings.locked && <div className="resize-grip" onPointerDown={startResize} />}

      {editing && (
        <EventDialog
          key={editing.event.id}
          event={editing.event}
          isNew={editing.isNew}
          readOnlyFrom={editing.readOnlyFrom}
          calendars={writableCalendars}
          hour12={settings.hour12}
          defaultCalendarId={settings.defaultCalendarId}
          onSave={save}
          onDelete={remove}
          onSaveGoogle={saveGoogleEvent}
          onDeleteGoogle={deleteGoogleEvent}
          onClose={closeEditing}
        />
      )}
      {showCalendars && (
        <CalendarPanel
          calendars={data.calendars}
          status={data.external.status}
          now={now}
          hour12={settings.hour12}
          google={data.google}
          onConnectGoogle={connectGoogle}
          onDisconnectGoogle={disconnectGoogle}
          onAddIcs={addIcs}
          onUpdate={(patch) => void updateCalendar(patch)}
          onRemove={(id) => void removeCalendar(id)}
          onRefresh={refreshCalendars}
          onClose={() => setShowCalendars(false)}
        />
      )}
      {issueEditing && (
        <IssueDialog
          key={issueEditing.issue.id}
          issue={issueEditing.issue}
          isNew={issueEditing.isNew}
          projects={data.projects}
          issues={data.issues}
          hierarchy={settings.issueHierarchy}
          links={data.links}
          onAddLink={(link) => void window.api.saveIssueLink(link).then(applyLinks)}
          onRemoveLink={(id) => void window.api.deleteIssueLink(id).then(applyLinks)}
          onSave={saveIssue}
          onDelete={removeIssue}
          onClose={closeIssueEditing}
        />
      )}
      {showSettings && (
        <SettingsPanel
          settings={settings}
          calendars={writableCalendars}
          update={data.update}
          onCheckUpdate={() => void window.api.checkForUpdate().then((update) => setData((d) => (d ? { ...d, update } : d)))}
          onDownloadUpdate={() => window.api.downloadUpdate()}
          onInstallUpdate={() => window.api.installUpdate()}
          onChange={updateSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  )
}
