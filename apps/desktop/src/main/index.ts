import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, nativeTheme, screen, Tray } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CalendarEvent, CalendarPatch, GoogleEventDraft, Issue, IssueData, IssueLink, Project, Settings } from '@shared/types'
import { fakeUpdater, runE2E } from './e2e'
import { attachDesktopPin } from './desktopPin'
import { store, type WindowBounds } from './store'
import { syncManager } from './sync/manager'
import { googleAccount } from './sync/googleAccount'
import { updater } from './updater'

const MIN_WIDTH = 420
const MIN_HEIGHT = 320
// 로그인 시 자동 시작의 레지스트리 값 이름. 제거 프로그램(apps/desktop/build/installer.nsh)이 같은 이름을 지운다.
const LOGIN_ITEM_NAME = 'WinCalWidget'

// 개발/검증용: 데이터 폴더를 분리해서 실행할 수 있다.
if (process.env.WINCAL_USER_DATA) app.setPath('userData', process.env.WINCAL_USER_DATA)

// 다른 창에 완전히 가려진 창은 Chromium 이 그리기를 멈춘다(위젯에는 바람직한 절전 동작).
// 화면 검증에서는 일감 관리 창이 위젯을 가린 채로 위젯을 조작·캡처하므로 이때만 끈다.
if (process.env.WINCAL_E2E) app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')

let win: BrowserWindow | null = null
/** 일감 관리 창. 위젯과 달리 작업 표시줄에 나타나는 일반 창이다. */
let issueWin: BrowserWindow | null = null
let tray: Tray | null = null
let detachDesktopPin: (() => void) | undefined
let quitting = false

/** 저장된 위치가 지금 화면 안에 보이는지(모니터 구성이 바뀌었을 수 있다) */
function onScreen(saved: WindowBounds): boolean {
  const area = screen.getDisplayMatching(saved).workArea
  return (
    saved.x < area.x + area.width - 40 &&
    saved.x + saved.width > area.x + 40 &&
    saved.y < area.y + area.height - 40 &&
    saved.y + saved.height > area.y
  )
}

/** HTML 에 넣을 글자를 이스케이프한다. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'))
}

/**
 * 화면(renderer) 자체가 뜨지 못한 경우를 창에 표시한다.
 * 화면 안에서 난 오류는 renderer 의 ErrorBoundary 가 보여 주지만,
 * 페이지를 불러오지 못했거나 렌더러 프로세스가 죽으면 renderer 는 아무것도 그릴 수 없다.
 */
function watchRenderer(target: BrowserWindow, hash: string): void {
  const show = (title: string, detail: string): void => {
    console.error(`[renderer${hash ? ':' + hash : ''}] ${title}: ${detail}`)
    if (target.isDestroyed()) return
    const page =
      `<meta charset="utf-8"><body style="margin:0;padding:16px;background:#1b1f22;color:#e6eaed;font:13px/20px 'Malgun Gothic',sans-serif">` +
      `<div style="color:#f07a6e;font-size:16px;font-weight:600">${escapeHtml(title)}</div>` +
      `<pre style="white-space:pre-wrap;word-break:break-all;color:#9aa4ac">${escapeHtml(detail)}</pre>` +
      `<div>앱을 다시 시작하세요. 개발 실행 중이면 터미널 출력을 확인하세요.</div>`
    void target.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(page))
    if (!target.isVisible()) target.showInactive()
  }
  target.webContents.on('did-fail-load', (_e, code, description, url, isMainFrame) => {
    // -3(ERR_ABORTED)은 다시 불러오기로 이전 로드가 취소된 것이라 오류가 아니다.
    if (!isMainFrame || code === -3 || url.startsWith('data:')) return
    show('화면을 불러오지 못했습니다', `${description} (${code})\n${url}`)
  })
  target.webContents.on('render-process-gone', (_e, details) => {
    if (details.reason === 'clean-exit') return
    show('화면 프로세스가 종료되었습니다', `원인: ${details.reason} (종료 코드 ${details.exitCode})`)
  })
  target.webContents.on('preload-error', (_e, path, error) => {
    show('preload 스크립트 오류', `${path}\n${error.stack ?? error.message}`)
  })
}

