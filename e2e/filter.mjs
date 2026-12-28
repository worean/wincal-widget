// 달력 필터 시나리오.  실행: npm run e2e -- filter [결과 폴더]
// 캘린더·이슈 유형·프로젝트 필터를 겹쳐 적용했을 때 달력에 보이는 것을 확인한다.
// Google 캘린더("해야할일", "약속")는 로그인 없이 받아 둔 일정을 심어서 쓴다.
export default function scenario({ day }) {
  const TODO = 'google/todo@group.calendar.google.com'
  const MEET = 'google/meet@group.calendar.google.com'
  const info = (eventId) => ({ eventId, reminders: 'default', transparency: 'opaque', visibility: 'default' })
  const status = (calendarId, eventCount) => ({ calendarId, lastSuccess: new Date().toISOString(), warnings: [], eventCount })
  const issue = (id, projectId, key, type, title, over) => ({
    id, projectId, key, type, title, status: 'todo', priority: 'medium', createdAt: '', updatedAt: '', dueDate: day(0), ...over
  })
  const gEvent = (cal, id, title, offset) => ({ id: `${cal}:${id}`, calendarId: cal, title, allDay: true, start: day(offset), end: day(offset + 1), google: info(id) })

  const seed = {
    window: { x: 80, y: 40, width: 1100, height: 1000 },
    settings: { showBriefing: false },
    calendars: [
      { id: 'local', name: '내 캘린더', color: '#4285f4', kind: 'local', visible: true },
      { id: TODO, name: '해야할일', color: '#f6bf26', kind: 'google', visible: true, source: 'todo@group.calendar.google.com' },
      { id: MEET, name: '약속', color: '#e67c73', kind: 'google', visible: true, source: 'meet@group.calendar.google.com' }
    ],
    events: [{ id: 'l1', calendarId: 'local', title: '로컬 메모', start: day(1), end: day(2), allDay: true }],
    projects: [
      { id: 'p1', key: 'WCW', name: '위젯 개발', color: '#0b8043', visible: true, nextNumber: 6 },
      { id: 'p2', key: 'DOC', name: '문서 정리', color: '#8e24aa', visible: true, nextNumber: 3 }
    ],
    issues: [
      issue('i1', 'p1', 'WCW-1', 'task', '달력 일감'),
      issue('i2', 'p1', 'WCW-2', 'bug', '시간 버그'),
      issue('i3', 'p1', 'WCW-3', 'story', '필터 스토리', { dueDate: day(1) }),
      issue('i4', 'p1', 'WCW-4', 'subtask', '아이콘 하위', { dueDate: day(1) }),
      issue('i5', 'p1', 'WCW-5', 'epic', '위젯 에픽', { dueDate: day(2) }),
      issue('i6', 'p2', 'DOC-1', 'task', '문서 일감', { dueDate: day(2) }),
      issue('i7', 'p2', 'DOC-2', 'bug', '문서 버그', { dueDate: day(2) })
    ]
  }
  const seedCache = {
    [TODO]: { status: status(TODO, 1), events: [gEvent(TODO, 't1', '장보기', 0)] },
    [MEET]: { status: status(MEET, 1), events: [gEvent(MEET, 'm1', '저녁 약속', 1)] }
  }

  // 달력에 보이는 것: 이슈는 키, 일정은 제목
  const shown = `[...new Set(t.all('.ev').filter((e) => !e.classList.contains('more')).map((e) => e.querySelector('.ev-key')?.textContent ?? e.querySelector('.ev-title').textContent))].sort()`
  const toggle = (group, label) => `t.click(t.all('.filter-panel [data-group=${group}] .filter-item').find((l) => l.textContent.trim().startsWith('${label}')).querySelector('input'))`
  const checked = (group) => `t.all('.filter-panel [data-group=${group}] .filter-item').filter((l) => l.querySelector('input').checked).map((l) => l.querySelector('.filter-name').textContent)`

  const ALL = ['DOC-1', 'DOC-2', 'WCW-1', 'WCW-2', 'WCW-3', 'WCW-4', '로컬 메모', '장보기', '저녁 약속']

  const main = [
    { name: '처음에는 에픽을 뺀 이슈와 모든 캘린더의 일정이 보인다', js: shown, expect: ALL, shot: '01-all.png' },
    { name: '필터 버튼을 눌러 패널을 연다', js: `t.click('.filter-toggle')` },
    { name: '세 가지 기준이 있다', js: `t.text('.filter-title')`, expect: ['캘린더', '이슈 유형', '프로젝트'] },
    { name: '캘린더 목록', js: checked('calendar'), expect: ['내 캘린더', '해야할일', '약속'] },
    { name: '이슈 유형은 에픽만 꺼져 있다', js: `[${checked('type')}, t.text('.filter-panel [data-group=type] .filter-name')]`, expect: [['일감', '버그', '스토리', '하위 일감'], ['일감', '버그', '스토리', '하위 일감', '에픽']] },
    { name: '프로젝트 목록', js: checked('project'), expect: ['위젯 개발', '문서 정리'], shot: '02-filter-panel.png' },

    { name: '스토리와 하위 일감을 끈다(일감+버그만)', js: `${toggle('type', '스토리')} && ${toggle('type', '하위 일감')}` },
    { name: '일감+버그 이슈와 모든 캘린더 일정이 보인다', js: shown, expect: ['DOC-1', 'DOC-2', 'WCW-1', 'WCW-2', '로컬 메모', '장보기', '저녁 약속'] },
    { name: '캘린더를 해야할일만 남긴다', js: `${toggle('calendar', '내 캘린더')} && ${toggle('calendar', '약속')}`, wait: 300 },
    { name: '해야할일 캘린더 + 일감 + 버그가 함께 보인다', js: shown, expect: ['DOC-1', 'DOC-2', 'WCW-1', 'WCW-2', '장보기'], shot: '03-todo-task-bug.png' },
    { name: '숨긴 수가 필터 버튼에 표시된다(캘린더 2 + 유형 2)', js: `t.text('.filter-count-badge')`, expect: ['4'] },

    { name: '프로젝트를 위젯 개발만 남긴다', js: toggle('project', '문서 정리'), wait: 300 },
    { name: '유형과 프로젝트는 함께 적용된다(위젯 개발의 일감+버그)', js: shown, expect: ['WCW-1', 'WCW-2', '장보기'], shot: '04-project-filter.png' },
    { name: '이슈 유형을 모두 끈다', js: `${toggle('type', '일감')} && ${toggle('type', '버그')}` },
    { name: '캘린더 일정만 남는다', js: shown, expect: ['장보기'] },
    { name: '에픽을 켠다', js: toggle('type', '에픽') },
    { name: '에픽도 고르면 표시된다', js: shown, expect: ['WCW-5', '장보기'] },

    { name: '패널 밖을 누르면 닫힌다', js: `(t.q('.month').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })), true)` },
    { name: '(패널 닫힘, 필터는 유지)', js: `[t.all('.filter-panel').length, ${shown}]`, expect: [0, ['WCW-5', '장보기']] },
    { name: '(주간 보기)', js: `t.click(t.byText('주'))` },
    { name: '주간 보기에도 같은 필터가 적용된다', js: shown, expect: ['WCW-5', '장보기'], shot: '05-week-filtered.png' },
    { name: '(월간 복귀)', js: `t.click(t.byText('월'))` }
  ]

  const afterRestart = [
    { name: '재시작 후에도 필터가 유지된다', js: shown, expect: ['WCW-5', '장보기'] },
    { name: '(필터 열기)', js: `t.click('.filter-toggle')` },
    { name: '모두 표시를 누른다', js: `t.click(t.byText('모두 표시'))`, wait: 400 },
    { name: '처음 상태로 돌아가고 버튼의 숫자가 사라진다', js: `[${shown}, t.all('.filter-count-badge').length, ${checked('type')}]`, expect: [ALL, 0, ['일감', '버그', '스토리', '하위 일감']], shot: '06-reset.png' }
  ]

  return {
    seed,
    seedCache,
    runs: [
      { label: 'main', steps: main },
      { label: 'restart', steps: afterRestart }
    ],
    checkSaved: (saved) => ({
      name: '저장 파일: 모두 표시 후 캘린더·프로젝트가 표시 상태이고 숨긴 유형은 에픽뿐이다',
      value: [saved.calendars.every((c) => c.visible), saved.projects.every((p) => p.visible), saved.settings.hiddenIssueTypes],
      expect: [true, true, ['epic']]
    })
  }
}
