# 일감 관리: 프로젝트와 이슈

> 범위: JIRA 를 벤치마킹한 프로젝트·이슈·워크플로·보드 · 접두사: `ISS` · 관련: [issue-planning.md](issue-planning.md), [issue-calendar.md](issue-calendar.md)

사용자가 전달한 세부 목록이 중간에 끊겨, 아래 요구사항은 JIRA 핵심 기능 기준의 **제안**이다. 사용자 확정 전이며, 요청받은 항목부터 구현하고 있다.

## 추적표

| REQ | 요구사항 | 상태 | 설계 | 코드 | 테스트 |
|---|---|---|---|---|---|
| R-ISS-01 | 프로젝트를 만들고 고치고 지울 수 있고, 프로젝트는 이름·키(예: `WCW`)·시작일·종료 목표일·색상을 가진다 | 완료 | D-ISS-01, D-ISS-03 | apps/desktop/src/main/store.ts, apps/desktop/src/renderer/src/issues/ProjectDialog.tsx | apps/desktop/e2e/issue-window.mjs, apps/desktop/e2e/issue-calendar.mjs |
| R-ISS-02 | 이슈 유형으로 에픽, 스토리, 일감, 버그, 하위 일감을 제공한다 | 완료 | D-ISS-01 | packages/shared/src/wbs.ts, apps/desktop/src/renderer/src/components/IssueDialog.tsx | wbs.test.ts, apps/desktop/e2e/issue-window.mjs (상위 후보 제한·유형 변경 시 연결 해제) |
| R-ISS-03 | 이슈는 `<프로젝트 키>-<번호>` 형식의 고유 키를 자동으로 받는다 | 완료 | D-ISS-01 | apps/desktop/src/main/store.ts | apps/desktop/e2e/issue-calendar.mjs |
| R-ISS-04 | 이슈는 제목, 설명, 상태, 우선순위, 시작일, 기한, 추정 시간, 소요 시간, 레이블, 상위 이슈를 가진다 | 진행 | D-ISS-01 | packages/shared/src/types.ts, apps/desktop/src/renderer/src/components/IssueDialog.tsx | apps/desktop/e2e/issue-window.mjs, apps/desktop/e2e/issue-calendar.mjs (레이블 미구현, 소요 시간 입력은 화면 검증 없음) |
| R-ISS-05 | 이슈 상태는 할 일 → 진행 중 → 완료 워크플로를 따르고, 프로젝트별로 상태를 추가·변경할 수 있다 | 진행 | D-ISS-02 | packages/shared/src/types.ts | apps/desktop/e2e/issue-calendar.mjs (고정 3개 상태만) |
| R-ISS-06 | 칸반 보드에서 이슈 카드를 끌어 상태를 바꿀 수 있다 | 진행 | D-ISS-03 | apps/desktop/src/renderer/src/issues/Board.tsx | apps/desktop/e2e/issue-window.mjs (◀ ▶ 버튼으로 검증, 끌어 놓기는 수동·미검증) |
| R-ISS-07 | 이슈 목록(백로그)을 유형·상태·우선순위·레이블·기한으로 필터·정렬하고 제목으로 검색할 수 있다 | 진행 | D-ISS-03 | apps/desktop/src/renderer/src/issues/IssueList.tsx | apps/desktop/e2e/issue-window.mjs (검색, 상태·우선순위 필터, 기한 정렬. 레이블 미구현) |
| R-ISS-08 | 이슈 사이에 "차단함/차단됨/관련됨" 링크를 걸 수 있다 | 폐기 | D-ISS-01 | - | R-ISS-15 로 대체 |
| R-ISS-09 | 이슈에 댓글을 남길 수 있고, 상태·필드 변경 이력이 자동으로 기록된다 | 계획 | D-ISS-01 | - | - |
| R-ISS-10 | 스프린트를 만들어 이슈를 배정하고 시작/완료할 수 있다 | 계획 | - | - | - |
| R-ISS-11 | 일감 관리 화면은 위젯과 별도의 일반 창으로 열린다 | 완료 | D-ISS-03, D-ISS-05 | apps/desktop/src/main/index.ts, apps/desktop/src/renderer/src/issues/IssueApp.tsx | apps/desktop/e2e/issue-window.mjs (창 이동·크기 기억, 트레이 메뉴는 수동·미검증) |
| R-ISS-12 | 일감 데이터는 로컬에만 저장한다 | 완료 | D-ISS-04, D-ISS-08 | apps/desktop/src/main/store.ts, apps/desktop/src/main/db/issueDb.ts | issueDb.test.ts, issueMap.test.ts, migrate.test.ts, apps/desktop/e2e/issue-window.mjs (재시작 후 유지) |
| R-ISS-13 | 일감 관리 창에서 모든 프로젝트의 진척도·남은 기간·상태별 이슈 수와 남은 이슈를 한 화면에서 볼 수 있다 | 완료 | D-ISS-03 | apps/desktop/src/renderer/src/issues/Overview.tsx | apps/desktop/e2e/issue-window.mjs |
| R-ISS-14 | 프로젝트마다 같은 이슈를 목록·보드·WBS 세 가지 보기로 전환해 볼 수 있다 | 완료 | D-ISS-03 | apps/desktop/src/renderer/src/issues/IssueApp.tsx | apps/desktop/e2e/issue-window.mjs |
| R-ISS-15 | 이슈끼리 차단함/차단됨·다음의 중복·관련됨으로 연결할 수 있고, 연결 종류에 따라 상태 변경과 진척도가 달라진다 | 완료 | D-ISS-06 | packages/shared/src/links.ts, apps/desktop/src/renderer/src/components/IssueDialog.tsx | links.test.ts, wbs.test.ts, apps/desktop/e2e/issue-links.mjs |
| R-ISS-16 | 이슈 유형마다 하위에 둘 수 있는 유형(유형 구조)을 사용자가 바꿀 수 있다 | 완료 | D-ISS-07 | packages/shared/src/wbs.ts, apps/desktop/src/renderer/src/issues/HierarchyDialog.tsx | wbs.test.ts, apps/desktop/e2e/issue-links.mjs |
| R-ISS-17 | 상태에 백로그를 둔다. 백로그는 개발 결정이 나지 않은 이슈(진행할지 확정되지 않음), 할 일은 개발이 결정되어 진행할 이슈다. 단순한 요구사항·건의는 백로그에 기록만 하고, 개발이 결정되면 할 일로 바꾼다 | 완료 | D-ISS-02, D-ISS-08 | packages/shared/src/types.ts, packages/shared/src/wbs.ts | backlog.test.ts, issueDb.test.ts, apps/desktop/e2e/issue-window.mjs (보드의 백로그 열, 진척도 제외) |
| R-ISS-18 | 목록 보기의 열 너비는 값이 비었는지·글자 길이·검색과 필터 결과에 따라 바뀌지 않고, 긴 제목은 한 줄로 잘라 전체를 볼 수 있게 한다 | 진행 | D-ISS-03 | apps/desktop/src/renderer/src/issues/IssueList.tsx, apps/desktop/src/renderer/src/issues/issues.css | apps/desktop/e2e/issue-window.mjs (긴 제목 말줄임·좁은 창은 수동) |
| R-ISS-19 | 목록 보기에서 상위 이슈 아래에 하위 이슈를 묶어 보여 주는 계층 보기를 켜고 끌 수 있고, 계층 보기에서는 하위 이슈를 접고 펼 수 있다 | 완료 | D-ISS-03 | apps/desktop/src/renderer/src/issues/IssueList.tsx, apps/desktop/src/renderer/src/issues/listTree.ts | listTree.test.ts, apps/desktop/e2e/issue-window.mjs |
| R-ISS-20 | 일감 관리 창의 기한은 지났어도 날짜만 보여 주고(색으로 구분) 지난 일수는 풍선 도움말로 알린다 | 완료 | D-ISS-03 | apps/desktop/src/renderer/src/issues/Due.tsx | apps/desktop/e2e/issue-window.mjs |

