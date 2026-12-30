// 테마·오류 표시 시나리오.  실행: npm run e2e -- theme [결과 폴더]
// 설정에서 라이트/다크를 바꾸면 위젯과 일감 관리 창에 함께 적용되고 재시작 후에도 유지되는지,
// 화면 밖에서 난 오류가 알림으로 표시되는지 확인한다.
export default function scenario({ day }) {
  const W = (s) => ({ ...s, window: 'issues' })
  const issue = (id, key, title, over) => ({
    id, projectId: 'p1', key, type: 'task', title, status: 'todo', priority: 'medium', createdAt: '', updatedAt: '', ...over
  })
  const seed = {
    window: { x: 80, y: 40, width: 1000, height: 820 },
    projects: [{ id: 'p1', key: 'WCW', name: '위젯 개발', color: '#0b8043', visible: true, nextNumber: 4, startDate: day(-10), endDate: day(10) }],
    issues: [
      issue('i1', 'WCW-1', '지연된 작업', { dueDate: day(-2), priority: 'high' }),
      issue('i2', 'WCW-2', '오늘 마감 작업', { status: 'doing', dueDate: day(0) }),
      issue('i3', 'WCW-3', '끝낸 작업', { status: 'done', completedAt: '', dueDate: day(-1) })
    ],
    events: [
      { id: 'e1', calendarId: 'local', title: '워크숍', start: day(0), end: day(2), allDay: true },
      { id: 'e2', calendarId: 'local', title: '치과', start: `${day(0)}T14:00`, end: `${day(0)}T15:00`, allDay: false }
    ]
  }

  // 테마와, 본문 면(surface-200)·글자(ink) 토큰이 실제로 바뀌었는지
  const theme = `(() => { const s = getComputedStyle(document.documentElement); return [document.documentElement.dataset.theme, s.getPropertyValue('--surface-200').trim(), s.getPropertyValue('--ink').trim()] })()`
  const DARK = ['dark', '#1b1f22', '#e6eaed']
  const LIGHT = ['light', '#ffffff', '#1a1f1c']

  const main = [
    { name: '기본 테마는 다크다', js: theme, expect: DARK },
    { name: '설정을 연다', js: `t.click('[aria-label="설정"]')` },
    { name: '설정에 테마 선택이 있다', js: `[...t.q('.settings .segmented').querySelectorAll('button')].map((b) => b.textContent)`, expect: ['다크', '라이트', '시스템'] },
    { name: '라이트를 고른다', js: `t.click(t.byText('라이트'))`, shot: '01-settings-light.png' },
    { name: '위젯이 라이트 테마로 바뀐다', js: theme, expect: LIGHT },
    { name: '설정을 닫는다', js: `t.click(t.byText('닫기'))`, shot: '02-widget-light.png' },
    { name: '(주간 보기)', js: `t.click(t.byText('주'))`, shot: '03-widget-week-light.png' },
    { name: '(월간 복귀)', js: `t.click(t.byText('월'))` },

    { name: '일감 관리 창을 연다', js: `t.click(t.byText('일감'))` },
    W({ name: '일감 관리 창도 라이트 테마로 열린다', js: theme, expect: LIGHT, shot: '04-issues-overview-light.png' }),
    W({ name: '(프로젝트 목록)', js: `t.click('.side-project')`, shot: '05-issues-list-light.png' }),
    W({ name: '(보드)', js: `t.click(t.byText('보드', '.view-tabs button'))`, shot: '06-issues-board-light.png' }),
    W({ name: '(WBS)', js: `t.click(t.byText('WBS', '.view-tabs button'))`, shot: '07-issues-wbs-light.png' }),
    W({ name: '(이슈 추가 대화상자)', js: `t.click(t.byText('이슈 추가'))`, shot: '08-issues-dialog-light.png' }),
    W({ name: '(대화상자 닫기)', js: `t.click(t.byText('취소'))` }),

    { name: '(위젯 설정을 다시 연다)', js: `t.click('[aria-label="설정"]')` },
    { name: '다크로 되돌린다', js: `t.click(t.byText('다크'))` },
    { name: '위젯이 다크로 돌아온다', js: theme, expect: DARK },
    W({ name: '열려 있는 일감 관리 창도 함께 다크로 바뀐다', js: theme, expect: DARK }),
    { name: '다시 라이트로 바꾼다', js: `t.click(t.byText('라이트'))` },
    { name: '(설정을 닫는다)', js: `t.click(t.byText('닫기'))` },
    W({ name: '일감 관리 창이 다시 라이트가 된다', js: theme, expect: LIGHT }),

    { name: '처리되지 않은 오류를 일으킨다', js: `(Promise.reject(new Error('저장 실패 시험')), true)`, wait: 300 },
    { name: '오류 내용이 알림으로 표시된다', js: `t.text('.error-notice-text')`, expect: ['Error: 저장 실패 시험'], shot: '09-error-notice.png' },
    { name: '같은 오류가 또 나도 알림은 하나다', js: `(Promise.reject(new Error('저장 실패 시험')), true)`, wait: 300 },
    { name: '(알림 수)', js: `t.all('.error-notice').length`, expect: 1 },
    { name: '알림을 닫는다', js: `t.click(t.byText('닫기', '.error-notice button'))` },
    { name: '알림이 사라지고 화면은 그대로다', js: `[t.all('.error-notice').length, t.all('.month').length]`, expect: [0, 1] }
  ]

  const afterRestart = [
    { name: '재시작 후에도 라이트 테마가 유지된다', js: theme, expect: LIGHT, shot: '10-after-restart.png' }
  ]

  return {
    seed,
    runs: [
      { label: 'main', steps: main },
      { label: 'restart', steps: afterRestart }
    ],
    checkSaved: (saved) => ({ name: '저장 파일: 테마 설정이 저장된다', value: saved.settings.theme, expect: 'light' })
  }
}
