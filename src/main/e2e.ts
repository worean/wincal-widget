import { app, type BrowserWindow } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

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

export function runE2E(win: BrowserWindow, scenarioPath: string): void {
  win.webContents.once('did-finish-load', async () => {
    const scenario = JSON.parse(readFileSync(scenarioPath, 'utf8')) as E2EScenario
    const results: { name: string; pass: boolean; value?: unknown; error?: string; shot?: string }[] = []
    mkdirSync(scenario.outDir, { recursive: true })
    try {
      await sleep(800)
      await win.webContents.executeJavaScript(`${HELPERS}; true`)
      for (const step of scenario.steps) {
        const result: (typeof results)[number] = { name: step.name, pass: true, shot: step.shot }
        try {
          if (step.js) {
            const json = await win.webContents.executeJavaScript(
              `Promise.resolve((() => (${step.js}))()).then((v) => JSON.stringify(v === undefined ? null : v))`
            )
            result.value = JSON.parse(json)
            if ('expect' in step) result.pass = JSON.stringify(result.value) === JSON.stringify(step.expect)
          }
        } catch (err) {
          result.pass = false
          result.error = String(err)
        }
        await sleep(350)
        if (step.shot) {
          const file = join(scenario.outDir, step.shot)
          mkdirSync(dirname(file), { recursive: true })
          writeFileSync(file, (await win.webContents.capturePage()).toPNG())
        }
        results.push(result)
      }
    } finally {
      writeFileSync(join(scenario.outDir, 'results.json'), JSON.stringify(results, null, 2), 'utf8')
      app.quit()
    }
  })
}
