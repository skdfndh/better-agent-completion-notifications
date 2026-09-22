function Get-LightReminderPosition {
  param(
    [double]$WindowWidth,
    [double]$WindowHeight,
    [double]$WorkAreaRight,
    [double]$WorkAreaBottom,
    [double]$BottomMargin
  )

  return [PSCustomObject]@{
    Left = $WorkAreaRight - $WindowWidth - 16
    Top = $WorkAreaBottom - $WindowHeight - $BottomMargin
  }
}
