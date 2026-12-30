# 외부 캘린더 연동

> 범위: Google 캘린더, iCal(ICS), CalDAV 일정을 가져와 달력에 함께 표시하고 주기적으로 새로고침하는 것 · 접두사: `SYNC` · 관련: [calendar-events.md](calendar-events.md)

## 추적표

| REQ | 요구사항 | 상태 | 설계 | 코드 | 테스트 |
|---|---|---|---|---|---|
| R-SYNC-01 | Google 계정을 연결하고 표시할 캘린더를 골라 그 일정을 달력에 표시한다 | 진행 | D-SYNC-01, D-SYNC-03, D-SYNC-07 | apps/desktop/src/main/sync/google.ts, apps/desktop/src/main/sync/googleAccount.ts | google.test.ts, apps/desktop/e2e/ical.mjs (연결 버튼 표시만). 실제 계정 로그인은 수동(미검증) |
| R-SYNC-02 | 외부 일정은 기본 5분 간격으로 자동 새로고침하고, 간격은 설정으로 바꿀 수 있다 | 완료 | D-SYNC-02 | apps/desktop/src/main/sync/manager.ts, apps/desktop/src/renderer/src/components/SettingsPanel.tsx | apps/desktop/e2e/ical.mjs (자동 새로고침은 3초 주기로 확인, 설정 화면의 주기 변경은 수동) |
| R-SYNC-03 | iCal(ICS) 주소나 파일을 캘린더로 추가할 수 있다 | 완료 | D-SYNC-01, D-SYNC-05, D-SYNC-06 | apps/desktop/src/main/sync/ics.ts, apps/desktop/src/renderer/src/components/CalendarPanel.tsx | apps/desktop/e2e/ical.mjs (파일 경로), ics.test.ts (주소: 로컬 서버), icsEvents.test.ts, icsParser.test.ts, timezone.test.ts |
| R-SYNC-04 | CalDAV 서버 계정을 연결해 캘린더를 추가할 수 있다 | 계획 | D-SYNC-01 | - | - |
| R-SYNC-05 | 서로 다른 출처의 캘린더를 한 달력에 섞어 표시하고, 캘린더별로 색상과 표시 여부를 정할 수 있다 | 진행 | D-SYNC-01, D-SYNC-06 | apps/desktop/src/renderer/src/components/CalendarPanel.tsx, apps/desktop/src/renderer/src/App.tsx | apps/desktop/e2e/ical.mjs (표시 여부. 색상은 추가할 때만 정할 수 있고 변경 화면 미구현) |
| R-SYNC-06 | 네트워크 오류나 인증 만료 시 마지막으로 받은 일정을 계속 표시하고 오류 상태를 알린다 | 완료 | D-SYNC-02, D-SYNC-06 | apps/desktop/src/main/sync/manager.ts | apps/desktop/e2e/ical.mjs (형식 오류·재시작 후 캐시) |
| R-SYNC-07 | 사용자가 즉시 새로고침할 수 있다 | 완료 | D-SYNC-02, D-SYNC-06 | apps/desktop/src/main/sync/manager.ts, apps/desktop/src/renderer/src/components/CalendarPanel.tsx | apps/desktop/e2e/ical.mjs |
| R-SYNC-08 | 계정 인증 정보는 평문으로 저장하지 않는다 | 진행 | D-SYNC-03 | apps/desktop/src/main/sync/googleAccount.ts | 수동(미검증) |
| R-SYNC-10 | Google 캘린더에 일정을 만들고 고치고 지울 수 있으며, 편집 항목은 Google 캘린더의 일정 편집 화면(캘린더 선택, 반복, 위치, 알림, 색상, 바쁨/한가함, 공개 설정, 설명)을 따른다 | 진행 | D-SYNC-08 | apps/desktop/src/main/sync/google.ts, apps/desktop/src/renderer/src/components/EventDialog.tsx | google.test.ts, apps/desktop/e2e/google-event.mjs (화면·저장 실패 표시). 실제 Google 로 저장은 수동(미검증) |
| R-SYNC-09 | 외부 캘린더의 반복 일정이 각 발생일에 표시된다 | 진행 | D-SYNC-04 | apps/desktop/src/main/sync/recurrence.ts, apps/desktop/src/main/sync/icsEvents.ts | recurrence.test.ts, icsEvents.test.ts, apps/desktop/e2e/ical.mjs (매주 반복. "매월 N번째 요일" 등은 첫 발생만 표시) |

