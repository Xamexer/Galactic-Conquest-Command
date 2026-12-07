using System;
using System.IO;
using System.Collections.Generic;
using System.Reflection;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using System.Diagnostics;
using System.Threading;
using System.Security.Cryptography;
using System.Text;
using System.Runtime.InteropServices;
using System.Linq;
using SharpDX.DirectInput;
namespace GalacticConquest {
  static class ControllerHost {
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out uint pid);
    [StructLayout(LayoutKind.Explicit,Size=32)] struct CapabilitiesEx {
      [FieldOffset(20)] public ushort Vendor;
      [FieldOffset(22)] public ushort Product;
    }
    [DllImport("xinput1_4.dll",EntryPoint="#108",CallingConvention=CallingConvention.StdCall)]
    static extern uint GetCapabilitiesEx(uint reserved,uint index,uint flags,out CapabilitiesEx capabilities);
    [StructLayout(LayoutKind.Sequential)] struct XState {
      public uint Packet;public ushort Buttons;public byte Left,Right;public short LX,LY,RX,RY;
    }
    [DllImport("xinput1_4.dll",EntryPoint="XInputGetState")] static extern uint GetXState(uint index,out XState state);
    internal static int MatchPressedSlot(uint buttons,IEnumerable<uint> deviceButtons,IDictionary<int,uint> slots){
      if(buttons==0||deviceButtons.Count(b=>b==buttons)!=1)return -1;
      var matches=slots.Where(s=>s.Value==buttons).ToArray();return matches.Length==1?matches[0].Key:-1;
    }
    static uint ButtonMask(bool[] b){uint mask=0;int[] flags={4096,8192,16384,32768,256,512,0,0,32,16,64,128,1,2,4,8};for(int i=0;i<16;i++)if(b[i])mask|=(uint)flags[i];return mask;}
    internal static int MatchSlot(uint code,IEnumerable<uint> products,IDictionary<int,uint> slots){
      if(code==0||products.Count(p=>p==code)!=1)return -1;
      var matches=slots.Where(s=>s.Value==code).ToArray();return matches.Length==1?matches[0].Key:-1;
    }
    // A controller keeps its XInput user index for its connection lifetime.
    // Learn identical Xbox models during normal setup/menu input, then retain
    // that identity while idle. A changed connection topology invalidates it.
    internal sealed class SlotBindings {
      sealed class Binding {public int Slot=-1,Candidate=-1,Frames;}
      readonly Dictionary<Guid,Binding> bindings=new Dictionary<Guid,Binding>();
      string topology;
      internal Dictionary<Guid,int> Update(IDictionary<Guid,uint> products,IDictionary<Guid,uint> buttons,IDictionary<int,uint> slots,IDictionary<int,uint> pressed){
        string current=String.Join(";",products.OrderBy(p=>p.Key).Select(p=>p.Key+":"+p.Value))+"|"+String.Join(";",slots.OrderBy(p=>p.Key).Select(p=>p.Key+":"+p.Value));
        if(topology!=current){bindings.Clear();topology=current;}
        var result=new Dictionary<Guid,int>();
        foreach(var device in products){
          Binding binding;if(!bindings.TryGetValue(device.Key,out binding)){binding=new Binding();bindings[device.Key]=binding;}
          if(!buttons.ContainsKey(device.Key)){binding.Slot=-1;result[device.Key]=-1;continue;}
          int unique=MatchSlot(device.Value,products.Values,slots);
          int observed=unique>=0?unique:MatchPressedSlot(buttons[device.Key],products.Where(p=>p.Value==device.Value&&buttons.ContainsKey(p.Key)).Select(p=>buttons[p.Key]),pressed);
          if(observed>=0){
            if(binding.Candidate==observed)binding.Frames++;else{binding.Candidate=observed;binding.Frames=1;}
            if(unique>=0||binding.Frames>=2){
              binding.Slot=observed;
              foreach(var other in bindings)if(other.Key!=device.Key&&other.Value.Slot==observed)other.Value.Slot=-1;
            }
          }else{binding.Candidate=-1;binding.Frames=0;}
          if(!slots.ContainsKey(binding.Slot))binding.Slot=-1;
          result[device.Key]=binding.Slot;
        }
        // Re-evaluate after conflict invalidation, independent of device order.
        foreach(var device in products)result[device.Key]=bindings[device.Key].Slot;
        return result;
      }
    }
    static Dictionary<int,uint> ConnectedSlots(){
      var slots=new Dictionary<int,uint>();try{for(uint i=0;i<4;i++){CapabilitiesEx cap;if(GetCapabilitiesEx(1,i,1,out cap)==0&&cap.Vendor!=0)slots[(int)i]=((uint)cap.Product<<16)|cap.Vendor;}}catch{}return slots;
    }
    sealed class Pad : IDisposable {
      public DeviceInstance Device;
      public bool LeftTrigger,RightTrigger;
      public Joystick Stick;
      public void Dispose(){if(Stick!=null){try{Stick.Unacquire();}catch{}Stick.Dispose();Stick=null;}}
    }
    // XUSB exposes both triggers on the centered DirectInput Z axis.
    // Hysteresis prevents small analog jitter from paging through menus.
    internal static bool TriggerDown(int axis,bool left,bool wasDown){
      double value=(axis-32767.5)/32767.5*(left?1:-1);
      return value>(wasDown ? .22 : .40);
    }
    static void Snapshot(string root,object value){
      string json=new JavaScriptSerializer().Serialize(value),destination=Path.Combine(root,"controllers-live.json"),temporary=destination+".tmp";
      File.WriteAllText(temporary,json);if(File.Exists(destination))File.Replace(temporary,destination,null);else File.Move(temporary,destination);
    }
    [STAThread] static void Main(string[] args){
      var root=AppDomain.CurrentDomain.BaseDirectory;string nucleus=args.Length>0?args[0]:@"D:\Programme\NucleusApp";
      string mutexName="Local\\GC.Controllers."+BitConverter.ToString(MD5.Create().ComputeHash(Encoding.UTF8.GetBytes(root.ToLowerInvariant()))).Replace("-","");bool created;
      using(var mutex=new Mutex(true,mutexName,out created)){if(!created)return;
      AppDomain.CurrentDomain.AssemblyResolve+=(s,e)=>{var p=Path.Combine(nucleus,new AssemblyName(e.Name).Name+".dll");return File.Exists(p)?Assembly.LoadFrom(p):null;};
      Run(root,nucleus,args);
      }
    }
    static void Run(string root,string nucleus,string[] args){
      var f=new Form{Text="GC Controller-Diagnose",Width=520,Height=340};var text=new TextBox{Multiline=true,ReadOnly=true,Dock=DockStyle.Fill};f.Controls.Add(text);
      bool background=Array.IndexOf(args,"--background")>=0;int parent=0;int at=Array.IndexOf(args,"--parent");if(at>=0&&at+1<args.Length)int.TryParse(args[at+1],out parent);
      if(background){f.ShowInTaskbar=false;f.Opacity=0;f.Shown+=(s,e)=>f.Hide();}
      var direct=new DirectInput();var timer=new System.Windows.Forms.Timer{Interval=40};
      var pads=new Dictionary<Guid,Pad>();var failedDevices=new List<object>();var slotBindings=new SlotBindings();DateTime nextScan=DateTime.MinValue;Process parentProcess=null;int ownPid,sessionId;
      using(var own=Process.GetCurrentProcess()){ownPid=own.Id;sessionId=own.SessionId;}
      if(parent>0)try{parentProcess=Process.GetProcessById(parent);}catch{direct.Dispose();return;}
      timer.Tick+=(s,e)=>{var rows=new List<object>();string monitorError=null;
      try{
      if(parentProcess!=null&&parentProcess.HasExited){f.Close();return;}
      if(DateTime.UtcNow>=nextScan){
        nextScan=DateTime.UtcNow.AddSeconds(1);var attached=new HashSet<Guid>();failedDevices.Clear();
        foreach(var d in direct.GetDevices(DeviceClass.GameControl,DeviceEnumerationFlags.AttachedOnly)){
          attached.Add(d.InstanceGuid);if(pads.ContainsKey(d.InstanceGuid))continue;
          var pad=new Pad{Device=d};
          try{pad.Stick=new Joystick(direct,d.InstanceGuid);pad.Stick.SetCooperativeLevel(f.Handle,CooperativeLevel.Background|CooperativeLevel.NonExclusive);pad.Stick.Acquire();pads[d.InstanceGuid]=pad;}
          catch(Exception ex){pad.Dispose();failedDevices.Add(new {guid=d.InstanceGuid.ToString(),name=d.ProductName,pressed=false,buttons=new bool[16],axes=new float[2],error=ex.Message});}
        }
        var removed=new List<Guid>();foreach(var guid in pads.Keys)if(!attached.Contains(guid))removed.Add(guid);
        foreach(var guid in removed){pads[guid].Dispose();pads.Remove(guid);}
      }
      var slots=ConnectedSlots();var products=pads.ToDictionary(p=>p.Key,p=>BitConverter.ToUInt32(p.Value.Device.ProductGuid.ToByteArray(),0));
      var pressedSlots=new Dictionary<int,uint>();for(uint slot=0;slot<4;slot++){XState input;if(GetXState(slot,out input)==0)pressedSlots[(int)slot]=input.Buttons;}
      var masks=new Dictionary<Guid,uint>();var sampled=new List<Dictionary<string,object>>();var reconnect=new List<Guid>();
      rows.AddRange(failedDevices);foreach(var pad in pads.Values){var d=pad.Device;
        bool pressed=false;string error=null;var buttons=new bool[16];var axes=new float[2];
        try{var j=pad.Stick;try{j.Poll();}catch{j.Acquire();j.Poll();}var state=j.GetCurrentState();
          int[] map={0,1,2,3,4,5,-1,-1,6,7,8,9};for(int i=0;i<map.Length;i++)if(map[i]>=0&&map[i]<state.Buttons.Length)buttons[i]=state.Buttons[map[i]];
          buttons[6]=pad.LeftTrigger=TriggerDown(state.Z,true,pad.LeftTrigger);buttons[7]=pad.RightTrigger=TriggerDown(state.Z,false,pad.RightTrigger);
          int pov=state.PointOfViewControllers.Length>0?state.PointOfViewControllers[0]:-1;if(pov>=0){buttons[12]=pov>=31500||pov<=4500;buttons[13]=pov>=13500&&pov<=22500;buttons[14]=pov>=22500&&pov<=31500;buttons[15]=pov>=4500&&pov<=13500;}
          axes[0]=(float)(state.X/32767.5-1);axes[1]=(float)(state.Y/32767.5-1);pressed=buttons[0];
        }
        catch(Exception ex){error=ex.Message;reconnect.Add(d.InstanceGuid);}
        if(error==null)masks[d.InstanceGuid]=ButtonMask(buttons);
        sampled.Add(new Dictionary<string,object>{{"guid",d.InstanceGuid.ToString()},{"name",d.ProductName},{"pressed",pressed},{"buttons",buttons},{"axes",axes},{"error",error}});
      }
      var learned=slotBindings.Update(products,masks,slots,pressedSlots);
      foreach(var row in sampled){row["xinputIndex"]=learned[Guid.Parse((string)row["guid"])];rows.Add(row);}
      // A virtual Xbox device may return with the same GUID after DS4Windows
      // reconnects it. The old DirectInput object remains permanently unplugged;
      // release that object so the next enumeration opens the returning device.
      foreach(var guid in reconnect){pads[guid].Dispose();pads.Remove(guid);}
      }catch(Exception ex){monitorError=ex.Message;}
      string foreground="";try{uint pid;GetWindowThreadProcessId(GetForegroundWindow(),out pid);using(var process=Process.GetProcessById((int)pid))foreground=process.ProcessName;}catch{}
      var snapshot=new {version=7,at=DateTime.UtcNow.ToString("o"),pid=ownPid,parentPid=parent,sessionId,foreground,error=monitorError,devices=rows};
      if(!background)text.Text=new JavaScriptSerializer().Serialize(snapshot);
      try{Snapshot(root,snapshot);}catch(Exception ex){if(!background)text.AppendText(Environment.NewLine+ex.Message);}
      };
      f.FormClosed+=(s,e)=>{timer.Stop();foreach(var pad in pads.Values)pad.Dispose();pads.Clear();direct.Dispose();if(parentProcess!=null)parentProcess.Dispose();};timer.Start();Application.Run(f);
    }
  }
}
