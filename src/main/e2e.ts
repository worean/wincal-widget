import { app, type BrowserWindow } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { UpdaterBackend } from './updater'

/**
 * 개발/검증용 E2E 실행기. 실제 창에서 시나리오를 순서대로 실행하고
 * 단계별 결과(JSON)와 화면 캡처(PNG)를 남긴 뒤 종료한다.
 * `WINCAL_E2E=<시나리오 json>` 으로 켠다(패키징된 앱에서는 동작하지 않음).
 */
export interface E2EScenario {
  /** 결과와 캡처를 저장할 폴더 */
  outDir: string
  steps: E2EStep[]
}

export interface E2EStep {
  name: string
  /** 렌더러에서 실행할 식. `t` 도우미를 쓸 수 있고 결과는 JSON 으로 직렬화된다. */
  js?: string
  /** js 결과가 이 값과 같아야 통과 */
  expect?: unknown
  /** 캡처 파일 이름 */
  shot?: string
  /** 단계 실행 전에 파일을 쓴다(외부 캘린더 파일이 바뀐 상황을 만들 때) */
  writeFile?: { path: string; content: string }
  /** 조작·캡처할 창. 생략하면 위젯, 'issues' 는 일감 관리 창(열릴 때까지 기다린다) */
  window?: 'issues'
  /** 단계 실행 후 추가로 기다릴 시간(ms). 비동기 처리 결과를 다음 단계에서 확인할 때 쓴다. */
  wait?: number
}

/**
 * 화면 검증용 가짜 업데이트 엔진. 네트워크와 설치 없이 "새 버전 9.9.9 발견 → 받기 → 설치 준비" 흐름만 흉내 낸다.
 * 설치 요청은 실제로 설치하지 않고 표준 출력에만 남긴다.
 */
export function fakeUpdater(): UpdaterBackend {
  const version = '9.9.9'
  const listeners = new Map<string, ((arg?: unknown) => void)[]>()
  const emit = (event: string, arg?: unknown): void => listeners.get(event)?.forEach((l) => l(arg))
  const later = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
  return {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    on(event: string, listener: (arg: never) => void) {
      listeners.set(event, [...(listeners.get(event) ?? []), listener as (arg?: unknown) => void])
      return this
    },
    async checkForUpdates() {
      emit('checking-for-update')
      await later(150)
      emit('update-available', { version })
    },
    async downloadUpdate() {
      await later(150)
      emit('download-progress', { percent: 50 })
      // 받는 중 화면을 확인할 수 있을 만큼 머문다.
      await later(2000)
      emit('update-downloaded', { version })
    },
    quitAndInstall: () => console.log('[updater] (화면 검증) 설치 요청')
  }
}

/** 렌더러에 주입하는 조작 도우미 */
const HELPERS = `
window.t = {
  q: (sel) => document.querySelector(sel),
  all: (sel) => [...document.querySelectorAll(sel)],
  text: (sel) => [...document.querySelectorAll(sel)].map((e) => e.textContent.trim()),
  byText: (text, sel = 'button') =>
    [...document.querySelectorAll(sel)].find((e) => e.textContent.trim() === text),
  click: (target) => {
    const el = typeof target === 'string' ? document.querySelector(target) : target
    if (!el) throw new Error('클릭 대상을 찾지 못했습니다: ' + target)
    el.click()
    return true
  },
  // 포인터 이벤트를 요소 안의 비율 위치(fx, fy)에 보낸다. 끌기: down → move… → up
  pointer: (type, target, fx = 0.5, fy = 0.5) => {
    const el = typeof target === 'string' ? document.querySelector(target) : target
    if (!el) throw new Error('포인터 대상을 찾지 못했습니다: ' + target)
    const r = el.getBoundingClientRect()
    const init = { bubbles: true, button: 0, pointerId: 1, clientX: r.left + r.width * fx, clientY: r.top + r.height * fy }
    ;(type === 'pointerdown' ? el : window).dispatchEvent(new PointerEvent(type, init))
    return true
  },
  set: (sel, value) => {
    const el = typeof sel === 'string' ? document.querySelector(sel) : sel
    if (!el) throw new Error('입력 대상을 찾지 못했습니다: ' + sel)
    const proto = { TEXTAREA: HTMLTextAreaElement, SELECT: HTMLSelectElement }[el.tagName] || HTMLInputElement
    Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, value)
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
    return true
  }
}
`

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** 단계가 가리키는 창을 찾아 화면이 그려지고 도우미가 주입될 때까지 기다린다. */
async function prepare(target: () => BrowserWindow | null): Promise<BrowserWindow> {
  for (let i = 0; i < 40; i++) {
    const w = target()
    if (w && !w.isDestroyed() && !w.webContents.isLoading()) {
      const ready = await w.webContents
        .executeJavaScript(`Boolean(document.querySelector('#root > *'))`)
        .catch(() => false)
      if (ready) {
        await w.webContents.executeJavaScript(`if (!window.t) { ${HELPERS} }; true`)
        return w
      }
    }
    await sleep(150)
  }
  throw new Error('창이 열리지 않았습니다')
}

export function runE2E(
  win: BrowserWindow,
  scenarioPath: string,
  windowByName: (name: E2EStep['window']) => BrowserWindow | null,
  /** 끝내기 직전에 부른다(DB 에 저장된 내용을 파일로 남길 때 쓴다). */
  beforeQuit?: () => Promise<void>
): void {
  win.webContents.once('did-finish-load', async () => {
    const scenario = JSON.parse(readFileSync(scenarioPath, 'utf8')) as E2EScenario
    const results: { name: string; pass: boolean; value?: unknown; error?: string; shot?: string }[] = []
    mkdirSync(scenario.outDir, { recursive: true })
    try {
      await sleep(800)
      for (const step of scenario.steps) {
        const result: (typeof results)[number] = { name: step.name, pass: true, shot: step.shot }
        try {
          if (step.writeFile) writeFileSync(step.writeFile.path, step.writeFile.content, 'utf8')
          const target = await prepare(() => windowByName(step.window))
          if (step.js) {
            const json = await target.webContents.executeJavaScript(
              `Promise.resolve((() => (${step.js}))()).then((v) => JSON.stringify(v === undefined ? null : v))`
            )
            result.value = JSON.parse(json)
            if ('expect' in step) result.pass = JSON.stringify(result.value) === JSON.stringify(step.expect)
          }
        } catch (err) {
          result.pass = false
          result.error = String(err)
        }
        await sleep(350 + (step.wait ?? 0))
        if (step.shot) {
          const file = join(scenario.outDir, step.shot)
          mkdirSync(dirname(file), { recursive: true })
          const target = windowByName(step.window)
          if (target) writeFileSync(file, (await target.webContents.capturePage()).toPNG())
        }
        results.push(result)
      }
    } finally {
      writeFileSync(join(scenario.outDir, 'results.json'), JSON.stringify(results, null, 2), 'utf8')
      await beforeQuit?.().catch((err) => console.error('[e2e] 마무리 실패:', err))
      app.quit()
    }
  })
}
