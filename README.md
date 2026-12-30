# 배경화면 달력 위젯 프로그램 (WinCal 위젯)

Windows 바탕화면에 붙어 있는 달력·일정·일감 관리 위젯입니다.
구글 캘린더와 비슷한 월간/주간 달력을 배경화면 위에 띄우고, 이후 외부 캘린더 연동과 JIRA 방식의 일감 관리를 더해
"오늘 무엇을 해야 하는지"를 바탕화면에서 바로 확인하는 것을 목표로 합니다.

## 기능

| 단계 | 기능 | 상태 |
|---|---|---|
| 1 | 배경화면 위젯 창(다른 창 아래에 고정, 트레이 제어, 이동/크기/잠금, 불투명도) | 구현됨 · 수동 검증 필요 |
| 1 | 월간/주간 달력, 한 줄 일정 카드, 여러 날 일정 이어 그리기, "+N개 더보기" | 구현됨 |
| 1 | 표시 설정: 오전/오후·24시간제, 일/월요일 시작, 주간 표시 시간대(기본 9~20시) | 구현됨 |
| 1 | 로컬 일정 생성/편집/삭제 | 구현됨 · 수동 검증 필요 |
| 2 | iCal(ICS) 캘린더 추가(주소·파일), 읽기 전용 표시, 자동(기본 5분)·수동 새로고침, 실패 시 마지막 일정 유지 | 구현됨 · 실제 원격 주소는 미확인 |
| 2 | Google 캘린더 연동(계정 연결, 자동 새로고침), Google 캘린더에 일정 추가·수정·삭제(반복, 위치, 알림, 색상, 공개 설정) | 구현됨 · 실제 저장은 수동 검증 필요 |
| 2 | CalDAV 연동 | 계획 |
| 3 | 일감 관리 창(별도 창): 전체 현황, 프로젝트별 목록·보드·WBS 보기, 프로젝트 추가/설정/삭제, 이슈 등록/편집/삭제(유형·상태·우선순위·기간·추정/소요 시간·상위 이슈) | 구현됨 · 보드 끌어 놓기는 수동 검증 필요 |
| 3 | 이슈를 달력에 표시(외부 캘린더로는 내보내지 않음), 달력 필터(이슈 유형·캘린더·프로젝트 중첩) | 구현됨 |
| 3 | 오늘 할 일 브리핑 패널(지연·오늘 기한·진행 중 이슈, 오늘 일정, 프로젝트 진척도·남은 기간) | 구현됨 |
| 3 | 유형 구조 설정(유형별로 둘 수 있는 하위 유형), 이슈 연결(차단·중복·관련 — 차단된 이슈는 진행 불가, 중복은 진척도 제외·원본과 함께 완료) | 구현됨 |
| 3 | 일감 관리 확장(워크플로 편집, 레이블, 댓글, 스프린트, 타임라인) | 계획 |
| - | Windows 설치 파일 패키징 | 구현됨 · 설치·실행·제거 확인(`npm run check-install`), 설치본의 화면 기능은 수동 확인 필요 |

기능별 요구사항과 설계는 [docs/README.md](docs/README.md) 에서 찾을 수 있습니다.

## 필수 요구사항

- Windows 10/11 (배경화면 고정은 Windows 전용)
- Node.js 22.18 이상, npm (기준 버전은 `.nvmrc`. 서버를 TypeScript 그대로 실행하므로 22.18 이상이 필요합니다)

## Google 캘린더 연동 설정

Google 캘린더를 쓰려면 OAuth 클라이언트가 필요합니다. 없어도 나머지 기능은 동작합니다.

1. Google Cloud Console 에서 **Google Calendar API** 를 사용 설정하고, OAuth 클라이언트(웹 애플리케이션)를 만들어 승인된 리디렉션 URI 에 `http://localhost:4000/api/auth/google/callback` 을 등록합니다.
2. `.env.example` 을 `.env` 로 복사해 클라이언트 ID 와 보안 비밀을 넣습니다. `.env` 는 저장소에 올라가지 않습니다.
3. 앱을 다시 빌드(또는 `npm run dev` 재시작)하고, 위젯의 캘린더 → **Google 계정 연결**을 누르면 기본 브라우저에서 로그인합니다.