## 설계 사양

### D-SYNC-01 제공자(provider) 구조 ← R-SYNC-01, R-SYNC-03, R-SYNC-04, R-SYNC-05

- main 에 제공자 인터페이스(`apps/desktop/src/main/sync/provider.ts`)를 둔다: "캘린더 목록 조회"와 "기간 내 일정 조회" 두 가지. Google / ICS / CalDAV 가 각각 구현한다. 현재 구현은 ICS 와 Google 이다.
- 제공자는 결과를 `CalendarEvent` 로 정규화한다(로컬 시간 문자열, exclusive 종료). renderer 와 배치 로직은 바뀌지 않는다.
- 조회 기간은 로컬 날짜(`YYYY-MM-DD`, 끝 exclusive)로 주고, 제공자는 기간과 겹치는 일정을 자르지 않고 통째로 돌려준다. 여러 날 일정의 막대를 그리려면 원래 시작·끝이 필요하기 때문이다.
- 일정 조회는 일정과 함께 **경고 목록**을 돌려준다. 일부만 또는 근사로 표시한 사유(지원하지 않는 반복 규칙, 알 수 없는 시간대 등)를 조용히 버리지 않고 화면에 알릴 수 있게 하기 위함이다. 조회 자체의 실패는 종류 코드(시간 초과·인증·없음·형식 오류 등)가 붙은 오류로 던져 R-SYNC-06 의 오류 상태 표시에 쓴다.
- 제공자가 알려 주는 캘린더 id 를 앱의 캘린더 id 로 그대로 쓴다. 계정에 캘린더가 하나면 계정 id, 여러 개면 `<계정 id>/<원격 캘린더 id>`.
- 외부 일정 id 는 `<캘린더 id>:<원본 id>` 로 만들어 출처 간 충돌을 막는다. 반복 일정의 각 발생은 뒤에 `:<원래 시작>`(종일 `YYYYMMDD`, 시간 지정은 UTC `YYYYMMDDTHHmmssZ`)을 붙인다. 발생이 옮겨지거나 새로고침해도 id 가 유지되도록 순번이 아니라 원래 시작 시각을 쓴다.
- 계정·제공자 설정 타입은 저장 형식이 확정될 때까지 `provider.ts` 에 두고 `shared/types.ts` 에는 넣지 않는다.
- 외부 일정은 1차로 **읽기 전용**이다. 편집 대화상자는 읽기 전용으로 열린다.

### D-SYNC-02 새로고침과 캐시 ← R-SYNC-02, R-SYNC-06, R-SYNC-07

- main 의 스케줄러가 `refreshMinutes`(기본 5) 간격으로 모든 계정을 갱신하고, 바뀌었으면 renderer 에 이벤트로 알린다.
- 조회 범위는 오늘 기준 6개월 전 ~ 12개월 뒤로 고정한다. 표시 기간이 범위를 벗어나도 추가로 조회하지 않는다(그 구간의 외부 일정은 보이지 않는다).
- 받은 일정은 로컬 일정과 분리된 캐시 파일에 저장한다. 실패하면 캐시를 그대로 쓰고 캘린더별 마지막 성공 시각과 오류를 보관한다.
- 절전에서 깨어난 직후 한 번 즉시 갱신한다. 네트워크 복구는 따로 감지하지 않고 다음 주기를 기다린다.
- 앱을 시작하면 캐시를 먼저 보여 주고 바로 한 번 갱신한다.
- 캘린더 추가는 먼저 받아 보고 성공했을 때만 등록한다. 읽을 수 없는 출처가 목록에 남지 않게 하기 위함이다.

### D-SYNC-03 인증 ← R-SYNC-01, R-SYNC-08

- Google: 시스템 브라우저 + 로컬 루프백 리디렉션 + PKCE 방식의 OAuth. 범위는 캘린더 목록 읽기(`calendar.readonly`)와 일정 읽기·쓰기(`calendar.events`). 허용받은 범위를 토큰과 함께 저장해 쓰기 가능 여부를 판단한다.
- refresh token 은 Electron `safeStorage`(Windows DPAPI)로 암호화해 `userData/wincal-google.json` 에 둔다. 암호화를 쓸 수 없으면 저장하지 않고 연결을 실패시킨다. access token 은 메모리에만 둔다. CalDAV 비밀번호도 같은 방식으로 저장할 예정이다.
- OAuth 클라이언트 ID·보안 비밀은 저장소에 올리지 않는 `.env`(`MAIN_VITE_GOOGLE_*`, 예시는 `.env.example`)에 두고 빌드할 때 main 번들에 넣는다. 따라서 설치 파일에는 보안 비밀이 들어간다(개인용 배포 전제).

