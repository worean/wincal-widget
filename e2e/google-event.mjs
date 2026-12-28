// Google 일정 추가·편집 화면 시나리오.  실행: npm run e2e -- google-event [결과 폴더]
// 실제 Google 로그인은 브라우저가 필요해 하지 않는다. Google 캘린더와 이미 받아 둔 일정을 심어 두고
// 화면 항목, 캘린더에 따른 항목 전환, 읽기 전용, 반복 일정 범위 선택, 저장 실패 표시를 확인한다.
export default function scenario({ day }) {
  const ME = 'google/me@example.com'
  const WORK = 'google/work@group.calendar.google.com'
  const HOLIDAY = 'google/ko.south_korea#holiday@group.v.calendar.google.com'
  const info = (eventId, over) => ({ eventId, reminders: 'default', transparency: 'opaque', visibility: 'default', ...over })
  const status = (calendarId, eventCount) => ({ calendarId, lastSuccess: new Date().toISOString(), warnings: [], eventCount })

  const seed = {
    window: { x: 80, y: 40, width: 1040, height: 900 },
    settings: { showBriefing: false },
    calendars: [
      { id: 'local', name: '내 캘린더', color: '#4285f4', kind: 'local', visible: true },
      { id: ME, name: 'me@example.com', color: '#039be5', kind: 'google', visible: true, source: 'me@example.com', primary: true },
      { id: WORK, name: '업무', color: '#8e24aa', kind: 'google', visible: true, source: 'work@group.calendar.google.com' },
      { id: HOLIDAY, name: '대한민국의 휴일', color: '#0b8043', kind: 'google', visible: true, source: 'ko.south_korea#holiday@group.v.calendar.google.com', readOnly: true }
    ]
  }
  const seedCache = {
    [ME]: {
      status: status(ME, 2),
      events: [
        {
          id: `${ME}:e1`, calendarId: ME, title: '고객 미팅', allDay: false, start: `${day(0)}T14:00`, end: `${day(0)}T15:30`,
          location: '강남 사무실', description: '계약 검토', color: '#d50000',
          google: info('e1', { colorId: '11', reminders: 30, transparency: 'opaque', visibility: 'private' })
        },
        {
          id: `${ME}:r1_1`, calendarId: ME, title: '주간 회의', allDay: false, start: `${day(1)}T10:00`, end: `${day(1)}T11:00`,
          google: info('r1_1', { recurringEventId: 'r1' })
        }
      ]
    },
    [WORK]: { status: status(WORK, 0), events: [] },
    [HOLIDAY]: {
      status: status(HOLIDAY, 1),
      events: [{ id: `${HOLIDAY}:h1`, calendarId: HOLIDAY, title: '신정', allDay: true, start: day(2), end: day(3), google: info('h1') }]
    }
  }

  const names = `t.all('.event-dialog [name]').map((e) => e.name).filter((n, i, a) => a.indexOf(n) === i)`
  const open = (title) => `t.click(t.all('.ev').find((e) => e.textContent.includes('${title}')))`
  const GOOGLE_FIELDS = ['startDate', 'allDay', 'endDate', 'repeat', 'location', 'reminders', 'calendarId', 'transparency', 'visibility', 'description']
  const LOCAL_FIELDS = ['startDate', 'allDay', 'endDate', 'location', 'calendarId', 'description']

  const main = [
    { name: '받아 둔 Google 일정이 달력에 표시된다', js: `['고객 미팅', '주간 회의', '신정'].map((x) => t.text('.ev-title').includes(x))`, expect: [true, true, true], shot: '01-month.png' },
    { name: '일정에 정한 색(토마토)이 캘린더 색보다 우선한다', js: `getComputedStyle(t.all('.ev').find((e) => e.textContent.includes('고객 미팅')).querySelector('.dot')).backgroundColor`, expect: 'rgb(213, 0, 0)' },

    { name: '오늘 칸을 눌러 새 일정을 연다', js: `t.click('.day-cell.today')` },
    { name: '새 일정은 Google 기본 캘린더가 선택돼 있다', js: `[t.q('[name=calendarId]').value, t.q('[name=calendarId]').disabled]`, expect: [ME, false] },
    { name: '고를 수 있는 캘린더에 읽기 전용 캘린더는 없다', js: `t.text('[name=calendarId] option')`, expect: ['내 캘린더 (이 PC)', 'me@example.com', '업무'] },
    { name: 'Google 캘린더 일정 편집 항목이 모두 있다', js: names, expect: GOOGLE_FIELDS, shot: '02-new-google-event.png' },
    { name: '반복 선택지는 시작일 기준으로 표시된다', js: `t.text('[name=repeat] option').length`, expect: 6 },
    { name: '알림 선택지', js: `t.text('[name=reminders] option')`, expect: ['캘린더 기본 알림', '알림 없음', '정시', '5분 전', '10분 전', '30분 전', '1시간 전', '1일 전'] },
    { name: '색상은 캘린더 색 + Google 색 11가지다', js: `[t.all('.event-dialog .swatch').length, t.all('.event-dialog .swatch').slice(1, 4).map((b) => b.title)]`, expect: [12, ['토마토', '플라밍고', '귤']] },
    { name: '종일을 끄면 시간 입력이 나온다', js: `(t.click('[name=allDay]'), true)` },
    { name: '(시간 입력 확인)', js: `[Boolean(t.q('[name=startTime]')), Boolean(t.q('[name=endTime]'))]`, expect: [true, true] },

    { name: '캘린더를 이 PC 로 바꾼다', js: `t.set('[name=calendarId]', 'local')` },
    { name: '로컬 캘린더에는 Google 전용 항목(반복·알림·바쁨·공개 설정)이 없다', js: names, expect: ['startDate', 'startTime', 'allDay', 'endDate', 'endTime', 'location', 'calendarId', 'description'], shot: '03-new-local-event.png' },
    { name: '로컬 색상은 캘린더 색 + 9가지다', js: `t.all('.event-dialog .swatch').length`, expect: 10 },
    { name: '제목과 위치를 넣고 저장한다', js: `t.set('.title-input', '로컬 일정') && t.set('[name=location]', '집') && t.click(t.byText('저장'))` },
    { name: '로컬 일정이 달력에 추가된다', js: `[t.all('.event-dialog').length, t.text('.ev-title').includes('로컬 일정')]`, expect: [0, true] },

    { name: '다시 새 일정을 열어 Google 캘린더에 저장을 시도한다', js: `t.click('.day-cell.today')` },
    { name: '(제목·반복·알림 입력)', js: `t.set('.title-input', '구글 일정') && t.set('[name=repeat]', 'weekly') && t.set('[name=reminders]', '10') && t.click(t.q('.event-dialog .swatch[title="공작"]'))` },
    { name: '(저장)', js: `t.click(t.byText('저장'))`, wait: 800 },
    { name: '연결되지 않은 상태에서는 사유를 보여 주고 입력한 내용을 그대로 둔다', js: `[t.text('.event-error'), t.q('.title-input').value, t.q('[name=repeat]').value, t.q('[name=reminders]').value]`, expect: [['Google 계정이 연결되어 있지 않습니다.'], '구글 일정', 'weekly', '10'], shot: '04-save-error.png' },
    { name: '(취소)', js: `t.click(t.byText('취소'))` },

    { name: 'Google 일정을 누른다', js: open('고객 미팅') },
    { name: '받아 온 값이 채워져 있다(위치·알림·색·공개 설정·설명)', js: `[t.q('.title-input').value, t.q('[name=location]').value, t.q('[name=reminders]').value, t.q('.event-dialog .swatch.on').title, t.q('[name=visibility]').value, t.q('[name=description]').value, t.q('[name=startTime]').value]`, expect: ['고객 미팅', '강남 사무실', '30', '토마토', 'private', '계약 검토', '14:00'], shot: '05-edit-google-event.png' },
    { name: '기존 일정은 캘린더를 바꿀 수 없고, 반복 선택과 삭제 버튼이 있다', js: `[t.q('[name=calendarId]').disabled, Boolean(t.q('[name=repeat]')), Boolean(t.byText('삭제')), t.all('[name=scope]').length]`, expect: [true, true, true, 0] },
    { name: '(취소)', js: `t.click(t.byText('취소'))` },

    { name: '반복 일정의 회차를 누른다', js: open('주간 회의') },
    { name: '적용 범위(이 일정/모든 일정)를 고르고, 반복 규칙은 바꿀 수 없다', js: `[t.text('.scope-row label'), t.all('[name=repeat]').length, t.all('[name=scope]').map((r) => r.checked)]`, expect: [['이 일정', '모든 일정'], 0, [true, false]], shot: '06-recurring-scope.png' },
    { name: '(취소)', js: `t.click(t.byText('취소'))` },

    { name: '읽기 전용 캘린더(휴일)의 일정을 누른다', js: open('신정') },
    { name: '읽기 전용으로 열린다', js: `[t.all('.event-dialog.read-only').length, t.q('.title-input').matches(':disabled'), Boolean(t.byText('저장')), Boolean(t.byText('삭제')), t.text('.read-only-note')[0].startsWith('대한민국의 휴일')]`, expect: [1, true, false, false, true], shot: '07-read-only-holiday.png' },
    { name: '(닫기)', js: `t.click(t.byText('닫기'))` }
  ]

  return {
    seed,
    seedCache,
    runs: [{ label: 'main', steps: main }],
    checkSaved: (saved) => ({
      name: '저장 파일: 로컬 일정만 저장되고(위치 포함) Google 일정은 섞이지 않는다',
      value: saved.events.map((e) => [e.title, e.calendarId, e.location]),
      expect: [['로컬 일정', 'local', '집']]
    })
  }
}
