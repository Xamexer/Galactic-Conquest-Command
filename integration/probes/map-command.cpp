// Managed local Steam-build runtime. Only called for the project's own copies.
// Calling convention/Steam RVA reference: jweigelt/swbf2admin, bf2server.h/cpp
// https://github.com/jweigelt/swbf2admin/tree/master/rconserver-galaxy (GPL-3.0).
#include <windows.h>
#include <cstring>
#include <cstdio>
#include <cwchar>
#include <map>
#include <string>
#include <mmdeviceapi.h>
#include <audiopolicy.h>
#pragma comment(lib,"ole32.lib")
#pragma comment(lib,"uuid.lib")
#pragma comment(lib,"user32.lib")

static std::map<std::wstring,BOOL> priorMute;
static bool missionName(const wchar_t* value){
  size_t n=wcsnlen_s(value,65);if(n<3||n>64)return false;
  for(size_t i=0;i<n;i++)if(!((value[i]>=L'a'&&value[i]<=L'z')||(value[i]>=L'A'&&value[i]<=L'Z')||(value[i]>=L'0'&&value[i]<=L'9')||value[i]==L'_'))return false;
  return true;
}
static void muteOwnAudio(bool parked){
  HRESULT initialized=CoInitializeEx(NULL,COINIT_MULTITHREADED);
  IMMDeviceEnumerator* enumerator=NULL;
  if(SUCCEEDED(CoCreateInstance(__uuidof(MMDeviceEnumerator),NULL,CLSCTX_ALL,__uuidof(IMMDeviceEnumerator),(void**)&enumerator))){
    IMMDeviceCollection* devices=NULL;
    if(SUCCEEDED(enumerator->EnumAudioEndpoints(eRender,DEVICE_STATE_ACTIVE,&devices))){
      UINT count=0;devices->GetCount(&count);
      for(UINT i=0;i<count;i++){
        IMMDevice* device=NULL;if(FAILED(devices->Item(i,&device)))continue;
        IAudioSessionManager2* manager=NULL;
        if(SUCCEEDED(device->Activate(__uuidof(IAudioSessionManager2),CLSCTX_ALL,NULL,(void**)&manager))){
          IAudioSessionEnumerator* sessions=NULL;
          if(SUCCEEDED(manager->GetSessionEnumerator(&sessions))){
            int n=0;sessions->GetCount(&n);
            for(int j=0;j<n;j++){
              IAudioSessionControl* session=NULL;if(FAILED(sessions->GetSession(j,&session)))continue;
              IAudioSessionControl2* control=NULL;
              if(SUCCEEDED(session->QueryInterface(__uuidof(IAudioSessionControl2),(void**)&control))){
                DWORD pid=0;control->GetProcessId(&pid);
                if(pid==GetCurrentProcessId()){
                  LPWSTR id=NULL;ISimpleAudioVolume* volume=NULL;
                  if(SUCCEEDED(control->GetSessionInstanceIdentifier(&id))&&SUCCEEDED(session->QueryInterface(__uuidof(ISimpleAudioVolume),(void**)&volume))){
                    BOOL muted=FALSE;volume->GetMute(&muted);std::wstring key(id);
                    if(parked){if(!priorMute.count(key))priorMute[key]=muted;volume->SetMute(TRUE,NULL);}
                    // A map load may replace the CoreAudio session while the
                    // old one was parked. A new session ID has no prior entry;
                    // every active managed instance must still be unmuted.
                    else volume->SetMute(FALSE,NULL);
                    volume->Release();
                  }
                  if(id)CoTaskMemFree(id);
                }
                control->Release();
              }
              session->Release();
            }
            sessions->Release();
          }
          manager->Release();
        }
        device->Release();
      }
      devices->Release();
    }
    enumerator->Release();
  }
  if(!parked)priorMute.clear();
  if(SUCCEEDED(initialized))CoUninitialize();
}
static BOOL CALLBACK parkWindow(HWND window,LPARAM parked){
  DWORD pid;GetWindowThreadProcessId(window,&pid);RECT rectangle;
  if(pid!=GetCurrentProcessId()||GetWindow(window,GW_OWNER)!=NULL||!GetWindowRect(window,&rectangle)||rectangle.right-rectangle.left<64||rectangle.bottom-rectangle.top<64)return TRUE;
  EnableWindow(window,!parked);ShowWindow(window,parked?SW_HIDE:SW_SHOWNOACTIVATE);
  return TRUE;
}

