# 설정

> 범위: 설정 항목과 저장·반영 방식, 설정 화면. 각 설정이 화면에 미치는 효과는 해당 기능 문서에서 다룬다 · 접두사: `SET` · 관련: [calendar-views.md](calendar-views.md), [widget-window.md](widget-window.md)

## 추적표

| REQ | 요구사항 | 상태 | 설계 | 코드 | 테스트 |
|---|---|---|---|---|---|
| R-SET-01 | 위젯 안의 설정 화면에서 시간 표기, 한 주의 시작, 주간 표시 시간, 불투명도, 잠금, 자동 시작을 바꿀 수 있다 | 진행 | D-SET-01 | apps/desktop/src/renderer/src/components/SettingsPanel.tsx | apps/desktop/e2e/settings.mjs(시간 표기·불투명도), 그 외 수동(미검증) |
| R-SET-02 | 설정 변경은 저장 버튼 없이 즉시 화면에 반영되고 재시작 후에도 유지된다 | 진행 | D-SET-02 | apps/desktop/src/main/store.ts | 수동(미검증) |
| R-SET-03 | 새 설정 항목이 추가돼도 기존 사용자의 저장 파일이 깨지지 않는다 | 진행 | D-SET-02 | apps/desktop/src/main/store.ts | - |
| R-SET-04 | 설정에서 다크·라이트·시스템 테마를 고를 수 있고 위젯과 일감 관리 창에 함께 적용되며 재시작 후에도 유지된다 | 완료 | D-SET-03 | apps/desktop/src/renderer/src/lib/theme.ts, apps/desktop/src/renderer/src/tokens.css | apps/desktop/e2e/theme.mjs |
| R-SET-06 | 설정에서 고른 시간 표기(오전/오후·24시간)는 일정 추가·수정 화면의 시각 입력에도 적용된다 | 완료 | D-SET-05 | apps/desktop/src/renderer/src/components/TimeField.tsx, apps/desktop/src/renderer/src/lib/date.ts | layout.test.ts, apps/desktop/e2e/settings.mjs |
| R-SET-07 | 설정에서 새 일정을 만들 때 먼저 선택되는 기본 캘린더를 정할 수 있다 | 완료 | D-SET-06 | apps/desktop/src/renderer/src/components/SettingsPanel.tsx, apps/desktop/src/renderer/src/components/EventDialog.tsx | apps/desktop/e2e/settings.mjs, apps/desktop/e2e/google-event.mjs(자동) |
| R-SET-08 | 불투명도를 조절할 때 현재 값을 % 수치 툴팁으로 보여 준다 | 완료 | D-SET-07 | apps/desktop/src/renderer/src/components/SettingsPanel.tsx | apps/desktop/e2e/settings.mjs |
| R-SET-05 | 화면을 그리지 못하거나 처리 중 오류가 나면 빈 창 대신 오류 내용을 창에 표시한다 | 진행 | D-SET-04 | apps/desktop/src/renderer/src/components/ErrorBoundary.tsx, apps/desktop/src/main/index.ts | apps/desktop/e2e/theme.mjs(알림), 수동(오류 화면) |

## 설계 사양

### D-SET-01 설정 항목 ← R-SET-01

- 항목과 기본값은 `packages/shared/src/types.ts` 의 `Settings` / `DEFAULT_SETTINGS` 가 유일한 정의다. 기본: 월간, 오전/오후, 일요일 시작, 주간 9~20시, 불투명도 0.72, 새로고침 5분, 기본 캘린더 자동, 자동 업데이트 켬([D-WIN-07](widget-window.md)).
- 마지막으로 본 화면(월/주)과 브리핑 패널 표시 여부(`showBriefing`)도 설정으로 저장한다.
- 주간 표시 구간은 시작 < 종료가 되도록 선택지를 제한한다(시작은 종료-1까지, 종료는 시작+1부터 24까지).

### D-SET-02 저장과 반영 ← R-SET-02, R-SET-03

