// 끌어서 일정 만들기 시나리오.  실행: npm run e2e -- drag [결과 폴더]
// 월간 날짜 칸, 주간 종일 칸, 주간 시간표에서 포인터를 끌어 구간을 고르고 새 일정 대화상자의 기간을 확인한다.
export default function scenario({ day }) {
  const seed = {
    window: { x: 80, y: 40, width: 1040, height: 900 },
    settings: { showBriefing: false, view: 'month', weekStart: 0, hour12: false, limitWeekHours: true, weekStartHour: 9, weekEndHour: 20 },
    calendars: [{ id: 'local', name: '내 캘린더', color: '#4285f4', kind: 'local', visible: true }]
  }
  const range = `[t.q('[name=startDate]').value, t.q('[name=endDate]').value, t.q('[name=allDay]').checked]`
  const times = `[t.q('[name=startDate]').value, t.q('[name=startTime]').value, t.q('[name=endDate]').value, t.q('[name=endTime]').value]`
  const cancel = `t.click(t.byText('취소'))`
  // 오늘 칸에서 같은 주의 가까운 쪽으로 2칸 떨어진 칸까지 끈다(주 끝이면 뒤로).
  const cells = `t.all('.day-cell')`
  const today = `${cells}.findIndex((c) => c.classList.contains('today'))`
  const dir = `((${today}) % 7 <= 4 ? 1 : -1)`
  const expectDays = `(${dir} === 1 ? ['${day(0)}', '${day(2)}', true] : ['${day(-2)}', '${day(0)}', true])`

  const main = [
    { name: '월간: 오늘 칸을 누른다', js: `t.pointer('pointerdown', '.day-cell.today')` },
    { name: '월간: 2칸 옆으로 끈다', js: `t.pointer('pointermove', ${cells}[(${today}) + 2 * ${dir}])` },
    { name: '월간: 끄는 동안 3칸이 선택 표시된다', js: `t.all('.day-cell.selecting').length`, expect: 3, shot: '01-month-dragging.png' },
    { name: '월간: 놓으면 새 일정 대화상자가 열린다', js: `(t.pointer('pointerup', 'body'), true)` },
    { name: '월간: 기간이 끈 3일(종일)이다', js: `JSON.stringify(${range}) === JSON.stringify(${expectDays})`, expect: true, shot: '02-month-dialog.png' },
    { name: '월간: 선택 표시가 사라진다', js: `t.all('.day-cell.selecting').length`, expect: 0 },
    { name: '(취소)', js: cancel },

    { name: '월간: 끌다가 Esc 를 누르면 취소된다', js: `(t.pointer('pointerdown', '.day-cell.today'), t.pointer('pointermove', ${cells}[(${today}) + 2 * ${dir}]), window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })), true)` },
    { name: '(대화상자가 열리지 않는다)', js: `[Boolean(t.q('.event-dialog')), t.all('.day-cell.selecting').length]`, expect: [false, 0] },
    { name: '월간: 한 칸 클릭은 그대로 하루 일정이다', js: `t.click('.day-cell.today')` },
    { name: '(하루 종일 일정)', js: range, expect: [day(0), day(0), true] },
    { name: '(취소)', js: cancel },

    { name: '주간으로 전환', js: `t.click(t.byText('주'))` },
    { name: '주간 시간표: 첫 날 10:00 칸을 누른다', js: `t.pointer('pointerdown', t.all('.day-col')[0], 0.5, 1.2 / 11)` },
    { name: '주간 시간표: 12:10 위치까지 끈다', js: `t.pointer('pointermove', t.all('.day-col')[0], 0.5, 3.2 / 11)` },
    { name: '주간 시간표: 선택 구간이 10:00 – 12:30 으로 표시된다', js: `t.text('.drag-select')`, expect: ['10:00 – 12:30'], shot: '03-week-dragging.png' },
    { name: '주간 시간표: 놓는다', js: `(t.pointer('pointerup', 'body'), true)` },
    { name: '주간 시간표: 새 일정이 10:00 ~ 12:30 이다', js: `${times}.filter((v, i) => i % 2 === 1)`, expect: ['10:00', '12:30'], shot: '04-week-dialog.png' },
    { name: '(시작·종료 날짜가 같다)', js: `t.q('[name=startDate]').value === t.q('[name=endDate]').value`, expect: true },
    { name: '(취소)', js: cancel },

    { name: '주간 시간표: 위로 끌어도 된다(15:00 칸 → 13:00 칸)', js: `(t.pointer('pointerdown', t.all('.day-col')[2], 0.5, 6.2 / 11), t.pointer('pointermove', t.all('.day-col')[2], 0.5, 4.2 / 11), true)` },
    { name: '(13:00 – 15:30 표시)', js: `t.text('.drag-select')`, expect: ['13:00 – 15:30'] },
    { name: '(놓는다)', js: `(t.pointer('pointerup', 'body'), true)` },
    { name: '(새 일정이 13:00 ~ 15:30)', js: `[t.q('[name=startTime]').value, t.q('[name=endTime]').value]`, expect: ['13:00', '15:30'] },
    { name: '(취소)', js: cancel },

    { name: '주간 시간표: 표시 시간대(20시) 아래로 벗어나면 20:00 에서 멈춘다', js: `(t.pointer('pointerdown', t.all('.day-col')[1], 0.5, 10.2 / 11), t.pointer('pointermove', t.all('.day-col')[1], 0.5, 1.6), true)` },
    { name: '(19:00 – 20:00 표시)', js: `t.text('.drag-select')`, expect: ['19:00 – 20:00'] },
    { name: '(Esc 를 누른다)', js: `(window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })), true)` },
    { name: '(취소되어 대화상자가 열리지 않고 선택 표시가 사라진다)', js: `[Boolean(t.q('.event-dialog')), t.all('.drag-select').length]`, expect: [false, 0] },

    { name: '주간 시간표: 제자리 클릭은 1시간 일정이다', js: `(() => { const el = t.all('.day-col')[0]; const r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + 5, clientY: r.top + r.height * 2.2 / 11 })); return true })()` },
    { name: '(11:00 ~ 12:00)', js: `[t.q('[name=startTime]').value, t.q('[name=endTime]').value]`, expect: ['11:00', '12:00'] },
    { name: '(취소)', js: cancel },

    { name: '주간 종일 칸: 2번째 칸에서 4번째 칸까지 끈다', js: `(t.pointer('pointerdown', t.all('.allday-cell')[1]), t.pointer('pointermove', t.all('.allday-cell')[3]), true)` },
    { name: '(3칸 선택 표시)', js: `t.all('.allday-cell.selecting').length`, expect: 3, shot: '05-allday-dragging.png' },
    { name: '(놓는다)', js: `(t.pointer('pointerup', 'body'), true)` },
    { name: '(종일 3일 일정)', js: `(() => { const [s, e, a] = ${range}; return [a, (new Date(e) - new Date(s)) / 86400000] })()`, expect: [true, 2] },
    { name: '끌어 만든 일정을 저장한다', js: `(t.set('.title-input', '워크숍'), t.click(t.byText('저장')))`, wait: 300 },
    { name: '저장한 일정이 3일에 걸친 카드로 표시된다', js: `t.all('.ev').filter((e) => e.textContent.includes('워크숍')).length`, expect: 1, shot: '06-saved.png' }
  ]
  return { seed, runs: [{ label: 'main', steps: main }] }
}
