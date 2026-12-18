@echo off
setlocal
cd /d "%~dp0"
if not defined PD_VOX set "PD_VOX=D:\PaidLeaveVoices\Vox2"
if exist Output\pause.txt del /q Output\pause.txt
"%PD_VOX%\env\Scripts\python.exe" -u -X utf8 Work.py
pause
