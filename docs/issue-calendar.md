# 일감 관리: 달력 연동

> 범위: 등록된 이슈를 달력 위젯에 일정과 함께 표시하는 것 · 접두사: `ICAL` · 관련: [calendar-views.md](calendar-views.md), [issue-tracking.md](issue-tracking.md)

## 추적표

| REQ | 요구사항 | 상태 | 설계 | 코드 | 테스트 |
|---|---|---|---|---|---|
| R-ICAL-01 | 시작일이나 기한이 있는 이슈를 달력에 일정 카드와 함께 표시한다(기간이 있으면 여러 날 카드) | 완료 | D-ICAL-01 | packages/shared/src/issues.ts | issues.test.ts, apps/desktop/e2e/issue-calendar.mjs |
| R-ICAL-02 | 이슈는 연결된 Google/iCal/CalDAV 캘린더로 내보내거나 동기화하지 않는다 | 진행 | D-ICAL-02 | packages/shared/src/issues.ts | apps/desktop/e2e/issue-calendar.mjs (저장 파일 분리만 검증, 외부 연동 도입 후 재검증) |
| R-ICAL-03 | 달력의 이슈 카드는 일반 일정과 구별되고(이슈 키 표시), 완료된 이슈는 흐리게 표시한다 | 완료 | D-ICAL-01 | apps/desktop/src/renderer/src/components/EventBar.tsx | apps/desktop/e2e/issue-calendar.mjs |
| R-ICAL-04 | 달력에서 이슈 카드를 누르면 이슈 상세가 열린다 | 완료 | D-ICAL-01 | apps/desktop/src/renderer/src/App.tsx | apps/desktop/e2e/issue-calendar.mjs |
| R-ICAL-05 | 이슈 표시를 프로젝트별로 켜고 끌 수 있다 | 완료 | D-ICAL-01 | apps/desktop/src/renderer/src/issues/ProjectDialog.tsx | apps/desktop/e2e/issue-calendar.mjs |
| R-ICAL-06 | 달력에 표시할 항목을 이슈 유형, 캘린더, 프로젝트로 걸러 볼 수 있고 세 기준을 겹쳐 적용할 수 있다 | 완료 | D-ICAL-03 | apps/desktop/src/renderer/src/components/FilterPanel.tsx, packages/shared/src/issues.ts | issues.test.ts, apps/desktop/e2e/filter.mjs |
| R-ICAL-07 | 캘린더 필터와 이슈 유형 필터를 함께 쓰면 고른 캘린더의 일정과 고른 유형의 이슈가 모두 표시된다 | 완료 | D-ICAL-03 | apps/desktop/src/renderer/src/App.tsx | apps/desktop/e2e/filter.mjs |

## 설계 사양

### D-ICAL-01 이슈 → 일정 변환 ← R-ICAL-01, R-ICAL-03, R-ICAL-04, R-ICAL-05

- 변환은 `issuesToEvents`(shared 의 순수 함수) 한 곳에서 하고, renderer 가 로컬 일정과 합쳐 그린다. 변환 결과는 저장하지 않는다(이슈가 원본).
- 색상은 프로젝트 색, 표시 여부는 프로젝트의 `visible`. 별도 캘린더 항목을 만들지 않고 `calendarId` 를 `issues:<프로젝트 id>` 로 둔다.
- 시작일과 기한이 모두 있으면 그 기간의 종일 일정, 하나만 있으면 그 날 하루. 날짜가 없으면 달력에 나오지 않는다. 시작일이 기한보다 늦으면 두 날짜를 바꿔서 그린다.
- 에픽은 기간이 길어 달력을 덮으므로 기본적으로 표시하지 않는다(필터에서 켤 수 있다).
- 변환된 일정은 `event.issue`(id, 키, 완료 여부)를 가진다. 카드에 키를 붙이고, 누르면 일정 편집 대신 이슈 상세를 연다.

### D-ICAL-03 달력 필터 ← R-ICAL-06, R-ICAL-07

- 달력에 보이는 것 = (고른 캘린더의 일정) ∪ (고른 프로젝트 **이면서** 고른 유형인 이슈). 캘린더와 이슈는 서로 다른 종류라 합집합이고, 프로젝트와 유형은 둘 다 이슈의 속성이라 함께 만족해야 한다.
- 필터 상태를 따로 두지 않는다. 캘린더는 `CalendarSource.visible`, 프로젝트는 `Project.visible`(캘린더 화면·프로젝트 설정의 표시 여부와 같은 값), 이슈 유형은 설정의 `hiddenIssueTypes` 를 쓴다. 같은 것을 두 군데서 다르게 켜고 끄는 일을 막기 위해서다.
- 숨긴 것을 저장하므로(고른 것이 아니라) 새로 생긴 캘린더·프로젝트는 기본으로 표시된다. 기본값은 에픽만 숨김.
- 필터 버튼에는 숨긴 항목 수를 표시한다(기본으로 숨기는 에픽은 세지 않는다). "모두 표시"는 캘린더·프로젝트를 모두 켜고 유형을 기본값으로 되돌린다.
- 필터는 달력(월·주)에만 적용한다. 브리핑의 이슈 구역과 일감 관리 창은 필터와 무관하다. 브리핑의 "오늘 일정"은 표시 중인 캘린더의 일정만 나온다.

### D-ICAL-02 외부 미연동 ← R-ICAL-02

- 이슈에서 만든 일정은 로컬 표시 전용이며 일정 저장소(`events`)에 들어가지 않는다. 외부 캘린더 제공자(`SYNC`)는 읽기만 하므로 이슈가 외부로 나갈 경로가 없고, 이후 외부 쓰기를 추가하더라도 `issues` 캘린더는 대상에서 제외한다.
