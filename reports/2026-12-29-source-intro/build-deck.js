// WinCal 위젯 소스 안내 덱 생성. 사용: node build.js <출력.pptx> <apply_theme.js 경로>
const pptxgen = require('pptxgenjs')
const out = process.argv[2]
const { applyTheme } = require(process.argv[3])

const THEME = {
  name: 'WinCal',
  headFontFace: '맑은 고딕',
  bodyFontFace: '맑은 고딕',
  colors: {
    dk1: '1A1F1C', lt1: 'FFFFFF', dk2: '15181A', lt2: 'F3F4F2',
    accent1: '0E6B5C', accent2: '3FBFA6', accent3: 'D8EEE8', accent4: '586159',
    accent5: 'B4761F', accent6: 'E8EAE7', hlink: '0E6B5C', folHlink: '586159'
  }
}

const pres = new pptxgen()
pres.layout = 'LAYOUT_WIDE' // 13.33 x 7.5
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace }
pres.title = 'WinCal 위젯 소스 안내'
const C = pres.SchemeColor
const MONO = 'Consolas'
const W = 13.333

pres.defineSlideMaster({
  title: 'DARK',
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: 0.8, y: 2.3, w: 7.4, h: 1.5, fontSize: 44, bold: true, color: C.background1, align: 'left', valign: 'top', margin: 0 }, text: '' } }
  ]
})
pres.defineSlideMaster({
  title: 'CONTENT',
  background: { color: C.background1 },
  objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 0.45, w: 12.1, h: 0.9, fontSize: 30, bold: true, color: C.text1, align: 'left', valign: 'middle', margin: 0 }, text: '' } },
    { text: { text: 'WinCal 위젯 소스 안내', options: { x: 0.6, y: 7.0, w: 5, h: 0.3, fontSize: 10, color: C.accent4, margin: 0 } } }
  ],
  slideNumber: { x: 12.2, y: 7.0, w: 0.55, h: 0.3, fontSize: 10, color: C.accent4, align: 'right' }
})

let section = ''
const sec = (title) => { section = title; pres.addSection({ title }) }
const slide = (title, master = 'CONTENT') => {
  const s = pres.addSlide({ masterName: master, sectionTitle: section })
  s.addText(title, { placeholder: 'title' })
  return s
}
let n = 0
const name = (p) => `${p}-${++n}`
const T = (s, text, o) => s.addText(text, { isTextBox: true, margin: 0, valign: 'top', color: C.text1, fontSize: 14, objectName: name('text'), ...o })
const card = (s, x, y, w, h, color = C.background2) =>
  s.addShape(pres.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.08, fill: { color }, line: { color, width: 0 }, objectName: name('card') })
const chip = (s, text, x, y, w, o = {}) =>
  s.addText(text, { shape: pres.ShapeType.roundRect, isTextBox: true, x, y, w, h: 0.36, rectRadius: 0.06, fill: { color: C.accent3 }, line: { color: C.accent3, width: 0 }, fontFace: MONO, fontSize: 12, color: C.text1, valign: 'middle', margin: 6, objectName: name('chip'), ...o })
const num = (s, v, x, y, d = 0.44) =>
  s.addText(String(v), { shape: pres.ShapeType.ellipse, isTextBox: true, x, y, w: d, h: d, fill: { color: C.accent1 }, line: { color: C.accent1, width: 0 }, fontSize: 14, bold: true, color: C.background1, align: 'center', valign: 'middle', margin: 0, objectName: name('num') })
const arrow = (s, x, y, w, o = {}) =>
  s.addShape(pres.ShapeType.line, { x, y, w, h: 0, line: { color: C.accent1, width: 1.75, endArrowType: 'triangle', ...o }, objectName: name('arrow') })
const bullets = (items) => items.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < items.length - 1 } }))

// ---------- 1. 표지 ----------
sec('소개')
{
  const s = slide('WinCal 위젯\n소스 안내', 'DARK')
  T(s, '어느 파일에서 무엇이, 어떻게 동작하는가', { x: 0.8, y: 4.1, w: 7.4, h: 0.5, fontSize: 20, color: C.accent2 })
  T(s, 'Electron · React · TypeScript   |   2026-12-29 기준, 커밋 7f03f91', { x: 0.8, y: 6.5, w: 7.4, h: 0.3, fontSize: 12, color: C.accent6 })
  // 달력 격자 모양
  const x0 = 8.9, y0 = 1.7, cell = 0.5, gap = 0.1
  const on = new Set(['1-2', '1-3', '1-4', '3-0', '3-1', '4-5'])
  for (let r = 0; r < 6; r++)
    for (let c = 0; c < 6; c++) {
      const key = `${r}-${c}`
      const color = on.has(key) ? C.accent2 : key === '2-4' ? C.accent1 : '252A2E'
      s.addShape(pres.ShapeType.roundRect, { x: x0 + c * (cell + gap), y: y0 + r * (cell + gap), w: cell, h: cell, rectRadius: 0.06, fill: { color }, line: { color, width: 0 }, objectName: name('cell') })
    }
}