function loadRenderer(target: BrowserWindow, hash = ''): void {
  watchRenderer(target, hash)
  if (process.env.ELECTRON_RENDERER_URL) {
    void target.loadURL(process.env.ELECTRON_RENDERER_URL + (hash ? '#' + hash : ''))
  } else void target.loadFile(join(__dirname, '../renderer/index.html'), hash ? { hash } : undefined)
}

function initialBounds(): WindowBounds {
  const saved = store.windowBounds()
  if (saved && onScreen(saved)) return saved
  const area = screen.getPrimaryDisplay().workArea
  const width = Math.min(760, area.width - 48)
  const height = Math.min(600, area.height - 48)
  return { x: area.x + area.width - width - 24, y: area.y + 24, width, height }
}

function createWindow(): void {
  win = new BrowserWindow({
    ...initialBounds(),
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    frame: false,
    transparent: true,
    resizable: false, // 투명 창은 OS 리사이즈가 불안정해서 렌더러의 리사이즈 핸들로 처리한다.
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true
    }
  })

  let saveTimer: NodeJS.Timeout | undefined
  const saveBounds = (): void => {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      if (win && !win.isDestroyed()) store.setWindowBounds(win.getBounds())
    }, 400)
  }
  win.on('moved', saveBounds)
  win.on('resized', saveBounds)

  win.once('ready-to-show', () => {
    if (!win) return
    win.showInactive()
    detachDesktopPin = attachDesktopPin(win)
  })
  win.on('closed', () => {
    detachDesktopPin?.()
    detachDesktopPin = undefined
    win = null
    // 위젯은 바탕화면 창의 소유 창이라, 탐색기(셸)가 다시 시작되면 창이 함께 닫힌다.
    // 사용자가 종료한 것이 아니면 셸이 돌아올 시간을 두고 창을 다시 만든다.
    if (quitting) return
    setTimeout(() => {
      if (!quitting && !win) createWindow()
    }, 2000)
  })

  loadRenderer(win)

  if (process.env.WINCAL_E2E && !app.isPackaged) {
    runE2E(
      win,
      process.env.WINCAL_E2E,
      (name) => (name === 'issues' ? issueWin : win),
      // 일감은 DB 에 있으므로, 시나리오가 저장 결과를 확인할 수 있게 DB 에서 다시 읽어 파일로 남긴다.
      async () => {
        const saved = await store.readSavedIssues()
        if (saved) writeFileSync(join(app.getPath('userData'), 'wincal-issues-saved.json'), JSON.stringify(saved), 'utf8')
      }
    )
  }
}

function issueWindowBackground(): string {
  const { theme } = store.settings()
  const light = theme === 'light' || (theme === 'system' && !nativeTheme.shouldUseDarkColors)
  return light ? '#ffffff' : '#1b1f22'
}

/** 일감 관리 창을 연다. 이미 있으면 앞으로 가져온다. */
function openIssueWindow(): void {
  if (issueWin) {
    if (issueWin.isMinimized()) issueWin.restore()
    issueWin.focus()
    return
  }
  const saved = store.issueWindowBounds()
  const created = new BrowserWindow({
    ...(saved && onScreen(saved) ? saved : { width: 1280, height: 800 }),
    minWidth: 860,
    minHeight: 520,
    title: 'WinCal 일감 관리',
    // 화면이 그려지기 전에 보이는 색. 테마의 surface-200 과 맞춘다.
    backgroundColor: issueWindowBackground(),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true
    }
  })
  issueWin = created
  created.removeMenu()

  let saveTimer: NodeJS.Timeout | undefined
  const saveBounds = (): void => {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      if (!created.isDestroyed() && !created.isMinimized() && !created.isMaximized()) {
        store.setIssueWindowBounds(created.getBounds())
      }
    }, 400)
  }
  created.on('moved', saveBounds)
  created.on('resized', saveBounds)
  // 화면 검증 중에는 사용자가 쓰던 창의 포커스를 뺏지 않는다.
  created.once('ready-to-show', () => (process.env.WINCAL_E2E ? created.showInactive() : created.show()))
  created.on('closed', () => {
    clearTimeout(saveTimer)
    issueWin = null
  })
  loadRenderer(created, 'issues')
}

