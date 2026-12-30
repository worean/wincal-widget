// 일감 관리 창 시나리오.  실행: npm run e2e -- issue-window [결과 폴더]
// 위젯의 "일감" 버튼으로 별도 창을 열고, 전체 현황, 프로젝트별 목록·보드·WBS, 프로젝트 설정과 두 창 사이의 갱신을 확인한다.
export default function scenario({ day }) {
  const issue = (id, key, type, title, over) => ({
    id,
    projectId: 'p1',
    key,
    type,
    title,
    status: 'todo',
    priority: 'medium',
    createdAt: '',
    updatedAt: '',
    ...over
  })

  const seed = {
    window: { x: 80, y: 40, width: 1000, height: 820 },
    projects: [
      // 20일 중 10일 경과(50%)인데 진척도 25% → 지연
      { id: 'p1', key: 'WCW', name: '위젯 개발', color: '#0b8043', visible: true, nextNumber: 7, startDate: day(-10), endDate: day(10) },
      { id: 'p2', key: 'DOC', name: '문서 정리', color: '#8e24aa', visible: true, nextNumber: 2 }
    ],
    issues: [
      issue('i1', 'WCW-1', 'epic', '달력 기능'),
      issue('i2', 'WCW-2', 'task', '월간 보기', { parentId: 'i1', status: 'done', completedAt: '' }),
      issue('i3', 'WCW-3', 'task', '주간 보기', { parentId: 'i1', status: 'doing', dueDate: day(0) }),
      issue('i4', 'WCW-4', 'bug', '시간 표시 오류', { parentId: 'i1', dueDate: day(-2), priority: 'high' }),
      issue('i5', 'WCW-5', 'task', '설치 파일', { dueDate: day(5) }),
      issue('i6', 'WCW-6', 'subtask', '아이콘 제작', { parentId: 'i5' }),
      issue('d1', 'DOC-1', 'task', '사용 설명서', { projectId: 'p2', dueDate: day(3) })
    ]
  }

  /** 일감 관리 창에서 실행하는 단계 */
  const W = (step) => ({ ...step, window: 'issues' })
  const js = (v) => JSON.stringify(v)
  const wbs = `t.all('.wbs-row').map((r) => r.querySelector('.wbs-no').textContent + ' ' + r.dataset.key)`
  const header = `[t.q('.project-header h1').textContent, t.text('.header-dday'), t.text('.header-progress-text'), t.text('.project-header .badge')]`
  const listKeys = `t.all('.list-table .issue-tr').map((r) => r.dataset.key)`
  // 목록의 열 너비(제목 제외): 키·유형·상태·우선순위·시작일·기한·추정
  const listWidths = `t.all('.list-table th:not(.col-title)').map((h) => Math.round(h.getBoundingClientRect().width))`
  const LIST_WIDTHS = [88, 76, 100, 84, 96, 96, 56]
  // 계층 보기의 줄: '깊이:키'
  const listTree = `t.all('.list-table .issue-tr').map((r) => r.dataset.depth + ':' + r.dataset.key)`
  const columns = `t.text('.board-col h2')`
  const sideNames = `t.text('.side-project .side-name')`
  const parentOptions = `[...t.q('[name=parentId]').options].filter((o) => o.value).map((o) => o.textContent.split(' ')[0]).sort()`

  const main = [
    { name: '위젯의 "일감" 버튼을 누른다', js: `t.click(t.byText('일감'))` },
    W({ name: '별도 창이 열리고 전체 현황에 프로젝트가 표시된다', js: `[document.title, t.q('.project-header h1').textContent, t.text('.overview-projects tbody strong')]`, expect: ['WinCal 일감 관리', '전체 현황', ['위젯 개발', '문서 정리']], shot: '01-overview.png' }),
    W({ name: '프로젝트별 진척도와 남은 기간, 지연이 표시된다', js: `[t.text('.overview-progress'), t.all('.overview-projects tbody tr').map((r) => r.children[2].textContent), t.text('.overview-projects .badge')]`, expect: [['1/4 · 25%', '0/1 · 0%'], ['D-10', '-'], ['지연']] }),
    W({ name: '상태별 이슈 수와 기한 지난 수(백로그·할 일·진행 중·완료·기한 지남)', js: `[...t.all('.overview-projects tbody tr')[0].querySelectorAll('td.num')].map((c) => c.textContent)`, expect: ['0', '3', '1', '1', '1'] }),
    W({ name: '모든 프로젝트의 남은 이슈가 기한순으로 나온다(완료·에픽 제외)', js: `t.text('.overview-issues .key')`, expect: ['WCW-4', 'WCW-3', 'DOC-1', 'WCW-5', 'WCW-6'] }),

    W({ name: '프로젝트 선택', js: `t.click(t.all('.side-project')[0])` }),
    W({ name: '프로젝트 머리: 이름·남은 기간·진척도·지연', js: header, expect: ['위젯 개발', ['D-10'], ['1/4 · 25%'], ['지연']] }),
    W({ name: '보기는 목록·보드·WBS 세 가지이고 목록이 먼저 열린다', js: `[t.text('.view-tabs button'), t.text('.view-tabs .on')]`, expect: [['목록', '보드', 'WBS'], ['목록']] }),
    W({ name: '목록은 계층 보기로 열리고 상위 이슈 아래에 하위 이슈가 들여 써져 나온다', js: `[t.q('[data-action=toggle-tree]').getAttribute('aria-pressed'), ${listTree}]`, expect: ['true', ['0:WCW-1', '1:WCW-2', '1:WCW-3', '1:WCW-4', '0:WCW-5', '1:WCW-6']], shot: '02-list.png' }),
    W({ name: '목록의 열 너비는 내용과 무관하게 정해진 값이다(제목만 남는 폭)', js: listWidths, expect: LIST_WIDTHS }),
    W({ name: '값이 없는 칸은 줄표로 표시한다(WCW-1: 시작일·기한·추정)', js: `t.all('.list-table .issue-tr')[0].querySelectorAll('.cell-empty').length`, expect: 3 }),
    W({ name: '지난 기한은 날짜만 보여 주고 지난 일수는 풍선 도움말로 알린다', js: `(() => { const d = t.q('.list-table [data-key=WCW-4] .due'); return [d.className.trim(), d.querySelector('.due-tail') === null, d.title] })()`, expect: ['due due-danger', true, '기한이 2일 지났습니다'] }),
    W({ name: '(WCW-1 의 하위 이슈를 접는다)', js: `t.click('[data-key=WCW-1] .tree-toggle')` }),
    W({ name: '접으면 하위 이슈가 숨고 단추가 접힌 상태가 된다', js: `[${listTree}, t.q('[data-key=WCW-1] .tree-toggle').getAttribute('aria-expanded')]`, expect: [['0:WCW-1', '0:WCW-5', '1:WCW-6'], 'false'], shot: '02b-list-collapsed.png' }),
    W({ name: '접어도 열 너비는 그대로다', js: listWidths, expect: LIST_WIDTHS }),
    W({ name: '(모두 접기)', js: `t.click('[data-action=toggle-all]')` }),
    W({ name: '모두 접으면 최상위 이슈만 남고 단추가 "모두 펼치기"로 바뀐다', js: `[${listTree}, t.q('[data-action=toggle-all]').textContent]`, expect: [['0:WCW-1', '0:WCW-5'], '모두 펼치기'] }),
    W({ name: '(모두 펼치기)', js: `t.click('[data-action=toggle-all]')` }),
    W({ name: '모두 펼치면 전부 다시 나온다', js: `${listKeys}`, expect: ['WCW-1', 'WCW-2', 'WCW-3', 'WCW-4', 'WCW-5', 'WCW-6'] }),
    W({ name: '(제목 검색: 아이콘)', js: `t.set('[name=issueSearch]', '아이콘')` }),
    W({ name: '계층 보기의 검색은 맞는 이슈와 그 상위 이슈(흐리게)를 함께 보여 주고, 건수는 맞는 이슈만 센다', js: `[${listTree}, t.all('.list-table .context-row').map((r) => r.dataset.key), t.text('.filter-count'), t.q('[data-action=toggle-all]').disabled]`, expect: [['0:WCW-5', '1:WCW-6'], ['WCW-5'], ['1 / 6건'], true], shot: '02c-list-tree-search.png' }),
    W({ name: '(검색 해제 후 계층 보기를 끈다)', js: `(t.set('[name=issueSearch]', ''), t.click('[data-action=toggle-tree]'))` }),
    W({ name: '계층 보기를 끄면 계층 없이 키 순서로 나오고 접기 단추가 없다', js: `[${listTree}, t.all('.list-table .tree-toggle').length, t.all('[data-action=toggle-all]').length]`, expect: [['0:WCW-1', '0:WCW-2', '0:WCW-3', '0:WCW-4', '0:WCW-5', '0:WCW-6'], 0, 0], shot: '02d-list-flat.png' }),
    W({ name: '(기한 열 머리를 눌러 정렬)', js: `t.click('[data-sort=dueDate]')` }),
    W({ name: '기한순으로 정렬되고 기한 없는 이슈는 뒤로 간다', js: `${listKeys}`, expect: ['WCW-4', 'WCW-3', 'WCW-5', 'WCW-1', 'WCW-2', 'WCW-6'] }),
    W({ name: '(한 번 더 눌러 내림차순)', js: `t.click('[data-sort=dueDate]')` }),
    W({ name: '내림차순에서도 기한 없는 이슈는 뒤에 있다', js: `${listKeys}.slice(0, 3)`, expect: ['WCW-5', 'WCW-3', 'WCW-4'] }),
    W({ name: '(키 순서로 복귀)', js: `t.click('[data-sort=key]')` }),
    W({ name: '제목 검색', js: `t.set('[name=issueSearch]', '보기')` }),
    W({ name: '검색 결과만 표시된다', js: `[${listKeys}, t.text('.filter-count')]`, expect: [['WCW-2', 'WCW-3'], ['2 / 6건']] }),
    W({ name: '(상태 필터: 진행 중)', js: `t.set('[name=filterStatus]', 'doing')` }),
    W({ name: '검색과 상태 필터가 함께 적용된다', js: `${listKeys}`, expect: ['WCW-3'], shot: '03-list-filter.png' }),
    W({ name: '검색·필터로 행이 바뀌어도 열 너비가 그대로다', js: listWidths, expect: LIST_WIDTHS }),
    W({ name: '(필터 해제)', js: `(t.set('[name=issueSearch]', ''), t.set('[name=filterStatus]', ''))` }),
    W({ name: '(우선순위 필터: 높음)', js: `t.set('[name=filterPriority]', 'high')` }),
    W({ name: '우선순위로 거를 수 있다', js: `${listKeys}`, expect: ['WCW-4'] }),
    W({ name: '(필터 해제 후 WBS 보기로 전환)', js: `(t.set('[name=filterPriority]', ''), t.click(t.byText('WBS')))` }),
    W({ name: 'WBS 번호와 계층 순서로 이슈가 표시된다', js: wbs, expect: ['1 WCW-1', '1.1 WCW-2', '1.2 WCW-3', '1.3 WCW-4', '2 WCW-5', '2.1 WCW-6'], shot: '04-wbs.png' }),
    W({ name: '하위가 있는 이슈는 하위로부터 계산한 진척도를 보여 준다', js: `t.text('.wbs-progress')`, expect: ['33%', '0%'] }),

    W({ name: 'WCW-4 를 위로 옮긴다', js: `t.click('[aria-label="WCW-4 위로"]')` }),
    W({ name: '형제 안에서 순서가 바뀌고 번호가 다시 매겨진다', js: wbs, expect: ['1 WCW-1', '1.1 WCW-2', '1.2 WCW-4', '1.3 WCW-3', '2 WCW-5', '2.1 WCW-6'] }),

    W({ name: 'WCW-3 에 하위 이슈 추가', js: `t.click('[aria-label="WCW-3 하위 추가"]')` }),
    W({ name: '유형은 하위 일감, 상위는 WCW-3 으로 채워진다', js: `[t.q('[name=type]').value, t.q('[name=parentId]').selectedOptions[0].textContent]`, expect: ['subtask', 'WCW-3 주간 보기'] }),
    W({ name: '(제목·추정 시간 입력)', js: `(t.set('[name=title]', '시간 눈금'), t.set('[name=estimateHours]', '3'))`, shot: '05-add-child.png' }),
    W({ name: '(저장)', js: `(t.q('.issue-dialog').requestSubmit(), true)` }),
    W({ name: '새 이슈가 WCW-3 아래 1.3.1 로 들어간다', js: wbs, expect: ['1 WCW-1', '1.1 WCW-2', '1.2 WCW-4', '1.3 WCW-3', '1.3.1 WCW-7', '2 WCW-5', '2.1 WCW-6'] }),
    W({ name: '추정 시간이 진척도 가중치로 쓰인다(1/6 → 17%)', js: `t.text('.header-progress-text')`, expect: ['1/4 · 17%'] }),

    W({ name: '하위 일감(WCW-6)을 연다', js: `t.click('.wbs-row[data-key="WCW-6"] .wbs-title')` }),
    W({ name: '상위 이슈는 유형 구조가 허용하는 이슈만 고를 수 있다(하위 일감: 에픽·일감, 버그 제외)', js: parentOptions, expect: ['WCW-1', 'WCW-2', 'WCW-3', 'WCW-5'] }),
    W({ name: '(유형을 일감으로 바꿔 본다)', js: `t.set('[name=type]', 'task')` }),
    W({ name: '유형을 바꾸면 후보가 에픽으로 바뀌고 맞지 않는 상위는 풀린다', js: `[${parentOptions}, t.q('[name=parentId]').value]`, expect: [['WCW-1'], ''] }),
    W({ name: '(취소)', js: `t.click(t.byText('취소'))` }),

    W({ name: '표에서 WCW-7 상태를 완료로 바꾼다', js: `t.set('[aria-label="WCW-7 상태"]', 'done')` }),
    W({ name: '진척도가 바로 갱신된다(4/6 → 67%)', js: `[t.text('.header-progress-text'), t.text('.wbs-progress')]`, expect: [['2/4 · 67%'], ['80%', '100%', '0%']] }),
    { name: '위젯 브리핑에도 바로 반영된다(창 사이 갱신)', js: `t.text('.brief-progress-text')[0]`, expect: '2/4 · 67%' },

    W({ name: '보드로 전환', js: `t.click(t.byText('보드'))` }),
    W({ name: '상태별 열에 카드가 나뉜다(에픽 제외)', js: columns, expect: ['백로그 0', '할 일 3', '진행 중 1', '완료 2'], shot: '06-board.png' }),
    W({ name: 'WCW-6 을 백로그로 옮긴다', js: `t.click('[aria-label="WCW-6 백로그(으)로"]')` }),
    W({ name: '백로그 열로 가고, 진척도 계산에서 빠진다(2/4 → 2/3)', js: `[${columns}, t.text('.header-progress-text')]`, expect: [['백로그 1', '할 일 2', '진행 중 1', '완료 2'], ['2/3 · 80%']], shot: '06b-board-backlog.png' }),
    W({ name: 'WCW-6 을 다시 할 일로 옮긴다(개발 결정)', js: `t.click('[aria-label="WCW-6 할 일(으)로"]')` }),
    W({ name: '할 일로 돌아오고 진척도에 다시 들어간다', js: `[${columns}, t.text('.header-progress-text')]`, expect: [['백로그 0', '할 일 3', '진행 중 1', '완료 2'], ['2/4 · 67%']] }),
    W({ name: 'WCW-4 를 진행 중으로 옮긴다', js: `t.click('[aria-label="WCW-4 진행 중(으)로"]')` }),
    W({ name: '카드가 옆 열로 이동한다', js: columns, expect: ['백로그 0', '할 일 2', '진행 중 2', '완료 2'] }),
    { name: '위젯 브리핑에서 지연 이슈(WCW-4)를 완료 처리한다', js: `t.click('.brief-overdue input[type=checkbox]')` },
    W({ name: '위젯에서 바꾼 내용이 일감 관리 창에 바로 반영된다', js: columns, expect: ['백로그 0', '할 일 2', '진행 중 1', '완료 3'], shot: '07-board-after-widget.png' }),
    { name: '위젯 달력에도 완료로 표시된다', js: `t.all('.ev-done').map((e) => e.title.split(' ')[0]).includes('WCW-4')`, expect: true, shot: '08-widget.png' },

    W({ name: '프로젝트 설정 열기', js: `t.click(t.byText('프로젝트 설정'))` }),
    W({ name: '키는 바꿀 수 없다', js: `[t.q('[name=projectKey]').value, t.q('[name=projectKey]').disabled]`, expect: ['WCW', true] }),
    W({ name: '(이름·종료 목표일 변경)', js: `(t.set('[name=projectName]', '위젯 개발 2차'), t.set('[name=projectEnd]', ${js(day(20))}))`, shot: '09-project-settings.png' }),
    W({ name: '(저장)', js: `(t.q('.project-dialog').requestSubmit(), true)` }),
    W({ name: '이름과 남은 기간이 바뀐다', js: `[t.q('.project-header h1').textContent, t.text('.header-dday')]`, expect: ['위젯 개발 2차', ['D-20']] }),
    { name: '위젯 브리핑의 프로젝트 이름도 바뀐다', js: `t.text('.brief-project-name')[0]`, expect: '위젯 개발 2차' },

    W({ name: '프로젝트 추가 열기', js: `t.click('.side-add')` }),
    W({ name: '(이미 있는 키 입력)', js: `(t.set('[name=projectName]', '운영'), t.set('[name=projectKey]', 'doc'))` }),
    W({ name: '쓰고 있는 키로는 만들 수 없다', js: `[t.byText('추가').disabled, t.text('.project-dialog .hint')]`, expect: [true, ['이미 사용 중인 키입니다.']] }),
    W({ name: '(다른 키로 추가)', js: `(t.set('[name=projectKey]', 'ops'), t.q('.project-dialog').requestSubmit(), true)` }),
    W({ name: '새 프로젝트가 목록에 생기고 선택된다', js: `[${sideNames}, t.q('.project-header h1').textContent]`, expect: [['위젯 개발 2차', '문서 정리', '운영'], '운영'] }),
    W({ name: '(WBS 보기로 전환)', js: `t.click(t.byText('WBS'))` }),
    W({ name: '(이슈 추가)', js: `t.click(t.byText('이슈 추가'))` }),
    W({ name: '(제목 입력 후 저장)', js: `(t.set('[name=title]', '모니터링 설정'), t.q('.issue-dialog').requestSubmit(), true)` }),
    W({ name: '새 프로젝트의 첫 이슈 키는 OPS-1', js: wbs, expect: ['1 OPS-1'] }),

    W({ name: '"문서 정리" 프로젝트 선택', js: `t.click(t.all('.side-project')[1])` }),
    W({ name: '(프로젝트 설정)', js: `t.click(t.byText('프로젝트 설정'))` }),
    W({ name: '(프로젝트 삭제)', js: `t.click(t.byText('프로젝트 삭제'))` }),
    W({ name: '함께 지워지는 이슈 수를 알리고 한 번 더 확인한다', js: `t.text('.project-dialog .danger-text')`, expect: ['프로젝트와 이슈 1개가 모두 삭제되며 되돌릴 수 없습니다.'], shot: '10-delete-confirm.png' }),
    W({ name: '(삭제 확인)', js: `t.click(t.byText('삭제 확인'))` }),
    W({ name: '프로젝트가 사라지고 전체 현황으로 돌아간다', js: `[${sideNames}, t.q('.project-header h1').textContent, t.text('.overview-issues .key').includes('DOC-1')]`, expect: [['위젯 개발 2차', '운영'], '전체 현황', false], shot: '11-overview-final.png' })
  ]

  const afterRestart = [
    { name: '재시작 후 "일감" 버튼을 누른다', js: `t.click(t.byText('일감'))` },
    W({ name: '재시작 후에도 프로젝트가 유지된다', js: sideNames, expect: ['위젯 개발 2차', '운영'] }),
    W({ name: '(프로젝트 선택 후 WBS 보기)', js: `(t.click(t.all('.side-project')[0]), true)` }),
    W({ name: '(WBS)', js: `t.click(t.byText('WBS'))` }),
    W({ name: '재시작 후에도 순서·상위·상태가 유지된다', js: `[${wbs}, t.text('.header-progress-text')]`, expect: [['1 WCW-1', '1.1 WCW-2', '1.2 WCW-4', '1.3 WCW-3', '1.3.1 WCW-7', '2 WCW-5', '2.1 WCW-6'], ['3/4 · 83%']], shot: '12-after-restart.png' })
  ]

  return {
    seed,
    runs: [
      { label: 'main', steps: main },
      { label: 'restart', steps: afterRestart }
    ],
    checkSaved: (saved) => {
      const added = saved.issues.find((i) => i.key === 'WCW-7')
      return {
        name: '저장 파일: 프로젝트 삭제 시 이슈도 지워지고, 새 이슈의 상위·추정 시간이 저장된다',
        value: [saved.projects.map((p) => p.key), saved.issues.map((i) => i.key).sort(), added.parentId, added.estimateHours, added.type],
        expect: [['WCW', 'OPS'], ['OPS-1', 'WCW-1', 'WCW-2', 'WCW-3', 'WCW-4', 'WCW-5', 'WCW-6', 'WCW-7'], 'i3', 3, 'subtask']
      }
    }
  }
}