// ---------- 2. 무엇을 하는 앱인가 ----------
{
  const s = slide('배경화면에 붙는 달력과 일감 관리, 창은 둘이다')
  const items = [
    ['달력 위젯', '월간·주간 달력을 바탕화면 바로 위에 띄운다. 일정을 끌어서 만들고 옮긴다.'],
    ['외부 캘린더', 'Google 캘린더와 iCal 을 가져와 한 달력에 섞는다. 기본 5분마다 새로고침한다.'],
    ['일감 관리', 'JIRA 처럼 프로젝트·이슈를 관리한다. 이슈는 달력과 오늘 할 일 브리핑에 나온다.']
  ]
  items.forEach(([h, d], i) => {
    const x = 0.6 + i * 4.12
    card(s, x, 1.7, 3.9, 2.2)
    num(s, i + 1, x + 0.3, 1.95)
    T(s, h, { x: x + 0.9, y: 1.97, w: 2.8, h: 0.4, fontSize: 20, bold: true })
    T(s, d, { x: x + 0.3, y: 2.65, w: 3.3, h: 1.4 })
  })
  T(s, '같은 화면 묶음을 두 창이 쓴다', { x: 0.6, y: 4.45, w: 6, h: 0.4, fontSize: 18, bold: true })
  card(s, 0.6, 5.15, 5.6, 1.5, C.accent3)
  T(s, '위젯 창', { x: 0.9, y: 5.3, w: 3, h: 0.35, fontSize: 16, bold: true })
  T(s, '투명·테두리 없음, 바탕화면에 고정', { x: 0.9, y: 5.7, w: 5, h: 0.3 })
  chip(s, 'renderer/src/App.tsx', 0.9, 6.12, 2.6, { fill: { color: C.background1 }, line: { color: C.background1, width: 0 } })
  card(s, 7.1, 5.15, 5.6, 1.5, C.accent3)
  T(s, '일감 관리 창', { x: 7.4, y: 5.3, w: 3, h: 0.35, fontSize: 16, bold: true })
  T(s, '일반 창, 주소 끝이 #issues', { x: 7.4, y: 5.7, w: 5, h: 0.3 })
  chip(s, 'renderer/src/issues/IssueApp.tsx', 7.4, 6.12, 3.7, { fill: { color: C.background1 }, line: { color: C.background1, width: 0 } })
  arrow(s, 6.3, 5.9, 0.7, { beginArrowType: 'triangle' })
}

// ---------- 3. 네 계층 ----------
sec('구조')
{
  const s = slide('네 계층: 원본은 main 이 갖고, 화면은 window.api 만 쓴다')
  const y = 1.7, h = 2.6
  const cols = [
    { x: 0.6, w: 3.7, head: 'renderer', path: 'src/renderer/', lines: ['React 화면', 'sandbox: Node 를 쓸 수 없다', '상태는 받은 데이터의 사본'] },
    { x: 4.95, w: 3.0, head: 'preload', path: 'src/preload/index.ts', lines: ['window.api 를 만든다', '함수 하나가 채널 하나'] },
    { x: 8.6, w: 4.13, head: 'main', path: 'src/main/', lines: ['창·트레이·바탕화면 고정', '데이터 저장 (store.ts)', '외부 캘린더 동기화 (sync/)'] }
  ]
  cols.forEach((c) => {
    card(s, c.x, y, c.w, h)
    T(s, c.head, { x: c.x + 0.3, y: y + 0.2, w: c.w - 0.6, h: 0.4, fontSize: 20, bold: true })
    T(s, c.path, { x: c.x + 0.3, y: y + 0.68, w: c.w - 0.6, h: 0.3, fontFace: MONO, fontSize: 12, color: C.accent1 })
    T(s, bullets(c.lines), { x: c.x + 0.3, y: y + 1.15, w: c.w - 0.5, h: 1.4, paraSpaceAfter: 4 })
  })
  arrow(s, 4.35, y + 1.0, 0.55); arrow(s, 8.0, y + 1.0, 0.55)
  arrow(s, 4.35, y + 1.9, 0.55, { endArrowType: 'none', beginArrowType: 'triangle', color: C.accent5 })
  arrow(s, 8.0, y + 1.9, 0.55, { endArrowType: 'none', beginArrowType: 'triangle', color: C.accent5 })
  arrow(s, 0.6, 4.95, 0.5)
  T(s, [{ text: '요청  ', options: { bold: true } }, { text: "invoke('영역:동작')", options: { fontFace: MONO, fontSize: 13 } }, { text: '  main 이 저장하고 최신 데이터를 돌려준다' }], { x: 1.25, y: 4.8, w: 11.4, h: 0.3 })
  arrow(s, 0.6, 5.4, 0.5, { endArrowType: 'none', beginArrowType: 'triangle', color: C.accent5 })
  T(s, [{ text: '알림  ', options: { bold: true } }, { text: 'settings:changed · issues:changed · external:changed', options: { fontFace: MONO, fontSize: 13 } }], { x: 1.25, y: 5.25, w: 11.4, h: 0.3 })
  card(s, 0.6, 5.85, 12.13, 0.9, C.accent3)
  T(s, 'shared', { x: 0.9, y: 6.1, w: 1.2, h: 0.4, fontSize: 20, bold: true })
  T(s, 'src/shared/', { x: 2.1, y: 6.17, w: 1.4, h: 0.3, fontFace: MONO, fontSize: 12, color: C.accent1 })
  T(s, '데이터 모델·Api·기본값(types.ts)과 이슈 규칙. main 과 renderer 가 같은 코드를 쓴다', { x: 3.6, y: 6.13, w: 9.0, h: 0.35 })
}