/** 프로젝트·이슈가 바뀌면 열려 있는 모든 창에 알린다(위젯과 일감 관리 창이 서로 갱신된다). */
async function issuesChanged(saving: Promise<IssueData>): Promise<IssueData> {
  const data = await saving
  for (const target of [win, issueWin]) target?.webContents.send('issues:changed', data)
  return data
}

/** 32x32 달력 모양 트레이 아이콘을 코드로 그린다(BGRA). */
function trayIcon(): Electron.NativeImage {
  const size = 32
  const buf = Buffer.alloc(size * size * 4)
  const put = (x: number, y: number, r: number, g: number, b: number): void => {
    const i = (y * size + x) * 4
    buf[i] = b
    buf[i + 1] = g
    buf[i + 2] = r
    buf[i + 3] = 255
  }
  for (let y = 3; y < 29; y++) {
    for (let x = 3; x < 29; x++) {
      const corner = (x < 5 || x > 26) && (y < 5 || y > 26)
      if (corner) continue
      if (y < 11) put(x, y, 66, 133, 244)
      else put(x, y, 255, 255, 255)
    }
  }
  // 날짜 칸 점
  for (const cy of [15, 21]) {
    for (const cx of [8, 14, 20]) {
      for (let y = cy; y < cy + 3; y++) for (let x = cx; x < cx + 4; x++) put(x, y, 95, 99, 104)
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size, scaleFactor: 2 })
}

function applySettings(settings: Settings): void {
  if (app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: settings.launchAtLogin, name: LOGIN_ITEM_NAME })
  }
  buildTrayMenu()
}

function changeSettings(patch: Partial<Settings>): Settings {
  const settings = store.updateSettings(patch)
  applySettings(settings)
  if ('refreshMinutes' in patch) syncManager.schedule(settings.refreshMinutes)
  if ('autoUpdate' in patch) updater.setAutoUpdate(settings.autoUpdate)
  // 테마는 두 창 모두에 적용된다.
  for (const target of [win, issueWin]) target?.webContents.send('settings:changed', settings)
  if ('theme' in patch) issueWin?.setBackgroundColor(issueWindowBackground())
  return settings
}

/**
 * 트레이 메뉴 항목의 아이콘(apps/desktop/resources/menu, `npm run menu-icons` 로 생성).
 * 메뉴 배경은 Windows 테마를 따르므로 그에 맞는 색의 그림을 고른다. 파일이 없으면 아이콘 없이 표시한다.
 */
function menuIcon(name: string): Electron.NativeImage | undefined {
  const theme = nativeTheme.shouldUseDarkColors ? 'dark' : 'light'
  const image = nativeImage.createFromPath(join(app.getAppPath(), 'resources', 'menu', `${name}-${theme}.png`))
  return image.isEmpty() ? undefined : image
}