- renderer 는 변경분(patch)만 보내고 화면은 낙관적으로 먼저 갱신한다. main 이 병합·저장한 뒤 부수 효과(트레이 메뉴, 자동 시작)를 적용한다.
- 읽을 때 `DEFAULT_SETTINGS` 위에 저장값을 덮어써서 누락된 항목은 기본값으로 채운다.
- 저장 파일을 해석할 수 없으면 `.broken-<시각>` 으로 옮겨 보존하고 기본값으로 시작한다.
### D-SET-03 테마 ← R-SET-04

- 테마는 `html` 의 `data-theme` 로 고르고 색 토큰만 바뀐다(`tokens.css`). 값은 디자인 시스템의 다크·라이트 값을 그대로 쓴다. 기본은 다크.
- `system` 은 Windows 앱 모드(`prefers-color-scheme`)를 따르고, 모드가 바뀌면 실행 중에 따라간다.
- 설정 변경은 두 창 모두에 알린다. 일감 관리 창은 설정 화면이 없으므로 위젯 설정에서 바꾼 값을 받아 적용한다.
- 설정을 불러오기 전의 깜박임을 막으려고 마지막 테마를 `localStorage` 에 두고 화면을 그리기 전에 먼저 적용한다. 저장의 기준은 여전히 설정 파일이다.
- 일정·프로젝트 색(사용자 데이터) 위의 글자는 테마와 무관하게 흰색(`--on-event`)이다.

### D-SET-05 일정 편집의 시간 표기 ← R-SET-06

- 브라우저의 시간 입력(`type=time`)은 Windows 의 시간 형식을 따라가서 앱 설정과 어긋난다. 그래서 시각 입력을 선택 칸으로 직접 그린다: 오전/오후 표기는 오전/오후·시(1~12)·분, 24시간 표기는 시(00~23)·분.
- 분은 5분 단위로 고른다. 5분 단위가 아닌 기존 값(외부 캘린더 일정, 15분 단위로 끌어 옮긴 일정 포함)은 선택지에 더해 그대로 유지한다.
- 저장하는 값은 표기와 무관하게 `HH:mm`(24시간)이다.

### D-SET-06 기본 캘린더 ← R-SET-07

- `defaultCalendarId` 가 비어 있으면 "자동"이다: Google 기본 캘린더, 없으면 다른 Google 캘린더, 그것도 없으면 로컬 캘린더.
- 고를 수 있는 것은 일정을 만들 수 있는 캘린더(로컬, 쓸 수 있는 Google 캘린더)뿐이다.
- 정해 둔 캘린더가 지워지거나 읽기 전용이 되면 저장값은 고치지 않고 자동처럼 동작한다(설정 화면에도 자동으로 보인다).
- 기본 캘린더는 새 일정 화면의 첫 선택일 뿐이고, 일정마다 다른 캘린더로 바꿔 저장할 수 있다.

### D-SET-07 불투명도 수치 ← R-SET-08

- 수치(%)는 슬라이더 손잡이 위에 툴팁으로 띄우고, 슬라이더에 올려놓거나 조절(포커스)하는 동안만 보인다. 기본 `title` 툴팁은 조절하는 동안 값이 따라 바뀌지 않아 쓰지 않는다.

### D-SET-04 오류 표시 ← R-SET-05

- 오류가 나는 위치에 따라 세 층으로 받는다. 위젯은 투명 창이라 아무것도 그려지지 않으면 사용자가 원인을 알 수 없기 때문이다.
  - **화면 모듈 로드 실패**(구문 오류, 없는 export): `main.tsx` 가 화면 모듈을 동적으로 불러오고 실패하면 오류 화면을 그린다.
  - **렌더링 오류**: `ErrorBoundary` 가 화면 전체를 오류 화면(메시지, 스택, 복사, 다시 불러오기)으로 바꾼다.
  - **이벤트 처리기·Promise 오류**(저장 실패 등): 화면은 그대로 두고 아래에 알림을 띄운다. 같은 메시지는 한 번만, 최대 3개.
- 페이지 로드 실패, 렌더러 프로세스 종료, preload 오류는 renderer 가 그릴 수 없으므로 main 이 창에 오류 페이지를 띄운다.
- 모든 오류는 콘솔에도 남긴다(개발 실행 시 터미널에 보인다).

## 미결 사항

- 캘린더별 표시/색상 설정 화면은 외부 캘린더 연동(`SYNC`) 때 추가한다.
