# 배경화면 위젯 창

> 범위: 달력을 담는 창이 배경화면 위젯처럼 동작하게 하는 것(고정, 이동/크기, 트레이) · 접두사: `WIN` · 관련: [app-settings.md](app-settings.md)

## 추적표

| REQ | 요구사항 | 상태 | 설계 | 코드 | 테스트 |
|---|---|---|---|---|---|
| R-WIN-01 | 위젯은 바탕화면 위, 다른 모든 창의 아래에 표시되어 다른 창을 가리지 않는다 | 완료 | D-WIN-01 | apps/desktop/src/main/desktopPin.ts | apps/desktop/scripts/check-desktop-pin.ps1 |
| R-WIN-02 | 바탕화면 보기(Win+D) 상태에서도 위젯이 보인다 | 완료 | D-WIN-01 | apps/desktop/src/main/desktopPin.ts | apps/desktop/scripts/check-desktop-pin.ps1 |
| R-WIN-03 | 위젯은 작업 표시줄과 Alt+Tab 에 나타나지 않고 트레이 아이콘으로 제어한다(잠금, 위치 초기화, 일감 관리 열기, 종료) | 진행 | D-WIN-02 | apps/desktop/src/main/index.ts | 수동(미검증) |
| R-WIN-04 | 상단 바를 끌어 이동하고 우하단 핸들로 크기를 바꿀 수 있으며, 위치·크기는 재시작 후에도 유지된다 | 진행 | D-WIN-03 | apps/desktop/src/main/index.ts, apps/desktop/src/renderer/src/App.tsx | 수동(미검증) |
| R-WIN-05 | 잠금 상태에서는 이동과 크기 변경이 되지 않는다 | 진행 | D-WIN-03 | apps/desktop/src/renderer/src/App.tsx | 수동(미검증) |
| R-WIN-06 | 배경 불투명도를 조절할 수 있고 배경화면이 비쳐 보인다 | 진행 | D-WIN-04 | apps/desktop/src/renderer/src/styles.css | 수동(미검증) |
| R-WIN-07 | Windows 로그인 시 자동 시작을 켜고 끌 수 있다 | 진행 | D-WIN-05 | apps/desktop/src/main/index.ts | - |
| R-WIN-08 | 앱은 한 번만 실행된다 | 진행 | D-WIN-02 | apps/desktop/src/main/index.ts | - |
| R-WIN-09 | 설치 파일로 배포할 수 있다 | 완료 | D-WIN-06 | apps/desktop/electron-builder.yml, apps/desktop/build/installer.nsh | apps/desktop/scripts/check-install.ps1 (설치·실행·제거. 자동 시작 삭제와 다른 PC 설치는 수동) |
| R-WIN-10 | 바탕화면 보기로 전환하거나 돌아올 때 위젯이 깜박이지 않고, 돌아온 뒤 다른 창 위에 남지 않는다 | 진행 | D-WIN-01 | apps/desktop/src/main/desktopPin.ts | apps/desktop/scripts/check-desktop-pin.ps1 (바탕화면 우클릭 중 동작은 수동 확인 필요) |
| R-WIN-11 | 설치한 앱은 GitHub 릴리스에서 새 버전을 스스로 확인해 받아 두고, 다시 시작할 때 설치한다 | 완료 | D-WIN-07 | apps/desktop/src/main/updater.ts, packages/shared/src/update.ts | update.test.ts, 수동(0.2.0 설치본 → 0.2.2, reports/2026-12-30-auto-update-check) |
| R-WIN-12 | 설정 화면과 트레이 메뉴에서 업데이트를 직접 확인·설치할 수 있고, 자동 업데이트를 끌 수 있다 | 진행 | D-WIN-07 | apps/desktop/src/renderer/src/components/SettingsPanel.tsx, apps/desktop/src/main/index.ts | apps/desktop/e2e/update.mjs (트레이 메뉴·알림은 수동) |
| R-WIN-13 | 버전 태그를 푸시하면 설치 파일을 만들어 GitHub 릴리스에 올린다 | 완료 | D-WIN-08 | .github/workflows/release.yml, apps/desktop/electron-builder.yml | 수동(v0.2.2 릴리스) |