### D-SYNC-04 반복 일정 ← R-SYNC-09

- Google 은 API 의 단일 발생 전개(`singleEvents`)를 쓴다. ICS/CalDAV 는 RRULE 을 조회 범위 안에서 전개한다.
- 전개는 라이브러리 없이 직접 구현한다. 필요한 범위가 좁고, 의존성을 늘리지 않으며, 지원하지 않는 규칙을 우리가 정한 방식으로 처리하기 위함이다.
- 지원 범위: `FREQ=DAILY/WEEKLY/MONTHLY/YEARLY`, `INTERVAL`, `COUNT`, `UNTIL`, `WKST`, 요일만 적은 `BYDAY`(WEEKLY, 그리고 INTERVAL=1 인 DAILY), DTSTART 와 같은 값이라 뜻이 바뀌지 않는 `BYMONTHDAY`/`BYMONTH`(Outlook 이 항상 붙인다), `EXDATE`, `RECURRENCE-ID` 로 수정·취소된 발생.
- **지원하지 않는 규칙은 첫 발생만 표시하고 경고를 남긴다.** 규칙의 일부를 무시하고 전개하면 틀린 날짜가 표시되므로, 모르는 항목이 하나라도 있으면 전개하지 않는다.
- 전개는 일정이 적힌 시간대의 벽시계 시각으로 한 뒤 로컬 시간으로 바꾼다. 서머타임이 바뀌어도 "그 시간대의 9시"가 유지돼야 하기 때문이다.
- 31일, 2월 29일처럼 없는 날짜가 되는 달·해는 건너뛴다(RFC 5545. 말일로 당기지 않는다).
- DTSTART 는 규칙의 요일과 맞지 않아도 첫 발생으로 표시하고 `COUNT` 에 포함한다. `COUNT` 는 `EXDATE` 로 빠진 발생과 조회 범위 밖의 발생도 센다.
- `UNTIL` 은 포함이다. 날짜만 있으면 그날 끝까지, UTC 시각이면 시점으로 비교한다. 종일 일정에 시각이 붙은 `UNTIL` 은 로컬 날짜로 바꿔 그날까지 포함한다.
- `EXDATE`/`RECURRENCE-ID` 는 시점으로 비교하고(표기 시간대가 달라도 일치), 날짜만 적힌 값은 그날의 발생과 일치시킨다.
- 수정된 발생은 원래 발생을 대신해 자기 시각에 표시한다. 조회 범위 밖에서 범위 안으로 옮겨진 발생도 표시하며, 원본 없이 수정 발생만 있는 경우(초대받은 한 번의 발생)도 표시한다.

### D-SYNC-05 ICS 읽기와 정규화 ← R-SYNC-03

- 출처는 `http(s)://` 주소, `webcal(s)://` 주소, 로컬 파일 경로(`file://` 포함). 주소 하나 또는 파일 하나가 캘린더 하나다. 이름은 사용자가 정한 값 → 파일의 `X-WR-CALNAME` → 호스트/파일 이름 순.
- `webcal://` 은 `https` 로 요청한다. 구독 주소에 비밀 토큰이 들어 있는 경우가 많아 평문으로 보내지 않기 위함이다. 같은 이유로 오류 문구에는 주소 전체가 아니라 호스트만 넣는다.
- 요청·본문 수신 전체에 제한 시간(기본 15초)과 크기 제한(기본 20MB)을 둔다. 응답이 달력이 아니면(로그인 화면 등) 형식 오류로 처리한다.
- 파서는 깨진 입력에 예외를 던지지 않는다. 해석할 수 없는 줄과 일정은 건너뛰고, 일정 단위의 문제는 경고로 남긴다(한 일정 때문에 캘린더 전체가 사라지지 않게).
- 본문은 UTF-8 로 읽는다. 접힌 줄이 한글 등 여러 바이트 문자의 중간에서 나뉜 파일이 있어 디코딩 전에 바이트 단위로 먼저 편다.
- 시간 변환:
  - `VALUE=DATE` 는 종일 일정이며 시간대 변환을 하지 않는다.
  - `Z`(UTC)와 `TZID` 가 IANA 이름인 시각은 Intl 로 로컬 시간으로 바꾼다. 파일의 `VTIMEZONE` 정의는 읽지 않는다.
  - floating(시간대 없음)은 적힌 시각을 그대로 로컬 시간으로 쓴다.
  - `TZID` 가 Windows 이름이면 자주 쓰는 이름 표로 IANA 이름을 찾는다. 표에 없거나 알 수 없는 이름은 **적힌 시각을 로컬 시간으로 간주하고 경고**한다. 일정을 버리는 것보다 같은 시간대의 사용자에게 맞는 값을 보여 주는 쪽을 택했다.
  - 초는 버린다.