## 설계 사양

### D-ISS-01 데이터 모델 ← R-ISS-01, R-ISS-02, R-ISS-03, R-ISS-04, R-ISS-08, R-ISS-09

- 엔터티: 프로젝트, 이슈, 상태, 링크, 댓글, 변경 이력. 이슈 번호는 프로젝트별 증가 카운터로 부여하고 삭제해도 재사용하지 않는다.
- 계층은 `상위 이슈` 하나로 표현한다. 어떤 유형 아래에 어떤 유형을 둘 수 있는지는 유형 구조(D-ISS-07)를 따른다.
- 상위 없이 두는 것은 모든 유형에 허용한다. 상위는 같은 프로젝트의 이슈여야 하고 자신이나 자신의 하위일 수 없다.
- 추정 시간·소요 시간(시간 단위)과 형제 순서는 선택 필드다. 기존 저장 데이터에는 없으므로 없을 때의 동작을 [D-PLAN-01, D-PLAN-02](issue-planning.md) 에 정한다.
- 이슈 키와 프로젝트 키·번호 카운터는 main 이 관리하며 renderer 가 보낸 값으로 덮어쓰지 않는다.
- 이슈를 삭제하면 하위 이슈는 남기고 상위 연결만 끊는다.
- 단일 사용자 앱이므로 담당자·권한·알림 개념은 두지 않는다.

