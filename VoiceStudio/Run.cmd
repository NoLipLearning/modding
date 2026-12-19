@echo off
setlocal
if not defined PD_VOX set "PD_VOX=D:\PaidLeaveVoices\Vox2"
if not exist "%PD_VOX%\env\Scripts\python.exe" (
 echo Cannot find Vox2. Set PD_VOX to your existing Vox2 folder.
 pause
 exit /b 1
)
set PYTHONUTF8=1
"%PD_VOX%\env\Scripts\python.exe" -u "%~dp0studio.py" %*
exit /b %errorlevel%