- 종일 일정에 `DTEND` 가 없으면 하루, 시간 지정 일정에 `DTEND`/`DURATION` 이 없으면 길이 0 이다. `STATUS:CANCELLED` 는 표시하지 않는다.
- `UID` 가 없는 일정은 파일 안의 순서로 임시 id 를 주고 경고한다.
- 제공자는 호출마다 출처를 다시 읽는다. 캐시와 주기는 D-SYNC-02 의 스케줄러가 맡는다.

### D-SYNC-06 캘린더 관리 화면 ← R-SYNC-03, R-SYNC-05, R-SYNC-06, R-SYNC-07

- 위젯 상단 "캘린더" 버튼의 패널에서 목록·표시 여부·삭제·즉시 새로고침·iCal 추가를 한다. 로컬 캘린더는 삭제할 수 없다.
- 캘린더마다 마지막 성공 시각과 일정 수를 보여 주고, 실패하면 사유와 함께 "마지막으로 받은 일정을 표시 중"임을 알린다. 경고(일부만 표시된 일정)는 접힌 목록으로 둔다.
- 삭제는 두 번 눌러야 한다(삭제 → 삭제 확인). 위젯에서는 OS 확인 창이 다른 창 아래에 깔릴 수 있어서다.
- 파일 선택 창은 위젯에 붙이지 않고 독립 창으로 띄운다(위젯은 항상 다른 창 아래에 있다).
- 외부 일정을 누르면 같은 대화상자가 읽기 전용으로 열리고 어느 캘린더의 일정인지 표시한다.
- 새로고침 주기는 설정 화면에서 1/5/15/30/60분 중에 고른다.
### D-SYNC-07 Google 연동 ← R-SYNC-01

- 클라이언트가 "웹 애플리케이션" 유형이라 리디렉션 주소가 고정이다(`http://localhost:4000/api/auth/google/callback`). 로그인하는 동안만 그 포트에서 듣고(127.0.0.1 과 ::1), `state` 가 같은 응답 하나를 받으면 닫는다. 포트를 다른 프로그램이 쓰고 있으면 포트 번호를 알려 주고 실패한다. 대기는 최대 5분이며 취소할 수 있다.
- 계정은 하나만 연결한다. 연결하면 계정의 캘린더를 모두 `kind: google`, id `google/<Google 캘린더 id>` 로 등록하고, Google 캘린더 화면에서 체크해 둔 것과 기본 캘린더만 처음에 표시한다. 이후 표시 여부는 캘린더 화면의 체크로 정한다.
- "캘린더 목록 다시 받기"는 로그인을 다시 거쳐 목록을 새로 받는다. 이미 있던 캘린더의 표시 여부·색·이름은 유지한다. 자동 새로고침은 일정만 받고 목록은 다시 받지 않는다.
- 반복 일정은 Google 이 전개해 준 것(`singleEvents`)을 쓴다. 취소된 일정과 내가 거절한 일정은 표시하지 않는다. 시간 지정 일정은 이 PC 의 시간대로 바꾼다.
- 새로고침·캐시·오류 표시는 ICS 와 같은 경로(D-SYNC-02)를 쓴다. 토큰이 취소·만료되면 캘린더마다 "다시 연결하세요" 오류가 표시되고 마지막으로 받은 일정이 유지된다.
- 연결 해제는 Google 쪽 권한을 거두고(실패해도 계속) 토큰 파일, Google 캘린더 목록, 캐시를 지운다. Google 캘린더는 하나씩 삭제할 수 없다(체크를 꺼서 숨긴다).
### D-SYNC-08 Google 일정 쓰기와 편집 화면 ← R-SYNC-10

