# 달력 화면 (월간/주간)

> 범위: 월간·주간 달력의 표시와 일정 카드 배치 · 접두사: `VIEW` · 관련: [calendar-events.md](calendar-events.md), [app-settings.md](app-settings.md)

## 추적표

| REQ | 요구사항 | 상태 | 설계 | 코드 | 테스트 |
|---|---|---|---|---|---|
| R-VIEW-01 | 월간과 주간 달력을 전환할 수 있다 | 완료 | D-VIEW-01 | apps/desktop/src/renderer/src/App.tsx | 화면 캡처 |
| R-VIEW-02 | 일정은 한 줄 카드로 표시하고, 여러 날에 걸친 일정은 해당 날짜들에 걸쳐 이어진 하나의 카드로 표시한다 | 완료 | D-VIEW-02 | apps/desktop/src/renderer/src/lib/layout.ts | layout.test.ts |
| R-VIEW-03 | 월간에서 하루 안의 시간 일정은 색 점 + 시작 시각 + 제목으로 표시한다 | 완료 | D-VIEW-02 | apps/desktop/src/renderer/src/components/EventBar.tsx | 화면 캡처 |
| R-VIEW-04 | 칸에 다 들어가지 않는 일정은 "+N개 더보기"로 줄이고, 누르면 해당 날짜의 주간 달력으로 이동한다 | 진행 | D-VIEW-03 | apps/desktop/src/renderer/src/components/MonthView.tsx | 화면 캡처(이동은 미검증) |
| R-VIEW-05 | 주간은 종일 영역과 시간표로 나뉘고, 시간이 겹치는 일정은 나란히 표시한다 | 완료 | D-VIEW-04 | apps/desktop/src/renderer/src/components/WeekView.tsx | layout.test.ts |
| R-VIEW-06 | 주간 시간표를 지정한 시간대(기본 9~20시)만 표시하도록 설정할 수 있다 | 완료 | D-VIEW-05 | apps/desktop/src/renderer/src/components/WeekView.tsx | 화면 캡처 |
| R-VIEW-07 | 시각을 오전/오후 또는 24시간제로 표시하도록 설정할 수 있다 | 완료 | D-VIEW-06 | apps/desktop/src/renderer/src/lib/date.ts | layout.test.ts |
| R-VIEW-08 | 한 주의 시작을 일요일 또는 월요일로 설정할 수 있다 | 완료 | D-VIEW-06 | apps/desktop/src/renderer/src/lib/date.ts | layout.test.ts |
| R-VIEW-09 | 오늘 날짜를 강조하고 주간 시간표에 현재 시각 선을 표시한다 | 진행 | D-VIEW-07 | apps/desktop/src/renderer/src/components/WeekView.tsx | 화면 캡처(시각 선 미검증) |
| R-VIEW-10 | 이전/다음/오늘 버튼으로 표시 기간을 이동한다 | 진행 | D-VIEW-01 | apps/desktop/src/renderer/src/App.tsx | 수동(미검증) |
| R-VIEW-11 | 위젯 크기가 바뀌면 스크롤 없이 달력 전체가 창에 맞춰진다 | 진행 | D-VIEW-03, D-VIEW-05 | apps/desktop/src/renderer/src/components/MonthView.tsx | 수동(미검증) |

## 설계 사양

### D-VIEW-01 화면 전환과 기준일 ← R-VIEW-01, R-VIEW-10

- 기준일(anchor) 하나로 두 화면을 그린다. 월간은 기준일이 속한 달, 주간은 기준일이 속한 주.
- 이동 단위는 월간 1개월, 주간 7일. 화면 종류는 설정에 저장돼 재시작 후에도 유지된다.
- 월간의 주 수는 그 달에 필요한 만큼(4~6주)만 그린다.

### D-VIEW-02 한 줄 카드와 줄(lane) 배정 ← R-VIEW-02, R-VIEW-03

- 주 단위로 일정을 잘라 막대(segment)를 만든다. 막대는 CSS grid 에서 `시작열 / 끝열+1` 을 차지한다.
- 줄 배정: (주 안의 시작열 → 긴 일정 우선 → 종일 우선 → 시작 시각 → 제목) 순으로 정렬한 뒤 겹치지 않는 가장 위 줄에 놓는다. 긴 일정이 위에 놓여 구글 캘린더와 같은 모양이 된다.
- 주 경계를 넘는 막대는 잘린 쪽 모서리를 각지게 그려 이어짐을 나타낸다.
- 종일이거나 이틀 이상 걸치면 색을 채운 막대, 하루 안의 시간 일정은 점 형태. 글자색은 배경 밝기에 따라 흰색/검정을 고른다.
- 자정에 끝나는 일정이 다음 날 칸을 차지하지 않도록 마지막 날은 `end - 1ms` 로 계산한다.

### D-VIEW-03 월간 넘침 처리 ← R-VIEW-04, R-VIEW-11

- 주 한 행의 높이를 측정해 그릴 수 있는 줄 수를 구한다(ResizeObserver).
- 그 주의 줄 수가 한도를 넘으면 마지막 줄을 "+N개 더보기" 자리로 비운다. N 은 그 날짜에 걸친 숨겨진 일정 수.
- 팝오버 대신 주간 화면으로 이동한다: 위젯이 작을 때 팝오버가 달력을 가리는 것을 피하기 위함.

### D-VIEW-04 주간 배치 ← R-VIEW-05

- 종일이거나 24시간 이상인 일정은 상단 종일 영역에 D-VIEW-02 와 같은 방식으로 그린다. 종일 영역은 줄 수만큼 늘어나고 일정 높이를 넘으면 스크롤된다.
- 그 외 일정은 날짜별로 잘라 시간표에 그린다(자정을 넘는 일정은 양쪽 날에 나뉜다).
- 겹침: 시작 시각순으로 서로 겹치는 묶음을 만들고 묶음마다 필요한 열 수로 폭을 나눈다. 겹치지 않는 일정은 전체 폭을 쓴다.
- 길이가 0이거나 매우 짧은 일정은 30분 길이로 그린다.

### D-VIEW-05 주간 표시 시간대 ← R-VIEW-06, R-VIEW-11

- 구간 지정이 켜져 있으면 시작~종료 시만, 꺼져 있으면 0~24시를 그린다. 시간표는 스크롤 없이 남은 높이를 시간 수로 균등 분할한다.
- 구간에 걸친 일정은 구간 안쪽 부분만 잘라 그리고, 완전히 밖인 일정은 시간표에 나타나지 않는다(월간에서는 보인다).

### D-VIEW-06 시간 표기와 주 시작 ← R-VIEW-07, R-VIEW-08

- 표기 함수(`formatTime`, `formatHour`)에 `hour12` 를 넘겨 한 곳에서 처리한다. 12시간제는 `오전 9:30`, 24시간제는 `09:30`.
- 주 시작 요일은 `startOfWeek` 한 곳에서 처리하고 요일 머리글도 같은 값으로 회전한다. 일요일은 붉은색, 토요일은 푸른색.

### D-VIEW-07 오늘과 현재 시각 ← R-VIEW-09

- 현재 시각 상태를 30초마다 갱신한다. 자정이 지나면 "오늘" 강조가 자동으로 넘어간다.
- 현재 시각 선은 오늘이 표시 주에 있고 표시 시간대 안일 때만 그린다.

## 미결 사항

- 표시 시간대 밖에 일정이 있을 때 주간 화면에 알림 표시를 둘지.
- 일(day) 단위 화면, 일정 드래그 이동이 필요한지.
