import { app } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { UpdateStatus } from '@shared/types'
import { canCheckUpdate, reduceUpdate, type UpdateEvent } from '@shared/update'

/**
 * 자동 업데이트(docs/widget-window.md D-WIN-07). GitHub 릴리스에 올린 설치 파일을 electron-updater 로 받아 설치한다.
 * 릴리스 위치는 apps/desktop/electron-builder.yml 의 publish 가 설치본에 넣어 준다(resources/app-update.yml).
 * 업데이트가 실패해도 앱은 그대로 동작한다. 실패 사유는 상태로만 남긴다.
 */

/** electron-updater 의 autoUpdater 중 쓰는 부분. 화면 검증에서는 가짜로 바꿔 끼운다(e2e.ts). */
export interface UpdaterBackend {
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  on(event: 'checking-for-update' | 'update-not-available', listener: () => void): unknown
  on(event: 'update-available' | 'update-downloaded', listener: (info: { version: string }) => void): unknown
  on(event: 'download-progress', listener: (progress: { percent: number }) => void): unknown
  on(event: 'error', listener: (error: Error) => void): unknown
  checkForUpdates(): Promise<unknown>
  downloadUpdate(): Promise<unknown>
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void
}

interface InitOptions {
  autoUpdate: boolean
  /** 주면 electron-updater 대신 쓴다(화면 검증용). 이때는 자동 확인 일정을 잡지 않는다. */
  backend?: UpdaterBackend
  onChange(status: UpdateStatus): void
  /** 설치를 위해 앱을 끝내기 직전에 부른다(창이 닫혀도 다시 만들지 않게). */
  onBeforeInstall(): void
}

// 시작 직후는 화면을 띄우고 외부 캘린더를 받느라 바쁘므로 조금 뒤에 확인한다.
const FIRST_CHECK_MS = 20_000
// 위젯은 며칠씩 켜 두므로 실행 중에도 주기적으로 확인한다.
const CHECK_INTERVAL_MS = 6 * 3_600_000

let backend: UpdaterBackend | null = null
let status: UpdateStatus = { state: 'unsupported', currentVersion: app.getVersion() }
let options: InitOptions | null = null

function apply(event: UpdateEvent): void {
  const next = reduceUpdate(status, event, new Date().toISOString())
  if (next === status) return
  status = next
  // 설치본은 화면 없이 확인하는 일이 많으므로 진행 상황을 출력에도 남긴다(받는 중의 비율은 제외).
  if (event.type !== 'progress') console.log(`[updater] ${status.state}${status.version ? ' ' + status.version : ''}${status.error ? ': ' + status.error : ''}`)
  options?.onChange(status)
}

/** 엔진의 Promise 실패는 'error' 이벤트로도 오므로 여기서는 기록만 한다(처리되지 않은 거부 방지). */
const logFailure = (what: string) => (error: unknown): void => console.warn(`[updater] ${what} 실패:`, error instanceof Error ? error.message : error)

function download(): void {
  if (!backend || status.state !== 'available') return
  apply({ type: 'download-started' })
  backend.downloadUpdate().catch(logFailure('받기'))
}

function attach(target: UpdaterBackend): void {
  backend = target
  // 받을지는 설정(autoUpdate)에 따라 여기서 정한다. 받아 둔 버전은 앱을 끝낼 때 설치된다.
  target.autoDownload = false
  target.autoInstallOnAppQuit = true
  target.on('checking-for-update', () => apply({ type: 'checking' }))
  target.on('update-not-available', () => apply({ type: 'not-available' }))
  target.on('update-available', (info) => {
    apply({ type: 'available', version: info.version })
    if (options?.autoUpdate) download()
  })
  target.on('download-progress', (progress) => apply({ type: 'progress', percent: progress.percent }))
  target.on('update-downloaded', (info) => apply({ type: 'downloaded', version: info.version }))
  target.on('error', (error) => {
    const message = error?.message ?? String(error)
    // 릴리스를 한 번도 올리지 않은 저장소(또는 읽을 수 없는 비공개 저장소)
    apply({ type: 'error', message: /No published versions/i.test(message) ? 'GitHub 에 게시된 릴리스가 없습니다.' : message })
  })
  status = { ...status, state: 'idle' }
}

async function check(): Promise<UpdateStatus> {
  if (!backend || !canCheckUpdate(status)) return status
  await backend.checkForUpdates().catch(logFailure('확인'))
  return status
}

export const updater = {
  /** 설치본에서만 동작한다. 개발 실행에서는 상태가 unsupported 로 남는다. */
  async init(opts: InitOptions): Promise<void> {
    options = opts
    if (opts.backend) {
      attach(opts.backend)
    } else if (app.isPackaged && existsSync(join(process.resourcesPath, 'app-update.yml'))) {
      // 릴리스 위치(app-update.yml)는 설치 파일로 만든 설치본에만 들어 있다. win-unpacked 에는 없다.
      try {
        // CommonJS 모듈이라 동적 import 로는 autoUpdater(getter 로 내보냄)가 default 아래에만 잡힌다.
        const mod = (await import('electron-updater')) as typeof import('electron-updater') & { default?: typeof import('electron-updater') }
        const engine = mod.autoUpdater ?? mod.default?.autoUpdater
        if (!engine) throw new Error('electron-updater 에 autoUpdater 가 없습니다')
        attach(engine)
        const auto = (): void => {
          if (options?.autoUpdate) void check()
        }
        setTimeout(auto, FIRST_CHECK_MS)
        setInterval(auto, CHECK_INTERVAL_MS)
      } catch (error) {
        console.warn('[updater] 업데이트 모듈을 불러오지 못했습니다. 업데이트 없이 계속합니다:', error)
      }
    }
    opts.onChange(status)
  },

  status: (): UpdateStatus => status,
  check,
  download,

  /** 받아 둔 새 버전을 설치 창 없이 설치하고 앱을 다시 띄운다. */
  install(): void {
    if (!backend || status.state !== 'ready') return
    options?.onBeforeInstall()
    backend.quitAndInstall(true, true)
  },

  setAutoUpdate(value: boolean): void {
    if (!options) return
    options.autoUpdate = value
    // 켜면 바로 한 번 확인하고, 이미 찾아 둔 새 버전이 있으면 받는다.
    if (!value) return
    if (status.state === 'available') download()
    else void check()
  }
}
