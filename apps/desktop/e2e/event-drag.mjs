// 기존 일정을 끌어 옮기기·길이 바꾸기 시나리오.  실행: npm run e2e -- event-drag [결과 폴더]
// 월간(날짜 단위)과 주간 시간표(15분 단위)에서 일정 카드를 끌고, 편집 창을 열어 저장된 기간을 확인한다.
// 이슈 카드는 끌 수 없고, Google 저장이 실패하면 원래 자리로 돌아가며 오류 알림이 뜨는 것도 확인한다.
export default function scenario({ day }) {
  const ME = 'google/me@example.com'
  const seed = {
    window: { x: 80, y: 40, width: 1040, height: 900 },
    settings: { showBriefing: false, view: 'month', weekStart: 0, hour12: false, limitWeekHours: true, weekStartHour: 9, weekEndHour: 20 },
    calendars: [
      { id: 'local', name: '내 캘린더', color: '#4285f4', kind: 'local', visible: true },
      { id: ME, name: 'me@example.com', color: '#039be5', kind: 'google', visible: true, source: 'me@example.com', primary: true }
    ],
    events: [
      { id: 'trip', calendarId: 'local', title: '출장', allDay: true, start: day(0), end: day(1) },
      { id: 'meet', calendarId: 'local', title: '회의', allDay: false, start: `${day(0)}T14:00`, end: `${day(0)}T15:00` }
    ],
    projects: [{ id: 'p1', key: 'WCW', name: '위젯', color: '#8e24aa', visible: true, nextNumber: 2 }],
    issues: [{ id: 'i1', projectId: 'p1', key: 'WCW-1', type: 'task', title: '이슈 카드', status: 'todo', priority: 'medium', dueDate: day(0), createdAt: `${day(0)}T00:00:00.000Z`, updatedAt: `${day(0)}T00:00:00.000Z` }]
  }
  const seedCache = {
    [ME]: {
      status: { calendarId: ME, lastSuccess: new Date().toISOString(), warnings: [], eventCount: 1 },
      events: [{
        id: `${ME}:g1`, calendarId: ME, title: '구글 일정', allDay: true, start: day(0), end: day(1),
        google: { eventId: 'g1', reminders: 'default', transparency: 'opaque', visibility: 'default' }
      }]
    }
  }

  const cells = `t.all('.day-cell')`
  const today = `${cells}.findIndex((c) => c.classList.contains('today'))`
  // 오늘이 주의 뒤쪽이면 앞으로, 아니면 뒤로 옮긴다(같은 주 안에서 2칸 여유).
  const dir = `((${today}) % 7 <= 4 ? 1 : -1)`
  const D = (n) => `(${dir} === 1 ? '${day(n)}' : '${day(-n)}')` // 방향에 따른 날짜
  const bar = (title) => `t.all('.ev').find((e) => e.textContent.includes('${title}'))`
  const dates = `[t.q('[name=startDate]').value, t.q('[name=endDate]').value]`
  const cancel = `t.click(t.byText('취소'))`
  // 캡처한 뒤 놓는 단계: 실제 마우스 커서가 창 위에 있으면 그 이동 이벤트가 끼어들 수 있어, 놓기 직전에 목표 위치로 다시 움직인다.
  const upAt = (target, fx = 0.5, fy = 0.5) => `(t.pointer('pointermove', ${target}, ${fx}, ${fy}), t.pointer('pointerup', 'body'), true)`
  const tev = `t.all('.tev').find((e) => e.textContent.includes('회의'))`
  const y = (hour) => `${(hour - 9) / 11}` // 시간표(9~20시) 안의 세로 비율
  const tevTime = `${tev}.querySelector('.tev-time').textContent.replace(/\\s+/g, ' ')`

  const main = [
    { name: '고칠 수 있는 일정만 끌 수 있다(이슈 카드는 아니다)', js: `['출장', '회의', '구글 일정', '이슈 카드'].map((x) => ${'t.all(\'.ev\').find((e) => e.textContent.includes(x))'}.classList.contains('movable'))`, expect: [true, true, true, false], shot: '01-month.png' },

    { name: '월간: 출장을 누르고 옆 칸으로 끈다', js: `(t.pointer('pointerdown', ${bar('출장')}), t.pointer('pointermove', ${cells}[(${today}) + ${dir}]), true)` },
    { name: '(끄는 동안 카드가 옆 칸에 미리 표시된다)', js: `[${bar('출장')}.classList.contains('dragging'), t.all('.ev.dragging').length]`, expect: [true, 1], shot: '02-month-moving.png' },
    { name: '(놓는다)', js: upAt(`${cells}[(${today}) + ${dir}]`), wait: 300 },
    { name: '(놓은 뒤 편집 창이 열리지 않고 끌기 표시가 사라진다)', js: `[Boolean(t.q('.event-dialog')), t.all('.ev.dragging').length]`, expect: [false, 0] },
    { name: '(출장을 열어 본다)', js: `t.click(${bar('출장')})` },
    { name: '월간: 출장이 하루 옮겨졌다', js: `JSON.stringify(${dates}) === JSON.stringify([${D(1)}, ${D(1)}])`, expect: true },
    { name: '(취소)', js: cancel },

    { name: '월간: 출장의 끝 손잡이를 한 칸 뒤로 끈다', js: `(t.pointer('pointerdown', ${bar('출장')}.querySelector('.ev-grip-r')), t.pointer('pointermove', ${cells}[(${today}) + ${dir} + 1]), true)`, shot: '03-month-resizing.png' },
    { name: '(놓는다)', js: upAt(`${cells}[(${today}) + ${dir} + 1]`), wait: 300 },
    { name: '(출장을 열어 본다)', js: `t.click(${bar('출장')})` },
    { name: '월간: 출장이 이틀로 늘었다', js: `(() => { const [s, e] = ${dates}; return [s === ${D(1)}, (new Date(e) - new Date(s)) / 86400000] })()`, expect: [true, 1], shot: '04-month-resized.png' },
    { name: '(취소)', js: cancel },

    { name: '월간: 시작 손잡이를 끝 너머로 끌어도 하루는 남는다', js: `(t.pointer('pointerdown', ${bar('출장')}.querySelector('.ev-grip-l')), t.pointer('pointermove', ${cells}[(${today}) + ${dir} + 1]), true)` },
    { name: '(놓는다)', js: upAt(`${cells}[(${today}) + ${dir} + 1]`), wait: 300 },
    { name: '(출장을 열어 본다)', js: `t.click(${bar('출장')})` },
    { name: '(하루짜리 일정)', js: `(() => { const [s, e] = ${dates}; return s === e })()`, expect: true },
    { name: '(취소)', js: cancel },

    { name: '월간: 끌다가 Esc 를 누르면 옮기지 않는다', js: `(t.pointer('pointerdown', ${bar('회의')}), t.pointer('pointermove', ${cells}[(${today}) + ${dir}]), window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })), true)`, wait: 200 },
    { name: '(회의를 열어 본다)', js: `t.click(${bar('회의')})` },
    { name: '(날짜가 그대로다)', js: dates, expect: [day(0), day(0)] },
    { name: '(취소)', js: cancel },

    { name: '월간: 시간 일정(회의)을 옆 칸으로 옮긴다', js: `(t.pointer('pointerdown', ${bar('회의')}), t.pointer('pointermove', ${cells}[(${today}) + ${dir}]), t.pointer('pointerup', 'body'), true)`, wait: 300 },
    { name: '(회의를 열어 본다)', js: `t.click(${bar('회의')})` },
    { name: '월간: 날짜만 바뀌고 시각은 그대로다', js: `[t.q('[name=startDate]').value === ${D(1)}, t.q('[name=startTime]').value, t.q('[name=endTime]').value]`, expect: [true, '14:00', '15:00'] },
    { name: '(취소)', js: cancel },

    { name: 'Google 일정을 끌면(연결 안 됨) 저장에 실패해 오류 알림이 뜬다', js: `(t.pointer('pointerdown', ${bar('구글 일정')}), t.pointer('pointermove', ${cells}[(${today}) + ${dir}]), t.pointer('pointerup', 'body'), true)`, wait: 800 },
    { name: '(오류 알림)', js: `t.text('.error-notice-text').some((x) => x.includes('일정을 옮기지 못했습니다'))`, expect: true, shot: '05-google-failed.png' },
    { name: '(구글 일정을 열어 본다)', js: `t.click(${bar('구글 일정')})` },
    { name: '(원래 날짜로 돌아와 있다)', js: dates, expect: [day(0), day(0)] },
    { name: '(취소하고 알림을 닫는다)', js: `(${cancel}, t.all('.error-notice .btn').forEach((b) => b.click()), true)` },

    { name: '주간으로 전환', js: `t.click(t.byText('주'))` },
    { name: '주간: 회의(14:00~15:00)를 1시간 아래로 끈다', js: `(() => { const el = ${tev}; const col = el.parentElement; t.pointer('pointerdown', el); t.pointer('pointermove', col, 0.5, ${y(15.5)}); return true })()` },
    { name: '(끄는 동안 15:00 – 16:00 으로 표시된다)', js: tevTime, expect: '15:00 – 16:00', shot: '06-week-moving.png' },
    { name: '(놓는다)', js: upAt(`${tev}.parentElement`, 0.5, y(15.5)), wait: 300 },
    { name: '주간: 놓은 뒤에도 15:00 – 16:00 이고 편집 창은 열리지 않는다', js: `[${tevTime}, Boolean(t.q('.event-dialog'))]`, expect: ['15:00 – 16:00', false] },

    { name: '주간: 아래 손잡이를 17:30 까지 끈다', js: `(() => { const el = ${tev}; const col = el.parentElement; t.pointer('pointerdown', el.querySelector('.tev-grip-b')); t.pointer('pointermove', col, 0.5, ${y(17.5)}); t.pointer('pointerup', 'body'); return true })()`, wait: 300 },
    { name: '(15:00 – 17:30)', js: tevTime, expect: '15:00 – 17:30', shot: '07-week-resized.png' },
    { name: '주간: 위 손잡이를 15:45 로 끈다', js: `(() => { const el = ${tev}; const col = el.parentElement; t.pointer('pointerdown', el.querySelector('.tev-grip-t')); t.pointer('pointermove', col, 0.5, ${y(15.75)}); t.pointer('pointerup', 'body'); return true })()`, wait: 300 },
    { name: '(15:45 – 17:30, 15분 단위)', js: tevTime, expect: '15:45 – 17:30' },

    { name: '주간: 다른 요일(오늘) 열로 끈다', js: `(() => { const el = ${tev}; const cols = t.all('.day-col'); const todayCol = cols[t.all('.week-head .week-day').findIndex((d) => d.classList.contains('today'))]; const r = el.getBoundingClientRect(); const c = todayCol.getBoundingClientRect(); t.pointer('pointerdown', el); t.pointer('pointermove', todayCol, 0.5, (r.top + r.height / 2 - c.top) / c.height); t.pointer('pointerup', 'body'); return true })()`, wait: 300 },
    { name: '(회의를 열어 본다)', js: `t.click(${tev})` },
    { name: '주간: 날짜는 오늘로, 시각은 그대로다', js: `[t.q('[name=startDate]').value, t.q('[name=startTime]').value, t.q('[name=endTime]').value]`, expect: [day(0), '15:45', '17:30'], shot: '08-week-dialog.png' },
    { name: '(취소)', js: cancel }
  ]
  return {
    seed,
    seedCache,
    runs: [{ label: 'main', steps: main }],
    // 재시작해도 남도록 파일에 저장됐는지
    checkSaved: (saved) => {
      const meet = saved.events.find((e) => e.id === 'meet')
      return { name: '저장 파일: 옮긴 회의의 기간이 남아 있다', value: [meet?.start, meet?.end], expect: [`${day(0)}T15:45`, `${day(0)}T17:30`] }
    }
  }
}
