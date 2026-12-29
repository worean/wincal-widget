# 일감 DB 연결(Prisma 5.22)과 백로그 상태 검증 보고 (2026-12-30)

- 대상: 일감(프로젝트·이슈·연결·유형 구조)의 저장을 JSON 파일에서 SQLite(`wincal.db`, Prisma 5.22)로 옮긴 변경과, 상태에 백로그를 더한 변경
- 설계: `docs/issue-tracking.md` D-ISS-02, D-ISS-04, D-ISS-08 / 구조: `docs/architecture.md` 데이터 흐름

## 결과

| 확인 | 결과 |
|---|---|
| `npm run typecheck` | 통과 |
| `npm test` | 18개 파일 307건 통과 (새 테스트 38건: `issueMap` 18, `migrate` 6, `issueDb` 9, `backlog` 5) |
| 화면 시나리오 12개 | 235건 모두 통과 (아래 표) |
| `npm run pack` 후 실행 | 새 데이터 폴더에서 마이그레이션 적용, JSON 일감 가져오기, `[desktopPin] user32 로드 완료` 확인 |
| `prisma migrate status` | 앱이 만든 DB 를 "Database schema is up to date" 로 읽음 |

| 시나리오 | 검증 | 시나리오 | 검증 |
|---|---|---|---|
| issue-calendar | 22/22 | filter | 16/16 |
| briefing | 22/22 | drag | 16/16 |
| ical | 20/20 | event-drag | 16/16 |
| issue-window | 39/39 | issue-links | 21/21 |
| theme | 12/12 | settings | 20/20 |
| google-event | 18/18 | update | 13/13 |

결과와 캡처는 이 폴더의 `<시나리오>/results.json`, `<시나리오>/screenshots/` 에 있다.

## 무엇을 확인했나

- **JSON 에서 DB 로 옮기기**: 시나리오는 모두 예전 형식(JSON 에 `projects`, `issues`, `links`)으로 데이터를 심는다. 앱이 처음 뜰 때 이를 DB 로 옮기고 이후 화면이 이전과 같이 동작하는 것을 12개 시나리오가 확인한다. 패키징한 앱에서도 프로젝트 1·이슈 2를 옮긴 뒤 DB 에 상위 연결·상태가 들어가고 JSON 에서 일감 키가 빠진 것을 직접 열어 확인했다.
- **재시작 후 유지**: `issue-window`, `issue-links` 는 앱을 껐다 켠 뒤 프로젝트·순서·상위·상태·연결·유형 구조가 남아 있는지 본다. 두 번째 실행은 DB 에서만 읽는다.
- **저장 결과**: 시나리오의 저장 확인(`checkSaved`)은 앱이 끝내기 직전에 DB 에서 다시 읽은 내용으로 한다(메모리가 아니라 DB 에 실제로 들어간 값).
- **DB 계층**(`issueDb.test.ts`, 임시 SQLite 파일): 저장·다시 읽기, 닫고 다시 열기, 새 이슈끼리의 상하위, 이슈 삭제 시 연결 삭제와 하위의 상위 끊기, 프로젝트 삭제 시 함께 삭제, 저장 실패 시 아무것도 바뀌지 않음, 유형 구조 저장.
- **백로그**: 보드에 백로그 열이 생기고, 이슈를 백로그로 옮기면 진척도에서 빠지며(2/4 → 2/3), 할 일로 되돌리면 다시 들어간다(`issue-window` 의 `06b-board-backlog.png`). 브리핑·진척도·차단 규칙은 `backlog.test.ts`.

## 확인하지 못한 것

- **실제 사용자 데이터의 이전**: 이 PC 의 `%APPDATA%\wincal-widget` 은 건드리지 않았다. 다음에 앱을 실행하면 그때 옮겨지고, 옮기기 전 파일이 `wincal-data.json.before-db` 로 남는다.
- **설치 파일**: `npm run dist` 와 `npm run check-install` 은 돌리지 않았다(`npm run pack` 결과만 실행). 이미 설치된 이전 버전 위에 업데이트로 올렸을 때의 동작도 보지 않았다.
- **DB 를 열지 못하는 경우의 화면**: 오류 상자를 띄우고 달력만 동작하게 하는 경로는 코드로만 있고 실행해 보지 않았다.
- **두 창이 동시에 저장하는 경우**: 순서대로 처리하도록 만들었지만 동시 저장을 만들어 보지는 않았다.
- **라이트 테마의 백로그 열**, 백로그 이슈가 많을 때의 보드 모습.
- 보드에서 카드를 끌어 백로그로 옮기는 동작(시나리오는 ◀ 버튼으로 옮긴다).

## 참고

- 작업 중 `issue-links` 가 한 번 실패했다(이슈 상세가 열리기 전에 다음 단계가 실행됨). 바로 다시 돌린 두 번과 마지막 전체 실행에서는 통과했다. DB 연결 전에도 같은 일이 있었는지는 모른다.
- 설치본 크기: 쿼리 엔진과 클라이언트로 `resources/node_modules` 가 약 19MB 늘었다.
