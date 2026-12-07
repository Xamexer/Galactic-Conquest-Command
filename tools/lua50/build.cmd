@echo off
cd /d "%~dp0"
call "%~dp0..\..\scripts\find-vc.cmd"
if errorlevel 1 exit /b 1
cl /nologo /O2 /MT /D_CRT_SECURE_NO_WARNINGS /DLUA_OPNAMES /I"%~dp0source\include" /I"%~dp0source\src" "%~dp0source\src\lapi.c" "%~dp0source\src\lcode.c" "%~dp0source\src\ldebug.c" "%~dp0source\src\ldo.c" "%~dp0source\src\ldump.c" "%~dp0source\src\lfunc.c" "%~dp0source\src\lgc.c" "%~dp0source\src\llex.c" "%~dp0source\src\lmem.c" "%~dp0source\src\lobject.c" "%~dp0source\src\lopcodes.c" "%~dp0source\src\lparser.c" "%~dp0source\src\lstate.c" "%~dp0source\src\lstring.c" "%~dp0source\src\ltable.c" "%~dp0source\src\ltm.c" "%~dp0source\src\lundump.c" "%~dp0source\src\lvm.c" "%~dp0source\src\lzio.c" "%~dp0source\src\lib\lauxlib.c" "%~dp0source\src\luac\luac.c" "%~dp0source\src\luac\print.c" /Fe:luac50.exe > build.log 2>&1



