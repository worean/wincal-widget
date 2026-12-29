# 전체 소스 점검 보고 (2026-12-29)

- 대상: `main` 브랜치 커밋 `7f03f91`
- 방법: `project-review` 스킬(`.claude/skills/project-review/`)의 네 영역(main, widget, issues, project)을 리뷰어 넷이 나눠 읽었다. 코드는 고치지 않았다.
- 실행한 것: `npm run typecheck` 통과, `npm test` 13개 파일 261건 통과.
- 실행하지 않은 것: 앱, E2E, 설치. 아래 문제는 모두 코드를 읽어 판단했다. "확인"은 경로를 끝까지 따라간 것, "추정"은 일부(Electron·Google 의 동작)를 실행해 보지 않은 것이다.
- 높음 1, 중간 8, 낮음 9건.

## 높음

### 데이터 파일을 일시적으로 읽지 못하면 빈 상태로 시작하고, 다음 저장이 원본을 덮어쓴다
- 위치: `src/main/store.ts:90-111`(`read`), `:119-125`(`persist`)
- 항목: 데이터 안전
- 상황: `try` 가 JSON 해석뿐 아니라 파일 읽기까지 감싼다. 백신·백업 프로그램이 파일을 잠근 순간에 앱이 뜨면 읽기 실패를 "손상된 파일"로 보고, `.broken-<시각>` 으로 옮기는 것도 같은 잠금으로 실패하면 무시한 채 기본값으로 시작한다. 그 뒤 첫 저장(창 이동, 설정 변경)이 기본값으로 `wincal-data.json` 을 덮어써 일정·프로젝트·이슈·연결이 사라진다.
- 확인: 확인 — 잠금 상황을 실제로 만들지는 않았다. 드문 조건이지만 결과가 전체 데이터 손실이다.

## 중간

### 유형 구조를 바꿔 맞지 않게 된 상위 연결이, 그 이슈를 저장하는 순간 지워진다
- 위치: `src/main/store.ts:61`(`putIssue`), 안내 문구 `src/renderer/src/issues/HierarchyDialog.tsx:67`, `docs/issue-tracking.md:70`·`:87`
- 항목: 데이터 안전
- 상황: 화면과 D-ISS-07 은 "상위 연결은 지우지 않고 상위 연결 오류로 표시한다"고 한다. 실제로는 그 이슈의 상태를 바꾸거나(보드·목록·브리핑), 형제의 순서를 옮기거나, 상세를 열어 저장하면 `parentId` 가 파일에서 지워진다. 유형 구조를 되돌려도 돌아오지 않는다. 문서 70행과 87행도 서로 어긋난다.
- 확인: 확인

### 일정을 끌어 옮기기만 해도 Google 일정의 알림이 팝업 하나로 바뀐다
- 위치: `src/renderer/src/App.tsx:184-204`(`moveEvent`), `src/main/sync/google.ts:303-308`·`:333-345`
- 항목: 데이터 안전
- 상황: 알림이 둘 이상이거나 이메일 알림인 Google 일정은 읽을 때 분 값 하나만 남긴다. 끌어 옮기면 시각과 함께 그 값을 다시 보내 `overrides: [{ popup, 분 }]` 로 덮어쓴다. 대화상자에서 알림을 건드리지 않고 저장해도 같다.
- 확인: 확인 — Google 호출은 하지 않았다.

### 새로고침 도중의 Google 저장·연결이 저장 전 결과를 돌려받는다
- 위치: `src/main/sync/manager.ts:117-138`(`refresh`), 호출부 `:209`·`:220`·`:231`
- 항목: 데이터 안전
- 상황: `refresh()` 는 진행 중인 새로고침이 있으면 그것만 기다린다. 주기·절전 복귀 새로고침이 도는 중에 Google 일정을 저장하거나 옮기면 쓰기 전에 받은 목록이 `ok: true` 로 돌아와, 새 일정이 안 보이거나 옮긴 일정이 제자리로 돌아간다. 다음 주기(기본 5분)까지 유지된다. 연결 직후 Google 일정이 비어 보이는 것도 같은 원인이다.
- 확인: 확인 — 타이밍 문제라 실행으로 재현하지 않았다.

### 창에 내비게이션 차단이 없다
- 위치: `src/main/index.ts:93-111`, `:161-175`
- 항목: 경계·보안
- 상황: `will-navigate`, `setWindowOpenHandler`, 창 전체의 `dragover`/`drop` 차단이 없다. 바탕화면의 파일을 위젯 위에 떨어뜨리면 창이 그 파일로 이동해 달력이 사라지고, `.html` 이면 같은 preload 가 붙어 `window.api` 를 부를 수 있다.
- 확인: 추정 — 차단 코드가 없는 것은 확인했고, 끌어다 놓기로 이동하는 것은 실행해 보지 않았다.

### 읽기 전용으로 연결된 Google 계정에서도 일정이 편집 가능한 것으로 나온다
- 위치: `src/renderer/src/App.tsx:177-181`(`canEdit`), `src/renderer/src/components/EventDialog.tsx:85-87`
- 항목: 데이터 안전(같은 규칙의 다른 판정)
- 상황: 쓰기 권한 없이 연결된 상태(`google.canWrite === false`)를 편집 가능 판정에 쓰지 않는다. 새 일정의 기본 캘린더가 Google 로 잡혀 저장이 매번 실패하고, Google 일정에도 끌기 손잡이가 붙는다.
- 확인: 추정 — Google 의 거부 응답은 실행해 보지 않았다.

