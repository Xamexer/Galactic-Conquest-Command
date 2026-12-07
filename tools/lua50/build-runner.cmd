@echo off
cd /d "%~dp0"
call "%~dp0..\..\scripts\find-vc.cmd"
if errorlevel 1 exit /b 1
cl /nologo /O2 /MT /D_CRT_SECURE_NO_WARNINGS /I"source\include" /I"source\src" source\src\lua\lua.c source\src\lib\lbaselib.c source\src\lib\ldblib.c source\src\lib\liolib.c source\src\lib\lmathlib.c source\src\lib\lstrlib.c source\src\lib\ltablib.c source\src\lib\loadlib.c lapi.obj lauxlib.obj lcode.obj ldebug.obj ldo.obj ldump.obj lfunc.obj lgc.obj llex.obj lmem.obj lobject.obj lopcodes.obj lparser.obj lstate.obj lstring.obj ltable.obj ltm.obj lundump.obj lvm.obj lzio.obj /Fe:lua50.exe > build-runner.log 2>&1
exit /b %errorlevel%
