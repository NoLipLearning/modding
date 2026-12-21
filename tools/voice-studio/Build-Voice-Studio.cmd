@echo off
rem Makes "Paid Leave Voice Studio.exe" (here, in tools\voice-studio) and puts a shortcut on your desktop.
rem Uses the C# compiler built into Windows, so nothing is downloaded. Run it once; run it again after
rem an update if the launcher itself changed. Keep this file plain ASCII.
setlocal
cd /d "%~dp0"
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" set "CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not exist "%CSC%" (
  echo Cannot find the C# compiler that comes with Windows ^(.NET Framework 4^).
  pause
  exit /b 1
)
"%CSC%" /nologo /target:winexe /win32icon:studio.ico /r:System.Windows.Forms.dll /out:"Paid Leave Voice Studio.exe" Launcher.cs
if errorlevel 1 (
  echo Building the program failed. Send Claude the lines above.
  pause
  exit /b 1
)
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\Paid Leave Voice Studio.lnk');$s.TargetPath='%~dp0Paid Leave Voice Studio.exe';$s.WorkingDirectory='%~dp0';$s.IconLocation='%~dp0studio.ico';$s.Save()"
echo.
echo Done. "Paid Leave Voice Studio" is on your desktop. Double-click it to start.
echo.
pause
