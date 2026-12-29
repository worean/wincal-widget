// 오늘 할 일 브리핑 시나리오.  실행: npm run e2e -- briefing [결과 폴더]
export default function scenario({ day }) {
  const issue = (n, title, over) => ({
    id: `i${n}`,
    projectId: 'p1',
    key: `WCW-${n}`,
    type: 'task',
    title,
    status: 'todo',
    priority: 'medium',
    createdAt: '',
    updatedAt: '',
    ...over
  })

  const seed = {
    // 기본 크기에 가깝게 두어 "작은 위젯에서도 오늘 할 일이 보이는지"를 확인한다.
    window: { x: 80, y: 40, width: 860, height: 600 },
    projects: [
      // 20일 중 10일 경과(50%)인데 진척도 20% → 지연
      { id: 'p1', key: 'WCW', name: '위젯 개발', color: '#0b8043', visible: true, nextNumber: 7, startDate: day(-10), endDate: day(10) }
    ],
    issues: [
      // 더 오래 지났지만 우선순위가 낮아 아래에 온다
      issue(1, '지연된 작업', { dueDate: day(-2), priority: 'low' }),
      issue(2, '오늘 마감 작업', { dueDate: day(0) }),
      issue(3, '진행 중 작업', { status: 'doing', startDate: day(-1), dueDate: day(3) }),
      issue(4, '끝난 작업', { status: 'done', dueDate: day(-1), completedAt: '' }),
      issue(5, '날짜 없는 작업', {}),
      issue(6, '급한 지연 작업', { dueDate: day(-1), priority: 'highest' })
    ],
    events: [
      { id: 'e1', calendarId: 'local', title: '치과', allDay: false, start: `${day(0)}T14:00`, end: `${day(0)}T15:00` },
      { id: 'e2', calendarId: 'local', title: '워크숍', allDay: true, start: day(0), end: day(1), color: '#8e24aa' },
      { id: 'e3', calendarId: 'local', title: '내일 회의', allDay: false, start: `${day(1)}T10:00`, end: `${day(1)}T11:00` }
    ]
  }

  const sections = `t.text('.brief-section h3')`
  const titles = (kind) => `t.text('.brief-${kind} .brief-title')`

  const main = [
    { name: '브리핑 패널이 달력 옆에 표시된다', js: `[t.all('.briefing').length, t.all('.month').length]`, expect: [1, 1], shot: '01-briefing.png' },
    { name: '구성 순서: 지연 → 오늘 기한 → 진행 중 → 오늘 일정', js: sections, expect: ['지연 2', '오늘 기한 1', '진행 중 1', '오늘 일정 2'] },
    { name: '지연 이슈는 우선순위가 높은 것이 위에 오고, 지난 일수가 표시된다', js: `[${titles('overdue')}, t.text('.brief-overdue .due-tail')]`, expect: [['급한 지연 작업', '지연된 작업'], ['D+1 초과', 'D+2 초과']] },
    { name: '기한 색: 지난 기한은 danger, 3일 이내(오늘 기한·진행 중)는 warning', js: `['overdue', 'today', 'doing'].map((k) => t.q('.brief-' + k + ' .due').className.trim())`, expect: ['due due-danger', 'due due-warning', 'due due-warning'] },
    { name: '기한 색이 서로 다르게 칠해진다(danger ≠ warning ≠ 글자색)', js: `(() => { const c = (s) => getComputedStyle(t.q(s)).color; const set = new Set([c('.brief-overdue .due'), c('.brief-today .due'), c('.brief-title')]); return set.size })()`, expect: 3 },
    { name: '오늘 기한 이슈가 표시된다', js: titles('today'), expect: ['오늘 마감 작업'] },
    { name: '진행 중 이슈가 표시된다(완료·날짜 없는 할 일은 제외)', js: titles('doing'), expect: ['진행 중 작업'] },
    { name: '오늘 일정은 종일 먼저, 내일 일정은 제외', js: `[${titles('events')}, t.text('.brief-time')]`, expect: [['워크숍', '치과'], ['종일', '오후 2:00']] },
    { name: '프로젝트 진척도와 남은 기간, 지연 표시', js: `[t.text('.brief-progress-text'), t.text('.brief-dday'), t.text('.brief-project .badge')]`, expect: [['1/6 · 17%'], ['D-10'], ['지연']] },

    { name: '브리핑에서 오늘 기한 이슈 완료 처리', js: `t.click('.brief-today input[type=checkbox]')` },
    { name: '완료하면 남은 수가 줄고 진척도가 오른다', js: `[${sections}, t.text('.brief-progress-text')]`, expect: [['지연 2', '오늘 기한 0', '진행 중 1', '오늘 일정 2'], ['2/6 · 33%']], shot: '02-after-complete.png' },
    { name: '완료한 이슈는 취소선 + 흐린 글자로 목록에 남는다', js: `(() => { const title = t.q('.brief-today .brief-row.is-done .brief-title'); const cs = getComputedStyle(title); return [title.textContent, cs.textDecorationLine, cs.color !== getComputedStyle(t.q('.brief-overdue .brief-title')).color, t.q('.brief-today input[type=checkbox]').checked, t.q('.brief-today .due').className.trim()] })()`, expect: ['오늘 마감 작업', 'line-through', true, true, 'due'] },
    { name: '완료한 이슈는 달력에서도 완료로 표시된다', js: `t.all('.ev-done').map((e) => e.title.split(' ')[0]).includes('WCW-2')`, expect: true },

    { name: '브리핑의 이슈를 누른다', js: `t.click(t.all('.brief-overdue .brief-open')[1])` },
    { name: '이슈 상세가 열린다', js: `[t.text('.issue-dialog .dialog-title'), t.q('[name=title]').value]`, expect: [['WCW-1'], '지연된 작업'], shot: '03-issue-from-briefing.png' },
    { name: '상세에서 기한을 내일로 미룬다', js: `(t.set('[name=dueDate]', '${day(1)}'), t.q('.issue-dialog').requestSubmit(), true)` },
    { name: '기한을 미루면 지연 목록에서 빠진다', js: sections, expect: ['지연 1', '오늘 기한 0', '진행 중 1', '오늘 일정 2'], shot: '04-after-reschedule.png' },

    { name: '지연 이슈를 완료 처리한다', js: `t.click('.brief-overdue input[type=checkbox]')` },
    { name: '지연 목록에 완료 표시로 남는다', js: `[${sections}[0], t.all('.brief-overdue .brief-row.is-done').length]`, expect: ['지연 0', 1] },
    { name: '완료한 이슈의 체크를 푼다', js: `t.click('.brief-overdue input[type=checkbox]')` },
    { name: '진행 중으로 되돌아가 다시 지연으로 표시된다', js: `[${sections}[0], t.all('.brief-row.is-done').length, t.q('.brief-overdue input[type=checkbox]').checked]`, expect: ['지연 1', 1, false] },

    { name: '브리핑의 일정을 누른다', js: `t.click(t.all('.brief-event').find((e) => e.textContent.includes('치과')))` },
    { name: '일정 편집이 열린다', js: `t.q('.title-input').value`, expect: '치과' },
    { name: '(일정 편집 닫기)', js: `t.click(t.byText('취소'))` },

    { name: '주간 달력에서도 브리핑이 유지된다', js: `(t.click(t.byText('주')), true)` },
    { name: '(주간 확인)', js: `[t.all('.briefing').length, t.all('.week').length]`, expect: [1, 1], shot: '05-week-with-briefing.png' },
    { name: '(월간 복귀)', js: `t.click(t.byText('월'))` },

    { name: '브리핑 버튼으로 패널을 접는다', js: `t.click(t.byText('브리핑'))` },
    { name: '접으면 패널이 사라지고 달력이 넓어진다', js: `[t.all('.briefing').length, t.q('.month').clientWidth > 800]`, expect: [0, true], shot: '06-collapsed.png' }
  ]

  const afterRestart = [
    { name: '재시작 후에도 접힌 상태가 유지된다', js: `t.all('.briefing').length`, expect: 0 },
    { name: '브리핑을 다시 편다', js: `t.click(t.byText('브리핑'))` },
    { name: '재시작 후에도 완료·기한 변경이 반영되어 있다', js: `[${sections}, t.text('.brief-progress-text')]`, expect: [['지연 1', '오늘 기한 0', '진행 중 1', '오늘 일정 2'], ['2/6 · 33%']], shot: '07-after-restart.png' }
  ]

  return {
    seed,
    runs: [
      { label: 'main', steps: main },
      { label: 'restart', steps: afterRestart }
    ],
    checkSaved: (saved) => ({
      name: '저장 파일: 완료 상태·완료 시각·변경한 기한·되돌린 상태·패널 접힘 설정이 저장된다',
      value: [
        saved.issues.find((i) => i.key === 'WCW-2').status,
        Boolean(saved.issues.find((i) => i.key === 'WCW-2').completedAt),
        saved.issues.find((i) => i.key === 'WCW-1').dueDate,
        saved.issues.find((i) => i.key === 'WCW-6').status,
        saved.settings.showBriefing
      ],
      expect: ['done', true, day(1), 'doing', true]
    })
  }
}
