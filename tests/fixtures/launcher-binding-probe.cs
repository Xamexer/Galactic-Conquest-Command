using System;
using System.IO;
using System.Collections.Generic;
using System.Reflection;
using System.Web.Script.Serialization;
namespace GalacticConquest {
  // Exercise the companion's real reflection boundary without starting Nucleus
  // or BF2. Profile order differs deliberately from physical XInput slot order.
  public class TestPlayer {
    public Guid GamepadGuid;public int GamepadId;public bool IsXInput=true,IsInputUsed;
    public string GamepadName;public TestStick DInputJoystick;
  }
  public class TestStick {public Guid InstanceGuid;}
  public static class DInputManager {public static List<TestStick> D_JoysticksList=new List<TestStick>();}
  public class TestProfile {
    public static TestProfile Instance=new TestProfile();
    public static List<TestPlayer> ProfilePlayersList=new List<TestPlayer>(),AssignedDevices=new List<TestPlayer>();
    public List<TestPlayer> DevicesList=new List<TestPlayer>();
    public static bool Ready=true;public static int Launches;
    public static void FindProfilePlayers(TestPlayer player){
      if(AssignedDevices.Count<ProfilePlayersList.Count){
        if(player.GamepadGuid!=ProfilePlayersList[AssignedDevices.Count].GamepadGuid)return;
        AssignedDevices.Add(player);return;
      }
      if(Ready){Launches++;Ready=false;}
    }
  }
  static class LauncherBindingProbe {
    static void Assert(bool value,string message){if(!value)throw new Exception(message);}
    static void Set(string name,object value){typeof(Launcher).GetField(name,BindingFlags.NonPublic|BindingFlags.Static).SetValue(null,value);}
    static void Bind(){typeof(Launcher).GetMethod("BindKnownControllers",BindingFlags.NonPublic|BindingFlags.Static).Invoke(null,null);}
    static void Main(string[] args){
      string file=Path.Combine(args[0],"binding-probe-"+Guid.NewGuid()+".json");
      try{
        var first=Guid.NewGuid();var second=Guid.NewGuid();var alien=Guid.NewGuid();
        TestProfile.ProfilePlayersList.Add(new TestPlayer{GamepadGuid=first});TestProfile.ProfilePlayersList.Add(new TestPlayer{GamepadGuid=second});
        TestProfile.Instance.DevicesList.Add(new TestPlayer{GamepadId=0});TestProfile.Instance.DevicesList.Add(new TestPlayer{GamepadId=1});
        DInputManager.D_JoysticksList.Add(new TestStick{InstanceGuid=first});DInputManager.D_JoysticksList.Add(new TestStick{InstanceGuid=second});
        Set("profileType",typeof(TestProfile));Set("controllerSnapshot",file);Set("session",args[0]);
        Action<DateTime,object[]> snapshot=(at,rows)=>File.WriteAllText(file,new JavaScriptSerializer().Serialize(new {at=at.ToString("o"),devices=rows}));
        var a=new {guid=first.ToString(),name="Xbox first",xinputIndex=1};var b=new {guid=second.ToString(),name="Xbox second",xinputIndex=0};
        snapshot(DateTime.UtcNow.AddSeconds(-20),new object[]{a,b});Bind();
        Assert(TestProfile.AssignedDevices.Count==0,"stale controller snapshots must be ignored");
        snapshot(DateTime.UtcNow,new object[]{a,new {guid=second.ToString(),name="ambiguous",xinputIndex=1},new {guid=alien.ToString(),name="unclaimed",xinputIndex=0}});Bind();
        Assert(TestProfile.AssignedDevices.Count==0,"ambiguous slots and unclaimed devices must not bind");
        snapshot(DateTime.UtcNow,new object[]{b,a});Bind();
        Assert(TestProfile.AssignedDevices.Count==2,"both claimed controllers bind without another hardware press");
        Assert(TestProfile.AssignedDevices[0].GamepadId==1&&TestProfile.AssignedDevices[1].GamepadId==0,"saved player order is preserved independently of API order");
        Assert(TestProfile.AssignedDevices[0].DInputJoystick.InstanceGuid==first,"Nucleus receives its own matching DirectInput reference");
        Assert(TestProfile.Launches==1,"the assigned profile automatically launches once");
        Bind();Assert(TestProfile.Launches==1,"subsequent polling cannot launch a second session");
        Console.WriteLine("Native launcher controller handoff passed.");
      }finally{if(File.Exists(file))File.Delete(file);}
    }
  }
}