// ---------- 4. 폴더 지도 ----------
{
  const s = slide('폴더 지도: src/ 아래 어디에 무엇이 있나')
  const rows = [
    ['main/index.ts', '창·트레이를 만들고\nIPC 를 등록한다'],
    ['main/store.ts', '데이터 원본.\n파일로 읽고 쓴다'],
    ['main/desktopPin.ts', '창을 바탕화면에\n고정한다 (Win32)'],
    ['main/sync/', '외부 캘린더를 가져온다\n(iCal, Google)'],
    ['preload/index.ts', '화면이 쓰는\nwindow.api 정의'],
    ['shared/', '타입과 이슈 규칙.\n양쪽이 함께 쓴다'],
    ['renderer/src/App.tsx', '위젯 화면의 상태와\n저장 호출'],
    ['renderer/src/components/', '달력, 대화상자, 패널'],
    ['renderer/src/lib/', '날짜·배치·끌기 계산\n(순수 함수, 테스트 있음)'],
    ['renderer/src/issues/', '일감 관리 창\n(목록·보드·WBS)'],
    ['renderer/src/tokens.css', '색·간격 토큰\n(다크·라이트)'],
    ['../docs/  ../e2e/', '설계 사양 문서,\n화면 검증 시나리오']
  ]
  rows.forEach(([p, d], i) => {
    const col = Math.floor(i / 6), r = i % 6
    const x = 0.6 + col * 6.2, y = 1.65 + r * 0.87
    chip(s, p, x, y + 0.1, 2.95)
    T(s, d, { x: x + 3.15, y: y, w: 2.8, h: 0.6, valign: 'middle' })
  })
}

// ---------- 5. 앱이 뜰 때 ----------
sec('동작 흐름')
{
  const s = slide('앱이 뜰 때: main 이 준비하고, 화면이 데이터를 받아 간다')
  const lane = (label, path, y, steps) => {
    T(s, label, { x: 0.6, y, w: 2.0, h: 0.4, fontSize: 20, bold: true })
    T(s, path, { x: 2.2, y: y + 0.08, w: 6, h: 0.3, fontFace: MONO, fontSize: 12, color: C.accent1 })
    const w = 2.25, gap = 0.22
    steps.forEach(([h, d], i) => {
      const x = 0.6 + i * (w + gap)
      card(s, x, y + 0.55, w, 1.55)
      num(s, i + 1, x + 0.18, y + 0.7, 0.38)
      T(s, h, { x: x + 0.66, y: y + 0.73, w: w - 0.75, h: 0.35, fontFace: MONO, fontSize: 12, bold: true, valign: 'middle' })
      T(s, d, { x: x + 0.18, y: y + 1.22, w: w - 0.3, h: 1.0 })
    })
  }
  lane('main', 'src/main/index.ts', 1.65, [
    ['단일 실행', '두 번째 실행은\n바로 끝낸다'],
    ['registerIpc()', '채널 처리기를\n모두 등록'],
    ['createWindow()', '위젯 창을 만들고\n바탕화면에 고정'],
    ['syncManager', '외부 캘린더를 받고\n주기를 건다'],
    ['Tray', '트레이 아이콘과\n메뉴']
  ])
  lane('renderer', 'src/renderer/src/main.tsx', 4.2, [
    ['테마 적용', '저장해 둔 테마를\n먼저 입힌다'],
    ['#issues ?', '주소 끝으로\n어느 창인지 판단'],
    ['화면 선택', 'App 또는\nIssueApp 을 불러옴'],
    ['api.load()', '전체 데이터를\n한 번 받는다'],
    ['구독', '변경 알림 3종을\n듣기 시작']
  ])
}