### 끌기를 Esc 로 취소한 뒤 마우스를 떼면 대화상자가 열린다
- 위치: `src/renderer/src/components/WeekView.tsx:74-80`, `src/renderer/src/lib/eventDrag.ts:45-52`
- 항목: 화면(포인터 처리)
- 상황: 클릭을 막는 장치가 `setTimeout(…, 0)` 으로 바로 풀린다. Esc 는 버튼을 누른 채 누르므로 그때 이미 풀리고, 버튼을 뗄 때의 클릭이 새 일정·편집 대화상자를 연다.
- 확인: 확인 — 실제 창에서 끌어 보지는 않았다.

### `docs/architecture.md` 가 예전 상태다
- 위치: `docs/architecture.md:9`·`:12`·`:19`·`:20`
- 항목: 문서
- 상황: 외부 캘린더 동기화를 "(예정)"으로, 저장을 "`wincal-data.json` 한 파일"로, shared 를 "타입/상수만"으로 적는다. 실제로는 동기화가 구현돼 있고 저장 파일은 셋이며 shared 에 공용 규칙이 있다. 새 세션이 가장 먼저 읽는 문서다.
- 확인: 확인

### 데이터를 바꾸는 main 로직에 단위 테스트가 없다
- 위치: `src/main/store.ts`, `src/main/sync/manager.ts`, `src/main/sync/googleAccount.ts`
- 항목: 테스트
- 상황: 이슈 키 발급, 상위 연결 버리기, 차단 시 상태 유지, 중복 함께 완료, 삭제 시 정리, 기본값 병합, 실패 시 캐시 유지가 E2E 로만 확인된다. 위의 높음·중간 문제 가운데 넷이 이 파일들에 있다.
- 확인: 확인

## 낮음

| 문제 | 위치 | 확인 |
|---|---|---|
| Google 재연결이 중간에 실패하면 새 계정의 토큰이 이전 계정의 캘린더에 최대 1시간 쓰인다 | `src/main/sync/googleAccount.ts:122-125` | 확인 |
| 브라우저 열기에 실패하면 콜백 서버가 5분간 4000 포트를 잡아 재시도가 실패한다 | `src/main/sync/googleAccount.ts:118-129` | 확인 |
| 창 위치 저장이 타이머 안에서 실패하면 처리되지 않은 예외가 된다 | `src/main/index.ts:114-119`, `:180-187` | 추정 |
| 다른 창에서 지운 이슈를 열려 있던 상세에서 저장하면 새 키로 다시 만들어진다 | `src/main/store.ts:41-53` | 확인 |
| 새로고침 IPC 가 거부되면 캘린더 패널 버튼이 "새로고침 중…"으로 남는다 | `src/renderer/src/components/CalendarPanel.tsx:92-96` | 확인 |
| CSS 에 토큰 밖 간격·모서리 값이 있다(색은 한 곳) | `src/renderer/src/styles.css:648` 등, `src/renderer/src/issues/issues.css:65` 등 | 확인 |
| 기능 문서에 구현 전 서술이 남아 있다(외부 일정 읽기 전용, 일정 끌기 범위 밖, 글자색, 개발 단계 등 8곳) | `docs/calendar-sync.md:31`, `docs/issue-calendar.md:37`, `docs/calendar-events.md:45`, `docs/calendar-views.md:68`, `docs/app-settings.md:34`·`:47`, `docs/README.md:20`, `README.md:94` | 확인 |
| 추적표가 spec-doc 규칙과 어긋난다(R-WIN-07 에 D-WIN-06 누락, 행 순서, 테스트 열 "화면 캡처") | `docs/widget-window.md:57`, `docs/calendar-sync.md:17-18`, `docs/calendar-views.md:9` | 확인 |
| `npm run check-install` 이 이 PC 의 실제 설치본을 덮어쓰고 `-Uninstall` 이면 지운다(데이터는 남는다). README 구조 설명에 빠진 파일도 있다 | `scripts/check-install.ps1:27`·`:75`, `README.md:117` | 추정 |

## 이상 없음

- **창 보안 옵션**: 두 창 모두 `sandbox`, `contextIsolation` 이 켜져 있고 preload 는 정해진 함수만 노출한다.
- **IPC**: `Api` 26개 항목이 preload·`registerIpc` 와 채널·인자까지 일치한다. 이슈를 바꾸는 7개가 모두 `issuesChanged()` 로 감싸여 있다.
- **비밀 값**: 추적되는 파일에 Google 클라이언트 값·토큰 형태의 문자열이 없다. 토큰은 암호화해 저장하고 로그에 찍히지 않는다.
- **저장**: 원자적 쓰기, 기본값 병합, 삭제 시 하위·연결 정리.
- **규칙의 일관성**: 상위 유형·순환·차단·연결 검사를 main 과 화면이 `src/shared/` 의 같은 함수로 판정한다. 진척도 합산에 0 나누기가 없다.
- **날짜 규약**: 종료 exclusive 가 화면·끌기·main 변환에서 일관된다.
- **오류 처리**: renderer 에 오류를 삼키는 `catch` 가 없다. Win32 호출 실패는 일반 창으로 남는다.
- **iCal 가져오기**: 스킴·시간(15초)·크기(20MB) 제한, 실패 시 등록하지 않음.
- **패키징**: `dependencies` 는 koffi 하나, 네이티브 컴파일 없음, E2E 진입점은 패키징된 앱에서 꺼진다.
- **문서 경로**: 추적표·README·CLAUDE.md 의 코드·테스트·시나리오 경로가 모두 실제로 있다.

## 보지 못한 것

- 앱 실행, E2E, 설치본, 실제 Google 호출. 끌기·Esc·끌어다 놓기는 코드로만 판단했다.
- `.env` 와 빌드 결과물(`out/`, `dist/`).
- `reports/` 의 화면 캡처에 계정 정보가 찍혔는지.
- 두 테마에서의 실제 모습.
- e2e 시나리오 본문 일부와 테스트 파일 본문(이름만 본 것이 있다).
