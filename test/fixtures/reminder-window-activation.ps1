param([string]$ActivationScript)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName WindowsBase
Add-Type -AssemblyName System.Xaml
Add-Type -Path $ActivationScript -ReferencedAssemblies @(
  [System.Windows.Window].Assembly.Location,
  [System.Windows.Interop.HwndSource].Assembly.Location,
  [System.Windows.Threading.Dispatcher].Assembly.Location,
  [System.Xaml.XamlReader].Assembly.Location
)
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class ReminderMouseActivateProbe {
  [DllImport("user32.dll")]
  public static extern IntPtr SendMessage(IntPtr handle, int message, IntPtr wParam, IntPtr lParam);
}
'@

$normal = New-Object System.Windows.Window
$normalHandle = (New-Object System.Windows.Interop.WindowInteropHelper($normal)).EnsureHandle()
$normalResult = [ReminderMouseActivateProbe]::SendMessage($normalHandle, 0x0021, [IntPtr]::Zero, [IntPtr]::Zero)
$normal.Close()

$fullScreenLight = New-Object System.Windows.Window
$fullScreenLight.Width = 1
$fullScreenLight.Height = 1
$fullScreenLight.Left = -32000
$fullScreenLight.Top = -32000
$fullScreenLight.ShowInTaskbar = $false
[CodexTaskReminder.ReminderWindowActivation]::KeepGameActive($fullScreenLight)
$fullScreenLight.Show()
$lightHandle = (New-Object System.Windows.Interop.WindowInteropHelper($fullScreenLight)).Handle
$lightResult = [ReminderMouseActivateProbe]::SendMessage($lightHandle, 0x0021, [IntPtr]::Zero, [IntPtr]::Zero)
$showActivated = $fullScreenLight.ShowActivated
$fullScreenLight.Close()

[PSCustomObject]@{
  normalResult = [int]$normalResult
  lightResult = [int]$lightResult
  showActivated = $showActivated
} | ConvertTo-Json -Compress -Depth 10
