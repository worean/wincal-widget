# 일감 관리: 달력 연동

> 범위: 등록된 이슈를 달력 위젯에 일정과 함께 표시하는 것 · 접두사: `ICAL` · 관련: [calendar-views.md](calendar-views.md), [issue-tracking.md](issue-tracking.md)

## 추적표

| REQ | 요구사항 | 상태 | 설계 | 코드 | 테스트 |
|---|---|---|---|---|---|
| R-ICAL-01 | 시작일이나 기한이 있는 이슈를 달력에 일정 카드와 함께 표시한다(기간이 있으면 여러 날 카드) | 완료 | D-ICAL-01 | src/shared/issues.ts | issues.test.ts, e2e/issue-calendar.mjs |
| R-ICAL-02 | 이슈는 연결된 Google/iCal/CalDAV 캘린더로 내보내거나 동기화하지 않는다 | 진행 | D-ICAL-02 | src/shared/issues.ts | e2e/issue-calendar.mjs (저장 파일 분리만 검증, 외부 연동 도입 후 재검증) |
| R-ICAL-03 | 달력의 이슈 카드는 일반 일정과 구별되고(이슈 키 표시), 완료된 이슈는 흐리게 표시한다 | 완료 | D-ICAL-01 | src/renderer/src/components/EventBar.tsx | e2e/issue-calendar.mjs |
| R-ICAL-04 | 달력에서 이슈 카드를 누르면 이슈 상세가 열린다 | 완료 | D-ICAL-01 | src/renderer/src/App.tsx | e2e/issue-calendar.mjs |
| R-ICAL-05 | 이슈 표시를 프로젝트별로 켜고 끌 수 있다 | 완료 | D-ICAL-01 | src/renderer/src/components/IssuePanel.tsx | e2e/issue-calendar.mjs |

## 설계 사양

### D-ICAL-01 이슈 → 일정 변환 ← R-ICAL-01, R-ICAL-03, R-ICAL-04, R-ICAL-05

- 변환은 `issuesToEvents`(shared 의 순수 함수) 한 곳에서 하고, renderer 가 로컬 일정과 합쳐 그린다. 변환 결과는 저장하지 않는다(이슈가 원본).
- 색상은 프로젝트 색, 표시 여부는 프로젝트의 `visible`. 별도 캘린더 항목을 만들지 않고 `calendarId` 를 `issues:<프로젝트 id>` 로 둔다.
- 시작일과 기한이 모두 있으면 그 기간의 종일 일정, 하나만 있으면 그 날 하루. 날짜가 없으면 달력에 나오지 않는다. 시작일이 기한보다 늦으면 두 날짜를 바꿔서 그린다.
- 에픽은 기간이 길어 달력을 덮으므로 기본적으로 표시하지 않는다.
- 변환된 일정은 `event.issue`(id, 키, 완료 여부)를 가진다. 카드에 키를 붙이고, 누르면 일정 편집 대신 이슈 상세를 연다.

### D-ICAL-02 외부 미연동 ← R-ICAL-02

- 이슈에서 만든 일정은 로컬 표시 전용이며 일정 저장소(`events`)에 들어가지 않는다. 외부 캘린더 제공자(`SYNC`)는 읽기만 하므로 이슈가 외부로 나갈 경로가 없고, 이후 외부 쓰기를 추가하더라도 `issues` 캘린더는 대상에서 제외한다.
