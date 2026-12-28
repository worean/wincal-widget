import type { BrowserWindow } from 'electron'

/**
 * 창을 "배경화면 위젯"처럼 동작시킨다.
 *  - 평소에는 Z 순서 맨 아래에 두어 다른 창을 가리지 않는다.
 *  - 바탕화면 보기(Win+D)로 바탕화면이 위젯 위로 올라오면 위젯을 다시 위로 올린다.
 *
 * Win32 호출에 실패하면(지원하지 않는 환경 등) 일반 창으로 남는다.
 */

const HWND_BOTTOM = 1
const HWND_TOPMOST = -1
const HWND_NOTOPMOST = -2
const SWP_NOSIZE = 0x0001
const SWP_NOMOVE = 0x0002
const SWP_NOACTIVATE = 0x0010
const SWP_FLAGS = SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE
const GW_HWNDPREV = 3
const DESKTOP_CLASSES = new Set(['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd'])

interface User32 {
  SetWindowPos(hwnd: number, after: number, x: number, y: number, cx: number, cy: number, flags: number): boolean
  GetForegroundWindow(): number
  GetClassNameW(hwnd: number, buf: Buffer, max: number): number
  FindWindowW(cls: string | null, title: string | null): number
  FindWindowExW(parent: number, after: number, cls: string | null, title: string | null): number
  GetWindow(hwnd: number, cmd: number): number
}

function loadUser32(): User32 | null {
  if (process.platform !== 'win32') return null
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const koffi = require('koffi') as typeof import('koffi')
    const lib = koffi.load('user32.dll')
    // 패키징된 앱에서 네이티브 모듈이 실제로 로드됐는지 실행 출력으로 확인할 수 있게 남긴다.
    console.info(`[desktopPin] user32 로드 완료 (koffi ${koffi.version})`)
    const num = (fn: (...a: never[]) => unknown) =>
      ((...a: never[]) => Number(fn(...a))) as never
    return {
      SetWindowPos: lib.func('__stdcall', 'SetWindowPos', 'bool', [
        'intptr_t', 'intptr_t', 'int', 'int', 'int', 'int', 'uint'
      ]) as never,
      GetForegroundWindow: num(lib.func('__stdcall', 'GetForegroundWindow', 'intptr_t', [])),
      GetClassNameW: lib.func('__stdcall', 'GetClassNameW', 'int', ['intptr_t', 'void *', 'int']) as never,
      FindWindowW: num(lib.func('__stdcall', 'FindWindowW', 'intptr_t', ['str16', 'str16'])),
      FindWindowExW: num(
        lib.func('__stdcall', 'FindWindowExW', 'intptr_t', ['intptr_t', 'intptr_t', 'str16', 'str16'])
      ),
      GetWindow: num(lib.func('__stdcall', 'GetWindow', 'intptr_t', ['intptr_t', 'uint']))
    }
  } catch (err) {
    console.warn('[desktopPin] user32 로드 실패, 일반 창으로 동작합니다:', err)
    return null
  }
}

export function attachDesktopPin(win: BrowserWindow): () => void {
  const u = loadUser32()
  if (!u) return () => {}

  const hwnd = Number(win.getNativeWindowHandle().readBigInt64LE(0))
  let raised = false

  const className = (h: number): string => {
    if (!h) return ''
    const buf = Buffer.alloc(512)
    const len = u.GetClassNameW(h, buf, 256)
    return buf.toString('utf16le', 0, len * 2)
  }

  /** 바탕화면 아이콘(SHELLDLL_DefView)을 가진 최상위 창 */
  const findDesktopWindow = (): number => {
    const progman = u.FindWindowW('Progman', null)
    if (progman && u.FindWindowExW(progman, 0, 'SHELLDLL_DefView', null)) return progman
    let worker = 0
    for (let i = 0; i < 64; i++) {
      worker = u.FindWindowExW(0, worker, 'WorkerW', null)
      if (!worker) break
      if (u.FindWindowExW(worker, 0, 'SHELLDLL_DefView', null)) return worker
    }
    return progman
  }

  /** 바탕화면 창이 위젯보다 위에 있으면 "바탕화면 보기" 상태다. */
  const desktopIsAbove = (): boolean => {
    const desktop = findDesktopWindow()
    if (!desktop) return false
    let h = hwnd
    for (let i = 0; i < 2000; i++) {
      h = u.GetWindow(h, GW_HWNDPREV)
      if (!h) return false
      if (h === desktop) return true
    }
    return false
  }

  const toBottom = (): void => {
    u.SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_FLAGS)
    u.SetWindowPos(hwnd, HWND_BOTTOM, 0, 0, 0, 0, SWP_FLAGS)
  }

  const tick = (): void => {
    if (win.isDestroyed()) return
    try {
      if (!raised) {
        if (desktopIsAbove()) {
          u.SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_FLAGS)
          raised = true
        }
        return
      }
      // 다른 앱이 활성화되면 바탕화면 보기가 끝난 것이므로 다시 맨 아래로 내린다.
      const fg = u.GetForegroundWindow()
      if (fg && fg !== hwnd && !DESKTOP_CLASSES.has(className(fg))) {
        raised = false
        toBottom()
      }
    } catch (err) {
      console.warn('[desktopPin]', err)
    }
  }

  const keepBottom = (): void => {
    if (!raised && !win.isDestroyed()) toBottom()
  }

  toBottom()
  win.on('focus', keepBottom)
  win.on('show', keepBottom)
  const timer = setInterval(tick, 500)

  return () => {
    clearInterval(timer)
    win.off('focus', keepBottom)
    win.off('show', keepBottom)
  }
}
