import type { BrowserWindow } from 'electron'

/**
 * 창을 "배경화면 위젯"처럼 동작시킨다.
 *
 * 위젯을 바탕화면 창(바탕화면 아이콘을 가진 셸 창)의 "소유 창(owned window)"으로 만든다.
 * Windows 는 소유 창을 항상 소유자 바로 위에 유지하므로,
 *  - 바탕화면 보기(Win+D)로 바탕화면이 앞으로 나오면 위젯도 함께 나오고,
 *  - 바탕화면 보기 중에는 위젯을 건드리지 않으므로 깜박임이 없다.
 * 다만 원래 창들이 돌아올 때 Windows 는 소유 창을 다시 내려 주지 않는다. 그래서 위젯이
 * "바탕화면 바로 위"에 있지 않을 때만 맨 아래로 내려 준다(바탕화면 보기 중에는 항상 바로 위이므로 동작하지 않는다).
 *
 * Win32 호출에 실패하면(지원하지 않는 환경 등) 일반 창으로 남는다.
 */

const HWND_BOTTOM = 1
const SWP_NOSIZE = 0x0001
const SWP_NOMOVE = 0x0002
const SWP_NOACTIVATE = 0x0010
const SWP_FLAGS = SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE
const GWLP_HWNDPARENT = -8
const GW_HWNDNEXT = 2
/** 위젯이 바탕화면 바로 위에 있는지 확인하는 주기 */
const SETTLE_MS = 250
/** 셸이 다시 시작되거나 바탕화면 창이 바뀌었는지는 이 횟수마다 한 번 확인한다(약 3초) */
const OWNER_CHECK_EVERY = 12

interface User32 {
  SetWindowPos(hwnd: number, after: number, x: number, y: number, cx: number, cy: number, flags: number): boolean
  FindWindowW(cls: string | null, title: string | null): number
  FindWindowExW(parent: number, after: number, cls: string | null, title: string | null): number
  GetWindowLongPtrW(hwnd: number, index: number): number
  SetWindowLongPtrW(hwnd: number, index: number, value: number): number
  GetWindow(hwnd: number, cmd: number): number
  IsWindowVisible(hwnd: number): boolean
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
      FindWindowW: num(lib.func('__stdcall', 'FindWindowW', 'intptr_t', ['str16', 'str16'])),
      FindWindowExW: num(
        lib.func('__stdcall', 'FindWindowExW', 'intptr_t', ['intptr_t', 'intptr_t', 'str16', 'str16'])
      ),
      GetWindowLongPtrW: num(lib.func('__stdcall', 'GetWindowLongPtrW', 'intptr_t', ['intptr_t', 'int'])),
      SetWindowLongPtrW: num(
        lib.func('__stdcall', 'SetWindowLongPtrW', 'intptr_t', ['intptr_t', 'int', 'intptr_t'])
      ),
      GetWindow: num(lib.func('__stdcall', 'GetWindow', 'intptr_t', ['intptr_t', 'uint'])),
      IsWindowVisible: lib.func('__stdcall', 'IsWindowVisible', 'bool', ['intptr_t']) as never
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

  /** 바탕화면 아이콘(SHELLDLL_DefView)을 가진 최상위 창. 바탕화면 보기 때 앞으로 나오는 창이다. */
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

  let desktop = 0

  /** 소유자를 현재 바탕화면 창으로 맞춘다. 이미 맞으면 아무것도 하지 않는다. */
  const ensureOwner = (): void => {
    if (win.isDestroyed()) return
    try {
      desktop = findDesktopWindow()
      if (!desktop || u.GetWindowLongPtrW(hwnd, GWLP_HWNDPARENT) === desktop) return
      u.SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, desktop)
      // 다른 창들 아래(바탕화면 바로 위)로 보낸다.
      u.SetWindowPos(hwnd, HWND_BOTTOM, 0, 0, 0, 0, SWP_FLAGS)
    } catch (err) {
      console.warn('[desktopPin]', err)
    }
  }

  // 위젯을 클릭해 포커스를 받아도 다른 창 위로 올라오지 않게 한다. 포커스(입력)는 그대로 유지된다.
  const keepBottom = (): void => {
    if (win.isDestroyed()) return
    try {
      u.SetWindowPos(hwnd, HWND_BOTTOM, 0, 0, 0, 0, SWP_FLAGS)
    } catch (err) {
      console.warn('[desktopPin]', err)
    }
  }

  /** 위젯 아래에서 처음 만나는 보이는 창이 바탕화면이면 제자리에 있는 것이다. */
  const isJustAboveDesktop = (): boolean => {
    let h = hwnd
    for (let i = 0; i < 500; i++) {
      h = u.GetWindow(h, GW_HWNDNEXT)
      if (!h) return false
      if (h === desktop) return true
      if (u.IsWindowVisible(h)) return false
    }
    return false
  }

  let ticks = 0
  const tick = (): void => {
    if (win.isDestroyed()) return
    if (ticks++ % OWNER_CHECK_EVERY === 0) ensureOwner()
    try {
      // 바탕화면 보기가 끝나 다른 창들 사이에 남았을 때만 내린다.
      if (desktop && !isJustAboveDesktop()) keepBottom()
    } catch (err) {
      console.warn('[desktopPin]', err)
    }
  }

  ensureOwner()
  keepBottom()
  win.on('focus', keepBottom)
  win.on('show', keepBottom)
  const timer = setInterval(tick, SETTLE_MS)

  return () => {
    clearInterval(timer)
    if (win.isDestroyed()) return
    win.off('focus', keepBottom)
    win.off('show', keepBottom)
  }
}