static void report(const char* text) {
  wchar_t name[MAX_PATH];GetModuleFileNameW(NULL,name,MAX_PATH);
  wchar_t* end=wcsrchr(name,L'\\');if(!end)return;
  wcscpy_s(end+1,MAX_PATH-(end+1-name),L"GC-map-command.log");
  HANDLE file=CreateFileW(name,FILE_APPEND_DATA,FILE_SHARE_READ,NULL,OPEN_ALWAYS,FILE_ATTRIBUTE_NORMAL,NULL);
  if(file!=INVALID_HANDLE_VALUE){DWORD written;WriteFile(file,text,(DWORD)strlen(text),&written,NULL);CloseHandle(file);}
}
extern "C" __declspec(dllexport) DWORD WINAPI GC_MapCommand(LPVOID argument) {
  const DWORD base=(DWORD)GetModuleHandleW(NULL),address=base+0x1AF090;
  const BYTE expected[]={0x55,0x8B,0xEC,0x83,0xE4,0xF0,0x81,0xEC,0x28,0x03,0x00,0x00};
  wchar_t game[MAX_PATH];GetModuleFileNameW(NULL,game,MAX_PATH);
  CharLowerBuffW(game,(DWORD)wcslen(game));
  bool managed=wcsstr(game,L"\\.local\\warm-probe-")||wcsstr(game,L"\\.local\\nucleus\\content\\galactic conquest command\\instance");
  if(!managed||memcmp((void*)address,expected,sizeof(expected))){report("Unsupported probe executable\r\n");return 1;}
  // Local listen-host commands only. No login state, executable bytes, rendering
  // settings, game files, firewall rules or network listeners are modified.
  const wchar_t* input=(const wchar_t*)argument;
  if(!input||wcsnlen_s(input,96)>=96)return 5;
  if(!wcscmp(input,L"mute")||!wcscmp(input,L"unmute")){
    muteOwnAudio(!wcscmp(input,L"mute"));return 0;
  }
  if(!wcscmp(input,L"park")||!wcscmp(input,L"unpark")){
    bool parked=!wcscmp(input,L"park");muteOwnAudio(parked);EnumWindows(parkWindow,(LPARAM)parked);
    report(parked?"Own audio muted and window parked\r\n":"Own audio restored and window released\r\n");return 0;
  }
  bool queue=wcsncmp(input,L"queue:",6)==0,confirm=wcscmp(input,L"ready")==0;
  const wchar_t* map=input+(queue?6:4);
  if(!confirm&&wcsncmp(input,L"map:",4)!=0&&!queue)return 6;
  if(!confirm&&!missionName(map))return 7;
  wchar_t commands[3][128];int count=confirm?0:queue?2:3;
  if(!confirm){
    // Same rotation update as SWBF2Admin's setnextmap/map commands. Queueing
    // does not end a battle; only an explicit map request sends /endgame.
    swprintf_s(commands[0],L"/removemap %s",map);
    swprintf_s(commands[1],L"/addmap %s 100 100",map);
    if(!queue)wcscpy_s(commands[2],L"/endgame");
  }
  for(int i=0;i<count;i++){const wchar_t* command=commands[i];
    report("Calling local host command\r\n");
    __try {
      __asm {
        push 0
        push 1
        mov edx,command
        mov ecx,-1
        call dword ptr[address]
        add esp,8
      }
      report("Host command returned\r\n");
    }__except(EXCEPTION_EXECUTE_HANDLER){report("Host command exception\r\n");return 2;}
    Sleep(100);
  }
  if(queue)return 0;
  // Same native callback as the normal results screen's "Done" button.
  // Let the victory transition finish before confirming the local host.
  if(!confirm)Sleep(7000);
  const DWORD done=base+0x17F910;
  const BYTE expectedDone[]={0xE8,0xEB,0x6B,0x09,0x00,0x33,0xC0,0xC3};
  if(memcmp((void*)done,expectedDone,sizeof(expectedDone))){report("Unsupported results callback\r\n");return 3;}
  __try {((void(__cdecl*)())done)();report("Native results confirmed\r\n");}
  __except(EXCEPTION_EXECUTE_HANDLER){report("Native results callback exception\r\n");return 4;}
  return 0;
}
BOOL WINAPI DllMain(HINSTANCE instance,DWORD reason,LPVOID) {
  if(reason==DLL_PROCESS_ATTACH)DisableThreadLibraryCalls(instance);
  return TRUE;
}
