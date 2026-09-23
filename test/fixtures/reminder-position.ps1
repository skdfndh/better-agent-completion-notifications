param(
  [string]$PositionScript
)

. $PositionScript
$fixedTaskbar = Get-LightReminderPosition -WindowWidth 424 -WindowHeight 204 -ScreenRight 1536 -ScreenBottom 864 -BottomMargin 16
$autoHiddenTaskbar = Get-LightReminderPosition -WindowWidth 424 -WindowHeight 204 -ScreenRight 1536 -ScreenBottom 864 -BottomMargin 16
[PSCustomObject]@{
  fixedTaskbarTop = $fixedTaskbar.Top
  autoHiddenTaskbarTop = $autoHiddenTaskbar.Top
} | ConvertTo-Json -Compress
