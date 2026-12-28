# 아키텍처

> 범위: 전체 구조와 모든 기능이 따르는 공통 규약. 기능별 세부는 각 기능 문서의 D 절 참고.

## 프로세스 구조

| 계층 | 위치 | 역할 | 접근 가능 |
|---|---|---|---|
| main | `src/main/` | 창·트레이, Win32 배경화면 고정, 데이터 저장, (예정) 외부 캘린더 동기화 | Node, Electron, 파일, 네트워크 |
| preload | `src/preload/` | `window.api` 로 IPC를 감싸 노출 | `ipcRenderer` 만 |
| renderer | `src/renderer/` | React UI. 달력 배치 계산 | DOM, `window.api` 만 (sandbox) |
| shared | `src/shared/types.ts` | 데이터 모델, `Api` 인터페이스, 기본값 | 타입/상수만 |

## 데이터 흐름

- **원본은 main 이 가진다.** renderer 는 시작할 때 `load()` 로 전체를 받고, 변경은 `window.api` 호출 → main 이 저장 후 최신 값을 반환 → renderer 상태 갱신.
- main 에서 시작된 변경(트레이 메뉴 등)은 `settings:changed` 이벤트로 renderer 에 알린다.
- 저장: `userData/wincal-data.json` 한 파일(설정·캘린더·일정·창 위치). 임시 파일에 쓰고 rename 하는 원자적 쓰기.
- 외부 캘린더(예정)는 main 에서 가져와 `CalendarEvent` 로 정규화한 뒤 같은 경로로 renderer 에 전달한다. renderer 는 출처를 구분하지 않고 그린다.

## 공통 규약

- **날짜 문자열**: 종일은 `YYYY-MM-DD`, 시간 지정은 `YYYY-MM-DDTHH:mm`(로컬 시간). 외부 데이터는 정규화 단계에서 로컬 시간으로 변환한다.
- **종료는 exclusive**: 종일 일정의 `end` 는 마지막 날의 다음 날짜(iCalendar/Google 과 동일). 화면 입력에서만 "마지막 날"로 바꿔 보여 준다.
- **날짜 계산**은 renderer 에서는 `src/renderer/src/lib/date.ts`, main 의 외부 캘린더 시간 변환은 `src/main/sync/timezone.ts` 의 함수만 쓴다(main 은 renderer 코드를 import 할 수 없다). 일 단위 비교는 `dayIndex`(UTC 기준 정수)로 해서 서머타임 영향을 피한다.
- **IPC 추가 절차**: `shared/types.ts` 의 `Api` → `preload/index.ts` → `main/index.ts` 의 `registerIpc` 순서로 세 곳을 함께 고친다. 채널 이름은 `영역:동작`.
- renderer 에서 Node/Electron 모듈을 직접 import 하지 않는다(sandbox, contextIsolation 유지).
- UI 문구는 한국어.

## 주요 결정

- **Electron + React + TypeScript**: 구글 캘린더 수준의 달력 UI와 이후 JIRA형 보드를 웹 기술로 빠르게 만들기 위함. 상주 메모리가 큰 점은 감수한다.
- **배경화면 고정은 Z 순서 방식**(WorkerW 재부모화 아님): 마우스 입력이 그대로 동작하고 Windows 버전별 셸 구조 차이에 덜 민감하다. 상세는 `D-WIN-01`.
- **투명 창 + 렌더러 리사이즈 핸들**: 투명 프레임리스 창은 OS 리사이즈가 불안정해 직접 구현한다. 상세는 `D-WIN-03`.
- **Win32 호출은 koffi(FFI)**: 네이티브 모듈 컴파일 없이 `user32.dll` 을 호출한다.