- 로그인하는 동안 4000번 포트를 잠시 씁니다. 다른 프로그램이 쓰고 있으면 끄고 다시 시도하세요. **백엔드 서버의 기본 포트도 4000 이라, 같은 PC 에서 서버를 켜 둔 채로는 Google 계정 연결이 되지 않습니다.** 서버를 잠시 끄거나 `.env` 의 `SERVER_PORT` 를 바꾸세요.
- OAuth 동의 화면이 "테스트" 상태면 로그인할 계정을 테스트 사용자로 등록해야 합니다.
- `.env` 값은 빌드할 때 앱에 들어가므로, 설치 파일을 남에게 주면 보안 비밀도 함께 전달됩니다.

## 개발 방법

```bash
npm install        # 의존성 설치 (앱·서버 모두, Electron 바이너리 포함, Prisma 클라이언트 생성)
npm run dev        # 앱 개발 실행 (코드 수정 시 자동 반영)
npm run server:dev # 백엔드 서버 개발 실행 (http://127.0.0.1:4000, 코드 수정 시 다시 시작). server:start 는 한 번만 실행
npm run typecheck  # 타입 검사 (앱과 서버)
npm test           # 단위 테스트 (앱·서버·공용 코드 전체)
npm run e2e -- briefing   # 실제 앱을 띄워 화면 조작 시나리오 실행 (issue-calendar | briefing | ical | issue-window | theme | google-event | filter | drag | event-drag | issue-links | settings | update, 결과: reports/latest)
npm run build      # apps/desktop/out/ 에 빌드
npm start          # 빌드 결과 실행
npm run pack       # apps/desktop/dist/win-unpacked 에 설치 없이 실행 가능한 앱 생성 (패키징 확인용)
npm run dist       # apps/desktop/dist/ 에 Windows 설치 파일 생성 (WinCal-Widget-Setup-<버전>.exe, 사용자 단위 설치)
npm run icon       # apps/desktop/build/icon.ico 다시 생성 (아이콘 모양을 바꿀 때만)
```

## 설치 파일 만들기

```bash
npm install            # 처음 한 번
npm run typecheck && npm test
npm run dist           # apps/desktop/dist/WinCal-Widget-Setup-<버전>.exe 생성 (약 110MB, 2~3분)
npm run check-install  # 만든 설치 파일을 실제로 설치해 확인 (아래 참고)
```

1. **버전**: `apps/desktop/package.json` 의 `version` 을 올립니다. 설치 파일 이름과 "설정 > 앱"에 표시되는 버전이 됩니다. 같은 PC 에 더 높은 버전을 설치하면 이전 설치를 덮어씁니다(데이터 유지).
2. **Google 연동을 넣으려면** 빌드 전에 `.env` 를 채웁니다(위 "Google 캘린더 연동 설정"). 값은 빌드할 때 앱에 들어가므로 그 설치 파일을 남에게 주면 보안 비밀도 함께 전달됩니다. `.env` 없이 빌드하면 Google 연결만 빠진 설치 파일이 됩니다.
3. **빌드**: `npm run dist`. 설정은 `apps/desktop/electron-builder.yml`, 아이콘은 `apps/desktop/build/icon.ico`, 제거 시 동작은 `apps/desktop/build/installer.nsh` 입니다. 결과물(`apps/desktop/dist/`)은 저장소에 올리지 않습니다.
4. **확인**: `npm run check-install` 은 설치 파일을 조용히 설치(`/S`)한 뒤 설치 폴더·실행 파일·시작 메뉴 바로 가기·제거 정보를 확인하고, 설치된 앱을 임시 데이터 폴더로 띄워 `[desktopPin] user32 로드 완료` 가 나오는지 봅니다. 실제 데이터는 건드리지 않습니다. 제거까지 확인하려면 `npm run check-install -- -Uninstall`.

| 항목 | 내용 |
|---|---|
| 설치 방식 | 사용자 단위 원클릭 설치(관리자 권한 불필요). 실행하면 묻지 않고 설치한 뒤 앱을 띄웁니다 |
| 설치 위치 | `%LOCALAPPDATA%\Programs\wincal-widget` |
| 바로 가기 | 시작 메뉴 "WinCal Widget" (바탕화면 바로 가기 없음) |
| 데이터 | `%APPDATA%\wincal-widget` — 개발 실행과 같은 폴더라 둘을 동시에 띄울 수 없습니다(`WINCAL_USER_DATA` 로 분리 가능) |
| 제거 | "설정 > 앱 > 설치된 앱"의 WinCal Widget. 자동 시작 등록은 지우고 데이터는 남깁니다 |
| 조용한 설치·제거 | `WinCal-Widget-Setup-<버전>.exe /S`, `"...\wincal-widget\Uninstall WinCalWidget.exe" /S` |