### D-ISS-02 워크플로 ← R-ISS-05, R-ISS-17

- 상태는 백로그 → 할 일 → 진행 중 → 완료 넷이다. 백로그는 진행할지 정해지지 않은 이슈라 진척도와 오늘 할 일 브리핑, 전체 현황의 남은 이슈에 넣지 않는다(달력에는 날짜가 있으면 나온다). 새 이슈의 기본 상태는 할 일이고, 백로그는 직접 고른다. 차단된 이슈도 백로그와 할 일로는 옮길 수 있다.
- 상태는 프로젝트에 속하며 범주(할 일 / 진행 중 / 완료)를 가진다. 진척도와 브리핑은 상태 이름이 아니라 **범주**로 계산한다.
- 전환 제약은 두지 않는다(어느 상태로든 이동 가능). 완료 범주로 들어갈 때 완료 시각을 기록한다.

### D-ISS-03 화면 ← R-ISS-01, R-ISS-06, R-ISS-07, R-ISS-11, R-ISS-13, R-ISS-14, R-ISS-18, R-ISS-19, R-ISS-20

- 위젯은 조회·브리핑 중심으로 두고, 프로젝트·이슈 관리는 별도의 일반 창에서 한다. 위젯은 배경화면에 깔려 있어 긴 편집 작업에 맞지 않기 때문이다.
- 위젯에는 이슈 상세 대화상자만 남긴다(달력 카드·브리핑 항목을 눌러 바로 고치는 용도). 프로젝트 추가와 이슈 등록은 일감 관리 창에서만 한다.
- 창 구성: 왼쪽에 "전체 현황"과 프로젝트 목록, 오른쪽에 선택한 내용. 프로젝트를 고르면 머리에 기간·남은 기간·진척도·지연을 두고 아래에 보기를 전환한다.
- 프로젝트 보기는 JIRA 처럼 세 가지다. 같은 이슈를 용도에 따라 다르게 본다.
  - **목록**(기본): 검색·필터·열 정렬은 여기에만 둔다. 날짜 정렬에서 날짜 없는 이슈는 방향과 무관하게 뒤에 둔다.
    - 계층 보기(기본으로 켜짐)는 상위 이슈 아래에 하위 이슈를 들여 써서 보여 준다. 그래서 "상위 이슈" 열은 두지 않는다. "계층" 단추로 끄면 계층 없이 한 줄씩 나온다. 켜고 끈 상태와 접은 상태는 창을 닫으면 잊는다.
    - 하위가 있는 줄은 접고 펼 수 있고, "모두 접기/펼치기"가 있다. 열 정렬은 형제끼리만 적용한다(계층을 넘어 섞으면 계층이 깨진다).
    - 계층 보기에서 검색·필터를 하면 맞는 이슈와 그 상위 이슈를 함께 보여 준다. 상위 이슈는 자리를 알려 주는 용도라 흐리게 하고 건수에 넣지 않는다. 이때는 접힘을 무시하고 모두 편다(맞는 이슈가 접힌 곳에 숨지 않게).
    - 상위 이슈가 목록에 없거나 상위 연결이 순환이면 최상위로 둔다(어떤 이슈도 목록에서 빠지지 않게). 트리 계산은 순수 함수(`listTree.ts`)다.
    - WBS 와의 차이: WBS 는 사용자가 정한 순서(번호)와 진척도·하위 추가를 다루고, 목록의 계층 보기는 검색·필터·정렬 결과를 계층으로 읽는 용도다.
  - **보드**: 상태별 열. 카드를 끌어 놓거나 ◀ ▶ 버튼으로 상태를 바꾼다(버튼은 키보드 사용과 자동 검증을 위한 것). 에픽은 작업이 아니라 묶음이라 올리지 않는다.
  - **WBS**: 계층·번호·진척도·순서 변경·하위 추가. 필터를 두지 않는다(일부만 보이면 번호와 순서 변경의 뜻이 흐려진다). 상세는 [D-PLAN-01](issue-planning.md).
