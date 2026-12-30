---
name: project-review
description: WinCal 위젯의 소스를 설계 안전성·프로젝트 규칙·문서 추적 기준으로 점검할 때 사용한다. 전체 점검, 영역별 점검, 새 기능을 합치기 전 점검에 쓴다. 고치지 않고 확인된 문제만 보고한다.
---

# 프로젝트 점검 규칙

점검은 **읽기 전용**이다. 코드를 고치지 않는다. 고칠 일은 보고서에 적고 사용자가 정한다.
기준은 `CLAUDE.md` 의 규칙과 `docs/architecture.md` 의 공통 규약이다. 두 문서를 먼저 읽는다.

## 영역 나누기

전체 점검은 아래 네 영역으로 나눠 영역마다 `project-reviewer` 에이전트 하나에 맡긴다(병렬). 한 영역만 점검할 때는 그 행만 쓴다.

| 영역 | 범위 | 주로 보는 것 |
|---|---|---|
| main | `apps/desktop/src/main/`, `apps/desktop/src/preload/` | 경계·보안, 데이터 안전, 외부 연동 |
| widget | `apps/desktop/src/renderer/src/` 중 `issues/` 를 뺀 것 | 오류 처리, 날짜 규약, 상태 일관성, 스타일 |
| issues | `apps/desktop/src/renderer/src/issues/`, `packages/shared/src/` | 규칙의 일관성(main·renderer 가 같은 판정), 상태 일관성 |
| project | `docs/`, `apps/desktop/e2e/`, `scripts/`, `apps/desktop/scripts/`, `apps/server/`, 설정 파일, 테스트 | 문서 추적, 테스트 범위, 패키징·의존성 |

## 점검 항목

각 항목은 "어기면 무슨 일이 나는가"로 판단한다. 취향·이름·정리 수준의 지적은 보고하지 않는다.

### 1. 경계·보안
- 창 옵션에 `sandbox`, `contextIsolation` 이 켜져 있고 `nodeIntegration` 이 꺼져 있다.
- renderer 가 Node/Electron 모듈을 import 하지 않고 `window.api` 만 쓴다.
- preload 가 `ipcRenderer` 자체나 임의 채널 호출을 노출하지 않는다.
- IPC 는 `Api`(types) · preload · `registerIpc` 세 곳이 일치한다(한쪽에만 있는 채널, 인자 순서 차이).
- main 의 IPC 처리기가 renderer 에서 온 값을 그대로 파일 경로·URL·셸 명령에 쓰지 않는다. 외부 URL 열기는 스킴을 확인한다.
- 창이 앱 밖의 주소로 이동하거나 새 창을 열 수 없다.
- 비밀 값이 코드·문서·보고서·테스트에 없다(`.env` 만). 토큰은 암호화해 저장한다. 로그에 토큰이 찍히지 않는다.

### 2. 데이터 안전
- 저장은 원자적 쓰기이고, 저장 파일이 깨졌거나 예전 형식(없는 필드)이어도 앱이 뜬다.
- 새 설정·필드에 기본값 병합이 있다(예전 데이터로 시작했을 때 `undefined` 를 읽지 않는다).
- 프로젝트·이슈를 바꾸는 IPC 가 `issuesChanged()` 로 감싸여 있다. 설정 변경은 두 창에 모두 전달된다.
- 삭제 시 남는 참조(하위 이슈, 연결, 캘린더의 일정)를 정리한다.
- 같은 규칙을 main 과 renderer 가 다르게 판정하지 않는다(상위 유형, 차단, 중복 등은 `packages/shared/src/` 한 곳).
- 외부 동기화 실패가 마지막으로 받은 일정을 지우지 않는다. 동시에 두 번 도는 새로고침이 서로 덮어쓰지 않는다.

### 3. 날짜 규약
- 종일 `YYYY-MM-DD`, 시간 지정 `YYYY-MM-DDTHH:mm`, **종료는 exclusive**. 화면 입력에서만 "마지막 날"로 바꾼다.
- renderer 는 `lib/date.ts`, main 의 외부 캘린더는 `sync/timezone.ts` 만 쓴다. `new Date(문자열)` 직접 파싱, `toISOString().slice` 로 날짜 만들기는 시간대 오류 후보다.

### 4. 오류 처리
- renderer 에서 오류를 삼키는 `catch`(빈 블록, `console` 만)가 없다. 잡았으면 사용자에게 보인다.
- main 의 Win32 호출·동기화·파일 읽기 실패가 앱을 죽이지 않는다.
- 저장 실패 시 화면이 저장된 것처럼 남지 않는다(낙관적 갱신의 되돌리기).

### 5. 화면
- CSS 에 색·간격·모서리 값을 직접 적지 않고 `tokens.css` 토큰을 쓴다(사용자 데이터 색은 예외).
- 아이콘은 `Icon.tsx`, 기한은 `Due.tsx`. 아이콘만 있는 버튼에 `aria-label`.
- UI 문구와 주석이 한국어다.

### 6. 문서·테스트
- `docs/` 추적표의 `완료` 행에 적힌 코드·테스트 파일이 실제로 있다. 코드에 있는 기능이 문서에 없거나 문서가 현재 동작과 다르다(spec-doc 스킬 규칙).
- `apps/desktop/src/renderer/src/lib/` 와 `packages/shared/src/` 의 순수 로직에 테스트가 있다. 테스트 없는 분기 중 데이터가 바뀌는 것을 우선 적는다.
- README·CLAUDE.md 의 명령·시나리오 목록이 루트·앱의 `package.json`, `apps/desktop/e2e/` 와 일치한다.

### 7. 패키징·의존성
- main 이 `require` 하는 모듈만 `dependencies` 에 있다. 네이티브 컴파일 모듈이 없다.
- 설치본에 필요한 파일(`resources/`, koffi unpack)이 `apps/desktop/electron-builder.yml` 에 들어 있다. E2E 진입점이 패키징된 앱에서 꺼져 있다.

## 확인 절차

1. 후보를 찾으면 **그 코드와 호출하는 쪽을 직접 읽어** 실제로 문제가 되는 입력·상태를 하나 구체적으로 만든다. 만들지 못하면 보고하지 않는다.
2. 이미 다른 곳에서 막고 있는지(상위 호출자의 검사, 타입, 기본값 병합) 확인한다.
3. 확인 정도를 적는다: `확인`(코드로 경로를 끝까지 따라감) / `추정`(경로 일부를 읽지 못함).

## 보고 형식

심각도 순으로, 문제 하나에 아래 다섯 줄. 문제가 없는 항목은 "이상 없음"으로 한 줄씩만 적는다.

```
### [높음|중간|낮음] <한 줄 요약>
- 위치: `경로:줄`
- 항목: <1~7 중 항목 이름>
- 상황: <어떤 입력·상태에서 무엇이 잘못되는가>
- 확인: 확인 | 추정 — <근거로 읽은 곳>
```

- 높음: 데이터 손실·비밀 노출·앱이 뜨지 않음. 중간: 잘못된 표시·판정, 특정 조건의 기능 실패. 낮음: 규칙 위반이지만 지금 동작에는 영향 없음.
- 끝에 "보지 못한 것"(읽지 않은 파일, 실행해 보지 않은 것)을 적는다.
- 전체 점검 결과는 `reports/<날짜>-project-review/report.md` 에 모은다.