설치 파일은 코드 서명이 없어 다른 PC 에서 실행하면 SmartScreen 경고가 나옵니다("추가 정보 > 실행").

실행하면 위젯이 화면 우상단에 나타나고 트레이에 달력 아이콘이 생깁니다. 종료는 트레이 아이콘 우클릭 → 종료.

사용 데이터는 `%APPDATA%\wincal-widget\` 에 저장됩니다. 설정·일정·창 위치는 `wincal-data.json`, 일감(프로젝트·이슈·연결)은 `wincal.db`(SQLite) 입니다.
이전 버전에서 올리면 처음 실행할 때 JSON 에 있던 일감을 DB 로 옮기고, 옮기기 전 파일을 `wincal-data.json.before-db` 로 남깁니다.

## 업데이트 배포 (자동 업데이트)

설치한 앱은 이 저장소의 **GitHub 릴리스**에서 새 버전을 찾아 스스로 업데이트합니다. 시작 20초 뒤와 6시간마다 확인해 받아 두고, 트레이 알림으로 알린 뒤 다시 시작할 때 설치합니다. 설정의 "업데이트 확인"·트레이 메뉴로 직접 확인할 수 있고, "자동 업데이트"를 끄면 직접 확인했을 때만 받습니다.

새 버전 내는 순서:

```bash
npm version 0.2.0 --no-git-tag-version -w wincal-widget   # apps/desktop/package.json 의 version 을 올린다
git commit -am "0.2.0" && git push
git tag v0.2.0 && git push origin v0.2.0 # 태그를 푸시하면 GitHub Actions 가 빌드해 릴리스에 올린다
```

- 태그 이름은 `v<apps/desktop/package.json 의 version>` 과 같아야 합니다(다르면 워크플로가 멈춥니다).
- 릴리스에는 `WinCal-Widget-Setup-<버전>.exe`, `.exe.blockmap`, `latest.yml` 세 파일이 올라갑니다. 앱은 `latest.yml` 을 보고 새 버전인지 판단하므로 지우면 안 됩니다.
- 저장소(릴리스)가 **공개**여야 설치한 앱이 읽을 수 있습니다.
- Google 연동을 넣으려면 저장소 Settings > Secrets and variables > Actions 에 `MAIN_VITE_GOOGLE_CLIENT_ID`, `MAIN_VITE_GOOGLE_CLIENT_SECRET` 을 등록합니다. 이 값은 공개되는 설치 파일 안에 들어갑니다.
- Actions 없이 올리려면 `GH_TOKEN`(저장소 쓰기 권한 토큰)을 환경 변수로 두고 `npm run release` 를 실행합니다.
- 자동 업데이트가 없던 0.1.0 설치본은 새 설치 파일로 한 번 직접 설치해야 합니다. 그 뒤부터 자동으로 올라갑니다.

## 사용법

- **이동/크기**: 상단 바를 끌어 이동, 우하단 모서리를 끌어 크기 변경. 설정이나 트레이 메뉴에서 잠글 수 있습니다.
- **일정 추가**: 월간의 날짜 칸 또는 주간의 시간 칸을 클릭합니다.
- **일정 편집/삭제**: 일정 카드를 클릭합니다.
- **일감**: 상단의 "일감" 버튼(또는 트레이 메뉴)으로 일감 관리 창을 엽니다. 전체 현황에서 모든 프로젝트를 훑어보고, 프로젝트를 고르면 목록·보드·WBS 로 이슈를 관리합니다. 시작일이나 기한이 있는 이슈는 위젯 달력에 표시되고, 달력의 이슈 카드를 누르면 위젯에서 바로 이슈가 열립니다.
- **캘린더**: 상단의 "캘린더" 버튼에서 iCal 주소나 .ics 파일을 추가하고 표시 여부·새로고침·삭제를 합니다. 외부 일정은 읽기 전용입니다.
- **브리핑**: 달력 오른쪽 패널에 오늘 할 일이 모입니다. 체크하면 완료 처리, 항목을 누르면 상세가 열리고, 상단 "브리핑" 버튼으로 접습니다.
- **설정**: 우상단 톱니바퀴.

## 구조

저장소는 npm workspaces 로 데스크톱 앱, 백엔드 서버, 둘이 함께 쓰는 코드를 나눕니다. 의존성은 루트에서 한 번(`npm install`) 설치하고, 명령도 루트에서 실행합니다.

```
apps/
  desktop/           데스크톱 앱(Electron). 패키지 이름 wincal-widget, 버전의 기준(package.json)
    src/
      main/            Electron 메인 프로세스
        index.ts         위젯 창·일감 관리 창, 트레이, IPC 등록
        e2e.ts           개발용 E2E 실행기
        desktopPin.ts    Win32 로 창을 배경화면 위(다른 창 아래)에 고정
        store.ts         저장소: 설정·일정은 JSON 파일, 일감은 DB(메모리에 올려 두고 바뀐 것만 쓴다)
        db/              일감 DB(Prisma): issueDb.ts(읽기·쓰기), issueMap.ts(앱 값 ↔ DB 행 변환), migrate.ts(마이그레이션 적용) + 테스트
        sync/            외부 캘린더: manager.ts(주기적 새로고침·캐시), provider.ts 인터페이스, google.ts(Google 제공자·OAuth)·googleAccount.ts(연결·토큰 보관), ICS 파서·시간대·반복 전개 + 테스트
      preload/
        index.ts         renderer 에 window.api 노출
      renderer/        React UI
        src/main.tsx       창 구분(위젯 / #issues 일감 관리 창)
        src/App.tsx        위젯: 상단 바, 화면 전환, 상태 관리
        src/tokens.css     디자인 시스템 토큰(색·글꼴·간격·모서리, 다크·라이트 테마)과 글꼴 등록
        src/assets/fonts/  IBM Plex Sans KR, MesloLGS NF (라이선스: public/licenses/)
        src/components/    MonthView, WeekView, EventBar, EventDialog, SettingsPanel, CalendarPanel, IssueDialog, BriefingPanel, FilterPanel(달력 필터), Icon(Lucide 아이콘), ErrorBoundary(오류 표시)
        src/issues/        일감 관리 창: IssueApp, Overview(전체 현황), IssueList(목록), Board(보드), WbsTable(WBS), ProjectDialog, HierarchyDialog(유형 구조), Marks(차단·중복 배지), Due(기한 표시)
        src/lib/           date.ts(날짜 계산), layout.ts(일정 카드 배치) + 테스트, theme.ts(테마 적용)
    prisma/            일감 DB: schema.prisma(스키마), migrations/(표를 만드는 SQL, 앱이 시작할 때 적용)
    e2e/               E2E 실행기(index.mjs)와 시나리오
    scripts/           make-icon.mjs(아이콘 생성), make-menu-icons.cjs, check-install.ps1(설치 확인), check-desktop-pin.ps1
    resources/         앱에 포함되는 리소스: menu/(트레이 메뉴 아이콘, `npm run menu-icons` 로 생성)
    build/             설치 파일 리소스 (icon.ico, installer.nsh)
    electron-builder.yml     패키징 설정
    electron.vite.config.ts  빌드 설정(.env 는 저장소 루트에서 읽는다)
  server/            백엔드 서버(Node). 패키지 이름 @wincal/server
    src/
      index.ts         진입점: 포트(SERVER_PORT, 기본 4000)를 열고 종료 신호를 처리
      app.ts           HTTP 요청 처리(지금은 상태 확인 GET /api/health) + 테스트
packages/
  shared/            앱과 서버가 함께 쓰는 코드(import 는 `@shared/...`). Node/Electron/DB 를 쓰지 않는다
    src/
      types.ts         데이터 모델, IPC Api 인터페이스, 기본 설정, 서버 응답 타입
      issues.ts        이슈 → 달력 일정 변환 + 테스트
      briefing.ts      오늘 할 일 브리핑 계산 + 테스트
      wbs.ts           WBS 트리, 계층 규칙, 진척도 롤업 + 테스트
      links.ts         이슈 연결(차단·중복·관련) 규칙 + 테스트
scripts/             test.mjs(테스트 실행 래퍼, 저장소 전체의 테스트를 한 번에 돌린다)
package.json         워크스페이스 정의와 루트 명령(각 패키지의 스크립트를 부른다)
vitest.config.ts     테스트 설정
.env                 비밀 값과 서버 주소(저장소에 올리지 않는다, 예시는 .env.example)
reports/             검증 결과 보고(보고서, 결과, 화면 캡처)
docs/                기능별 요구사항·설계 사양 (색인: docs/README.md)
.claude/skills/      문서 작성 규칙(spec-doc)과 템플릿
CLAUDE.md            Claude 개발 지침
```
