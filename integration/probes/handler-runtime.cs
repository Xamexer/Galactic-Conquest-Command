// Runs the generated adapter in Nucleus' installed Jint, with real CLR calls
// and a disposable asset helper. No BF2 process or campaign is opened.
using System;
using System.IO;
using Jint;
public class HandlerProbeContext {
 public string RootFolder {get;set;}
 public int PlayerID {get;set;}
 public int Width {get {return 960;}}
 public int Height {get {return 1080;}}
 public string StartArguments {get;set;}
}
class HandlerRuntime {
 static int Main(string[] args){
  if(args.Length==3&&args[0]=="--prepare-assets"){
   File.WriteAllText(Path.Combine(args[1],"helper-instance.txt"),args[2]);
   return File.Exists(Path.Combine(args[1],"fail-helper"))?2:0;
  }
  try{
   if(args.Length!=4)throw new Exception("Expected handler, instance, session and mode");
   var context=new HandlerProbeContext{RootFolder=args[1]};
   // Nucleus exposes mscorlib via AllowClr. System.Diagnostics constructors
   // are not automatically available through its JS namespace resolver.
   var engine=new Engine(o=>o.AllowClr());
   bool originalFailed=false;
   try{engine.Execute("new System.Diagnostics.ProcessStartInfo();");}catch(Exception e){originalFailed=e.Message.Contains("constructor");}
   if(!originalFailed)throw new Exception("Probe did not reproduce the original constructor failure");
   engine.SetValue("Context",context);
   engine.Execute("var Game={Hook:{}};");engine.Execute(File.ReadAllText(args[0]));
   bool failed=false;
   try{engine.Execute("Game.Play();");}catch(Exception e){if(args[3]!="failure"||!e.Message.Contains("Kamera-Assets"))throw;failed=true;}
   if(failed!=(args[3]=="failure"))throw new Exception("Unexpected helper failure handling");
   if(File.ReadAllText(Path.Combine(args[2],"helper-instance.txt"))!=args[1])throw new Exception("Helper did not receive the exact private instance");
   if(!failed&&context.StartArguments!="/resolution 960 1080 /win /nointro")throw new Exception("Game arguments missing after helper completion");
   if(failed&&context.StartArguments!=null)throw new Exception("Game startup continued after helper failure");
   Console.WriteLine("PASS "+args[3]);return 0;
  }catch(Exception e){Console.Error.WriteLine(e);return 1;}
 }
}
