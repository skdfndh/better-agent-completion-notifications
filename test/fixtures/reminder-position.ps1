param(
  [string]$PositionScript
)

. $PositionScript
$fixedTaskbar = Get-LightReminderPosition -WindowWidth 424 -WindowHeight 204 -ScreenRight 1536 -ScreenBottom 864 -WorkAreaRight 1536 -WorkAreaBottom 816 -IsFullScreen $false -BottomMargin 0
$autoHiddenTaskbar = Get-LightReminderPosition -WindowWidth 424 -WindowHeight 204 -ScreenRight 1536 -ScreenBottom 864 -WorkAreaRight 1536 -WorkAreaBottom 864 -IsFullScreen $false -BottomMargin 16
$fullScreenWithReservedTaskbar = Get-LightReminderPosition -WindowWidth 424 -WindowHeight 204 -ScreenRight 1536 -ScreenBottom 864 -WorkAreaRight 1536 -WorkAreaBottom 816 -IsFullScreen $true -BottomMargin 16
[PSCustomObject]@{
  fixedTaskbarTop = $fixedTaskbar.Top
  autoHiddenTaskbarTop = $autoHiddenTaskbar.Top
  fullScreenTop = $fullScreenWithReservedTaskbar.Top
} | ConvertTo-Json -Compress