## 설계 사양

### D-WIN-01 바탕화면 창의 소유 창으로 고정 ← R-WIN-01, R-WIN-02, R-WIN-10

- 위젯을 바탕화면 창(바탕화면 아이콘 `SHELLDLL_DefView` 를 가진 최상위 창. Progman 또는 WorkerW)의 **소유 창**으로 만든다(`GWLP_HWNDPARENT`). Windows 가 소유 창을 소유자 바로 위에 유지하므로 바탕화면 보기(Win+D)로 바탕화면이 앞으로 나올 때 위젯이 같이 나온다.
- 바탕화면 보기 중에는 위젯의 Z 순서를 건드리지 않는다. 이전 구현은 0.5초마다 상태를 확인해 최상위로 올렸다 내렸는데, 감지 지연으로 전환 직후 깜박였고, 바탕화면에서 우클릭 메뉴 등이 전경이 되면 올림/내림을 반복했고, 복귀 후 최상위에 남는 경우가 있어 폐기했다. 최상위(`HWND_TOPMOST`)는 쓰지 않는다.
- 창들이 돌아올 때 Windows 는 소유 창을 다시 내려 주지 않는다. 그래서 250ms 마다 "위젯 아래의 첫 보이는 창이 바탕화면인가"를 확인해 아닐 때만 `HWND_BOTTOM` 으로 내린다. 바탕화면 보기 중에는 항상 바탕화면 바로 위이므로 이 동작이 일어나지 않는다.
- 포커스를 받을 때도 `HWND_BOTTOM` 으로 내린다. 포커스는 유지되므로 클릭·입력은 정상 동작한다.
- 소유 창은 소유자가 없어지면 함께 닫힌다. 탐색기(셸)가 다시 시작돼 창이 닫히면, 사용자가 종료한 것이 아닌 한 2초 뒤 창을 다시 만든다. 바탕화면 창이 바뀌었는지는 약 3초마다 확인해 소유자를 다시 맞춘다.
- Win32 로드에 실패하면 경고만 남기고 일반 창으로 동작한다.
- WorkerW 에 자식으로 붙이는 방식은 쓰지 않는다: 아이콘 뒤에 깔려 입력을 직접 전달해야 하고, Windows 11 24H2 이후 셸 구조가 달라져 깨지기 쉽다.
- 검증: `apps/desktop/scripts/check-desktop-pin.ps1` 이 바탕화면 보기를 두 번 전환하며 Z 순서를 기록한다(모든 창이 잠시 숨으므로 필요할 때만 실행).

### D-WIN-02 창 속성과 트레이 ← R-WIN-03, R-WIN-08

- 프레임 없는 투명 창, `skipTaskbar`, 최소화/최대화/전체 화면 불가.
- 트레이 메뉴의 잠금 체크는 설정(`locked`)과 같은 값이며 어느 쪽에서 바꿔도 서로 반영된다(`settings:changed`).
- 단일 인스턴스 잠금. 두 번째 실행은 즉시 종료한다.
- 트레이 아이콘은 이미지 파일 없이 코드로 그린다(패키징 전까지 자산 의존을 없애기 위함).
- 트레이 메뉴 항목에는 화면과 같은 Lucide 아이콘을 붙인다. 그림은 `apps/desktop/resources/menu/` 의 PNG(`npm run menu-icons` 로 생성, 100%·200% 배율, 밝은 메뉴용·어두운 메뉴용)이며 Windows 테마에 맞는 것을 고른다. 체크 항목에는 아이콘을 붙일 수 없어 잠금은 "잠금 / 잠금 해제"로 문구를 바꿔 표시한다.

### D-WIN-03 이동·크기·잠금 ← R-WIN-04, R-WIN-05

