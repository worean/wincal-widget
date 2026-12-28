import { app, BrowserWindow, ipcMain, Menu, nativeImage, screen, Tray } from 'electron'
import { join } from 'node:path'
import type { CalendarEvent, Issue, Project, Settings } from '../shared/types'
import { runE2E } from './e2e'
import { attachDesktopPin } from './desktopPin'
import { store, type WindowBounds } from './store'

const MIN_WIDTH = 420
const MIN_HEIGHT = 320
// 로그인 시 자동 시작의 레지스트리 값 이름. 제거 프로그램(build/installer.nsh)이 같은 이름을 지운다.
const LOGIN_ITEM_NAME = 'WinCalWidget'

// 개발/검증용: 데이터 폴더를 분리해서 실행할 수 있다.
if (process.env.WINCAL_USER_DATA) app.setPath('userData', process.env.WINCAL_USER_DATA)

let win: BrowserWindow | null = null
let tray: Tray | null = null
let detachDesktopPin: (() => void) | undefined
let quitting = false

function initialBounds(): WindowBounds {
  const saved = store.windowBounds()
  if (saved) {
    const area = screen.getDisplayMatching(saved).workArea
    const visible =
      saved.x < area.x + area.width - 40 &&
      saved.x + saved.width > area.x + 40 &&
      saved.y < area.y + area.height - 40 &&
      saved.y + saved.height > area.y
    if (visible) return saved
  }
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
  })

  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void win.loadFile(join(__dirname, '../renderer/index.html'))

  if (process.env.WINCAL_E2E && !app.isPackaged) runE2E(win, process.env.WINCAL_E2E)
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
  win?.webContents.send('settings:changed', settings)
  return settings
}

function buildTrayMenu(): void {
  if (!tray) return
  const s = store.settings()
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: '위치/크기 잠금',
        type: 'checkbox',
        checked: s.locked,
        click: (item) => changeSettings({ locked: item.checked })
      },
      {
        label: '위젯 위치 초기화',
        click: () => {
          if (!win) return
          const area = screen.getPrimaryDisplay().workArea
          const { width, height } = win.getBounds()
          win.setBounds({ x: area.x + area.width - width - 24, y: area.y + 24, width, height })
          store.setWindowBounds(win.getBounds())
        }
      },
      { type: 'separator' },
      { label: '종료', click: () => app.quit() }
    ])
  )
}

function registerIpc(): void {
  ipcMain.handle('data:load', () => store.data())
  ipcMain.handle('settings:update', (_e, patch: Partial<Settings>) => changeSettings(patch))
  ipcMain.handle('event:save', (_e, event: CalendarEvent) => store.saveEvent(event))
  ipcMain.handle('event:delete', (_e, id: string) => store.deleteEvent(id))
  ipcMain.handle('project:save', (_e, project: Project) => store.saveProject(project))
  ipcMain.handle('issue:save', (_e, issue: Issue) => store.saveIssue(issue))
  ipcMain.handle('issue:delete', (_e, id: string) => store.deleteIssue(id))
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
  })
  // 위젯은 바탕화면 창의 소유 창이라, 탐색기(셸)가 다시 시작되면 창이 함께 닫힌다.
  // 사용자가 종료한 것이 아니면 셸이 돌아올 시간을 두고 창을 다시 만든다.
  app.on('window-all-closed', () => {
    if (quitting) return
    setTimeout(() => {
      if (!quitting && !win) createWindow()
    }, 2000)
  })

  void app.whenReady().then(() => {
    registerIpc()
    createWindow()
    tray = new Tray(trayIcon())
    tray.setToolTip('WinCal 위젯')
    applySettings(store.settings())
  })
}
