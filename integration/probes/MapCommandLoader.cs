// Restricted local loader for this project's own managed BF2 instances.
using System;
using System.IO;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
namespace GalacticConquest {
  static class MapCommandLoader {
    [DllImport("kernel32.dll",SetLastError=true)]static extern IntPtr OpenProcess(uint access,bool inherit,int pid);
    [DllImport("kernel32.dll",SetLastError=true)]static extern IntPtr VirtualAllocEx(IntPtr process,IntPtr address,UIntPtr size,uint allocation,uint protect);
    [DllImport("kernel32.dll",SetLastError=true)]static extern bool WriteProcessMemory(IntPtr process,IntPtr address,byte[] bytes,UIntPtr size,out UIntPtr written);
    [DllImport("kernel32.dll",SetLastError=true)]static extern IntPtr CreateRemoteThread(IntPtr process,IntPtr attributes,UIntPtr stack,IntPtr start,IntPtr parameter,uint flags,out uint id);
    [DllImport("kernel32.dll",CharSet=CharSet.Ansi)]static extern IntPtr GetProcAddress(IntPtr module,string name);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]static extern IntPtr GetModuleHandle(string name);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]static extern IntPtr LoadLibraryEx(string path,IntPtr file,uint flags);
    [DllImport("kernel32.dll")]static extern bool FreeLibrary(IntPtr module);
    [DllImport("kernel32.dll")]static extern uint WaitForSingleObject(IntPtr handle,uint time);
    [DllImport("kernel32.dll")]static extern bool GetExitCodeThread(IntPtr thread,out uint result);
    [DllImport("kernel32.dll")]static extern bool VirtualFreeEx(IntPtr process,IntPtr address,UIntPtr size,uint type);
    [DllImport("kernel32.dll")]static extern bool CloseHandle(IntPtr handle);
    static void Main(string[] args){
      var root=Path.GetFullPath(args[0]);int pid=int.Parse(args[1]);var dll=Path.GetFullPath(args[2]);string command=args.Length>3?args[3]:"map:geo1c_con";
      if(command!="park"&&command!="unpark"&&command!="mute"&&command!="unmute"&&command!="ready"&&!Regex.IsMatch(command,@"^(map|queue):[A-Za-z0-9_]{3,64}$"))throw new Exception("Unsupported managed game command.");
      if(!dll.StartsWith(Path.Combine(root,".local","build-check")+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new Exception("DLL leaves probe build directory.");
      using(var game=Process.GetProcessById(pid)){
        var exe=game.MainModule.FileName;
        bool probe=exe.StartsWith(Path.Combine(root,".local","warm-probe-"),StringComparison.OrdinalIgnoreCase)&&exe.EndsWith("\\GameData\\BattlefrontII.exe",StringComparison.OrdinalIgnoreCase);
        bool nucleus=Regex.IsMatch(exe,"^"+Regex.Escape(Path.Combine(root,".local","nucleus","content","Galactic Conquest Command","Instance"))+"[0-3]\\\\battlefrontii\\.exe$",RegexOptions.IgnoreCase);
        if(!probe&&!nucleus)throw new Exception("Only this project's managed BF2 instances are allowed.");
        using(var sha=SHA256.Create())using(var input=File.OpenRead(exe)){
          var hash=BitConverter.ToString(sha.ComputeHash(input)).Replace("-","").ToLowerInvariant();
          if(hash!="3bfdb0931885de776126957aa4883b691fc391b58126ff639e36592309d75e90")throw new Exception("Unverified BF2 executable build.");
        }
        var loadLibrary=GetProcAddress(GetModuleHandle("kernel32.dll"),"LoadLibraryW");long rva=0;string kernelName=null;IntPtr targetKernel=IntPtr.Zero,targetDll=IntPtr.Zero;
        using(var own=Process.GetCurrentProcess())foreach(ProcessModule module in own.Modules)if(loadLibrary.ToInt64()>=module.BaseAddress.ToInt64()&&loadLibrary.ToInt64()<module.BaseAddress.ToInt64()+module.ModuleMemorySize){kernelName=module.ModuleName;rva=loadLibrary.ToInt64()-module.BaseAddress.ToInt64();break;}
        foreach(ProcessModule module in game.Modules){if(module.ModuleName.Equals(kernelName,StringComparison.OrdinalIgnoreCase))targetKernel=module.BaseAddress;if(module.FileName.Equals(dll,StringComparison.OrdinalIgnoreCase))targetDll=module.BaseAddress;}
        if(targetKernel==IntPtr.Zero)throw new Exception("Target kernel module missing.");
        IntPtr process=OpenProcess(0x043a,false,pid),memory=IntPtr.Zero,thread=IntPtr.Zero;bool argumentInUse=false;
        try{
          if(process==IntPtr.Zero)throw new Exception("Cannot open own probe process.");
          UIntPtr written;uint id,result;byte[] bytes;
          if(targetDll==IntPtr.Zero){
            bytes=Encoding.Unicode.GetBytes(dll+"\0");memory=VirtualAllocEx(process,IntPtr.Zero,(UIntPtr)bytes.Length,0x3000,4);
            if(memory==IntPtr.Zero||!WriteProcessMemory(process,memory,bytes,(UIntPtr)bytes.Length,out written)||written.ToUInt64()!=(ulong)bytes.Length)throw new Exception("Cannot copy probe DLL path.");
            thread=CreateRemoteThread(process,IntPtr.Zero,UIntPtr.Zero,new IntPtr(targetKernel.ToInt64()+rva),memory,0,out id);
            argumentInUse=thread!=IntPtr.Zero;
            if(thread==IntPtr.Zero||WaitForSingleObject(thread,10000)!=0)throw new Exception("Probe module load did not finish.");
            argumentInUse=false;
            if(!GetExitCodeThread(thread,out result)||result==0)throw new Exception("Probe DLL could not load.");targetDll=new IntPtr(unchecked((int)result));
            CloseHandle(thread);thread=IntPtr.Zero;VirtualFreeEx(process,memory,UIntPtr.Zero,0x8000);memory=IntPtr.Zero;
          }
          var local=LoadLibraryEx(dll,IntPtr.Zero,1);if(local==IntPtr.Zero)throw new Exception("Cannot inspect own probe exports.");
          var function=GetProcAddress(local,"_GC_MapCommand@4");if(function==IntPtr.Zero)function=GetProcAddress(local,"GC_MapCommand");long exportRva=function.ToInt64()-local.ToInt64();FreeLibrary(local);
          if(function==IntPtr.Zero)throw new Exception("Probe command export missing.");
          bytes=Encoding.Unicode.GetBytes(command+"\0");memory=VirtualAllocEx(process,IntPtr.Zero,(UIntPtr)bytes.Length,0x3000,4);
          if(memory==IntPtr.Zero||!WriteProcessMemory(process,memory,bytes,(UIntPtr)bytes.Length,out written))throw new Exception("Cannot copy probe request.");
          thread=CreateRemoteThread(process,IntPtr.Zero,UIntPtr.Zero,new IntPtr(targetDll.ToInt64()+exportRva),memory,0,out id);
          argumentInUse=thread!=IntPtr.Zero;
          if(thread==IntPtr.Zero||WaitForSingleObject(thread,15000)!=0)throw new Exception("Probe command did not finish.");
          argumentInUse=false;
          if(!GetExitCodeThread(thread,out result)||result!=0)throw new Exception("Probe command failed: "+result);
          Console.WriteLine("Own isolated host command completed.");
        }finally{if(thread!=IntPtr.Zero)CloseHandle(thread);if(memory!=IntPtr.Zero&&!argumentInUse)VirtualFreeEx(process,memory,UIntPtr.Zero,0x8000);if(process!=IntPtr.Zero)CloseHandle(process);}
      }
    }
  }
}