- 이동: 상단 바를 `-webkit-app-region: drag` 로 지정. 잠금이면 `no-drag`.
- 크기: 투명 창은 OS 리사이즈가 불안정하므로 `resizable: false` 로 두고, 우하단 핸들의 포인터 이동량을 `window:resize` 로 보내 main 이 `setBounds` 한다. 최소 420×320. 잠금이면 핸들을 숨기고 main 도 요청을 무시한다.
- 위치·크기는 변경 400ms 후 저장한다. 시작할 때 저장된 위치가 어느 모니터에도 걸치지 않으면 기본 위치(주 모니터 작업 영역 우상단)로 되돌린다.

### D-WIN-04 배경 ← R-WIN-06

- 창 자체는 완전 투명, 위젯 패널의 배경 알파만 설정값(`opacity`, 0.2~1)으로 조절한다. 글자와 일정 카드는 항상 불투명해 가독성을 유지한다.

### D-WIN-05 자동 시작 ← R-WIN-07

- `app.setLoginItemSettings` 를 쓴다. 개발 실행에서는 `electron.exe` 가 등록되므로 패키징된 앱에서만 적용한다.
- 시작할 때마다 설정값으로 다시 등록/해제한다. 등록되는 경로가 실행 중인 exe 이므로 설치 위치가 바뀌어도 다음 실행에서 바로잡힌다.
- 레지스트리(HKCU Run) 값 이름을 `WinCalWidget` 으로 고정한다. 제거 프로그램이 같은 이름을 지워 제거 후 죽은 시작 항목이 남지 않게 하기 위함이다(D-WIN-06).

### D-WIN-06 설치 파일 패키징 ← R-WIN-09, R-WIN-07

- electron-builder 로 NSIS x64 설치 파일을 만든다(`npm run dist` → `apps/desktop/dist/`, 빠른 확인은 `npm run pack` → `apps/desktop/dist/win-unpacked`). 설정은 `apps/desktop/electron-builder.yml` 한 곳에 둔다.
- 사용자 단위 원클릭 설치(`perMachine: false`): 관리자 권한 없이 `%LOCALAPPDATA%\Programs` 에 설치된다. 자동 시작도 HKCU 만 쓰므로 권한 상승이 필요 없다.
- `productName` 은 `package.json` 이 아니라 빌더 설정에만 둔다. 앱 이름(`package.json` 의 `name`)이 그대로라 데이터 폴더가 개발 실행과 같은 `%APPDATA%\wincal-widget` 로 유지된다. 그래서 설치본과 개발 실행은 단일 인스턴스 잠금도 공유한다(동시에 띄우려면 `WINCAL_USER_DATA` 로 분리).
- 실행 시 필요한 모듈만 `dependencies` 에 둔다(현재 koffi 뿐). React 는 vite 가 renderer 번들에 넣으므로 `devDependencies` 다. main 에서 `require` 하는 모듈을 추가하면 `dependencies` 에 넣어야 설치본에 들어간다.
- koffi 는 Node-API 사전 빌드 바이너리(`@koromix/koffi-win32-x64`)를 쓰므로 재컴파일하지 않고(`npmRebuild: false`), 바이너리는 asar 밖(`app.asar.unpacked`)에 푼다. koffi 의 문서·C 소스는 뺀다.
- 로드 실패는 일반 창으로 조용히 넘어가므로(D-WIN-01), 성공했을 때 main 이 `[desktopPin] user32 로드 완료` 를 표준 출력에 남긴다. 패키징 후에는 exe 의 출력에서 이 줄을 확인한다.
- Chromium 언어 파일은 ko, en-US 만 넣는다.
- exe·설치 파일 아이콘(`apps/desktop/build/icon.ico`)은 `apps/desktop/scripts/make-icon.mjs` 가 코드로 그린 결과물을 커밋해 둔다(`npm run icon`). 트레이 아이콘은 계속 실행 중에 그린다(D-WIN-02).
- 제거할 때 자동 시작 등록을 지운다(`apps/desktop/build/installer.nsh`, 업데이트로 인한 제거는 제외). 사용자 데이터는 지우지 않는다.
- 설치 폴더 이름은 `productName` 이 아니라 `apps/desktop/package.json` 의 `name` 을 따른다(`%LOCALAPPDATA%\Programs\wincal-widget`). 제거 프로그램은 `Uninstall WinCalWidget.exe` 다. 확인 스크립트는 경로를 가정하지 않고 등록된 제거 명령(HKCU Uninstall)에서 읽는다.
- 설치 확인은 `apps/desktop/scripts/check-install.ps1` 로 한다: 조용한 설치(`/S`, 이때는 설치 후 자동 실행이 없다) → 파일·바로 가기·제거 정보 확인 → 임시 데이터 폴더로 실행해 고정 모듈 로드 확인 → (선택) 조용한 제거와 흔적 확인. 사용자 데이터는 건드리지 않는다.
- `WINCAL_E2E` 는 패키징된 앱에서 무시하고, `WINCAL_USER_DATA` 는 모든 빌드에서 적용한다(설치본 검증용).

