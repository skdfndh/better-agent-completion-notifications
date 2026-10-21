using System;
using System.Windows;
using System.Windows.Interop;

namespace CodexTaskReminder {
  public static class ReminderWindowActivation {
    private const int WM_MOUSEACTIVATE = 0x0021;
    private const int MA_NOACTIVATE = 3;

    public static void KeepGameActive(Window window) {
      window.ShowActivated = false;
      window.SourceInitialized += (sender, args) => {
        var handle = new WindowInteropHelper(window).Handle;
        HwndSource.FromHwnd(handle).AddHook(HandleMouseActivate);
      };
    }

    private static IntPtr HandleMouseActivate(IntPtr handle, int message, IntPtr wParam, IntPtr lParam, ref bool handled) {
      if (message != WM_MOUSEACTIVATE) return IntPtr.Zero;
      // 点击仍交给提醒按钮处理，但不把游戏的前台焦点交给弹窗。
      handled = true;
      return new IntPtr(MA_NOACTIVATE);
    }
  }
}
