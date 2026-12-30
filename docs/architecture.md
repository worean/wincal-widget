# 아키텍처

> 범위: 전체 구조와 모든 기능이 따르는 공통 규약. 기능별 세부는 각 기능 문서의 D 절 참고.

## 저장소 구조

| 위치 | 역할 |
|---|---|
| `apps/desktop/` | 데스크톱 앱(Electron). 아래 "프로세스 구조"의 main·preload·renderer 가 여기 있다 |
| `apps/server/` | 백엔드 서버(Node, 기본 포트 4000). 지금은 상태 확인(`GET /api/health`)만 있다 |
| `packages/shared/` | 앱과 서버가 함께 쓰는 데이터 모델과 순수 규칙. `@shared/...` 로 import 한다 |

- npm workspaces 로 묶어 의존성을 루트에서 한 번 설치하고, 루트 명령이 각 패키지의 스크립트를 부른다. 앱과 서버가 같은 타입을 쓰게 하면서도 서버 의존성이 앱 설치본에 섞이지 않게 하기 위함이다.
- 앱과 서버는 서로의 소스를 import 하지 않고 `packages/shared` 로만 만난다. `@shared` 는 패키지 의존성이 아니라 경로 별칭이어서 앱 번들에 그대로 묶인다(패키지로 두면 electron-vite 가 외부 모듈로 빼서 설치본에서 찾지 못한다).
- `.env` 는 루트에 하나만 둔다. 앱은 빌드할 때 `MAIN_VITE_*` 만 번들에 넣고, 서버는 실행할 때 읽는다.
- 버전의 기준은 앱 패키지(`apps/desktop/package.json`)다.

## 프로세스 구조

| 계층 | 위치 | 역할 | 접근 가능 |
|---|---|---|---|
| main | `apps/desktop/src/main/` | 창·트레이, Win32 배경화면 고정, 데이터 저장(JSON 파일과 일감 DB), 외부 캘린더 동기화 | Node, Electron, 파일, 네트워크 |
| preload | `apps/desktop/src/preload/` | `window.api` 로 IPC를 감싸 노출 | `ipcRenderer` 만 |
| renderer | `apps/desktop/src/renderer/` | React UI. 달력 배치 계산 | DOM, `window.api` 만 (sandbox) |
| shared | `packages/shared/src/` (`@shared`) | 데이터 모델·`Api` 인터페이스·기본값(`types.ts`)과, main 과 renderer 가 함께 쓰는 순수 규칙(WBS·진척도, 이슈 연결, 브리핑, 이슈 → 달력 일정) | 타입·상수·순수 함수만(Node/Electron/DB 를 쓰지 않는다) |

## 데이터 흐름

- **원본은 main 이 가진다.** renderer 는 시작할 때 `load()` 로 전체를 받고, 변경은 `window.api` 호출 → main 이 저장 후 최신 값을 반환 → renderer 상태 갱신.
- main 에서 시작된 변경(트레이 메뉴 등)은 `settings:changed` 이벤트로 renderer 에 알린다.
- **창은 둘이다.** 배경화면 위젯과 일감 관리 창(일반 창, `#issues`)이 같은 renderer 묶음과 같은 `window.api` 를 쓴다. 프로젝트·이슈가 바뀌면 main 이 모든 창에 `issues:changed` 를 보낸다. 상세는 `D-ISS-05`.
- 저장은 넷으로 나뉜다(모두 `userData` 폴더).
  - `wincal-data.json`: 설정·캘린더·로컬 일정·창 위치. 임시 파일에 쓰고 rename 하는 원자적 쓰기.
  - `wincal.db`: 일감(프로젝트·이슈·이슈 연결·유형 구조). SQLite 파일이고 Prisma 로 읽고 쓴다. 상세는 `D-ISS-04`, `D-ISS-08`.
  - `wincal-external-cache.json`: 외부 캘린더에서 받아 온 일정과 동기화 상태. `wincal-google.json`: 암호화한 Google 토큰.
