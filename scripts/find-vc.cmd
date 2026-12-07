@echo off
where cl.exe >nul 2>nul
if not errorlevel 1 exit /b 0
set "gc_vswhere=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist "%gc_vswhere%" goto missing
for /f "usebackq tokens=*" %%i in (`"%gc_vswhere%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "gc_vs=%%i"
if not defined gc_vs goto missing
call "%gc_vs%\VC\Auxiliary\Build\vcvars32.bat" >nul
exit /b %errorlevel%
:missing
echo Microsoft C++ Build Tools with Desktop development with C++ are required for native builds.
exit /b 1
