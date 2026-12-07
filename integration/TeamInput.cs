using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;
namespace GalacticConquest {
  static class TeamInput {
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] static extern void keybd_event(byte key,byte scan,uint flags,UIntPtr extra);
    // Called only after the game itself reports the team-selection screen ready.
    internal static bool Accept(Process process) {
      process.Refresh();var window=process.MainWindowHandle;if(window==IntPtr.Zero)return false;
      // BF2 polls DirectInput and ignores posted WM_KEYDOWN messages.
      // Never send keyboard input unless this exact owned game window has focus.
      SetForegroundWindow(window);Thread.Sleep(60);
      if(GetForegroundWindow()!=window)return false;
      keybd_event(13,0x1c,0,UIntPtr.Zero);
      try{Thread.Sleep(120);}finally{keybd_event(13,0x1c,2,UIntPtr.Zero);}
      return true;
    }
  }
}