function buildTrayMenu(): void {
  if (!tray) return
  const s = store.settings()
  const update = updater.status()
  // 받아 둔 새 버전이 있으면 설치를, 아니면 확인을 보여 준다(설치본이 아니면 항목이 없다).
  const updateItems: Electron.MenuItemConstructorOptions[] =
    update.state === 'unsupported'
      ? []
      : update.state === 'ready'
        ? [{ label: `다시 시작해 업데이트 설치 (${update.version})`, icon: menuIcon('download'), click: () => updater.install() }]
        : [
            {
              label: update.state === 'downloading' ? `업데이트 받는 중… ${update.percent ?? 0}%` : update.state === 'checking' ? '업데이트 확인 중…' : '업데이트 확인',
              icon: menuIcon('download'),
              enabled: update.state !== 'downloading' && update.state !== 'checking',
              click: () => void checkUpdateFromTray()
            }
          ]
  tray.setContextMenu(
    Menu.buildFromTemplate([
      // 체크 표시 대신 지금 상태의 반대 동작을 아이콘과 함께 보여 준다(체크 항목에는 아이콘을 붙일 수 없다).
      {
        label: s.locked ? '위치/크기 잠금 해제' : '위치/크기 잠금',
        icon: menuIcon(s.locked ? 'lock-open' : 'lock'),
        click: () => changeSettings({ locked: !s.locked })
      },
      {
        label: '위젯 위치 초기화',
        icon: menuIcon('rotate-ccw'),
        click: () => {
          if (!win) return
          const area = screen.getPrimaryDisplay().workArea
          const { width, height } = win.getBounds()
          win.setBounds({ x: area.x + area.width - width - 24, y: area.y + 24, width, height })
          store.setWindowBounds(win.getBounds())
        }
      },
      { label: '일감 관리 열기', icon: menuIcon('kanban'), click: () => openIssueWindow() },
      ...updateItems,
      { type: 'separator' },
      { label: '종료', icon: menuIcon('power'), click: () => app.quit() }
    ])
  )
}

/**
 * 트레이에서 확인하면 결과를 볼 화면이 없으므로 풍선 알림으로 알려 준다.
 * 새 버전을 받는 경우는 받기가 끝났을 때 알린다(onUpdateChanged).
 */
async function checkUpdateFromTray(): Promise<void> {
  const result = await updater.check()
  if (result.state === 'latest') notifyUpdate(`최신 버전입니다 (${result.currentVersion}).`)
  else if (result.state === 'error') notifyUpdate(`업데이트를 확인하지 못했습니다: ${result.error ?? ''}`)
  else if (result.state === 'available') {
    // 자동 업데이트를 꺼 둔 경우: 직접 확인했으므로 이어서 받는다.
    updater.download()
  }
}

function notifyUpdate(content: string): void {
  tray?.displayBalloon({ title: 'WinCal 위젯 업데이트', content, iconType: 'info' })
}

let lastUpdateState = updater.status().state

function onUpdateChanged(status: ReturnType<typeof updater.status>): void {
  for (const target of [win, issueWin]) target?.webContents.send('update:changed', status)
  buildTrayMenu()
  // 받아 두면 한 번 알린다. 위젯은 계속 켜 두는 앱이라 알리지 않으면 설치될 기회가 없다.
  if (status.state === 'ready' && lastUpdateState !== 'ready') {
    notifyUpdate(`새 버전 ${status.version} 을(를) 받았습니다. 트레이 메뉴나 설정에서 다시 시작하면 설치됩니다.`)
  }
  lastUpdateState = status.state
}