// ---------- 6. 저장 왕복 ----------
{
  const s = slide('저장 한 번의 왕복: 이슈 상태를 바꾸면 일어나는 일')
  const steps = [
    ['화면', 'IssueDialog.tsx', '저장을 누르면\napi.saveIssue(issue)'],
    ['preload', 'preload/index.ts', "invoke('issue:save')\n로 넘긴다"],
    ['main', 'main/index.ts', 'registerIpc 의\n처리기가 받는다'],
    ['저장', 'main/store.ts', '규칙을 확인하고\n파일에 쓴다'],
    ['알림', 'issuesChanged()', "모든 창에\n'issues:changed'"]
  ]
  const w = 2.25, gap = 0.22
  steps.forEach(([h, p, d], i) => {
    const x = 0.6 + i * (w + gap)
    card(s, x, 1.75, w, 2.15)
    num(s, i + 1, x + 0.18, 1.93, 0.38)
    T(s, h, { x: x + 0.68, y: 1.93, w: w - 0.8, h: 0.38, fontSize: 18, bold: true, valign: 'middle' })
    T(s, p, { x: x + 0.18, y: 2.5, w: w - 0.3, h: 0.3, fontFace: MONO, fontSize: 12, color: C.accent1 })
    T(s, d, { x: x + 0.18, y: 2.95, w: w - 0.3, h: 1.0 })
  })
  card(s, 0.6, 4.35, 5.95, 2.05, C.accent3)
  T(s, '저장 단계에서 확인하는 규칙', { x: 0.9, y: 4.55, w: 5.4, h: 0.4, fontSize: 16, bold: true })
  T(s, bullets(['차단된 이슈는 진행 중·완료로 바꾸지 않는다', '상위 이슈가 유형 구조에 맞는지 본다', '원본이 완료되면 중복 이슈도 완료한다']), { x: 0.9, y: 5.07, w: 5.5, h: 1.2, paraSpaceAfter: 4 })
  card(s, 6.78, 4.35, 5.95, 2.05, C.accent3)
  T(s, '화면이 지키는 원칙', { x: 7.08, y: 4.55, w: 5.4, h: 0.4, fontSize: 16, bold: true })
  T(s, bullets(['원본을 직접 고치지 않는다', '반환값과 알림으로 받은 데이터로 상태를 바꾼다', '실패는 삼키지 않고 창 아래 알림으로 보여 준다']), { x: 7.08, y: 5.07, w: 5.5, h: 1.2, paraSpaceAfter: 4 })
}

// ---------- 7. 데이터 모델 ----------
sec('데이터')
{
  const s = slide('데이터 모델은 shared/types.ts 한 곳에만 정의한다')
  const types = [
    ['Settings', '보기·시간 표시·테마·필터·유형 구조'],
    ['CalendarSource', '캘린더 하나 (로컬·iCal·Google)'],
    ['CalendarEvent', '달력에 그리는 일정 하나'],
    ['Project', '프로젝트: 키, 기간, 색, 달력 표시'],
    ['Issue', '이슈: 유형, 상태, 상위, 시작일·기한'],
    ['IssueLink', '이슈 연결: 차단·중복·관련']
  ]
  types.forEach(([t, d], i) => {
    const y = 1.7 + i * 0.82
    chip(s, t, 0.6, y, 2.1)
    T(s, d, { x: 2.9, y, w: 4.0, h: 0.36, valign: 'middle' })
  })
  card(s, 7.3, 1.7, 5.43, 4.95)
  T(s, '디스크에는 파일 셋', { x: 7.6, y: 1.9, w: 4.8, h: 0.4, fontSize: 18, bold: true })
  T(s, '%APPDATA%\\wincal-widget\\', { x: 7.6, y: 2.38, w: 4.8, h: 0.3, fontFace: MONO, fontSize: 12, color: C.accent1 })
  const files = [
    ['wincal-data.json', '설정, 캘린더, 일정, 프로젝트,\n이슈, 연결, 창 위치'],
    ['wincal-external-cache.json', '마지막으로 받은 외부 일정'],
    ['wincal-google.json', '암호화한 Google 로그인 토큰']
  ]
  files.forEach(([f, d], i) => {
    const y = 2.95 + i * 1.22
    chip(s, f, 7.6, y, 3.4, { fill: { color: C.accent3 } })
    T(s, d, { x: 7.6, y: y + 0.45, w: 4.9, h: 0.6 })
  })
}

