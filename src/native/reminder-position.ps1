function Get-LightReminderPosition {
  param(
    [double]$WindowWidth,
    [double]$WindowHeight,
    [double]$ScreenRight,
    [double]$ScreenBottom,
    [double]$WorkAreaRight,
    [double]$WorkAreaBottom,
    [bool]$IsFullScreen,
    [double]$BottomMargin
  )

  $rightEdge = if ($IsFullScreen) { $ScreenRight } else { $WorkAreaRight }
  $bottomEdge = if ($IsFullScreen) { $ScreenBottom } else { $WorkAreaBottom }

  return [PSCustomObject]@{
    Left = $rightEdge - $WindowWidth - 16
    Top = $bottomEdge - $WindowHeight - $BottomMargin
  }
}
