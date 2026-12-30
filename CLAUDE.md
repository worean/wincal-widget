# WinCal 위젯 — 개발 지침

Windows 배경화면 달력·일정·일감 관리 위젯. Electron + React + TypeScript (electron-vite).

## 저장소 구조

npm workspaces 다. 의존성은 루트에서 한 번 설치하고(루트 `node_modules`), 명령도 루트에서 실행한다.

| 위치 | 패키지 | 내용 |
|---|---|---|
| `apps/desktop/` | `wincal-widget` | 데스크톱 앱(Electron): `src/main`·`src/preload`·`src/renderer`, `prisma/`, `e2e/`, `scripts/`, `build/`, `resources/`, 패키징·빌드 설정. 빌드 결과는 `apps/desktop/out/`, `apps/desktop/dist/` |
| `apps/server/` | `@wincal/server` | 백엔드 서버(Node). 기본 포트 4000 |
| `packages/shared/` | `@wincal/shared` | 앱과 서버가 함께 쓰는 타입·순수 규칙. `@shared/...` 로 import 한다 |
| 루트 | `wincal-workspace` | 워크스페이스 정의, 루트 명령, `vitest.config.ts`, `.env`, `docs/`, `reports/` |

- 앱과 서버는 서로의 소스를 import 하지 않는다. 함께 쓸 것은 `packages/shared` 에 둔다.
- `@shared` 별칭은 `apps/desktop/electron.vite.config.ts`, 각 `tsconfig`, `vitest.config.ts` 네 곳에 같은 값으로 있다. 하나를 바꾸면 모두 바꾼다.
- 아래에서 `main`·`renderer`·`shared/types.ts` 처럼 줄여 쓴 경로는 `apps/desktop/src/` 와 `packages/shared/src/` 아래를 가리킨다.

## 명령

- `npm run dev` — 앱 개발 실행(HMR)
- `npm run server:dev` — 서버 개발 실행(`http://127.0.0.1:4000`, 고치면 다시 시작). `npm run server:start` 는 한 번만 실행
- `npm run typecheck` — 앱(main/preload 와 renderer 각각)과 서버를 검사
- `npm test` — vitest (`scripts/test.mjs` 래퍼). 앱·서버·공용 코드의 테스트를 한 번에 돌린다
- `npm run db:generate` — Prisma 클라이언트 생성(`npm install` 때 자동 실행). `apps/desktop/prisma/schema.prisma` 를 바꾸면 다시 실행
- `npm run build` — `apps/desktop/out/` 에 빌드, `npm start` 로 빌드 결과 실행
- `npm run pack` — `apps/desktop/dist/win-unpacked` 에 패키징(설치 없음). `npm run dist` — NSIS 설치 파일 생성. 설정은 `apps/desktop/electron-builder.yml`
- `npm run release` — 빌드해서 GitHub 릴리스에 올린다(`GH_TOKEN` 필요). 보통은 `v<버전>` 태그를 푸시해 GitHub Actions(`.github/workflows/release.yml`)가 하게 한다. `npm run dist` 는 올리지 않는다
- `npm run check-install [-- -Uninstall]` — `apps/desktop/dist/` 의 설치 파일을 이 PC 에 조용히 설치해 확인(`apps/desktop/scripts/check-install.ps1`, 임시 데이터로 실행). `-Uninstall` 이면 제거까지 확인. 방법은 `README.md` "설치 파일 만들기"
- `npm run e2e -- <시나리오> [결과 폴더]` — 빌드 후 실제 앱을 임시 데이터로 띄워 시나리오를 실행(화면 캡처 + `results.json`). 시나리오: `issue-calendar`, `briefing`, `ical`, `issue-window`, `theme`, `google-event`, `filter`, `drag`, `event-drag`, `issue-links`, `settings`, `update`

코드를 바꾸면 `typecheck` 와 `test` 를 통과시킨 뒤 끝낸다.
테스트는 반드시 `npm test` 로 실행한다. `npx vitest` 를 직접 실행하면 작업 폴더의 드라이브 문자가 소문자(`d:\\...`)일 때 모든 테스트가 "Cannot read properties of undefined (reading 'config')" 로 실패한다(`scripts/test.mjs` 가 보정).

## 문서

