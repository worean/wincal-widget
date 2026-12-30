# 저장소 구조 분리(앱·서버·공용)와 목록 계층 보기 검증

- 날짜: 2026-12-30 · 브랜치: `structure/monorepo`
- 범위: ① 저장소를 npm workspaces(`apps/desktop`, `apps/server`, `packages/shared`)로 나눔 ② 백엔드 서버 뼈대 ③ 일감 관리 창 목록의 열 너비 고정, 계층 보기, 기한 표시 변경

## 결과 요약

| 확인 | 방법 | 결과 |
|---|---|---|
| 타입 검사 | `npm run typecheck` (앱 main·renderer, 서버) | 통과 |
| 단위 테스트 | `npm test` | 20개 파일, 320개 통과(서버 3개, 목록 트리 10개 추가) |
| 서버 실행 | `npm run server:start` 후 `GET http://localhost:4000/api/health` | 200, `{"ok":true,"name":"@wincal/server","version":"0.1.0",…}` · 없는 주소는 404 |
| 패키징 | `npm run pack` 후 `WINCAL_USER_DATA=<임시>` 로 `apps/desktop/dist/win-unpacked/WinCalWidget.exe` 실행 | `[db] 마이그레이션 적용`, `[desktopPin] user32 로드 완료` 출력. Prisma 클라이언트·쿼리 엔진·마이그레이션·koffi 가 설치본 자리에 있음 |
| 화면(E2E) | 시나리오 12개 전체 | 모두 통과(`results.json`) |

패키징 확인은 구조 변경 직후(목록 화면을 고치기 전)에 했다. 그 뒤의 변경은 renderer 소스뿐이다.

## 구조 변경에서 고친 것

- import: `../shared/...` 64곳을 별칭 `@shared/...` 로 바꿈(앱 빌드 설정, tsconfig 3개, vitest 설정에 같은 별칭).
- 테스트 2개(`migrate.test.ts`, `issueDb.test.ts`)가 작업 폴더 기준으로 마이그레이션 폴더를 찾던 것을 파일 위치 기준으로 바꿈.
- E2E 결과 폴더를 저장소 루트 기준으로 맞춤(워크스페이스로 실행하면 작업 폴더가 `apps/desktop` 이 됨).
- `electron` 버전을 `45.8.2` 로 고정(워크스페이스에서는 electron-builder 가 범위 표기를 읽지 못함. 설치돼 있던 버전과 같다).
- Prisma 를 설치본에 넣는 경로를 루트 `node_modules` 로 바꿈(`electron-builder.yml`).
- 릴리스 워크플로의 버전 확인 경로를 `apps/desktop/package.json` 으로 바꿈.

## 목록 화면

| 캡처 | 내용 |
|---|---|
| `02-list.png` | 계층 보기(기본). 상위 이슈 아래에 하위 이슈가 들여 써짐. 지난 기한(WCW-4)은 날짜만 빨간색 |
| `02b-list-collapsed.png` | WCW-1 을 접은 상태 |
| `02c-list-tree-search.png` | "아이콘" 검색: 맞는 이슈(WCW-6)와 흐린 상위 이슈(WCW-5), 건수는 `1 / 6건` |
| `02d-list-flat.png` | 계층 보기를 끈 상태 |
| `03-list-filter.png` | 검색 + 상태 필터. 행이 1개여도 열 위치가 같음 |
| `04-wbs.png` | WBS 의 지난 기한도 날짜만 표시 |

열 너비(제목 제외)는 키 88 · 유형 76 · 상태 100 · 우선순위 84 · 시작일 96 · 기한 96 · 추정 56px 이고, 처음·접은 뒤·필터 뒤 세 번 재서 같은 값인 것을 시나리오가 확인한다.

## 확인하지 못한 것

- 긴 제목의 말줄임과 풍선 도움말, 창을 좁혔을 때 열이 차례로 숨는 동작(시나리오의 창 폭이 고정이라 자동 확인이 없다). 수동 확인 필요.
- 라이트 테마에서의 목록 화면(테마 시나리오는 위젯만 본다). 색은 토큰만 썼다.
- 첫 전체 실행에서 `update` 시나리오가 2건 실패했다가 단독 실행과 두 번째 전체 실행에서는 통과했다. 시간에 맞춰 기다리는 단계이고, 첫 실행 때는 타입 검사·테스트를 동시에 돌리고 있었다.
- 설치 파일(`npm run dist`, `npm run check-install`)과 GitHub Actions 릴리스는 새 구조에서 돌려 보지 않았다.
- 서버를 4000 포트로 켜 둔 채 위젯의 Google 계정 연결을 하면 같은 포트를 써서 실패한다(코드상 확인, 실행 확인은 안 함).
