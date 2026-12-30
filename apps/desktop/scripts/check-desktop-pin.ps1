# Desktop pin check (R-WIN-01, R-WIN-02).
# Toggles "Show desktop" (same as Win+D) twice and records the widget's z-order at each step.
# WARNING: this briefly hides every window on the desktop. Run only when that is acceptable.
#   powershell -ExecutionPolicy Bypass -File apps/desktop/scripts/check-desktop-pin.ps1 [-Shot <png path>]
# (ASCII only: Windows PowerShell 5.1 reads BOM-less scripts as ANSI.)
param([string]$Shot = "")

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class W {
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowW(string cls, string title);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowExW(IntPtr parent, IntPtr after, string cls, string title);
  [DllImport("user32.dll")] public static extern IntPtr GetTopWindow(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr hwnd, uint cmd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassNameW(IntPtr hwnd, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern IntPtr GetWindowLongPtrW(IntPtr hwnd, int index);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  public struct RECT { public int L, T, R, B; }
  public static string Cls(IntPtr h) { var sb = new StringBuilder(256); GetClassNameW(h, sb, 256); return sb.ToString(); }
  // True when the first visible window below w is d.
  public static bool JustAbove(IntPtr w, IntPtr d) {
    for (IntPtr h = GetWindow(w, 2); h != IntPtr.Zero; h = GetWindow(h, 2)) { if (h == d) return true; if (IsWindowVisible(h)) return false; }
    return false;
  }
  // 0 = top of the z-order. -1 = not a top-level window.
  public static int Z(IntPtr target) {
    int i = 0;
    for (IntPtr h = GetTopWindow(IntPtr.Zero); h != IntPtr.Zero; h = GetWindow(h, 2)) { if (h == target) return i; i++; }
    return -1;
  }
}
'@
[void][W]::SetProcessDPIAware()

$title = "WinCal " + [char]0xC704 + [char]0xC82F
$widget = [W]::FindWindowW([NullString]::Value, $title)
if ($widget -eq [IntPtr]::Zero) { Write-Output "RESULT widget window not found"; exit 2 }

function Get-Desktop {
  $p = [W]::FindWindowW("Progman", [NullString]::Value)
  if ($p -ne [IntPtr]::Zero -and [W]::FindWindowExW($p, [IntPtr]::Zero, "SHELLDLL_DefView", [NullString]::Value) -ne [IntPtr]::Zero) { return $p }
  $w = [IntPtr]::Zero
  for ($i = 0; $i -lt 64; $i++) {
    $w = [W]::FindWindowExW([IntPtr]::Zero, $w, "WorkerW", [NullString]::Value)
    if ($w -eq [IntPtr]::Zero) { break }
    if ([W]::FindWindowExW($w, [IntPtr]::Zero, "SHELLDLL_DefView", [NullString]::Value) -ne [IntPtr]::Zero) { return $w }
  }
  return $p
}

function Get-State([string]$label) {
  $desktop = Get-Desktop
  $fg = [W]::GetForegroundWindow()
  $zw = [W]::Z($widget); $zd = [W]::Z($desktop); $zf = [W]::Z($fg)
  $ex = [W]::GetWindowLongPtrW($widget, -20).ToInt64()
  $owner = [W]::GetWindowLongPtrW($widget, -8)
  $state = [pscustomobject]@{
    step = $label
    widgetZ = $zw; desktopZ = $zd; foregroundZ = $zf
    foregroundClass = [W]::Cls($fg)
    desktopClass = [W]::Cls($desktop)
    aboveDesktop = ($zw -lt $zd)
    justAboveDesktop = [W]::JustAbove($widget, $desktop)
    belowForeground = ($fg -eq $widget) -or ($zw -gt $zf)
    topmost = (($ex -band 0x8) -ne 0)
    ownedByDesktop = ($owner -eq $desktop)
    visible = [W]::IsWindowVisible($widget)
  }
  return $state
}

$rows = @()
$shell = New-Object -ComObject Shell.Application
$rows += Get-State "before"

$shell.ToggleDesktop()
foreach ($ms in 100, 150, 250, 300, 400, 400, 400) { Start-Sleep -Milliseconds $ms; $rows += Get-State "desktop shown" }

if ($Shot) {
  $r = New-Object W+RECT
  [void][W]::GetWindowRect($widget, [ref]$r)
  $bmp = New-Object System.Drawing.Bitmap ($r.R - $r.L), ($r.B - $r.T)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($r.L, $r.T, 0, 0, $bmp.Size)
  $bmp.Save($Shot, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

$shell.ToggleDesktop()
foreach ($ms in 100, 200, 300, 400, 800) { Start-Sleep -Milliseconds $ms; $rows += Get-State "windows restored" }

$rows | Format-Table step, widgetZ, desktopZ, foregroundZ, foregroundClass, aboveDesktop, justAboveDesktop, belowForeground, topmost, ownedByDesktop -AutoSize | Out-String -Width 200

$shown = $rows | Where-Object { $_.step -eq "desktop shown" }
$restored = $rows | Where-Object { $_.step -eq "windows restored" }
$checks = [ordered]@{
  "owned by desktop window"                     = -not ($rows | Where-Object { -not $_.ownedByDesktop })
  "never topmost"                               = -not ($rows | Where-Object { $_.topmost })
  "visible above desktop in every sample (no blink)" = -not ($shown | Where-Object { -not $_.aboveDesktop })
  "back at the bottom (just above desktop) within 1s of restore" = [bool]($restored | Select-Object -Last 2 | Where-Object { $_.justAboveDesktop }).Count -eq 2
  "below the active window after restore"       = -not ($restored | Where-Object { -not $_.belowForeground })
}
$failed = 0
foreach ($k in $checks.Keys) { if ($checks[$k]) { Write-Output "PASS  $k" } else { Write-Output "FAIL  $k"; $failed++ } }
exit $failed
