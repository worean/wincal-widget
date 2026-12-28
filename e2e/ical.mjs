// iCal 캘린더 추가·표시·새로고침 시나리오.  실행: npm run e2e -- ical [결과 폴더]
// 로컬 .ics 파일을 캘린더로 추가한다(주소로 받는 경로는 단위 테스트 ics.test.ts 가 로컬 서버로 확인한다).
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

export default function scenario({ day, filesDir }) {
  const d = (offset) => day(offset).replaceAll('-', '')
  const event = (uid, lines) => ['BEGIN:VEVENT', `UID:${uid}`, ...lines, 'END:VEVENT']
  const calendar = (extra = []) =>
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//wincal//e2e//KO',
      'X-WR-CALNAME:팀 캘린더',
      // 시간대 표기가 없는(floating) 시각을 써서 실행하는 PC의 시간대와 무관하게 한다.
      ...event('meeting', ['SUMMARY:팀 회의', `DTSTART:${d(0)}T150000`, `DTEND:${d(0)}T160000`]),
      ...event('trip', ['SUMMARY:출장', `DTSTART;VALUE=DATE:${d(1)}`, `DTEND;VALUE=DATE:${d(3)}`]),
      ...event('standup', ['SUMMARY:주간 스탠드업', `DTSTART:${d(-14)}T093000`, `DTEND:${d(-14)}T094500`, 'RRULE:FREQ=WEEKLY']),
      // 지원하지 않는 반복 규칙(매월 둘째 화요일): 첫 발생만 표시하고 경고가 나와야 한다.
      ...event('monthly', ['SUMMARY:월례 보고', `DTSTART:${d(-40)}T100000`, `DTEND:${d(-40)}T110000`, 'RRULE:FREQ=MONTHLY;BYDAY=2TU']),
      ...extra,
      'END:VCALENDAR'
    ].join('\r\n')

  const icsPath = join(filesDir, 'team.ics')
  const v1 = calendar()
  const v2 = calendar(event('added', ['SUMMARY:추가된 일정', `DTSTART:${d(0)}T170000`, `DTEND:${d(0)}T180000`]))
  writeFileSync(icsPath, v1, 'utf8')

  const seed = {
    window: { x: 80, y: 40, width: 1040, height: 840 },
    // 자동 새로고침을 E2E 안에서 확인하려고 주기를 3초로 둔다(설정 화면에서는 1분이 최소).
    settings: { refreshMinutes: 0.05 }
  }

  const js = (v) => JSON.stringify(v)
  const titles = `t.text('.ev-title').filter((k, i, a) => a.indexOf(k) === i)`
  const has = (...names) => `${js(names)}.map((n) => ${titles}.includes(n))`
  const teamRow = `t.all('.cal-row').find((r) => r.textContent.includes('팀 캘린더'))`
  const submitAdd = `(t.q('.cal-form').requestSubmit(), true)`

  const main = [
    { name: '캘린더 패널 열기', js: `t.click(t.byText('캘린더'))` },
    { name: '처음에는 로컬 캘린더만 있다', js: `t.text('.cal-name')`, expect: ['내 캘린더'], shot: '01-calendar-panel.png' },
    // .env 에 클라이언트 정보가 있으면 연결 버튼, 없으면 설정 안내가 나온다. 실제 로그인은 브라우저가 필요해 여기서 하지 않는다.
    {
      name: 'Google 캘린더 구역에 연결 버튼(또는 설정 안내)이 있다',
      js: `[t.text('.google-form .cal-form-title'), Boolean(t.byText('Google 계정 연결')) || t.text('.google-form .hint').some((h) => h.includes('클라이언트 정보가 없습니다'))]`,
      expect: [['Google 캘린더'], true]
    },
    { name: '(Google 연결 버튼 여부)', js: `Boolean(t.byText('Google 계정 연결'))` },

    { name: '없는 파일 경로 입력', js: `t.set('[name=icsSource]', ${js(join(filesDir, 'missing.ics'))})` },
    { name: '(추가 시도)', js: submitAdd, wait: 700 },
    { name: '읽을 수 없는 출처는 사유를 보여 주고 추가하지 않는다', js: `[t.text('.cal-form .cal-error').length, t.text('.cal-name')]`, expect: [1, ['내 캘린더']], shot: '02-add-error.png' },

    { name: '.ics 파일 경로 입력', js: `t.set('[name=icsSource]', ${js(icsPath)})` },
    { name: '(추가)', js: submitAdd, wait: 900 },
    { name: '캘린더가 추가되고 이름은 파일의 캘린더 이름을 쓴다', js: `t.text('.cal-name')`, expect: ['내 캘린더', '팀 캘린더'] },
    { name: '동기화 상태(시각·일정 수)가 표시된다', js: `/동기화 · 일정 \\d+개/.test(${teamRow}.querySelector('.cal-status').textContent)`, expect: true },
    { name: '지원하지 않는 반복 규칙은 경고로 알린다', js: `t.text('.cal-warnings summary')`, expect: ['일부만 표시된 일정 1건'], shot: '03-calendar-added.png' },
    { name: '패널 닫기', js: `t.click(t.byText('닫기'))` },

    { name: '외부 일정이 달력에 표시된다(시간·종일·반복)', js: has('팀 회의', '출장', '주간 스탠드업'), expect: [true, true, true], shot: '04-month-with-ical.png' },
    { name: '매주 반복 일정이 여러 번 표시된다', js: `t.text('.ev-title').filter((x) => x === '주간 스탠드업').length >= 2`, expect: true },
    { name: '여러 날 종일 일정은 2일에 걸친 카드다', js: `t.all('.ev').filter((e) => e.textContent.includes('출장')).reduce((n, e) => { const [a, b] = getComputedStyle(e).gridColumn.split('/').map((v) => parseInt(v)); return n + b - a }, 0)`, expect: 2 },
    { name: '오늘의 외부 일정이 브리핑에도 나온다', js: `['주간 스탠드업', '팀 회의'].map((n) => t.text('.brief-events .brief-title').includes(n))`, expect: [true, true] },

    { name: '외부 일정 카드를 누른다', js: `t.click(t.all('.ev').find((e) => e.textContent.includes('팀 회의')))` },
    { name: '읽기 전용으로 열린다(입력 불가, 저장·삭제 없음)', js: `[t.all('.event-dialog.read-only').length, t.q('.title-input').value, t.q('.title-input').matches(':disabled'), Boolean(t.byText('저장')), Boolean(t.byText('삭제'))]`, expect: [1, '팀 회의', true, false, false], shot: '05-read-only-event.png' },
    { name: '(닫기)', js: `t.click(t.byText('닫기'))` },

    { name: '원본 파일에 일정이 추가된다(아무것도 누르지 않고 대기)', writeFile: { path: icsPath, content: v2 }, wait: 4500 },
    { name: '자동 새로고침으로 새 일정이 나타난다', js: has('추가된 일정'), expect: [true], shot: '06-auto-refreshed.png' },

    { name: '원본 파일이 깨진다', writeFile: { path: icsPath, content: '<html>로그인이 필요합니다</html>' } },
    { name: '캘린더 패널에서 새로고침', js: `(t.click(t.byText('캘린더')), true)` },
    { name: '(새로고침 클릭)', js: `t.click(t.byText('새로고침'))`, wait: 900 },
    { name: '실패 사유가 표시된다', js: `t.text('.cal-row .cal-error').length`, expect: 1, shot: '07-refresh-error.png' },
    { name: '(패널 닫기)', js: `t.click(t.byText('닫기'))` },
    { name: '실패해도 마지막으로 받은 일정은 계속 표시된다', js: has('팀 회의', '추가된 일정'), expect: [true, true] },

    { name: '캘린더 표시 끄기', js: `(t.click(t.byText('캘린더')), true)` },
    { name: '(체크 해제)', js: `t.click(${teamRow}.querySelector('input[type=checkbox]'))` },
    { name: '표시를 끄면 외부 일정이 사라진다', js: has('팀 회의', '출장'), expect: [false, false] },
    { name: '(다시 체크)', js: `t.click(${teamRow}.querySelector('input[type=checkbox]'))` },
    { name: '다시 켜면 돌아온다', js: has('팀 회의'), expect: [true] }
  ]

  const afterRestart = [
    { name: '재시작 직후(원본은 여전히 깨져 있음) 저장해 둔 일정이 표시된다', js: has('팀 회의', '추가된 일정'), expect: [true, true], shot: '08-after-restart-cached.png' },
    { name: '원본 파일이 복구된다', writeFile: { path: icsPath, content: v2 } },
    { name: '캘린더 패널에서 새로고침', js: `(t.click(t.byText('캘린더')), true)` },
    { name: '(새로고침 클릭)', js: `t.click(t.byText('새로고침'))`, wait: 900 },
    { name: '복구되면 오류 표시가 사라진다', js: `t.text('.cal-row .cal-error').length`, expect: 0 },
    { name: '캘린더 삭제', js: `t.click(t.byText('삭제'))` },
    { name: '(삭제 확인)', js: `t.click(t.byText('삭제 확인'))` },
    { name: '삭제하면 목록과 달력에서 사라진다', js: `[t.text('.cal-name'), ${has('팀 회의', '출장')}]`, expect: [['내 캘린더'], [false, false]], shot: '09-removed.png' }
  ]

  return {
    seed,
    runs: [
      { label: 'main', steps: main },
      { label: 'restart', steps: afterRestart }
    ],
    checkSaved: (saved) => ({
      name: '저장 파일: 외부 일정은 로컬 일정 목록에 섞이지 않고, 삭제한 캘린더는 남지 않는다',
      value: [saved.events.length, saved.calendars.map((c) => c.kind)],
      expect: [0, ['local']]
    })
  }
}
