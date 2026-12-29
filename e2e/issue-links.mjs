// 유형 구조 설정과 이슈 연결 시나리오.  실행: npm run e2e -- issue-links [결과 폴더]
// 일감 관리 창에서 유형별 하위 구조를 바꿔 보고, 차단·중복·관련 연결이 상태 변경과 진척도에 미치는 영향을 확인한다.
export default function scenario() {
  const issue = (id, key, type, title, over) => ({
    id, projectId: 'p1', key, type, title, status: 'todo', priority: 'medium', createdAt: '', updatedAt: '', ...over
  })
  const seed = {
    window: { x: 80, y: 40, width: 1000, height: 820 },
    projects: [
      { id: 'p1', key: 'WCW', name: '위젯 개발', color: '#0b8043', visible: true, nextNumber: 6 },
      { id: 'p2', key: 'DOC', name: '문서 정리', color: '#8e24aa', visible: true, nextNumber: 2 }
    ],
    issues: [
      issue('i1', 'WCW-1', 'epic', '달력 기능'),
      issue('i2', 'WCW-2', 'task', '설계', { parentId: 'i1' }),
      issue('i3', 'WCW-3', 'task', '구현', { parentId: 'i1' }),
      issue('i4', 'WCW-4', 'bug', '시간 표시 오류', { parentId: 'i1' }),
      issue('i5', 'WCW-5', 'task', '구현(다시 등록됨)'),
      issue('d1', 'DOC-1', 'task', '사용 설명서', { projectId: 'p2' })
    ]
  }

  const W = (step) => ({ ...step, window: 'issues' })
  const wbs = `t.all('.wbs-row').map((r) => r.querySelector('.wbs-no').textContent + ' ' + r.dataset.key)`
  const canAdd = `t.all('.wbs-row').filter((r) => r.querySelector('[aria-label$="하위 추가"]')).map((r) => r.dataset.key)`
  const row = (key) => `t.q('.issue-tr[data-key="${key}"]')`
  const open = (key) => `t.click(${row(key)}.querySelector('.row-title'))`
  const badges = (key) => `[...${row(key)}.querySelectorAll('.badge')].map((b) => b.textContent.trim())`
  const statusOf = (key) => `${row(key)}.querySelector('.status-select').value`
  const setStatus = (key, status) => `t.set(${row(key)}.querySelector('.status-select'), '${status}')`
  const parentOptions = `[...t.q('[name=parentId]').options].filter((o) => o.value).map((o) => o.textContent.split(' ')[0]).sort()`
  const checked = (parent) => `t.all('.hierarchy-table tr[data-parent=${parent}] input').filter((c) => c.checked).map((c) => c.name.split('-')[2])`
  const linkRows = `t.all('.link-row').map((r) => r.dataset.relation + ' ' + r.dataset.key)`
  const addLink = (relation, targetId) => `(t.set('[name=linkRelation]', '${relation}'), t.set('[name=linkTarget]', '${targetId}'), t.click('[name=linkAdd]'))`
  const progress = `t.text('.header-progress-text')`
  const cancel = `t.click(t.byText('취소'))`
  const save = `t.click(t.byText('저장'))`

  const main = [
    { name: '위젯의 "일감" 버튼을 누른다', js: `t.click(t.byText('일감'))` },
    W({ name: '(프로젝트 선택 → WBS)', js: `(t.click(t.all('.side-project')[0]), true)` }),
    W({ name: '(WBS 탭)', js: `t.click(t.byText('WBS'))` }),
    W({ name: '기본 구조: 버그에는 하위 추가 버튼이 없다', js: canAdd, expect: ['WCW-1', 'WCW-2', 'WCW-3', 'WCW-5'], shot: '01-wbs-default.png' }),
    W({ name: '(일감 WCW-3 을 연다)', js: open('WCW-3') }),
    W({ name: '기본 구조: 일감의 상위로는 에픽만 고를 수 있다', js: parentOptions, expect: ['WCW-1'] }),
    W({ name: '(취소)', js: cancel }),

    W({ name: '"유형 구조"를 연다', js: `t.click('.side-hierarchy')` }),
    W({ name: '기본값이 표시된다(에픽: 에픽 외 전부, 스토리: 일감·버그·하위 일감, 일감: 하위 일감, 버그·하위 일감: 없음)', js: `[${checked('epic')}, ${checked('story')}, ${checked('task')}, ${checked('bug')}, ${checked('subtask')}]`, expect: [['story', 'task', 'bug', 'subtask'], ['task', 'bug', 'subtask'], ['subtask'], [], []], shot: '02-hierarchy-default.png' }),
    W({ name: '(버그 아래 하위 일감, 일감 아래 일감을 허용한다)', js: `(t.click('[name=h-bug-subtask]'), t.click('[name=h-task-task]'), true)`, shot: '03-hierarchy-custom.png' }),
    W({ name: '(저장)', js: save }),
    W({ name: '바꾼 구조: 버그에도 하위 추가 버튼이 생긴다', js: canAdd, expect: ['WCW-1', 'WCW-2', 'WCW-3', 'WCW-4', 'WCW-5'] }),
    W({ name: '(일감 WCW-3 을 연다)', js: open('WCW-3') }),
    W({ name: '바꾼 구조: 일감의 상위로 다른 일감도 고를 수 있다', js: parentOptions, expect: ['WCW-1', 'WCW-2', 'WCW-5'] }),
    W({ name: '(상위를 WCW-2 로 바꿔 저장)', js: `(t.set('[name=parentId]', 'i2'), ${save})`, wait: 300 }),
    W({ name: '일감 아래에 일감이 들어간다', js: wbs, expect: ['1 WCW-1', '1.1 WCW-2', '1.1.1 WCW-3', '1.2 WCW-4', '2 WCW-5'], shot: '04-wbs-custom.png' }),

    W({ name: '(유형 구조를 기본값으로 되돌린다)', js: `(t.click('.side-hierarchy'), true)` }),
    W({ name: '(기본값)', js: `t.click(t.byText('기본값'))` }),
    W({ name: '(저장)', js: save, wait: 300 }),
    W({ name: '맞지 않게 된 연결은 지우지 않고 최상위에 오류로 표시한다', js: `[${wbs}, ${badges('WCW-3')}]`, expect: [['1 WCW-1', '1.1 WCW-2', '1.2 WCW-4', '2 WCW-3', '3 WCW-5'], ['상위 연결 오류']], shot: '05-wbs-detached.png' }),

    W({ name: '(목록 탭)', js: `t.click(t.byText('목록'))` }),
    W({ name: '(WCW-3 을 연다)', js: open('WCW-3') }),
    W({ name: '연결 종류 선택지', js: `t.text('[name=linkRelation] option')`, expect: ['차단됨', '차단함', '다음의 중복', '관련됨'] }),
    W({ name: '(WCW-3 은 WCW-2 에 차단됨)', js: addLink('blocked-by', 'i2'), wait: 300 }),
    W({ name: '연결이 표시되고, 차단된 동안 진행 중·완료를 고를 수 없다(백로그·할 일은 가능)', js: `[${linkRows}, [...t.q('[name=status]').options].map((o) => o.disabled), t.text('.link-blocked').length]`, expect: [['blocked-by WCW-2'], [false, false, true, true], 1], shot: '06-blocked-dialog.png' }),
    W({ name: '설명 칸은 8줄이고, 연결이 있어도 대화상자가 창 안에 들어온다', js: `(() => { const d = t.q('.issue-dialog'); const a = t.q('.issue-dialog [name=description]'); return [a.rows, a.clientHeight >= 8 * parseFloat(getComputedStyle(a).lineHeight), d.getBoundingClientRect().bottom <= window.innerHeight] })()`, expect: [8, true, true] }),
    W({ name: '서로를 차단하는 연결은 고를 수 없다(차단함 대상에 WCW-2 가 없다)', js: `(t.set('[name=linkRelation]', 'blocks'), [...t.q('[name=linkTarget]').options].map((o) => o.value).includes('i2'))`, expect: false }),
    W({ name: '(취소)', js: cancel }),
    W({ name: '목록에 차단됨 배지가 붙는다', js: badges('WCW-3'), expect: ['차단됨'], shot: '07-list-blocked.png' }),
    W({ name: '(목록에서 WCW-3 을 진행 중으로 바꿔 본다)', js: setStatus('WCW-3', 'doing'), wait: 300 }),
    W({ name: '상태는 바뀌지 않고 이유가 알림으로 뜬다', js: `[${statusOf('WCW-3')}, t.text('.error-notice-text').some((x) => x.includes('차단됨') && x.includes('WCW-2'))]`, expect: ['todo', true], shot: '08-blocked-notice.png' }),
    W({ name: '(알림 닫기, WCW-2 완료)', js: `(t.all('.error-notice .btn').forEach((b) => b.click()), ${setStatus('WCW-2', 'done')})`, wait: 300 }),
    W({ name: '차단 이슈가 끝나면 배지가 사라지고 진행할 수 있다', js: `(${setStatus('WCW-3', 'doing')}, ${badges('WCW-3')})`, expect: [], wait: 300 }),
    W({ name: '(WCW-3 이 진행 중이 됐다)', js: `[${statusOf('WCW-3')}, ${progress}]`, expect: ['doing', ['1/4 · 25%']] }),

    W({ name: '(WCW-5 를 연다)', js: open('WCW-5') }),
    W({ name: '(WCW-5 는 WCW-3 의 중복)', js: addLink('duplicates', 'i3'), wait: 300 }),
    W({ name: '(취소)', js: cancel }),
    W({ name: '중복은 진척도에서 빠지고 배지가 붙는다', js: `[${progress}, ${badges('WCW-5')}]`, expect: [['1/3 · 33%'], ['중복']] }),
    W({ name: '(원본 WCW-3 을 완료한다)', js: setStatus('WCW-3', 'done'), wait: 300 }),
    W({ name: '원본이 끝나면 중복도 함께 완료된다', js: `[${statusOf('WCW-5')}, ${progress}]`, expect: ['done', ['2/3 · 67%']], shot: '09-duplicate-closed.png' }),

    W({ name: '(WCW-4 를 연다)', js: open('WCW-4') }),
    W({ name: '다른 프로젝트의 이슈도 연결할 수 있다(프로젝트 키 표시)', js: `(t.set('[name=linkRelation]', 'relates'), [...t.q('[name=linkTarget]').options].map((o) => o.textContent.trim()).filter((x) => x.startsWith('DOC')))`, expect: ['DOC-1 사용 설명서 (DOC)'] }),
    W({ name: '(DOC-1 과 관련됨)', js: addLink('relates', 'd1'), wait: 300 }),
    W({ name: '관련됨 연결이 표시된다', js: linkRows, expect: ['relates DOC-1'], shot: '10-relates.png' }),
    W({ name: '(연결 해제)', js: `t.click('.link-row .icon-btn')`, wait: 300 }),
    W({ name: '해제하면 사라진다', js: linkRows, expect: [] }),
    W({ name: '(취소)', js: cancel })
  ]
  return {
    seed,
    runs: [{ label: 'main', steps: main }],
    checkSaved: (saved) => ({
      name: '저장 파일: 연결 두 개와 기본 유형 구조, 중복 이슈의 완료가 남아 있다',
      value: [saved.links.map((l) => `${l.type} ${l.fromId}>${l.toId}`).sort(), saved.settings.issueHierarchy.bug, saved.issues.find((i) => i.id === 'i5').status],
      expect: [['blocks i2>i3', 'duplicates i5>i3'], [], 'done']
    })
  }
}
