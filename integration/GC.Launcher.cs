// Local companion for Nucleus Co-op 2.4.x. Loads the installed application unchanged.
// This helper has its own process lifetime and only closes the session it owns.
using System;
using System.IO;
using System.Diagnostics;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Collections;
using System.Text;
using System.Collections.Generic;
using System.Web.Script.Serialization;
namespace GalacticConquest {
  static class Launcher {
    static Assembly app;
    static string session;
    static bool loaded;
    static int ticks;
    static Timer timer;
    static Type profileType;
    static IntPtr returnWindow;
    static string controllerSnapshot;
    static string requestedFocus;
    static string desiredView="game";
    static int focusAttempts;
    static HashSet<IntPtr> raisedGames=new HashSet<IntPtr>();
    static bool commandWasFullscreen;
    [StructLayout(LayoutKind.Sequential)] struct Rect {public int Left,Top,Right,Bottom;}
    [StructLayout(LayoutKind.Sequential)] struct MonitorInfo {public int Size;public Rect Monitor,Work;public uint Flags;}
    delegate bool EnumWindow(IntPtr window,IntPtr data);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window,IntPtr after,int x,int y,int width,int height,uint flags);
    [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr window);
    [DllImport("user32.dll")] static extern bool AttachThreadInput(uint from,uint to,bool attach);
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool CreateHardLink(string target,string source,IntPtr reserved);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindow callback,IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window,int command);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window,out Rect rectangle);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr window,uint flags);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern bool GetMonitorInfo(IntPtr monitor,ref MonitorInfo info);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr window,StringBuilder title,int length);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out uint processId);
    [DllImport("shell32.dll",CharSet=CharSet.Unicode)] static extern int SetCurrentProcessExplicitAppUserModelID(string appId);
    static void Mark(string value) {try {File.WriteAllText(Path.Combine(session,"launcher.status"),value);}catch{}}
    static bool IsCommandWindow(IntPtr window){
      if(!IsWindowVisible(window))return false;
      var title=new StringBuilder(512);GetWindowText(window,title,title.Capacity);
      if(!title.ToString().StartsWith("Galactic Conquest \u00b7 Command",StringComparison.Ordinal))return false;
      try{uint pid;GetWindowThreadProcessId(window,out pid);using(var process=Process.GetProcessById((int)pid))return Array.IndexOf(new[]{"msedge","chrome","firefox","brave"},process.ProcessName.ToLowerInvariant())>=0;}catch{return false;}
    }
    static IntPtr FindCommandWindow(){
      var foreground=GetForegroundWindow();if(IsCommandWindow(foreground))return foreground;
      IntPtr found=IntPtr.Zero;EnumWindows((window,data)=>{if(!IsCommandWindow(window))return true;found=window;return false;},IntPtr.Zero);return found;
    }
    static bool BringToFront(IntPtr target){
      if(target==IntPtr.Zero||!IsWindow(target))return false;
      if(IsIconic(target))ShowWindow(target,9);
      // Raise above the taskbar, then immediately leave the topmost band so
      // Alt+Tab and the command screen can still cover the game normally.
      SetWindowPos(target,new IntPtr(-1),0,0,0,0,0x13);
      SetWindowPos(target,new IntPtr(-2),0,0,0,0,0x13);
      BringWindowToTop(target);SetForegroundWindow(target);
      if(GetForegroundWindow()==target)return true;
      uint ignored,current=GetCurrentThreadId(),foreground=GetWindowThreadProcessId(GetForegroundWindow(),out ignored),owner=GetWindowThreadProcessId(target,out ignored);
      bool a=false,b=false;
      try{
        if(foreground!=0&&foreground!=current)a=AttachThreadInput(current,foreground,true);
        if(owner!=0&&owner!=current&&owner!=foreground)b=AttachThreadInput(current,owner,true);
        BringWindowToTop(target);SetForegroundWindow(target);
      }finally{if(b)AttachThreadInput(current,owner,false);if(a)AttachThreadInput(current,foreground,false);}
      return GetForegroundWindow()==target;
    }
    static bool RestoreCommandWindow(){
      SetGameTopMost(false);
      var target=IsWindow(returnWindow)?returnWindow:FindCommandWindow();
      // Prefer the dedicated command screen if a different app was active when
      // the local server finished preparing the game files.
      if(!IsCommandWindow(target)){var command=FindCommandWindow();if(command!=IntPtr.Zero)target=command;}
      if(commandWasFullscreen&&target!=IntPtr.Zero){
        var monitor=new MonitorInfo{Size=Marshal.SizeOf(typeof(MonitorInfo))};
        if(GetMonitorInfo(MonitorFromWindow(target,2),ref monitor)){ShowWindow(target,9);var r=monitor.Monitor;SetWindowPos(target,IntPtr.Zero,r.Left,r.Top,r.Right-r.Left,r.Bottom-r.Top,0x54);}
      }
      return BringToFront(target);
    }
    static bool CoversMonitor(IntPtr window){
      Rect bounds;var info=new MonitorInfo{Size=Marshal.SizeOf(typeof(MonitorInfo))};
      if(window==IntPtr.Zero||!GetWindowRect(window,out bounds)||!GetMonitorInfo(MonitorFromWindow(window,2),ref info))return false;
      return Math.Abs(bounds.Left-info.Monitor.Left)<=8&&Math.Abs(bounds.Top-info.Monitor.Top)<=8&&Math.Abs(bounds.Right-info.Monitor.Right)<=8&&Math.Abs(bounds.Bottom-info.Monitor.Bottom)<=8;
    }
    static void UpdateCommandZOrder(){
      var command=FindCommandWindow();if(command==IntPtr.Zero||!CoversMonitor(command))return;
      // Chrome/Edge's restored fullscreen app can sit underneath Explorer's
      // taskbar. Cover it while GC is active, release on any normal Alt+Tab.
      SetWindowPos(command,new IntPtr(GetForegroundWindow()==command?-1:-2),0,0,0,0,0x13);
    }
    static void ReleaseCommandZOrder(){var command=FindCommandWindow();if(command!=IntPtr.Zero)SetWindowPos(command,new IntPtr(-2),0,0,0,0,0x13);}
    static bool PrepareAssets(string planDir,string instance){
      try{
        var project=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"..",".."));
        var sessions=Path.Combine(project,".local","sessions")+Path.DirectorySeparatorChar;
        planDir=Path.GetFullPath(planDir);instance=Path.GetFullPath(instance);
        var content=Path.Combine(project,".local","nucleus","content","Galactic Conquest Command");
        bool managed=false;for(int i=0;i<4;i++)if(instance.Equals(Path.Combine(content,"Instance"+i),StringComparison.OrdinalIgnoreCase))managed=true;
        if(!managed||!planDir.StartsWith(sessions,StringComparison.OrdinalIgnoreCase))return false;
        var plan=(Dictionary<string,object>)new JavaScriptSerializer().DeserializeObject(File.ReadAllText(Path.Combine(planDir,"plan.json")));
        if(!plan.ContainsKey("cameraFiles"))return true;
        foreach(Dictionary<string,object> file in (object[])plan["cameraFiles"]){
          var source=Path.GetFullPath(Convert.ToString(file["source"]));var relative=Convert.ToString(file["relative"]);
          if(!source.StartsWith(Path.Combine(project,".local","camera-cache")+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))return false;
          var target=Path.GetFullPath(Path.Combine(instance,relative));if(!target.StartsWith(instance+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))return false;
          if((File.GetAttributes(source)&FileAttributes.ReparsePoint)!=0)return false;
          var directory=Path.GetDirectoryName(target);
          for(var check=directory;check.Length>=instance.Length;check=Path.GetDirectoryName(check))if((File.GetAttributes(check)&FileAttributes.ReparsePoint)!=0)return false;
          if(File.Exists(target))File.Delete(target);
          // Cache LVLs are read-only game inputs. Share their data, without
          // copying gigabytes for four players. YAML remains per instance.
          if(!target.EndsWith(".lvl",StringComparison.OrdinalIgnoreCase)||!CreateHardLink(target,source,IntPtr.Zero))File.Copy(source,target,true);
        }return true;
      }catch(Exception e){try{File.WriteAllText(Path.Combine(planDir,"assets.error"),e.Message);}catch{}return false;}
    }
    static object Read(Type type,object instance,string name){var flags=BindingFlags.Public|BindingFlags.NonPublic|BindingFlags.Static|BindingFlags.Instance;var p=type.GetProperty(name,flags);if(p!=null)return p.GetValue(p.GetGetMethod(true).IsStatic?null:instance,null);var f=type.GetField(name,flags);return f==null?null:f.GetValue(f.IsStatic?null:instance);}
    static List<IntPtr> GameWindows(){
      string content=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"content","Galactic Conquest Command"))+Path.DirectorySeparatorChar;
      var found=new SortedDictionary<int,IntPtr>();
      EnumWindows((window,data)=>{
        if(!IsWindowVisible(window))return true;
        try{uint pid;GetWindowThreadProcessId(window,out pid);using(var process=Process.GetProcessById((int)pid)){
          string file=process.MainModule.FileName;
          string directory=Path.GetFileName(Path.GetDirectoryName(file));int index;
          if(file.StartsWith(content,StringComparison.OrdinalIgnoreCase)&&Path.GetFileName(file).Equals("battlefrontii.exe",StringComparison.OrdinalIgnoreCase)&&directory.StartsWith("Instance",StringComparison.OrdinalIgnoreCase)&&int.TryParse(directory.Substring(8),out index)&&index>=0&&index<4)found[index]=window;
        }}catch{}return true;
      },IntPtr.Zero);
      return new List<IntPtr>(found.Values);
    }
    static bool FocusGameWindow(){
      var windows=GameWindows();if(windows.Count==0)return false;
      foreach(var window in windows){SetWindowPos(window,new IntPtr(-1),0,0,0,0,0x13);SetWindowPos(window,new IntPtr(-2),0,0,0,0,0x13);}
      bool focused=BringToFront(windows[windows.Count-1]);SetGameTopMost(focused);return focused;
    }
    static void SetGameTopMost(bool enabled,IEnumerable<IntPtr> windows=null){
      foreach(var window in windows??GameWindows())SetWindowPos(window,new IntPtr(enabled?-1:-2),0,0,0,0,0x13);
    }
    static void Write(object instance,string name,object value){var flags=BindingFlags.Public|BindingFlags.NonPublic|BindingFlags.Instance;var type=instance.GetType();var p=type.GetProperty(name,flags);if(p!=null&&p.CanWrite&&p.PropertyType.IsInstanceOfType(value)){p.SetValue(instance,value,null);return;}var f=type.GetField(name,flags);if(f!=null&&f.FieldType.IsInstanceOfType(value))f.SetValue(instance,value);}
    static void BindKnownControllers(){
      if(profileType==null||controllerSnapshot==null||!File.Exists(controllerSnapshot))return;
      try{
        var json=(Dictionary<string,object>)new JavaScriptSerializer().DeserializeObject(ReadSnapshot(controllerSnapshot));
        var at=DateTime.Parse(Convert.ToString(json["at"]),null,System.Globalization.DateTimeStyles.RoundtripKind).ToUniversalTime();
        if((DateTime.UtcNow-at).TotalSeconds>3)return;
        var rows=(object[])json["devices"];var allowed=new HashSet<Guid>();
        foreach(var p in (IEnumerable)Read(profileType,null,"ProfilePlayersList"))allowed.Add((Guid)Read(p.GetType(),p,"GamepadGuid"));
        var known=new Dictionary<int,Dictionary<string,object>>();var duplicate=new HashSet<int>();
        foreach(Dictionary<string,object> row in rows){if(!row.ContainsKey("xinputIndex"))continue;int slot=Convert.ToInt32(row["xinputIndex"]);Guid guid;if(slot<0||!Guid.TryParse(Convert.ToString(row["guid"]),out guid)||!allowed.Contains(guid))continue;if(known.ContainsKey(slot))duplicate.Add(slot);known[slot]=row;}
        var instance=Read(profileType,null,"Instance");var devices=(IEnumerable)Read(profileType,instance,"DevicesList");
        foreach(var player in devices){
          var type=player.GetType();if(!Equals(Read(type,player,"IsXInput"),true)||!Equals(Read(type,player,"GamepadGuid"),Guid.Empty))continue;
          int index=Convert.ToInt32(Read(type,player,"GamepadId"));if(duplicate.Contains(index)||!known.ContainsKey(index))continue;
          var row=known[index];var guid=Guid.Parse(Convert.ToString(row["guid"]));Write(player,"GamepadGuid",guid);Write(player,"GamepadName",Convert.ToString(row["name"]));Write(player,"IsInputUsed",true);
          // Keep Nucleus' own DInput reference when its installed API exposes it.
          foreach(var manager in profileType.Assembly.GetTypes())if(manager.Name=="DInputManager"){
            var sticks=Read(manager,null,"D_JoysticksList") as IEnumerable;if(sticks==null)continue;
            foreach(var stick in sticks)if(Equals(Read(stick.GetType(),stick,"InstanceGuid"),guid)){Write(player,"DInputJoystick",stick);break;}break;
          }
        }
        var find=profileType.GetMethod("FindProfilePlayers",BindingFlags.Public|BindingFlags.Static);
        if(find!=null){
          var ordered=(IEnumerable)Read(profileType,null,"ProfilePlayersList");object first=null;
          foreach(var planned in ordered)foreach(var actual in devices)if(Equals(Read(actual.GetType(),actual,"GamepadGuid"),Read(planned.GetType(),planned,"GamepadGuid"))){find.Invoke(null,new[]{actual});if(first==null)first=actual;break;}
          if(first!=null)find.Invoke(null,new[]{first});
          var error=Path.Combine(session,"controller-binding.error");if(File.Exists(error))File.Delete(error);
        }
      }catch(IOException){return;}catch(Exception e){try{File.WriteAllText(Path.Combine(session,"controller-binding.error"),e.GetBaseException().Message);}catch{}}
    }
    static string ReadSnapshot(string file){
      using(var stream=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete))
      using(var reader=new StreamReader(stream))return reader.ReadToEnd();
    }
    static void InspectProfile(){
      try{
        if(profileType==null)return;var instance=Read(profileType,null,"Instance");var report=new StringBuilder();int finished=0;
        foreach(var name in new[]{"Ready","Loaded","AutoPlay","TotalAssignedPlayers","TotalProfilePlayers","Updating","UseXinputIndex","DevicesList","AssignedDevices","ProfilePlayersList"}){
          var value=Read(profileType,instance,name);report.AppendLine(name+"="+(value is ICollection?((ICollection)value).Count.ToString():Convert.ToString(value)));
          if(value is IEnumerable&&!(value is string))foreach(var item in (IEnumerable)value){
            if(item==null)continue;var t=item.GetType();
            report.AppendLine("  "+Convert.ToString(Read(t,item,"GamepadGuid"))+" XInput="+Convert.ToString(Read(t,item,"IsXInput"))+" Slot="+Convert.ToString(Read(t,item,"GamepadId"))+" Bounds="+Convert.ToString(Read(t,item,"MonitorBounds")));
            if(name=="AssignedDevices"){
              var process=Read(t,item,"ProcessData");if(process!=null&&Equals(Read(process.GetType(),process,"Finished"),true))finished++;
            }
          }
        }
        report.AppendLine("ConfiguredWindows="+finished);
        File.WriteAllText(Path.Combine(session,"launcher.profile"),report.ToString());
      }catch{}
    }
    [STAThread] static void Main(string[] args) {
      // Application-specific entry point for unattended integration checks.
      // The same scoped window selection is used by the normal session timer.
      if(args.Length==1&&args[0]=="--focus-game"){Environment.Exit(FocusGameWindow()?0:2);return;}
      if(args.Length==1&&args[0]=="--focus-command"){Environment.Exit(RestoreCommandWindow()?0:2);return;}
      if(args.Length==3&&args[0]=="--prepare-assets"){Environment.Exit(PrepareAssets(args[1],args[2])?0:2);return;}
      if(args.Length<2) return;
      SetCurrentProcessExplicitAppUserModelID("GalacticConquest.Command");
      returnWindow=FindCommandWindow();if(returnWindow==IntPtr.Zero)returnWindow=GetForegroundWindow();
      commandWasFullscreen=IsCommandWindow(returnWindow)&&CoversMonitor(returnWindow);
      string root=AppDomain.CurrentDomain.BaseDirectory;
      session=args[1];
      controllerSnapshot=args.Length>2?args[2]:null;
      Directory.SetCurrentDirectory(root);
      AppDomain.CurrentDomain.AssemblyResolve += (s,e)=>{
        string name=new AssemblyName(e.Name).Name+".dll";
        foreach(string folder in new string[]{root,Path.Combine(root,"webview")}){
          string p=Path.Combine(folder,name);if(File.Exists(p))return Assembly.LoadFrom(p);
        }
        return null;
      };
      try {
        app=Assembly.LoadFrom(Path.Combine(root,"NucleusCoop.exe"));
        timer=new Timer {Interval=1000};
        timer.Tick+=(s,e)=>Tick();
        // Starting a WinForms timer creates a native window. Nucleus must configure
        // text rendering before the first IWin32Window exists, so wait for its loop.
        EventHandler idle=null;idle=(s,e)=>{Application.Idle-=idle;timer.Start();};Application.Idle+=idle;
        Mark("starting");
        app.EntryPoint.Invoke(null,new object[]{new string[]{args[0]}});
        Mark("interrupted");
      } catch(Exception e) {Mark("error: "+e.GetBaseException().Message);}
    }
    static void Tick(){
      try {
        ticks++;
        var focusFile=Path.Combine(session,"focus.request");
        if(File.Exists(focusFile)){
          var target=File.ReadAllText(focusFile).Trim();
          if(target=="command"||target=="game"){File.Delete(focusFile);requestedFocus=target;desiredView=target;focusAttempts=0;}
        }
        if(requestedFocus!=null){
          bool success=requestedFocus=="command"?RestoreCommandWindow():FocusGameWindow();
          File.WriteAllText(Path.Combine(session,"focus.status"),requestedFocus+"|"+(success?"foreground":"retry"));
          if(success||++focusAttempts>=8)requestedFocus=null;
        }
        // New startup windows are raised once, including the first instance
        // while Nucleus is still constructing the second viewport.
        var gameWindows=GameWindows();
        if(desiredView=="game")foreach(var window in gameWindows)if(raisedGames.Add(window))BringToFront(window);
        // Half-screen viewports do not trigger Windows' fullscreen taskbar
        // handling. Keep only our game windows above it while a game is active;
        // Alt+Tab to any other app immediately releases that z-order band.
        SetGameTopMost(desiredView=="game"&&gameWindows.Contains(GetForegroundWindow()),gameWindows);
        UpdateCommandZOrder();
        BindKnownControllers();
        InspectProfile();
        if(File.Exists(Path.Combine(session,"stop.request"))){
          timer.Stop();
          // Nucleus' Stop button performs hook and game-process cleanup.
          var core=app.GetType("Nucleus.Coop.UI.Core_Interface");
          if(core==null) foreach(var t in app.GetTypes()) if(t.Name=="Core_Interface") {core=t;break;}
          var stop=core==null?null:core.GetMethod("I_GameHandlerEndFunc",BindingFlags.Static|BindingFlags.Public|BindingFlags.NonPublic);
          try{if(stop!=null)stop.Invoke(null,new object[]{"Galactic Conquest: Match beendet",true});}
          catch(Exception error){try{File.WriteAllText(Path.Combine(session,"launcher-stop.error"),error.GetBaseException().Message);}catch{}}
          finally{Mark("stopped");RestoreCommandWindow();ReleaseCommandZOrder();Environment.Exit(0);}return;
        }
        if(loaded&&profileType!=null){
          var handlerType=profileType.Assembly.GetType("Nucleus.Gaming.GenericGameHandler");
          if(handlerType!=null){
            var handler=Read(handlerType,null,"Instance");
            if(handler!=null&&Equals(Read(handlerType,handler,"HasEnded"),true)){
              Mark("interrupted");RestoreCommandWindow();ReleaseCommandZOrder();Environment.Exit(0);return;
            }
          }
        }
        if(!loaded&&Application.OpenForms.Count>0&&ticks>=3){
          var gaming=Assembly.LoadFrom(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"Nucleus.Gaming.dll"));
          Type profile=null;foreach(var t in gaming.GetTypes()) if(t.Name=="GameProfile"){profile=t;break;}
          if(profile==null) return;
          profileType=profile;
          var instance=profile.GetField("Instance",BindingFlags.Static|BindingFlags.Public).GetValue(null);
          if(instance==null) return;
          var method=profile.GetMethod("LoadGameProfile");
          if(method!=null&&((bool)method.Invoke(instance,new object[]{1}))){loaded=true;Mark("profile-loaded");}
        }
        if(ticks==90&&!loaded)Mark("error: Profil konnte nicht automatisch geladen werden. Nucleus-Fenster prüfen.");
      }catch(Exception e){if(ticks>10)Mark("error: "+e.GetBaseException().Message);}
    }
  }
}