- 요구사항/설계 사양: `docs/` (색인 `docs/README.md` 부터 읽는다). 읽거나 고칠 때는 **spec-doc 스킬**을 먼저 사용한다.
- 전체 구조·공통 규약: `docs/architecture.md`
- 기능을 추가·변경하면 같은 작업 안에서 해당 문서의 추적표(상태·코드·테스트)를 갱신한다.
- 프로젝트 소개·구조·실행 방법: `README.md`
- Git·버전 관리 규칙(커밋, 버전 올리기, 릴리스 태그): `.claude/rules/git.md`

## 규칙

- 데이터 모델·`Api`·기본값은 `packages/shared/src/types.ts` 가 유일한 정의다.
- 일감(프로젝트·이슈·연결·유형 구조)은 DB(`wincal.db`, Prisma 5.22·SQLite)에, 나머지는 JSON 파일에 저장한다. DB 는 `apps/desktop/src/main/db/` 에서만 쓰고, DB 의 모양(정수 id, DateTime)을 그 밖으로 내보내지 않는다. 앱 값과 DB 행의 변환은 `apps/desktop/src/main/db/issueMap.ts` 에만 둔다.
- DB 구조를 바꿀 때는 `apps/desktop/prisma/schema.prisma` 를 고치고 `apps/desktop/prisma/migrations/` 에 마이그레이션을 **새로 더한다**(이미 커밋한 마이그레이션은 고치지 않는다. 설치본이 적용한 기록과 어긋난다). 앱이 시작할 때 직접 적용하므로(`apps/desktop/src/main/db/migrate.ts`) SQL 은 한 문장이 줄 끝의 `;` 로 끝나게 쓴다. 바꾼 뒤 `issueDb.test.ts` 와 `npm run pack` 실행 확인을 한다.
- 일감을 바꾸는 `store` 함수는 `mutateIssues` 로 감싼다(순서대로 처리하고, DB 에 쓰지 못하면 메모리를 되돌린다).
- 프로젝트·이슈를 바꾸는 IPC 는 `issuesChanged()` 로 감싸 모든 창에 알린다(위젯과 일감 관리 창이 서로 갱신).
- IPC 를 추가할 때는 `shared/types.ts`(`Api`) → `apps/desktop/src/preload/index.ts` → `apps/desktop/src/main/index.ts`(`registerIpc`) 를 함께 고친다. 채널 이름은 `영역:동작`.
- renderer 는 sandbox 다. Node/Electron 모듈을 import 하지 않고 `window.api` 만 쓴다.
- 날짜: 종일 `YYYY-MM-DD`, 시간 지정 `YYYY-MM-DDTHH:mm`(로컬). **종료는 exclusive.** renderer 의 날짜 계산은 `apps/desktop/src/renderer/src/lib/date.ts`, main 의 외부 캘린더 시간 변환은 `apps/desktop/src/main/sync/timezone.ts` 함수만 사용한다.
- 달력 배치 로직(`apps/desktop/src/renderer/src/lib/`)은 순수 함수로 두고 바꾸면 테스트를 추가한다.
- Win32 호출은 `apps/desktop/src/main/desktopPin.ts` 처럼 koffi 로 하고, 실패해도 앱이 계속 동작하게 한다.
- UI 문구와 주석은 한국어.
- renderer 에서 오류를 삼키지 않는다. 처리하지 못한 오류는 `components/ErrorBoundary.tsx` 가 창에 표시한다(`catch` 로 잡았으면 사용자에게 보여 줄 방법을 함께 둔다).
- 화면 스타일은 디자인 시스템 토큰(`apps/desktop/src/renderer/src/tokens.css`)만 쓴다. 색·간격·모서리 값을 CSS 에 직접 적지 않는다. 다크·라이트 두 테마에서 모두 보이는지 확인한다. 아이콘은 `components/Icon.tsx`, 기한 표시는 `issues/Due.tsx` 를 쓴다. 규칙은 `docs/architecture.md` 공통 규약.
- 비밀 값(Google OAuth 클라이언트 등)은 `.env`(`MAIN_VITE_*`, gitignore 됨)에만 둔다. 코드·문서·보고서·커밋에 값을 적지 않는다. 항목을 추가하면 `.env.example` 과 `apps/desktop/src/main/env.d.ts` 를 함께 고친다.
- `.env` 는 저장소 루트에 하나만 둔다. 앱은 빌드할 때 `MAIN_VITE_*` 만 읽어 번들에 넣고, 서버는 실행할 때 전체를 읽는다. 서버만 쓰는 값에는 `MAIN_VITE_` 를 붙이지 않는다(붙이면 설치본에 들어간다).
- 서버(`apps/server`)는 Node 가 TypeScript 를 그대로 실행한다. 상대 import 에는 `.ts` 확장자를 쓰고, `@shared` 는 타입 import(`import type`)에만 쓴다(실행할 때는 별칭을 풀 수 없다). 서버에서 `packages/shared` 의 실행 코드가 필요해지면 번들 단계를 먼저 넣는다.
- 새 의존성은 꼭 필요할 때만 추가한다. 네이티브 컴파일이 필요한 모듈은 피한다.
- main 에서 `require` 하는 모듈만 `dependencies` 에 둔다(설치본에 들어감). renderer 전용 모듈은 `devDependencies`.
- 의존성은 쓰는 패키지의 `package.json` 에 적는다(앱은 `apps/desktop`, 서버는 `apps/server`). 루트에는 저장소 전체가 쓰는 도구(typescript, vitest)만 둔다. 추가는 루트에서 `npm install <이름> -w <패키지 이름>`.
- `apps/desktop/package.json` 의 `electron` 은 범위(`^`)가 아니라 정확한 버전으로 적는다. 워크스페이스에서는 electron-builder 가 범위를 읽지 못해 패키징이 멈춘다.
- 설치 파일(NSIS 설정, `apps/desktop/build/installer.nsh`)을 건드리면 `npm run dist` 후 `npm run check-install -- -Uninstall` 로 설치·제거까지 확인한다.
- 패키징을 건드리면 `npm run pack` 후 `WINCAL_USER_DATA=<임시 폴더>` 로 `apps/desktop/dist/win-unpacked/WinCalWidget.exe` 를 실행해 출력에 `[desktopPin] user32 로드 완료` 와 `[db] 마이그레이션 적용` 이 나오는지 확인한다(둘째는 새 데이터 폴더일 때).
- 여러 세션이 함께 개발할 때는 세션마다 새 브랜치(worktree)를 만들어 작업한다. `main` 에서 직접 작업하지 않는다. 절차는 `.claude/rules/git.md` "여러 세션이 함께 개발할 때".
- 병렬 에이전트 작업도 worktree 로 나누고, `shared/types.ts`·`main/store.ts`·`renderer/src/App.tsx`·`package.json`·공용 문서(README, CLAUDE.md, docs/README.md)는 한 번에 한 작업만 고치게 한다.