- 목록의 열 너비는 고정이다(`table-layout: fixed`). 제목을 뺀 열은 가장 긴 값이 들어가는 폭으로 두고 제목이 남는 폭을 가져간다. 내용에 맞추면 값이 비었거나 검색·필터로 행이 바뀔 때마다 열이 움직여 눈으로 따라가기 어렵기 때문이다.
  - 긴 제목은 한 줄로 자르고(…) 전체는 툴팁으로 보여 준다. 차단됨·중복 배지는 잘리지 않게 제목 뒤에 따로 둔다. 값이 없는 칸은 흐린 줄표로 채운다.
  - 창이 좁아지면 덜 중요한 열부터 숨겨 제목 폭을 지킨다(표를 담은 상자 폭 기준 820px 미만: 추정, 760px: 시작일, 660px: 유형, 580px: 우선순위). 숨긴 값은 이슈를 열면 볼 수 있다. 그보다 좁으면 표를 가로로 민다.
- 일감 관리 창의 기한(목록·보드·WBS·전체 현황)은 지났어도 `D+n 초과` 를 붙이지 않고 날짜만 danger 색으로 보여 준다. 기한 열을 날짜 폭으로 맞춰 표를 고르게 하기 위해서다. 지난 일수는 풍선 도움말로 알린다. 위젯 브리핑은 그대로 `D+n 초과` 를 쓴다(D-PLAN 의 브리핑 절).
- 목록과 WBS 에서는 표 안에서 상태를 바로 바꿀 수 있다.
- 전체 현황은 프로젝트별 요약 표(진척도, 남은 기간, 상태별 수, 기한 지난 수)와 모든 프로젝트의 남은 이슈(완료·에픽 제외, 기한순)다. 계산은 브리핑과 같은 함수를 쓴다.
- 프로젝트 키는 만든 뒤 바꿀 수 없다(발급된 이슈 키에 들어가 있다). 프로젝트 삭제는 이슈를 함께 지우며, 지워지는 이슈 수를 알리고 한 번 더 확인한다.

### D-ISS-04 저장소 ← R-ISS-12

- 프로젝트·이슈·이슈 연결·유형 구조는 `userData/wincal.db`(SQLite)에 Prisma 5.22 로 저장한다. 구조는 D-ISS-08.
- DB 접근은 main 의 `apps/desktop/src/main/db/` 에서만 한다. `store.ts` 가 시작할 때 전체를 메모리에 올리고, 읽기는 메모리에서, 쓰기는 바꾸기 전과 후를 비교해 달라진 행만 한 트랜잭션으로 한다. 쓰기에 실패하면 메모리를 바꾸기 전으로 되돌리고 화면에 오류를 낸다.
- 일감을 바꾸는 작업은 한 번에 하나씩 순서대로 처리한다(두 창이 동시에 저장해도 메모리와 DB 가 어긋나지 않는다).
- 예전 버전이 `wincal-data.json` 에 저장한 일감은 처음 실행할 때 DB 로 옮긴다. 옮기기 전의 파일은 `wincal-data.json.before-db` 로 남기고, 옮긴 뒤에는 JSON 에 일감을 쓰지 않는다. DB 에 이미 데이터가 있으면 옮기지 않는다.
- DB 를 열지 못해도 앱은 뜬다. 달력은 동작하고, 일감은 비어 보이며 바꾸려 하면 이유와 함께 실패한다. 이때 JSON 에 남아 있던 예전 일감은 지우지 않는다.
- 설치본에는 prisma 명령이 없으므로 마이그레이션(SQL)은 앱이 직접 적용한다(`apps/desktop/src/main/db/migrate.ts`). 적용 기록은 Prisma 와 같은 표·같은 형식으로 남겨 `prisma migrate status` 가 그대로 읽는다.
- 패키징: 생성된 클라이언트와 쿼리 엔진은 asar 밖 `resources/node_modules` 에, 마이그레이션은 `resources/prisma/migrations` 에 둔다(`apps/desktop/electron-builder.yml`).

