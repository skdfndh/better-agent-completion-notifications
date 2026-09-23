function Get-LightReminderPosition {
  param(
    [double]$WindowWidth,
    [double]$WindowHeight,
    [double]$ScreenRight,
    [double]$ScreenBottom,
    [double]$BottomMargin
  )

  return [PSCustomObject]@{
    Left = $ScreenRight - $WindowWidth - 16
    Top = $ScreenBottom - $WindowHeight - $BottomMargin
  }
}
