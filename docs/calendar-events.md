# 일정 데이터와 로컬 일정 편집

> 범위: 일정·캘린더 데이터 모델, 로컬 일정의 생성/편집/삭제와 저장 · 접두사: `EVT` · 관련: [calendar-views.md](calendar-views.md), [calendar-sync.md](calendar-sync.md)

## 추적표

| REQ | 요구사항 | 상태 | 설계 | 코드 | 테스트 |
|---|---|---|---|---|---|
| R-EVT-01 | 월간의 날짜 칸이나 주간의 종일 칸을 누르면 그 날의 종일 일정을, 주간 시간표를 누르면 그 시각의 1시간 일정을 새로 만든다 | 진행 | D-EVT-02 | src/renderer/src/App.tsx | 수동(미검증) |
| R-EVT-02 | 일정의 제목, 종일 여부, 시작/종료, 색상, 메모를 편집하고 삭제할 수 있다 | 진행 | D-EVT-02 | src/renderer/src/components/EventDialog.tsx | 수동(미검증) |
| R-EVT-03 | 일정은 로컬에 저장되어 재시작 후에도 유지된다 | 진행 | D-EVT-03 | src/main/store.ts | 화면 캡처(읽기만) |
| R-EVT-04 | 모든 일정은 출처 캘린더에 속하고, 캘린더마다 색상과 표시 여부를 가진다 | 진행 | D-EVT-01 | src/shared/types.ts | - |
| R-EVT-05 | 반복 일정을 만들 수 있다 | 계획 | - | - | - |

## 설계 사양

### D-EVT-01 데이터 모델 ← R-EVT-04

- `CalendarSource.kind`: `local` · `google` · `ical` · `caldav` · `issues`. 화면은 kind 를 구분하지 않고 `visible` 인 캘린더의 일정만 그린다.
- 일정 색상은 `event.color` 가 있으면 그것, 없으면 캘린더 색.
- 날짜 형식과 exclusive 종료 규칙은 [architecture.md](architecture.md) 의 공통 규약을 따른다.
- 로컬 캘린더는 id `local` 하나를 기본으로 둔다.

### D-EVT-02 편집 대화상자 ← R-EVT-01, R-EVT-02

- 새 일정은 저장을 눌러야 생성된다(취소·Esc·바깥 클릭이면 버린다). id 는 `crypto.randomUUID()`.
- 종일 일정의 종료일은 화면에서 "마지막 날"(포함)로 보여 주고 저장할 때 +1일 해서 exclusive 로 바꾼다.
- 종료가 시작보다 빠르면 저장할 때 보정한다: 종일은 시작일과 같게, 시간 일정은 시작 + 1시간.
- 주간 시간표에서 누른 위치는 30분 단위로 내림한다.

### D-EVT-03 저장 ← R-EVT-03

- 저장·삭제는 main 이 처리하고 전체 일정 목록을 반환한다. 저장 방식은 [architecture.md](architecture.md) 의 데이터 흐름 참고.
- 일정 수가 수천 건을 넘거나 외부 캘린더 캐시가 추가되면 파일 분리 또는 DB 전환을 검토한다.

## 미결 사항

- R-EVT-05: 반복 규칙을 RRULE(iCalendar) 그대로 저장할지. 외부 캘린더 연동(`SYNC`)의 반복 일정 전개와 같은 구현을 쓰도록 그때 함께 정한다.
