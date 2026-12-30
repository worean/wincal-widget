# 설치 파일을 실제로 설치해 확인한다(docs/widget-window.md D-WIN-06).
#   사용: npm run dist 로 설치 파일을 만든 뒤
#         powershell -ExecutionPolicy Bypass -File apps/desktop/scripts/check-install.ps1 [-Uninstall]
#   - 조용히 설치(/S)하고 설치 폴더, 실행 파일, 시작 메뉴 바로 가기, 제거 정보(레지스트리)를 확인한다.
#   - 설치된 앱을 임시 데이터 폴더(WINCAL_USER_DATA)로 띄워 바탕화면 고정 모듈이 로드되는지 확인하고 끈다.
#     사용자의 실제 데이터는 건드리지 않는다.
#   - -Uninstall 을 주면 마지막에 제거까지 하고 흔적이 남지 않는지 확인한다. 주지 않으면 설치된 채로 둔다.
param([switch]$Uninstall)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$failed = 0
function Report([string]$name, [bool]$ok, [string]$detail = '') {
  if ($ok) { Write-Output "PASS  $name $detail" } else { Write-Output "FAIL  $name $detail"; $script:failed++ }
}
function Get-UninstallEntry {
  Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName -like 'WinCal Widget*' } | Select-Object -First 1
}

$version = (Get-Content (Join-Path $root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
$setup = Join-Path $root "dist\WinCal-Widget-Setup-$version.exe"
if (-not (Test-Path $setup)) { Write-Output "설치 파일이 없습니다: $setup (먼저 npm run dist)"; exit 2 }
Write-Output ("설치 파일: {0} ({1:N1} MB)" -f $setup, ((Get-Item $setup).Length / 1MB))

# 1. 조용히 설치한다. /S 에서는 설치 후 자동 실행(runAfterFinish)이 일어나지 않는다.
$install = Start-Process -FilePath $setup -ArgumentList '/S' -Wait -PassThru
Report '설치 프로그램이 정상 종료했다' ($install.ExitCode -eq 0) "(종료 코드 $($install.ExitCode))"

# 2. 설치 결과
$entry = Get-UninstallEntry
Report '제거 정보가 등록됐다(HKCU)' ($null -ne $entry) $(if ($entry) { "버전 $($entry.DisplayVersion)" })
# 설치 폴더와 제거 프로그램은 등록된 제거 명령에서 읽는다(폴더 이름은 package.json 의 name 을 따른다).
$uninstaller = if ($entry -and $entry.UninstallString -match '"([^"]+)"') { $Matches[1] } else { Join-Path $env:LOCALAPPDATA 'Programs\wincal-widget\Uninstall WinCalWidget.exe' }
$dir = Split-Path -Parent $uninstaller
$exe = Join-Path $dir 'WinCalWidget.exe'
Report '사용자 폴더에 설치됐다(관리자 권한 없음)' ($dir -like "$env:LOCALAPPDATA*") $dir
Report '실행 파일이 있다' (Test-Path $exe)
Report '버전이 package.json 과 같다' ($entry -and $entry.DisplayVersion -eq $version)
Report 'koffi 바이너리가 asar 밖에 풀려 있다' ((Get-ChildItem (Join-Path $dir 'resources\app.asar.unpacked') -Recurse -Filter 'koffi.node' -ErrorAction SilentlyContinue | Measure-Object).Count -gt 0)
$shortcut = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\WinCal Widget.lnk'
Report '시작 메뉴 바로 가기가 있다' (Test-Path $shortcut)
Report '제거 프로그램이 있다' (Test-Path $uninstaller)
Report '바탕화면 바로 가기는 만들지 않는다' (-not (Test-Path (Join-Path ([Environment]::GetFolderPath('Desktop')) 'WinCal Widget.lnk')))

# 3. 설치된 앱 실행: 임시 데이터 폴더로 띄워 출력에서 고정 모듈 로드를 확인한다.
if (Test-Path $exe) {
  $data = Join-Path $env:TEMP ("wincal-install-check-" + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $data | Out-Null
  $out = Join-Path $data 'stdout.txt'
  $env:WINCAL_USER_DATA = $data
  $app = Start-Process -FilePath $exe -PassThru -RedirectStandardOutput $out -RedirectStandardError (Join-Path $data 'stderr.txt')
  $env:WINCAL_USER_DATA = $null
  $loaded = $false
  for ($i = 0; $i -lt 30 -and -not $loaded; $i++) {
    Start-Sleep -Milliseconds 500
    $loaded = (Test-Path $out) -and ((Get-Content $out -Raw -Encoding UTF8) -match 'user32')
  }
  Report '설치된 앱이 실행 중이다' (-not $app.HasExited)
  Report '바탕화면 고정 모듈이 로드됐다([desktopPin] user32 로드 완료)' $loaded
  Start-Sleep -Seconds 2
  Report '3초 뒤에도 꺼지지 않았다' (-not $app.HasExited)
  # 이 스크립트가 띄운 프로세스만 끈다.
  if (-not $app.HasExited) { & taskkill /PID $app.Id /T /F | Out-Null }
  Start-Sleep -Seconds 1
  Remove-Item $data -Recurse -Force -ErrorAction SilentlyContinue
}

# 4. 제거(요청했을 때만)
if ($Uninstall) {
  if (Test-Path $uninstaller) {
    $userData = Join-Path $env:APPDATA 'wincal-widget'
    $hadData = Test-Path $userData
    # NSIS 제거 프로그램은 자신을 임시 폴더로 복사해 실행하므로 _?= 로 그 자리에서 실행시켜 끝날 때까지 기다린다.
    Start-Process -FilePath $uninstaller -ArgumentList '/S', "_?=$dir" -Wait
    Report '제거 후 실행 파일이 없다' (-not (Test-Path $exe))
    Report '제거 후 제거 정보가 없다' ($null -eq (Get-UninstallEntry))
    Report '제거 후 시작 메뉴 바로 가기가 없다' (-not (Test-Path $shortcut))
    if ($hadData) { Report '제거해도 사용자 데이터는 남는다' (Test-Path (Join-Path $userData 'wincal-data.json')) }
    Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
  } else {
    Report '제거 프로그램이 있다' $false $uninstaller
  }
} else {
  Write-Output "설치된 채로 둡니다: $dir  (제거: 설정 > 앱, 또는 이 스크립트에 -Uninstall)"
}

Write-Output $(if ($failed) { "실패 $failed 건" } else { '모두 통과' })
exit $failed