// ---------- 8. 날짜 규약 ----------
{
  const s = slide('날짜 규약: 종료 날짜는 일정에 포함하지 않는다')
  T(s, '종일 일정', { x: 0.6, y: 1.7, w: 3, h: 0.4, fontSize: 18, bold: true })
  T(s, 'start "2026-12-29"   end "2026-12-31"', { x: 0.6, y: 2.2, w: 6.4, h: 0.35, fontFace: MONO, fontSize: 14 })
  const days = ['28', '29', '30', '31', '1']
  days.forEach((d, i) => {
    const fill = i === 1 || i === 2 ? C.accent1 : C.background2
    s.addText(d, { shape: pres.ShapeType.roundRect, isTextBox: true, x: 0.6 + i * 1.2, y: 2.85, w: 1.08, h: 1.08, rectRadius: 0.08, fill: { color: fill }, line: { color: fill, width: 0 }, fontSize: 24, bold: true, color: i === 1 || i === 2 ? C.background1 : C.accent4, align: 'center', valign: 'middle', margin: 0, objectName: name('day') })
  })
  T(s, '29일과 30일, 이틀짜리 일정이다', { x: 0.6, y: 4.15, w: 6.2, h: 0.35 })
  T(s, '시간 일정', { x: 0.6, y: 4.95, w: 3, h: 0.4, fontSize: 18, bold: true })
  T(s, 'start "2026-12-29T10:00"\nend   "2026-12-29T11:30"', { x: 0.6, y: 5.45, w: 6.4, h: 0.7, fontFace: MONO, fontSize: 14 })
  T(s, '시간대 표기 없이 이 PC 의 시간으로 적는다', { x: 0.6, y: 6.3, w: 6.2, h: 0.35 })
  card(s, 7.3, 1.7, 5.43, 4.95)
  T(s, '날짜를 다루는 곳은 정해져 있다', { x: 7.6, y: 1.9, w: 4.9, h: 0.4, fontSize: 18, bold: true })
  const rules = [
    ['renderer/src/lib/date.ts', '화면의 모든 날짜 계산'],
    ['main/sync/timezone.ts', '외부 캘린더의 시간대 변환'],
    ['components/EventDialog.tsx', '입력 칸에서만 "마지막 날"로\n바꿔 보여 준다']
  ]
  rules.forEach(([p, d], i) => {
    const y = 2.6 + i * 1.3
    chip(s, p, 7.6, y, 3.5, { fill: { color: C.accent3 } })
    T(s, d, { x: 7.6, y: y + 0.45, w: 4.9, h: 0.6 })
  })
}

// ---------- 9. 달력 그리기 ----------
sec('기능별 안내')
{
  const s = slide('달력이 그려지기까지: 모으고, 거르고, 배치한다')
  const steps = [
    ['모으기', 'App.tsx', '로컬 일정 + 외부 일정\n+ 이슈를 일정으로 변환'],
    ['거르기', 'App.tsx', '표시할 캘린더, 프로젝트,\n이슈 유형만 남긴다'],
    ['배치', 'lib/layout.ts', '몇째 줄, 몇째 열에\n놓을지 계산한다'],
    ['그리기', 'MonthView · WeekView', '칸을 만들고 EventBar 로\n일정 카드를 놓는다']
  ]
  const w = 2.85, gap = 0.24
  steps.forEach(([h, p, d], i) => {
    const x = 0.6 + i * (w + gap)
    card(s, x, 1.7, w, 2.15)
    num(s, i + 1, x + 0.2, 1.9, 0.4)
    T(s, h, { x: x + 0.75, y: 1.9, w: w - 0.9, h: 0.4, fontSize: 18, bold: true, valign: 'middle' })
    T(s, p, { x: x + 0.2, y: 2.5, w: w - 0.3, h: 0.3, fontFace: MONO, fontSize: 12, color: C.accent1 })
    T(s, d, { x: x + 0.2, y: 2.95, w: w - 0.3, h: 0.9 })
  })
  T(s, '끌기도 계산과 화면을 나눠 두었다', { x: 0.6, y: 4.45, w: 8, h: 0.4, fontSize: 18, bold: true })
  const drags = [
    ['lib/dragSelect.ts', '빈 칸을 끌면 구간을 계산해 새 일정 대화상자를 연다 (30분 단위)'],
    ['lib/eventDrag.ts', '일정을 끌면 옮긴 뒤의 시작·종료를 계산한다 (15분 단위)'],
    ['lib/useEventDrag.ts', '끄는 동안 화면에만 반영하고, 놓으면 저장을 부른다']
  ]
  drags.forEach(([p, d], i) => {
    const y = 5.05 + i * 0.56
    chip(s, p, 0.6, y, 2.7)
    T(s, d, { x: 3.5, y, w: 9.2, h: 0.36, valign: 'middle' })
  })
}

