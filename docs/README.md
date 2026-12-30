# 설계 문서 색인

기능별 요구사항(R)·설계 사양(D) 문서 목록. 작성 규칙과 템플릿은 `.claude/skills/spec-doc/` 참고.
상태: `계획`(미착수) · `진행`(구현됨, 검증 미완 포함) · `완료`(검증됨) · `폐기`.

| 문서 | 접두사 | 범위 | 상태 요약 |
|---|---|---|---|
| [architecture.md](architecture.md) | - | 전체 구조, 프로세스 간 데이터 흐름, 공통 규약 | - |
| [widget-window.md](widget-window.md) | `WIN` | 배경화면 위젯 창, 트레이, 이동/크기/잠금, 설치 파일, 자동 업데이트 | 진행(설치 파일·자동 업데이트·릴리스는 완료) |
| [app-settings.md](app-settings.md) | `SET` | 설정 항목, 저장, 설정 화면 | 진행 |
| [calendar-views.md](calendar-views.md) | `VIEW` | 월간/주간 달력 화면과 일정 카드 배치 | 완료(일부 진행) |
| [calendar-events.md](calendar-events.md) | `EVT` | 일정 데이터 모델, 로컬 일정 생성/편집/저장 | 진행 |
| [calendar-sync.md](calendar-sync.md) | `SYNC` | Google/iCal/CalDAV 연동과 주기적 새로고침 | iCal 추가·자동 새로고침 완료, Google 읽기·쓰기 구현(실제 쓰기 미검증), CalDAV 계획 |
| [issue-tracking.md](issue-tracking.md) | `ISS` | 프로젝트·이슈·워크플로, 일감 관리 창(전체 현황, 목록·보드·WBS) | 창·보기 완료, 유형 구조·이슈 연결 완료, 목록 계층 보기 완료(열 너비 고정은 진행), 일감 DB(Prisma·SQLite)·백로그 상태 완료, 레이블·댓글·스프린트 계획 |
| [issue-planning.md](issue-planning.md) | `PLAN` | WBS, 진척도, 남은 기간, 오늘 할 일 브리핑 | 브리핑·기간·진척도 완료, WBS 진행(끌어 옮기기 없음), 타임라인 계획 |
| [issue-calendar.md](issue-calendar.md) | `ICAL` | 이슈를 달력에 표시하는 연동 | 완료(외부 미연동은 진행) |

## 개발 단계

1. **달력 위젯** — `WIN`, `SET`, `VIEW`, `EVT` (현재)
2. **외부 캘린더 연동** — `SYNC`
3. **일감 관리** — `ISS` → `PLAN` → `ICAL` (달력 연동 확인을 위해 `ICAL` 과 `ISS` 최소 기능을 먼저 구현)
