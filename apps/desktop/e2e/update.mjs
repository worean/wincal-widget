// 자동 업데이트 화면 시나리오.  실행: npm run e2e -- update [결과 폴더]
// 실제 GitHub 릴리스 확인·설치는 설치본에서만 되므로, 화면 검증에서는 가짜 업데이트 엔진(apps/desktop/src/main/e2e.ts)이
// "새 버전 9.9.9 발견 → 받기 → 설치 준비" 흐름을 흉내 낸다. 실제 설치는 하지 않는다.
import { readFileSync } from 'node:fs'

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

export default function scenario() {
  const seed = {
    window: { x: 80, y: 40, width: 1040, height: 900 },
    // 자동 업데이트를 끈 상태에서 직접 확인 → 받기 단계를 따로 본다.
    settings: { showBriefing: false, autoUpdate: false }
  }

  const status = `t.text('.update-status')[0]`
  const buttons = `t.all('.settings [name^=update]').map((b) => [b.name, b.disabled])`
  const openSettings = { name: '(설정 열기)', js: `t.click('[aria-label=설정]')` }
  const closeSettings = { name: '(설정 닫기)', js: `t.click(t.byText('닫기'))` }

  const main = [
    openSettings,
    { name: '설정에 현재 버전과 업데이트 확인 버튼, 자동 업데이트 항목이 있다', js: `[t.text('.set-section .set-label'), ${buttons}, t.q('[name=autoUpdate]').checked]`, expect: [[`버전 ${version}`, '자동 업데이트'], [['updateCheck', false]], false], shot: '01-settings-update.png' },
    { name: '아직 확인 전이다', js: status, expect: '아직 확인하지 않았습니다.' },
    { name: '업데이트 확인을 누른다', js: `t.click('[name=updateCheck]')`, wait: 600 },
    { name: '새 버전이 있으면 알려 주고, 자동 업데이트가 꺼져 있으면 받기 버튼을 보여 준다', js: `[${status}, ${buttons}]`, expect: ['새 버전 9.9.9 이(가) 있습니다.', [['updateDownload', false]]], shot: '02-update-available.png' },
    { name: '받기 전에는 상단 바에 업데이트 버튼이 없다', js: `t.all('.update-ready').length`, expect: 0 },
    { name: '업데이트 받기를 누른다', js: `t.click('[name=updateDownload]')`, wait: 500 },
    { name: '받는 동안 진행률을 보여 주고 확인 버튼은 누를 수 없다', js: `[${status}, ${buttons}]`, expect: ['새 버전 9.9.9 받는 중… 50%', [['updateCheck', true]]], shot: '03-update-downloading.png', wait: 2200 },
    { name: '다 받으면 다시 시작해 설치 버튼이 나온다', js: `[${status}, ${buttons}]`, expect: ['새 버전 9.9.9 을(를) 받았습니다. 다시 시작하면 설치됩니다.', [['updateInstall', false]]], shot: '04-update-ready.png' },
    closeSettings,
    { name: '받아 두면 상단 바에 업데이트 버튼이 나타난다', js: `t.text('.update-ready')`, expect: ['업데이트'], shot: '05-toolbar-update.png' },
    { name: '상단 바의 업데이트 버튼을 누른다', js: `t.click('.update-ready')` },
    { name: '설정이 열리고 설치 버튼이 보인다', js: `t.all('.settings [name=updateInstall]').length`, expect: 1 },
    { name: '자동 업데이트를 켠다', js: `(t.click('[name=autoUpdate]'), t.q('[name=autoUpdate]').checked)`, expect: true },
    { name: '(라이트 테마로)', js: `t.click(t.byText('라이트'))` },
    { name: '라이트 테마에서도 업데이트 항목이 보인다', js: `t.all('.settings [name=updateInstall]').length`, expect: 1, shot: '06-update-light.png' },
    closeSettings
  ]

  const afterRestart = [
    openSettings,
    // 가짜 엔진은 실제로 설치하지 않으므로 다시 시작하면 확인 전 상태로 돌아온다.
    { name: '재시작 후에도 자동 업데이트 설정이 유지된다', js: `[t.q('[name=autoUpdate]').checked, ${status}]`, expect: [true, '아직 확인하지 않았습니다.'] },
    { name: '자동 업데이트가 켜져 있으면 확인만 눌러도 이어서 받는다', js: `t.click('[name=updateCheck]')`, wait: 3000 },
    { name: '(받기까지 끝난다)', js: `[${status}, ${buttons}]`, expect: ['새 버전 9.9.9 을(를) 받았습니다. 다시 시작하면 설치됩니다.', [['updateInstall', false]]] },
    closeSettings
  ]

  return {
    seed,
    runs: [
      { label: 'main', steps: main },
      { label: 'restart', steps: afterRestart }
    ],
    checkSaved: (saved) => ({
      name: '저장 파일: 자동 업데이트 설정이 저장된다',
      value: saved.settings.autoUpdate,
      expect: true
    })
  }
}