### D-WIN-07 자동 업데이트 ← R-WIN-11, R-WIN-12

- electron-updater 로 이 저장소의 GitHub 릴리스를 본다. 릴리스의 `latest.yml` 에 적힌 버전이 지금 버전보다 높으면 설치 파일을 받고, sha512 로 검증한 뒤 설치 창 없이 설치하고 앱을 다시 띄운다. 사용자 단위 설치라 관리자 권한이 필요 없다.
- 릴리스가 공개여야 한다(설치본에 토큰을 넣지 않는다). 초안·시험판(pre-release) 릴리스는 대상이 아니다.
- 설치본에서만 동작한다(개발 실행·`win-unpacked` 에는 릴리스 위치 정보가 없다). 그 밖에서는 상태가 `unsupported` 이고 트레이 항목도 없다.
- 확인 시점: 시작 20초 뒤와 그 뒤 6시간마다(위젯은 며칠씩 켜 두므로 실행 중에도 확인한다). 설정의 "자동 업데이트"(`autoUpdate`, 기본 켬)를 끄면 자동 확인을 하지 않고, 직접 확인했을 때 "업데이트 받기"를 눌러야 받는다.
- 받을지는 엔진에 맡기지 않고 앱이 정한다(`autoDownload` 끔). 그래야 설정에 따라 "찾았지만 받지 않은" 상태를 둘 수 있다.
- 받아 둔 버전은 앱을 끝낼 때 설치된다. 위젯은 끄는 일이 드물므로 받으면 트레이 풍선 알림으로 한 번 알리고, 상단 바에 "업데이트" 버튼, 트레이 메뉴에 "다시 시작해 업데이트 설치"를 띄운다.
- 받아 둔 뒤에는 그 뒤의 확인 결과나 오류로 "설치 준비됨" 상태를 잃지 않는다(다시 확인하지도 않는다).
- 상태 전이는 순수 함수(`shared/update.ts`)로 두고 main 이 모든 창에 알린다(`update:changed`). 실패해도 앱은 그대로 동작하고 사유는 설정 화면의 상태 문구(트레이에서 확인했으면 풍선 알림)로만 보여 준다.
- 화면 검증에서는 가짜 엔진(`e2e.ts` 의 `fakeUpdater`)을 끼워 "발견 → 받기 → 설치 준비" 화면만 확인한다.
- 코드 서명이 없어 게시자 확인은 하지 않는다. 받은 파일의 무결성은 `latest.yml` 의 해시로만 확인한다.
- 자동 업데이트가 들어가기 전의 설치본(0.1.0)은 스스로 업데이트하지 못하므로 한 번은 새 설치 파일로 직접 설치해야 한다.

### D-WIN-08 릴리스 게시 ← R-WIN-13