function registerIpc(): void {
  ipcMain.handle('update:check', () => updater.check())
  ipcMain.on('update:download', () => updater.download())
  ipcMain.on('update:install', () => updater.install())
  ipcMain.handle('data:load', () => ({
    ...store.data(),
    update: updater.status(),
    external: syncManager.data(),
    google: googleAccount.status()
  }))
  ipcMain.handle('google:connect', () => syncManager.connectGoogle())
  ipcMain.on('google:cancelConnect', () => syncManager.cancelGoogleConnect())
  ipcMain.handle('google:disconnect', () => syncManager.disconnectGoogle())
  ipcMain.handle('google:saveEvent', (_e, draft: GoogleEventDraft) => syncManager.saveGoogleEvent(draft))
  ipcMain.handle('google:deleteEvent', (_e, target: GoogleEventDraft) => syncManager.deleteGoogleEvent(target))
  ipcMain.handle('calendar:addIcs', (_e, input: { source: string; name?: string; color: string }) =>
    syncManager.addIcs(input)
  )
  ipcMain.handle('calendar:update', (_e, patch: CalendarPatch) => store.updateCalendar(patch))
  ipcMain.handle('calendar:remove', (_e, id: string) => syncManager.remove(id))
  ipcMain.handle('calendar:refresh', () => syncManager.refresh())
  ipcMain.handle('calendar:pickFile', async () => {
    // 위젯은 다른 창 아래에 있으므로 선택 창을 위젯에 붙이지 않고 독립 창으로 띄운다.
    const result = await dialog.showOpenDialog({
      title: 'iCalendar 파일 선택',
      properties: ['openFile'],
      filters: [{ name: 'iCalendar', extensions: ['ics'] }]
    })
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
  ipcMain.handle('settings:update', async (_e, patch: Partial<Settings>) => {
    // 유형 구조는 일감 DB 에 저장한다. DB 에 쓰지 못하면 설정도 바꾸지 않는다.
    if (patch.issueHierarchy) await store.saveHierarchy(patch.issueHierarchy)
    return changeSettings(patch)
  })
  ipcMain.handle('event:save', (_e, event: CalendarEvent) => store.saveEvent(event))
  ipcMain.handle('event:delete', (_e, id: string) => store.deleteEvent(id))
  ipcMain.handle('project:save', (_e, project: Project) => issuesChanged(store.saveProject(project)))
  ipcMain.handle('project:delete', (_e, id: string) => issuesChanged(store.deleteProject(id)))
  ipcMain.handle('issue:save', (_e, issue: Issue) => issuesChanged(store.saveIssue(issue)))
  ipcMain.handle('issue:saveMany', (_e, issues: Issue[]) => issuesChanged(store.saveIssues(issues)))
  ipcMain.handle('issue:delete', (_e, id: string) => issuesChanged(store.deleteIssue(id)))
  ipcMain.handle('issueLink:save', (_e, link: Omit<IssueLink, 'id'>) => issuesChanged(store.saveIssueLink(link)))
  ipcMain.handle('issueLink:delete', (_e, id: string) => issuesChanged(store.deleteIssueLink(id)))
  ipcMain.on('issueWindow:open', () => openIssueWindow())
  ipcMain.on('window:resize', (_e, width: number, height: number) => {
    if (!win || store.settings().locked) return
    const { x, y } = win.getBounds()
    win.setBounds({
      x,
      y,
      width: Math.max(MIN_WIDTH, Math.round(width)),
      height: Math.max(MIN_HEIGHT, Math.round(height))
    })
    store.setWindowBounds(win.getBounds())
  })
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => win?.focus())
  app.on('before-quit', () => {
    quitting = true
    void store.close()
  })
  // 창이 모두 닫혀도 종료하지 않는다(트레이에서 종료). 위젯 창은 닫히면 스스로 다시 만들어진다.
  app.on('window-all-closed', () => {})

  void app.whenReady().then(async () => {
    // 창을 만들기 전에 일감 DB 를 열어 둔다(창이 뜨자마자 data:load 로 읽는다).
    await store.init()
    registerIpc()
    createWindow()
    syncManager.init((data) => win?.webContents.send('external:changed', data))
    tray = new Tray(trayIcon())
    tray.setToolTip('WinCal 위젯')
    // Windows 테마가 바뀌면 메뉴 아이콘 색을 다시 고른다.
    nativeTheme.on('updated', buildTrayMenu)
    applySettings(store.settings())
    void updater.init({
      autoUpdate: store.settings().autoUpdate,
      backend: process.env.WINCAL_E2E && !app.isPackaged ? fakeUpdater() : undefined,
      onChange: onUpdateChanged,
      onBeforeInstall: () => {
        quitting = true
      }
    })
  })
}