- **일감 DB 는 저장만 한다.** main 은 시작할 때 DB 전체를 메모리에 올리고(`store.init()`), 바뀔 때마다 바뀐 행만 한 트랜잭션으로 쓴다. 규칙 검사는 `packages/shared/src/` 의 함수로 하고 DB 에 맡기지 않는다. DB 의 모양(정수 id, DateTime)은 `apps/desktop/src/main/db/` 밖으로 나가지 않으며, renderer 와 IPC 는 계속 `shared/types.ts` 의 모양을 쓴다.
- 외부 캘린더는 main 에서 가져와 `CalendarEvent` 로 정규화한 뒤 같은 경로로 renderer 에 전달한다. renderer 는 출처를 구분하지 않고 그린다.

## 공통 규약

- **날짜 문자열**: 종일은 `YYYY-MM-DD`, 시간 지정은 `YYYY-MM-DDTHH:mm`(로컬 시간). 외부 데이터는 정규화 단계에서 로컬 시간으로 변환한다.
- **종료는 exclusive**: 종일 일정의 `end` 는 마지막 날의 다음 날짜(iCalendar/Google 과 동일). 화면 입력에서만 "마지막 날"로 바꿔 보여 준다.
- **날짜 계산**은 renderer 에서는 `apps/desktop/src/renderer/src/lib/date.ts`, main 의 외부 캘린더 시간 변환은 `apps/desktop/src/main/sync/timezone.ts` 의 함수만 쓴다(main 은 renderer 코드를 import 할 수 없다). 일 단위 비교는 `dayIndex`(UTC 기준 정수)로 해서 서머타임 영향을 피한다.
- **IPC 추가 절차**: `shared/types.ts` 의 `Api` → `preload/index.ts` → `main/index.ts` 의 `registerIpc` 순서로 세 곳을 함께 고친다. 채널 이름은 `영역:동작`.
- renderer 에서 Node/Electron 모듈을 직접 import 하지 않는다(sandbox, contextIsolation 유지).
- UI 문구는 한국어.
- **화면 스타일**은 디자인 시스템 "AI 개발 관리 콘솔"을 따른다. 색·글꼴·간격·모서리 값은 `apps/desktop/src/renderer/src/tokens.css` 의 토큰만 쓰고 CSS 에 직접 적지 않는다(일정·프로젝트 색상은 사용자 데이터라 예외). 면은 그림자가 아니라 `line` 1px 로 나누고 그림자는 대화상자처럼 떠 있는 것에만 쓴다. 화면마다 채운 `brand` 버튼은 하나만 둔다. 아이콘은 `components/Icon.tsx`(Lucide 선 아이콘)만 쓰고, 아이콘만 있는 버튼에는 `aria-label` 을 단다. 키·식별자는 고정폭(`mono-key`). 기한은 `issues/Due.tsx` 로 표시한다(3일 이내 warning, 지나면 danger. 위젯 브리핑은 `D+n 초과` 를 붙이고 일감 관리 창은 날짜만 칠한다. 둘이 함께 쓴다).
- 위젯은 배경화면 위에 놓이므로 반투명 배경과 12px 밀도를 유지하고, 일감 관리 창은 불투명한 `surface-200` 본문과 `surface-100` 사이드바를 쓴다.

## 주요 결정

- **Electron + React + TypeScript**: 구글 캘린더 수준의 달력 UI와 이후 JIRA형 보드를 웹 기술로 빠르게 만들기 위함. 상주 메모리가 큰 점은 감수한다.
- **배경화면 고정은 Z 순서 방식**(WorkerW 재부모화 아님): 마우스 입력이 그대로 동작하고 Windows 버전별 셸 구조 차이에 덜 민감하다. 상세는 `D-WIN-01`.
- **투명 창 + 렌더러 리사이즈 핸들**: 투명 프레임리스 창은 OS 리사이즈가 불안정해 직접 구현한다. 상세는 `D-WIN-03`.
- **Win32 호출은 koffi(FFI)**: 네이티브 모듈 컴파일 없이 `user32.dll` 을 호출한다.
