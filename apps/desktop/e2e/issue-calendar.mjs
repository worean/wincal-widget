// 일감 → 달력 연동 시나리오.  실행: npm run e2e -- issue-calendar [결과 폴더]
export default function scenario({ day }) {
  // 일반 일정과 이슈가 함께 보이는지 확인하기 위한 로컬 일정
  const seed = {
    // 한 칸에 일정 5줄이 들어가도록 창을 넉넉하게 잡는다(작으면 "+N개 더보기"로 접힌다).
    window: { x: 80, y: 40, width: 1000, height: 820 },
    events: [
      { id: 'e1', calendarId: 'local', title: '주간 회의', allDay: false, start: `${day(0)}T10:00`, end: `${day(0)}T11:00` },
      { id: 'e2', calendarId: 'local', title: '워크숍', allDay: true, start: day(-1), end: day(1), color: '#8e24aa' }
    ]
  }

  /** 일감 관리 창에서 실행하는 단계(프로젝트·이슈 등록은 별도 창에서 한다) */
  const W = (step) => ({ ...step, window: 'issues' })

  const addIssue = (n, { title, type, start, due }) => [
    W({ name: `이슈 ${n}: 추가 대화상자 열기`, js: `t.click(t.byText('이슈 추가'))` }),
    W({
      name: `이슈 ${n}: 입력 (${title})`,
      js: `(t.set('[name=title]', ${JSON.stringify(title)}), t.set('[name=type]', '${type}'),
            ${start ? `t.set('[name=startDate]', '${start}'),` : ''} t.set('[name=dueDate]', '${due}'))`,
      ...(n === 1 ? { shot: '04-issue-dialog.png' } : {})
    }),
    W({ name: `이슈 ${n}: 저장`, js: `(t.q('.issue-dialog').requestSubmit(), true)` })
  ]

  const issueKeys = `t.text('.issue-tr td.key:first-child')`
  const calendarKeys = `t.text('.ev-issue .ev-key').filter((k, i, a) => a.indexOf(k) === i).sort()`
  const toggleVisible = [
    W({ name: '(프로젝트 설정 열기)', js: `t.click(t.byText('프로젝트 설정'))` }),
    W({ name: '(달력에 이슈 표시 전환 후 저장)', js: `(t.click('[name=projectVisible]'), t.q('.project-dialog').requestSubmit(), true)` })
  ]

  const main = [
    { name: '시작: 이슈 없는 달력(로컬 일정만 표시)', js: `t.all('.ev-issue').length`, expect: 0, shot: '01-month-before.png' },
    { name: '위젯의 "일감" 버튼으로 일감 관리 창 열기', js: `t.click(t.byText('일감'))` },
    W({ name: '(빈 일감 관리 창)', js: `t.q('.project-header h1').textContent`, expect: '전체 현황', shot: '02-issue-window-empty.png' }),
    W({ name: '프로젝트 추가 열기', js: `t.click('.side-add')` }),
    W({ name: '프로젝트 입력 후 추가', js: `(t.set('[name=projectName]', '위젯 개발'), t.set('[name=projectKey]', 'wcw'), t.q('.project-dialog').requestSubmit(), true)` }),
    W({ name: '프로젝트가 생기고 키는 대문자로 저장된다', js: `[t.text('.side-project .side-name'), t.q('.project-header h1').textContent, t.q('.project-header .dim').textContent]`, expect: [['위젯 개발'], '위젯 개발', 'WCW'], shot: '03-project-added.png' }),

    ...addIssue(1, { title: '로그인 화면 구현', type: 'task', start: day(-1), due: day(1) }),
    W({ name: '이슈 키 WCW-1 이 자동 부여된다', js: issueKeys, expect: ['WCW-1'] }),
    ...addIssue(2, { title: '결제 오류 수정', type: 'bug', due: day(0) }),
    ...addIssue(3, { title: '릴리스 노트 작성', type: 'story', start: day(1), due: day(2) }),
    W({ name: '이슈 3건이 목록에 표시된다', js: `${issueKeys}.sort()`, expect: ['WCW-1', 'WCW-2', 'WCW-3'], shot: '05-issue-list.png' }),

    { name: '일감 관리 창에서 등록한 이슈 3건이 위젯 달력에 일정과 함께 표시된다', js: calendarKeys, expect: ['WCW-1', 'WCW-2', 'WCW-3'], shot: '06-month-with-issues.png' },
    {
      name: '기간이 있는 이슈(WCW-1, 3일)는 3일에 걸친 카드로 표시된다',
      js: `t.all('.ev-issue').filter((e) => e.title.startsWith('WCW-1 ')).reduce((n, e) => {
             const [a, b] = getComputedStyle(e).gridColumn.split('/').map((v) => parseInt(v)); return n + b - a }, 0)`,
      expect: 3
    },
    { name: '기한만 있는 이슈(WCW-2)는 하루짜리 카드로 표시된다',
      js: `t.all('.ev-issue').filter((e) => e.title.startsWith('WCW-2 ')).map((e) => {
             const [a, b] = getComputedStyle(e).gridColumn.split('/').map((v) => parseInt(v)); return b - a })`,
      expect: [1] },
    { name: '로컬 일정도 그대로 표시된다', js: `t.text('.ev:not(.ev-issue):not(.more) .ev-title').filter((k, i, a) => a.indexOf(k) === i).sort()`, expect: ['워크숍', '주간 회의'] },

    { name: '주간 달력으로 전환', js: `t.click(t.byText('주'))` },
    { name: '주간 종일 영역에 이슈가 표시된다', js: `t.all('.week-allday .ev-issue').length > 0`, expect: true, shot: '07-week-with-issues.png' },
    { name: '월간 달력으로 복귀', js: `t.click(t.byText('월'))` },

    { name: '달력의 이슈 카드(WCW-2) 클릭', js: `t.click(t.all('.ev-issue').find((e) => e.title.startsWith('WCW-2 ')))` },
    { name: '일정 편집이 아니라 이슈 상세가 위젯에서 열린다', js: `[t.text('.issue-dialog .dialog-title'), t.q('[name=title]').value]`, expect: [['WCW-2'], '결제 오류 수정'], shot: '08-issue-opened-from-calendar.png' },
    { name: '상태를 완료로 변경 후 저장', js: `(t.set('[name=status]', 'done'), t.q('.issue-dialog').requestSubmit(), true)` },
    { name: '완료된 이슈는 달력에서 흐리게(취소선) 표시된다', js: `t.all('.ev-done').map((e) => e.title.split(' ')[0])`, expect: ['WCW-2'], shot: '09-issue-done.png' },
    W({ name: '위젯에서 완료한 이슈가 일감 관리 창에도 완료로 표시된다', js: `t.all('.issue-tr.status-done').map((r) => r.dataset.key)`, expect: ['WCW-2'] }),

    ...toggleVisible,
    { name: '프로젝트의 달력 표시를 끄면 이슈가 사라지고 로컬 일정은 남는다', js: `[t.all('.ev-issue').length, t.all('.ev:not(.ev-issue):not(.more)').length > 0]`, expect: [0, true], shot: '10-project-hidden.png' },
    ...toggleVisible,
    { name: '다시 켜면 이슈가 돌아온다', js: calendarKeys, expect: ['WCW-1', 'WCW-2', 'WCW-3'] },

    W({ name: '이슈 WCW-3 열기', js: `t.click('.issue-tr[data-key="WCW-3"] .row-title')` }),
    W({ name: '이슈 WCW-3 삭제', js: `t.click(t.byText('삭제', '.issue-dialog button'))` }),
    W({ name: '삭제된 이슈는 목록에서 사라진다', js: `${issueKeys}.sort()`, expect: ['WCW-1', 'WCW-2'] }),
    { name: '삭제된 이슈는 달력에서도 사라진다', js: calendarKeys, expect: ['WCW-1', 'WCW-2'] },
    ...addIssue(4, { title: '배포 점검', type: 'task', due: day(2) }),
    W({ name: '삭제한 번호는 재사용하지 않는다(새 이슈는 WCW-4)', js: `${issueKeys}.sort()`, expect: ['WCW-1', 'WCW-2', 'WCW-4'], shot: '11-issue-list-final.png' }),
    { name: '(최종 달력)', js: calendarKeys, expect: ['WCW-1', 'WCW-2', 'WCW-4'], shot: '12-month-final.png' }
  ]

  const afterRestart = [
    { name: '재시작 후에도 이슈가 달력에 표시된다', js: calendarKeys, expect: ['WCW-1', 'WCW-2', 'WCW-4'], shot: '13-after-restart.png' },
    { name: '재시작 후에도 완료 상태가 유지된다', js: `t.all('.ev-done').map((e) => e.title.split(' ')[0])`, expect: ['WCW-2'] }
  ]

  return {
    seed,
    runs: [
      { label: "main", steps: main },
      { label: "restart", steps: afterRestart }
    ],
    // 이슈가 로컬 파일에 남고, 일정(events)에는 섞여 저장되지 않아야 한다.
    checkSaved: (saved) => ({
      name: "저장 파일: 이슈 3건이 저장되고 일정 목록에는 이슈가 섞이지 않는다",
      value: [saved.issues.map((i) => i.key).sort(), saved.events.map((e) => e.id).sort(), saved.projects[0].nextNumber],
      expect: [["WCW-1", "WCW-2", "WCW-4"], ["e1", "e2"], 5]
    })
  }
}