## 화면 확인 (E2E)

- 실행기: `apps/desktop/e2e/index.mjs` + `apps/desktop/src/main/e2e.ts` (`WINCAL_E2E=<시나리오 json>`, 패키징된 앱에서는 동작하지 않음). 시나리오: `apps/desktop/e2e/<이름>.mjs`.
- 화면을 바꾸면 기존 시나리오도 모두 다시 돌린다.
- 창은 위젯과 일감 관리 창(`#issues`, `apps/desktop/src/renderer/src/issues/`) 둘이다. 시나리오 단계에 `window: 'issues'` 를 주면 일감 관리 창에서 실행·캡처한다.
- 시나리오는 실제 창에서 DOM 을 조작하고 단계마다 기대값 비교와 캡처를 남긴다. `WINCAL_USER_DATA` 로 데이터 폴더를 분리하므로 사용자 데이터를 건드리지 않는다.
- 화면이 바뀌는 기능을 만들면 시나리오에 단계를 추가하고, 캡처를 직접 열어 확인한다.
- 결과 보고는 `reports/<날짜>-<주제>/` 에 `report.md`, `results.json`, `screenshots/` 로 남긴다.
- 배경화면 고정(Z 순서)은 `apps/desktop/scripts/check-desktop-pin.ps1` 로 확인한다. 바탕화면 보기를 두 번 전환해 사용자의 모든 창이 잠시 숨으므로 고정 로직을 바꿨을 때만 실행한다.
- 트레이, 드래그/리사이즈는 자동으로 확인할 수 없으므로 수동 확인이 필요하다고 보고한다.