- `apps/desktop/electron-builder.yml` 의 `publish`(github)가 릴리스 위치의 유일한 정의다. 빌드하면 설치 파일과 함께 `latest.yml`·`.blockmap` 이 만들어지고 설치본에는 `resources/app-update.yml` 로 들어간다.
- 게시는 `v<버전>` 태그를 푸시했을 때 GitHub Actions(`release.yml`)가 한다: 태그와 `apps/desktop/package.json` 버전 일치 확인 → typecheck → test → `npm run release`. 권한은 Actions 의 `GITHUB_TOKEN` 만 쓴다. Node 는 `.nvmrc` 의 버전(개발 환경과 같은 24)으로 고정한다.
- CI 의 npm 은 개발 PC 보다 새 버전일 수 있고, 새 npm 은 `package-lock.json` 에 선택적 의존성이 빠져 있으면 `npm ci` 를 거부한다(v0.2.0·v0.2.1 릴리스가 이 때문에 실패했다). 의존성을 바꾼 뒤 릴리스하기 전에 `npx npm@latest ci --dry-run` 으로 잠금 파일이 맞는지 확인하고, 안 맞으면 `npx npm@latest install --package-lock-only` 로 맞춘다.
- `npm run dist` 는 게시하지 않는다(`--publish never`). 로컬에서 올리려면 `GH_TOKEN` 을 두고 `npm run release` 를 쓴다.
- 초안이 아니라 바로 공개 릴리스로 만든다(`releaseType: release`). 초안은 설치본이 찾지 못해 한 단계가 더 필요하기 때문이다.
- Google 연동 값은 저장소 Secrets(`MAIN_VITE_GOOGLE_CLIENT_ID`, `MAIN_VITE_GOOGLE_CLIENT_SECRET`)에서 빌드 환경 변수로 넣는다. 없으면 Google 연결만 빠진 설치 파일이 된다.

## 미결 사항

- R-WIN-10: 바탕화면 보기 상태에서 바탕화면을 우클릭했을 때 깜박이지 않는지는 스크립트가 클릭을 흉내 내지 않아 수동 확인이 필요하다.
- 다중 모니터, 전체 화면 앱, 탐색기 재시작 후 창 복구는 확인하지 않았다.
- 바탕화면에 붙는 다른 위젯 앱(Rainmeter 등)과 함께 쓰면 서로 맨 아래를 차지하려 할 수 있다.
- R-WIN-09: 제거 시 자동 시작 항목 삭제(자동 시작을 켠 설치본에서), 설치 창을 직접 눌러 하는 설치와 설치 후 자동 실행, 다른 PC(SmartScreen)에서의 설치는 수동 검증이 필요하다. 설치본의 화면 기능은 E2E 가 패키징된 앱에서 동작하지 않아 자동으로 확인하지 못한다.
- R-WIN-07: 설치본에서 자동 시작을 켠 뒤 재로그인해 실제로 시작되는지 수동 검증이 필요하다.
- 코드 서명: 서명하지 않으므로 설치 시 SmartScreen 경고가 나온다. 인증서 도입 여부 미정.
- R-WIN-13: v0.2.2 릴리스에 `.exe.blockmap` 이 없다(빌드 직후에는 보였으나 이후 목록에서 빠졌다. 원인 미확인). 없어도 업데이트는 되지만 바뀐 부분만 받지 못하고 매번 설치 파일 전체(약 110MB)를 받는다.
- R-WIN-11: 6시간 주기 확인, 자동 업데이트를 끈 상태, 앱을 끝낼 때의 설치(다시 시작 버튼을 누르지 않은 경우)는 실제 설치본에서 확인하지 않았다.
- 업데이트로 다시 뜬 앱은 `WINCAL_USER_DATA` 를 물려받지 않아 기본 데이터 폴더로 실행된다(검증할 때만 해당).
- 공개 릴리스의 설치 파일에는 빌드할 때 넣은 Google OAuth 클라이언트 값이 들어 있다. 공개 배포에 쓸 클라이언트를 따로 둘지 미정.
- 저장소가 비공개이면 설치본이 릴리스를 읽지 못한다. 그 경우의 배포 위치는 미정.
- 빌드 도구(electron-builder)의 하위 의존성에 `npm audit` 경고가 있다. 개발 의존성이라 설치본에는 들어가지 않으며, 상위 버전이 나오면 올린다.
