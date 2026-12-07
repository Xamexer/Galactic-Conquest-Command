@echo off
setlocal
if not exist "%~dp0..\.local\build-check" mkdir "%~dp0..\.local\build-check"
cd /d "%~dp0..\.local\build-check"
call "%~dp0find-vc.cmd"
if errorlevel 1 exit /b 1
cl /nologo /O2 /MT /EHsc /LD "..\..\integration\probes\map-command.cpp" /Fe:GC.MapProbe.dll
if errorlevel 1 exit /b 1
"%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /platform:x86 /out:GC.MapProbe.Loader.exe "..\..\integration\probes\MapCommandLoader.cs"
exit /b %errorlevel%