// ---------- 10. 외부 캘린더 ----------
{
  const s = slide('외부 캘린더: 형식이 달라도 CalendarEvent 로 맞춘다')
  card(s, 0.6, 1.7, 3.6, 4.95)
  T(s, '동기화 관리자', { x: 0.85, y: 1.9, w: 3.1, h: 0.4, fontSize: 18, bold: true })
  T(s, 'main/sync/manager.ts', { x: 0.85, y: 2.38, w: 3.1, h: 0.3, fontFace: MONO, fontSize: 12, color: C.accent1 })
  T(s, bullets(['처음 한 번, 그 뒤 5분마다', '겹친 새로고침은 진행 중인 것을 기다린다', '실패하면 마지막 일정을 남기고 오류를 표시', '결과를 캐시 파일에 둔다']), { x: 0.85, y: 2.9, w: 3.2, h: 3.5, paraSpaceAfter: 6 })
  arrow(s, 4.3, 2.75, 0.6); arrow(s, 4.3, 5.1, 0.6)
  card(s, 5.0, 1.7, 5.0, 2.1)
  T(s, 'iCal', { x: 5.25, y: 1.88, w: 2, h: 0.4, fontSize: 18, bold: true })
  T(s, 'IcsProvider', { x: 7.6, y: 1.95, w: 2.2, h: 0.3, fontFace: MONO, fontSize: 12, color: C.accent1, align: 'right' })
  T(s, '주소나 파일을 읽어 풀어낸다', { x: 5.25, y: 2.4, w: 4.5, h: 0.3 })
  chip(s, 'ics.ts', 5.25, 2.85, 0.9); chip(s, 'icsParser.ts', 6.25, 2.85, 1.55); chip(s, 'icsEvents.ts', 7.9, 2.85, 1.55)
  T(s, '+ recurrence.ts(반복), timezone.ts(시간대)', { x: 5.25, y: 3.33, w: 4.6, h: 0.3, fontSize: 12, color: C.accent4 })
  card(s, 5.0, 4.05, 5.0, 2.6)
  T(s, 'Google', { x: 5.25, y: 4.23, w: 2, h: 0.4, fontSize: 18, bold: true })
  T(s, 'GoogleProvider', { x: 7.6, y: 4.3, w: 2.2, h: 0.3, fontFace: MONO, fontSize: 12, color: C.accent1, align: 'right' })
  T(s, '계정의 캘린더를 읽고, 일정을\n만들고 고치고 지운다', { x: 5.25, y: 4.75, w: 4.5, h: 0.6 })
  chip(s, 'google.ts', 5.25, 5.55, 1.25); chip(s, 'googleAccount.ts', 6.6, 5.55, 2.05)
  T(s, '둘 다 provider.ts 의 CalendarProvider 를 따른다', { x: 5.25, y: 6.1, w: 4.6, h: 0.3, fontSize: 12, color: C.accent4 })
  arrow(s, 10.1, 4.15, 0.6)
  card(s, 10.8, 3.0, 1.93, 2.3, C.accent3)
  T(s, '화면으로', { x: 10.95, y: 3.2, w: 1.65, h: 0.4, fontSize: 16, bold: true })
  T(s, "'external:\nchanged'", { x: 10.95, y: 3.7, w: 1.65, h: 0.55, fontFace: MONO, fontSize: 12, color: C.accent1 })
  T(s, '화면은 출처를 가리지 않고 그린다', { x: 10.95, y: 4.35, w: 1.65, h: 0.85, fontSize: 12 })
}