### D-ISS-08 데이터베이스 스키마 ← R-ISS-12, R-ISS-17

- 구조는 `apps/desktop/prisma/schema.prisma` 다. 앱이 쓰는 것은 프로젝트·이슈·이슈 연결·유형 구조와 분류 표(유형·상태·우선순위)이고, 나머지 모델(댓글, 첨부, 메모, 작업 기록, 변경 이력, 스프린트 등)은 표만 있고 아직 쓰지 않는다.
- 앱의 값과 DB 행 사이의 변환은 `apps/desktop/src/main/db/issueMap.ts` 한 곳에서 한다(앱의 id = `uid`, 날짜 문자열 = UTC 자정, 유형·상태·우선순위 = 분류 표의 `key`). 앱이 모르는 분류 행은 상태는 분류로, 유형·우선순위는 기본값으로 읽는다.
- 모델·필드 이름과 타입은 사용자의 `antigravity-workflow` 저장소(`workflow_server/prisma/schema.workspace.prisma`)를 따른다. 같은 구조로 두어 나중에 그쪽 워크스페이스 DB 로 데이터를 옮길 수 있게 한다. JIRA 의 대응 테이블은 스키마 주석에 적었다.
- 로컬에만 저장하므로(R-ISS-12) PostgreSQL 이 아니라 SQLite 다. 그쪽 스키마의 PostgreSQL 전용 타입은 쓰지 않는다.
- 그쪽에 없어 더한 것: 유형 구조(`IssueTypeHierarchy`), 분류 표의 고정 이름(`key`)과 순서, 프로젝트의 색·달력 표시·다음 이슈 번호, 이슈의 형제 순서, 앱이 쓰는 UUID(`uid`).
- 가져오지 않은 것: 채팅, Git 연동, 테스트 관리, 그룹·권한, 알림, 즐겨찾기, 소셜 로그인, 이슈의 Google 캘린더 연결(R-ICAL-02 와 어긋난다).
- 초기 테이블은 `apps/desktop/prisma/migrations/` 의 마이그레이션 둘로 만든다. `init` 은 Prisma 가 스키마에서 만든 것이고, `seed_defaults` 는 기본값이 가리키는 1번 행(사용자, 유형, 우선순위, 상태)과 기본 유형 구조를 넣는다. 스키마를 바꾸면 마이그레이션을 새로 더하고 이미 있는 것은 고치지 않는다.
- 기본 상태는 백로그·할 일·진행 중·완료 넷이다. 백로그는 분류도 따로(`BACKLOG`) 둔다. 진행할지 정해지지 않은 이슈라 할 일과 같은 분류로 묶으면 진척도와 브리핑에 섞이기 때문이다. 새 이슈의 기본 상태는 지금 앱과 같은 할 일이다.
- id 는 자동 증가 정수이고 지금의 UUID 는 `uid` 로 옮긴다. 날짜만 있는 값은 UTC 자정의 DateTime 으로 저장하고 변환은 저장 계층 한 곳에서 한다.

### D-ISS-05 일감 관리 창 ← R-ISS-11