- 일정 추가는 Google 캘린더가 기본이다. 새 일정의 캘린더는 Google 기본 캘린더 → 다른 Google 캘린더 → 로컬 순으로 고른다. 쓰기 권한이 없는 캘린더(공휴일, 구독 캘린더)는 선택지에 없고 그 일정은 읽기 전용으로 열린다.
- 로컬 캘린더를 고르면 Google 전용 항목(반복·알림·바쁨/한가함·공개 설정)을 숨긴다. 로컬 일정은 이 PC 에만 저장된다.
- 색상은 Google 의 일정 색 11가지(`colorId`)를 쓰고, 고르지 않으면 캘린더 색이다. 달력에는 일정 색이 캘린더 색보다 우선한다.
- 반복은 새 일정과 반복이 없는 일정에만 정할 수 있다(매일, 매주 같은 요일, 매월, 매년, 주중 매일). 이미 반복 중인 일정의 규칙은 바꾸지 않는다.
- 반복 일정의 회차는 "이 일정" 또는 "모든 일정"으로 고치거나 지운다. "모든 일정"은 원본을 고치며, 회차를 옮긴 만큼 원본의 시각도 옮긴다. 종일 여부는 전체로 바꿀 수 없다. "이후 모든 일정"은 없다.
- 저장·삭제 뒤에는 바로 다시 받아 화면에 반영한다. 실패하면 대화상자를 닫지 않고 사유를 보여 주며 입력한 내용을 유지한다.
- 이슈는 여전히 Google 로 내보내지 않는다. 이 화면으로 만든 일정만 Google 에 쓴다.
- Google 편집 화면에 있지만 넣지 않은 것: 참석자, Google Meet, 알림 여러 개, 맞춤 반복, 시간대 선택, 다른 캘린더로 옮기기, 첨부.

## 미결 사항

- Google 실제 계정으로 로그인부터 일정 표시까지 확인하지 않았다(브라우저 로그인이 필요해 자동 검증 불가).
- Google 계정 여러 개 연결, 표시하지 않는 캘린더는 받지 않기(지금은 모두 받는다), 증분 동기화(syncToken)는 하지 않는다.
- iCal·CalDAV 일정의 쓰기 지원 여부. Google 은 지원한다(D-SYNC-08).
- Google 로 실제 저장·수정·삭제는 확인하지 않았다(쓰기 권한 재동의와 실제 계정이 필요).
- 실제 원격 ICS 주소(Google·Outlook·iCloud 내보내기)로는 확인하지 않았다. 화면 검증은 로컬 파일, 주소 요청은 단위 테스트의 로컬 서버로만 했다.
- 추가한 캘린더의 이름·색상을 바꾸는 화면이 없다(IPC 는 있다).
- 달력을 조회 범위(6개월 전 ~ 12개월 뒤) 밖으로 넘기면 외부 일정이 비어 보인다. 범위를 동적으로 넓힐지.
- 지원하지 않아 첫 발생만 표시되는 반복 규칙: 순서가 붙은 `BYDAY`(`2TU`, `-1FR` — "매월 둘째 화요일"), MONTHLY/YEARLY 의 `BYDAY`, DTSTART 와 다른 `BYMONTHDAY`/`BYMONTH`, `BYSETPOS`, `BYWEEKNO`, `BYYEARDAY`, `BYHOUR`/`BYMINUTE`/`BYSECOND`, `FREQ=HOURLY/MINUTELY/SECONDLY`, INTERVAL 이 2 이상인 DAILY 의 `BYDAY`, 한 일정의 여러 `RRULE`, `EXRULE`. 이 중 "매월 N번째 요일"은 흔하므로 우선 지원 대상이다.
- `RDATE`(추가 발생일)는 무시하고 경고한다. `RECURRENCE-ID;RANGE=THISANDFUTURE` 는 해당 발생 하나만 수정된 것으로 처리하고 경고한다(이후 발생은 원래 시각에 표시됨).
- Windows 시간대 이름은 자주 쓰는 약 40개만 안다. 전체 표를 싣거나 `VTIMEZONE` 정의를 해석할지.
- 같은 `UID` 의 원본이 여러 개면 나중 것만 쓴다(`SEQUENCE` 비교 없음).
- UTF-8 이 아닌 ICS 는 글자가 깨진다. HTTP `charset` 을 따를지.
- 인증이 필요한 ICS 주소(Basic 인증 등)는 지원하지 않는다. 조건부 요청(ETag)도 쓰지 않아 매번 전체를 받는다.
- 시스템 프록시를 따르려면 연결 단계에서 Electron `net.fetch` 를 제공자에 넘겨야 한다(기본은 Node 전역 fetch).