// ---------- 11. Google 연결 ----------
{
  const s = slide('Google 연결: 브라우저로 로그인하고 토큰은 암호화해 둔다')
  const steps = [
    ['연결 버튼', 'CalendarPanel.tsx 에서 api.connectGoogle() 을 부른다'],
    ['브라우저 로그인', '기본 브라우저에 Google 로그인 화면을 연다'],
    ['코드 받기', '로그인하는 동안만 localhost:4000 에서 응답을 기다린다'],
    ['토큰 저장', '코드를 토큰으로 바꾸고 Windows 계정으로 암호화해 저장한다'],
    ['캘린더 등록', '계정의 캘린더 목록을 받아 등록하고 일정을 가져온다']
  ]
  steps.forEach(([h, d], i) => {
    const y = 1.7 + i * 0.98
    num(s, i + 1, 0.6, y + 0.05)
    T(s, h, { x: 1.25, y, w: 6.2, h: 0.35, fontSize: 16, bold: true })
    T(s, d, { x: 1.25, y: y + 0.4, w: 6.3, h: 0.35 })
  })
  card(s, 8.0, 1.7, 4.73, 4.95)
  T(s, '알아 둘 것', { x: 8.3, y: 1.9, w: 4.2, h: 0.4, fontSize: 18, bold: true })
  chip(s, 'main/sync/google.ts', 8.3, 2.45, 2.6, { fill: { color: C.accent3 } })
  chip(s, 'main/sync/googleAccount.ts', 8.3, 2.9, 3.4, { fill: { color: C.accent3 } })
  T(s, bullets(['클라이언트 값은 .env 에만 둔다. 빌드할 때 main 에 들어간다', 'Google 로 보내는 것은 달력에서 만든 일정뿐이다. 이슈는 내보내지 않는다', '읽기 전용 캘린더의 일정은 읽기 전용으로 열린다']), { x: 8.3, y: 3.5, w: 4.2, h: 3.0, paraSpaceAfter: 8 })
}

// ---------- 12. 일감 관리 ----------
{
  const s = slide('일감 관리: 규칙은 shared 에, 화면은 issues 에 있다')
  T(s, '규칙', { x: 0.6, y: 1.65, w: 1.0, h: 0.4, fontSize: 20, bold: true })
  T(s, 'src/shared/', { x: 1.45, y: 1.73, w: 3, h: 0.3, fontFace: MONO, fontSize: 12, color: C.accent1 })
  const rules = [
    ['wbs.ts', '유형 구조, 트리, 진척도 합산, 순서 이동'],
    ['links.ts', '차단·중복·관련 연결의 판정'],
    ['briefing.ts', '오늘 할 일과 프로젝트 요약'],
    ['issues.ts', '이슈를 달력 일정으로 변환']
  ]
  rules.forEach(([p, d], i) => {
    const y = 2.25 + i * 0.95
    chip(s, p, 0.6, y, 1.5)
    T(s, d, { x: 2.3, y: y - 0.12, w: 3.9, h: 0.6, valign: 'middle' })
  })
  T(s, '화면', { x: 6.9, y: 1.65, w: 1.0, h: 0.4, fontSize: 20, bold: true })
  T(s, 'src/renderer/src/issues/', { x: 7.75, y: 1.73, w: 4, h: 0.3, fontFace: MONO, fontSize: 12, color: C.accent1 })
  const views = [
    ['IssueApp.tsx', '창 전체: 프로젝트 선택, 보기 전환'],
    ['IssueList.tsx', '목록 보기와 필터'],
    ['Board.tsx', '보드 보기: 상태별 열, 카드 끌기'],
    ['WbsTable.tsx', 'WBS 보기: 트리와 진척도']
  ]
  views.forEach(([p, d], i) => {
    const y = 2.25 + i * 0.95
    chip(s, p, 6.9, y, 1.8)
    T(s, d, { x: 8.9, y: y - 0.12, w: 3.8, h: 0.6, valign: 'middle' })
  })
  card(s, 0.6, 6.0, 12.13, 0.75, C.accent3)
  T(s, '저장하는 main(store.ts)과 그리는 화면이 같은 함수를 불러, 두 곳의 판정이 어긋나지 않는다', { x: 0.9, y: 6.2, w: 11.6, h: 0.35 })
}

// ---------- 13. 배경화면 고정 ----------
{
  const s = slide('배경화면 고정: 바탕화면 창의 소유 창으로 붙인다')
  const layers = [
    ['일반 창들 (브라우저, 편집기 …)', C.background2, C.text1],
    ['위젯 창', C.accent1, C.background1],
    ['바탕화면 (아이콘이 있는 셸 창)', C.accent6, C.text1]
  ]
  layers.forEach(([t, fill, color], i) => {
    s.addText(t, { shape: pres.ShapeType.roundRect, isTextBox: true, x: 0.6 + i * 0.35, y: 1.9 + i * 1.35, w: 4.9, h: 1.1, rectRadius: 0.08, fill: { color: fill }, line: { color: C.background1, width: 2 }, fontSize: 14, bold: i === 1, color, align: 'center', valign: 'middle', margin: 4, objectName: name('layer') })
  })
  T(s, '위젯은 늘 바탕화면 바로 위, 다른 창 아래에 있다', { x: 0.6, y: 6.15, w: 6.0, h: 0.35, color: C.accent4 })
  chip(s, 'main/desktopPin.ts', 7.1, 1.75, 2.5)
  const pts = [
    ['소유 창', 'Windows 는 소유 창을 소유자 바로 위에 둔다. 바탕화면 보기(Win+D)에서 함께 나온다'],
    ['내려 주기', '0.25초마다 위치를 보고, 바탕화면 바로 위가 아닐 때만 맨 아래로 내린다'],
    ['koffi', '컴파일 없이 user32.dll 을 부른다. 실패하면 일반 창으로 계속 동작한다']
  ]
  pts.forEach(([h, d], i) => {
    const y = 2.45 + i * 1.4
    num(s, i + 1, 7.1, y + 0.03)
    T(s, h, { x: 7.75, y, w: 4.9, h: 0.35, fontSize: 16, bold: true })
    T(s, d, { x: 7.75, y: y + 0.42, w: 4.95, h: 0.7 })
  })
}

