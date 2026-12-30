// 설정 시나리오: 불투명도 수치 툴팁, 새 일정 기본 캘린더, 일정 편집의 시간 표기(오전/오후·24시간).
// 실행: npm run e2e -- settings [결과 폴더]
export default function scenario({ day }) {
  const ME = 'google/me@example.com'
  const WORK = 'google/work@group.calendar.google.com'
  const HOLIDAY = 'google/ko.south_korea#holiday@group.v.calendar.google.com'
  const status = (calendarId) => ({ calendarId, lastSuccess: new Date().toISOString(), warnings: [], eventCount: 0 })

  const seed = {
    window: { x: 80, y: 40, width: 1040, height: 900 },
    settings: { showBriefing: false },
    calendars: [
      { id: 'local', name: '내 캘린더', color: '#4285f4', kind: 'local', visible: true },
      { id: ME, name: 'me@example.com', color: '#039be5', kind: 'google', visible: true, source: 'me@example.com', primary: true },
      { id: WORK, name: '업무', color: '#8e24aa', kind: 'google', visible: true, source: 'work@group.calendar.google.com' },
      { id: HOLIDAY, name: '대한민국의 휴일', color: '#0b8043', kind: 'google', visible: true, source: 'ko.south_korea#holiday@group.v.calendar.google.com', readOnly: true }
    ],
    events: [{ id: 'e1', calendarId: 'local', title: '치과', allDay: false, start: `${day(0)}T14:00`, end: `${day(0)}T15:00` }]
  }
  const seedCache = Object.fromEntries([ME, WORK, HOLIDAY].map((id) => [id, { status: status(id), events: [] }]))

  const openSettings = { name: '(설정 열기)', js: `t.click('[aria-label=설정]')` }
  const closeSettings = { name: '(설정 닫기)', js: `t.click(t.byText('닫기'))` }
  const cancel = { name: '(일정 편집 닫기)', js: `t.click(t.byText('취소'))` }
  const newEvent = { name: '(오늘 칸을 눌러 새 일정 열기)', js: `t.click('.day-cell.today')` }
  const openDentist = { name: '(치과 일정 열기)', js: `t.click(t.all('.ev').find((e) => e.textContent.includes('치과')))` }
  const calendarId = `t.q('.event-dialog [name=calendarId]').value`
  // 시작 시각 칸: [칸 종류…], [선택된 글자…], 폼 값
  const startField = `(() => { const f = t.q('.time-field'); const sel = [...f.querySelectorAll('select')]; return [sel.map((s) => s.dataset.part), sel.map((s) => s.selectedOptions[0].textContent), f.querySelector('[name=startTime]').value] })()`
  const setDefault = (id) => ({ name: `(기본 캘린더를 ${id} 로)`, js: `t.set('[name=defaultCalendarId]', '${id}')` })

  const main = [
    openSettings,
    { name: '불투명도 수치가 % 로 표시된다(기본 72%)', js: `t.text('.range-tip-bubble')`, expect: ['72%'] },
    { name: '툴팁은 평소에는 숨겨져 있다', js: `getComputedStyle(t.q('.range-tip-bubble')).opacity`, expect: '0' },
    { name: '불투명도를 50% 로 바꾼다', js: `(t.set('[name=opacity]', '0.5'), t.q('[name=opacity]').focus(), true)` },
    { name: '조절하는 동안 툴팁이 보이고 수치가 따라 바뀐다', js: `[t.text('.range-tip-bubble'), getComputedStyle(t.q('.range-tip-bubble')).opacity, t.q('.widget').style.getPropertyValue('--alpha')]`, expect: [['50%'], '1', '0.5'], shot: '01-opacity-tooltip.png' },
    { name: '기본 캘린더로 고를 수 있는 것은 자동과, 일정을 만들 수 있는 캘린더다', js: `t.text('[name=defaultCalendarId] option')`, expect: ['자동 (Google 기본 캘린더 우선)', '내 캘린더 (이 PC)', 'me@example.com', '업무'] },
    { name: '처음에는 자동이다', js: `t.q('[name=defaultCalendarId]').value`, expect: '' },
    closeSettings,

    newEvent,
    { name: '자동이면 새 일정은 Google 기본 캘린더에 만든다', js: calendarId, expect: ME },
    cancel,
    openSettings,
    setDefault('local'),
    { name: '(기본 캘린더 선택 화면)', js: `t.q('[name=defaultCalendarId]').value`, expect: 'local', shot: '02-default-calendar.png' },
    closeSettings,
    newEvent,
    { name: '기본 캘린더를 이 PC 로 정하면 새 일정이 로컬 캘린더로 열린다', js: `[${calendarId}, t.all('.event-dialog [name=repeat]').length]`, expect: ['local', 0], shot: '03-new-event-local.png' },
    { name: '기본 캘린더가 있어도 일정마다 다른 캘린더를 고를 수 있다', js: `(t.set('.event-dialog [name=calendarId]', '${ME}'), ${calendarId})`, expect: ME },
    cancel,
    openSettings,
    setDefault(WORK),
    closeSettings,
    newEvent,
    { name: '기본 캘린더를 업무(Google)로 정하면 새 일정이 그 캘린더로 열린다', js: calendarId, expect: WORK },
    cancel,

    openDentist,
    { name: '오전/오후 표기: 시각 입력이 오전/오후·시·분 칸이다', js: startField, expect: [['period', 'hour', 'minute'], ['오후', '2', '00'], '14:00'], shot: '04-time-12h.png' },
    { name: '브라우저 시간 입력(Windows 표기를 따름)은 쓰지 않는다', js: `t.all('.event-dialog input[type=time]').length`, expect: 0 },
    { name: '오전으로 바꾸면 2시(02:00)가 된다', js: `(t.set('.time-field [data-part=period]', 'am'), t.q('[name=startTime]').value)`, expect: '02:00' },
    cancel,

    openSettings,
    { name: '시간 표기를 24시간으로 바꾼다', js: `t.click(t.byText('24시간'))` },
    closeSettings,
    openDentist,
    { name: '24시간 표기: 오전/오후 칸이 없고 시가 00~23 이다', js: `[${startField}, t.all('.time-field [data-part=hour]')[0].options.length, t.all('.time-field [data-part=hour]')[0].options[0].textContent]`, expect: [[['hour', 'minute'], ['14', '00'], '14:00'], 24, '00'], shot: '05-time-24h.png' },
    { name: '시작을 16:30, 종료를 17:00 으로 바꾼다', js: `(t.set(t.all('.time-field [data-part=hour]')[0], '16'), t.set(t.all('.time-field [data-part=minute]')[0], '30'), t.set(t.all('.time-field [data-part=hour]')[1], '17'), [t.q('[name=startTime]').value, t.q('[name=endTime]').value])`, expect: ['16:30', '17:00'] },
    { name: '(저장)', js: `t.click(t.byText('저장'))` },
    { name: '달력의 일정 시각도 24시간으로 표시된다', js: `t.all('.ev').find((e) => e.textContent.includes('치과')).textContent.includes('16:30')`, expect: true, shot: '06-saved-24h.png' }
  ]

  const afterRestart = [
    openSettings,
    { name: '재시작 후에도 설정이 유지된다(불투명도·기본 캘린더)', js: `[t.text('.range-tip-bubble'), t.q('[name=defaultCalendarId]').value]`, expect: [['50%'], WORK] },
    closeSettings,
    newEvent,
    { name: '재시작 후에도 새 일정이 기본 캘린더로 열린다', js: calendarId, expect: WORK },
    cancel,
    openDentist,
    { name: '재시작 후에도 24시간 칸으로 열리고 바꾼 시각이 들어 있다', js: startField, expect: [['hour', 'minute'], ['16', '30'], '16:30'] },
    cancel
  ]

  return {
    seed,
    seedCache,
    runs: [
      { label: 'main', steps: main },
      { label: 'restart', steps: afterRestart }
    ],
    checkSaved: (saved) => ({
      name: '저장 파일: 불투명도·기본 캘린더·시간 표기와 바꾼 일정 시각이 저장된다',
      value: [saved.settings.opacity, saved.settings.defaultCalendarId, saved.settings.hour12, saved.events[0].start, saved.events[0].end],
      expect: [0.5, WORK, false, `${day(0)}T16:30`, `${day(0)}T17:00`]
    })
  }
}