- 작업 표시줄에 나타나는 일반 창(테두리·최소화·최대화 있음)이며 위젯의 "일감" 버튼과 트레이 메뉴로 연다. 이미 열려 있으면 새로 만들지 않고 앞으로 가져온다.
- 화면 묶음은 위젯과 하나를 쓰고 주소의 `#issues` 로 구분한다. 빌드 진입점을 늘리지 않고 대화상자·스타일을 함께 쓰기 위함이다.
- 프로젝트·이슈를 바꾸는 IPC 는 저장 후 열려 있는 모든 창에 변경 이벤트(`issues:changed`)를 보낸다. 위젯과 일감 관리 창은 서로의 변경을 바로 반영한다.
- 창을 닫아도 앱은 종료되지 않는다(종료는 트레이). 위치·크기는 위젯과 따로 저장한다.
- 저장할 때 main 이 계층 규칙(D-ISS-01)에 어긋나는 상위 연결을 버린다. 화면이 허용되는 상위만 고르게 하므로 방어용이다.

### D-ISS-06 이슈 연결 ← R-ISS-15

- 연결은 `종류 + from + to` 로 저장하고 이슈와 함께 모든 창에 알린다. 프로젝트가 달라도 걸 수 있다. 이슈를 지우면 그 이슈의 연결도 지운다.
- **차단**(from 이 끝나야 to 를 시작): 끝나지 않은 차단 이슈가 있는 동안 to 는 진행 중·완료로 바꿀 수 없다(할 일로 되돌리기, 이미 그 상태에서 다른 항목 고치기는 가능). 차단 이슈가 완료되면 저절로 풀린다. 화면이 먼저 막고 이유를 보여 주며, main 도 저장할 때 상태를 바꾸지 않는다.
- **중복**(from 은 to 의 중복): 중복 이슈는 진척도에서 뺀다(원본만 센다). 원본이 완료되면 중복도 함께 완료하고, 이미 끝난 이슈의 중복으로 등록하면 바로 완료한다. 원본을 다시 열어도 중복은 다시 열지 않는다. 한 이슈는 하나의 원본에만 중복으로 등록한다.
- **관련됨**: 영향 없이 서로 참고만 한다(방향 없음).
- 만들 수 없는 연결: 자기 자신, 같은 종류의 중복 연결, 서로를 차단하거나 서로의 중복이 되는 순환(여러 단계 포함).
- 연결은 이슈 상세에서 걸고 푼다. 이슈 저장과 별개로 바로 반영된다. 새 이슈는 저장한 뒤에 연결할 수 있다.
- 차단된 이슈와 중복 이슈는 목록·보드·WBS 에 배지로 표시하고, 브리핑에서는 차단된 이슈의 완료 처리를 막는다.

### D-ISS-07 유형 구조 ← R-ISS-16

- 유형 구조는 `상위 유형 → 둘 수 있는 하위 유형 목록` 이며 설정(`issueHierarchy`)에 저장한다. 프로젝트별이 아니라 전체에 하나다(JIRA 의 이슈 유형 계층과 같다).
- 기본값: 에픽 → 스토리·일감·버그·하위 일감, 스토리 → 일감·버그·하위 일감, 일감 → 하위 일감, 버그·하위 일감 → 없음.
- 일감 관리 창의 "유형 구조"에서 표(행: 상위 유형, 열: 하위 유형)로 바꾼다. 같은 유형끼리의 중첩도 허용하며, 순환은 이슈 단위로 막는다.
- 구조를 바꿔 맞지 않게 된 기존 상위 연결은 고치지 않는다. WBS 가 그 이슈를 최상위에 "상위 연결 오류"로 표시한다([D-PLAN-01](issue-planning.md)).
- 상위 이슈 선택, WBS 의 하위 추가(＋), 이동, main 의 저장 검사가 모두 같은 구조를 쓴다.

## 미결 사항

- 사용자가 보내려던 세부 요구사항 목록을 받아 이 문서와 대조·확정해야 한다.
- R-ISS-10(스프린트)이 개인용 도구에 필요한지.
- 기존 JIRA 에서 가져오기/내보내기가 필요한지.
- 이슈 유형을 바꿔 하위 이슈의 연결이 규칙에 어긋나게 되면 하위는 WBS 에서 최상위로 올라가 "상위 연결 오류"로 표시된다. 유형 변경을 막을지, 하위를 함께 옮길지.
- 위젯에서 일감 관리 창의 특정 이슈·프로젝트로 바로 가는 연결(지금은 창만 연다).
- 보드의 열 안 순서는 우선순위 → 기한순으로 고정이다. 사용자가 순서를 정하게 할지.