// ---------- 14. 기능 추가 순서 ----------
sec('시작하기')
{
  const s = slide('기능을 추가할 때: 문서, 타입, IPC, 화면, 검증 순서')
  const steps = [
    ['문서', 'docs/ 기능 문서의 추적표에 요구사항(R)과\n설계(D)를 먼저 적는다'],
    ['타입', 'shared/types.ts 의 모델과 Api 를 고친다.\n새 설정에는 기본값을 둔다'],
    ['IPC', 'preload/index.ts, main/index.ts 의 registerIpc.\n이슈를 바꾸면 issuesChanged() 로 감싼다'],
    ['화면', '계산은 lib/ 나 shared/ 의 순수 함수로 두고\n테스트를 붙인다'],
    ['검증', '오른쪽 명령을 통과시키고 추적표의\n상태·코드·테스트를 갱신한다']
  ]
  steps.forEach(([h, d], i) => {
    const y = 1.65 + i * 0.98
    num(s, i + 1, 0.6, y + 0.05)
    T(s, h, { x: 1.25, y: y - 0.1, w: 0.9, h: 0.75, fontSize: 16, bold: true, valign: 'middle' })
    T(s, d, { x: 2.15, y: y - 0.1, w: 5.8, h: 0.75, valign: 'middle' })
  })
  card(s, 8.2, 1.65, 4.53, 4.95, C.text2)
  T(s, '명령', { x: 8.5, y: 1.85, w: 3.9, h: 0.4, fontSize: 18, bold: true, color: C.background1 })
  const cmds = [
    ['npm run dev', '개발 실행'],
    ['npm run typecheck', '타입 검사'],
    ['npm test', '단위 테스트 (261건)'],
    ['npm run e2e -- drag', '실제 창으로 화면 검증'],
    ['npm run dist', '설치 파일 만들기']
  ]
  cmds.forEach(([c, d], i) => {
    const y = 2.45 + i * 0.8
    T(s, c, { x: 8.5, y, w: 3.9, h: 0.3, fontFace: MONO, fontSize: 14, color: C.accent2 })
    T(s, d, { x: 8.5, y: y + 0.32, w: 3.9, h: 0.3, fontSize: 12, color: C.accent6 })
  })
}

// ---------- 15. 읽는 순서 ----------
{
  const s = slide('처음 읽는 순서', 'DARK')
  const order = [
    ['README.md, docs/architecture.md', '전체 그림'],
    ['src/shared/types.ts', '데이터 모델과 Api'],
    ['src/preload/index.ts', '화면이 부를 수 있는 것의 목록'],
    ['src/main/index.ts → store.ts', '요청이 처리되고 저장되는 곳'],
    ['src/renderer/src/App.tsx', '위젯 화면의 상태와 흐름'],
    ['docs/<기능>.md 의 추적표', '기능별 코드와 테스트 위치']
  ]
  order.forEach(([p, d], i) => {
    const y = 1.25 + i * 0.9
    s.addText(String(i + 1), { shape: pres.ShapeType.ellipse, isTextBox: true, x: 6.3, y, w: 0.44, h: 0.44, fill: { color: C.accent2 }, line: { color: C.accent2, width: 0 }, fontSize: 14, bold: true, color: C.text2, align: 'center', valign: 'middle', margin: 0, objectName: name('num') })
    T(s, p, { x: 6.95, y: y - 0.05, w: 5.8, h: 0.3, fontFace: MONO, fontSize: 14, color: C.background1 })
    T(s, d, { x: 6.95, y: y + 0.28, w: 5.8, h: 0.3, fontSize: 12, color: C.accent6 })
  })
  T(s, '위에서 아래로 한 번 따라가면 저장 한 번의 왕복이 눈에 들어온다', { x: 0.8, y: 3.4, w: 4.9, h: 0.9, fontSize: 16, color: C.accent2 })
}

;(async () => {
  await pres.writeFile({ fileName: out })
  await applyTheme(out, THEME)
  console.log('written', out)
})()
