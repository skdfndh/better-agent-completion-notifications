param(
  [string]$PositionScript
)

. $PositionScript
$fixedTaskbar = Get-LightReminderPosition -WindowWidth 424 -WindowHeight 204 -WorkAreaRight 1536 -WorkAreaBottom 816 -BottomMargin 0
$autoHiddenTaskbar = Get-LightReminderPosition -WindowWidth 424 -WindowHeight 204 -WorkAreaRight 1536 -WorkAreaBottom 864 -BottomMargin 16
[PSCustomObject]@{
  fixedTaskbarTop = $fixedTaskbar.Top
  autoHiddenTaskbarTop = $autoHiddenTaskbar.Top
} | ConvertTo-Json -Compress
