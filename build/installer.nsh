; 제거할 때 "로그인 시 자동 시작" 등록을 지운다(업데이트로 인한 제거는 제외).
; 값 이름은 src/main/index.ts 의 LOGIN_ITEM_NAME 과 같아야 한다.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "WinCalWidget"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "WinCalWidget"
  ${endIf}
!macroend
