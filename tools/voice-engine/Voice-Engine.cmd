@echo off
rem Paid Leave PD voice engine. Double-click this file (it lives in the game folder: tools\voice-engine).
rem Uses your existing VoxCPM2 install. If it moved, set PD_VOX to the new Vox2 folder.
rem Keep this file plain ASCII.
setlocal
cd /d "%~dp0..\.."
if not defined PD_VOX set "PD_VOX=D:\PaidLeaveVoices\Vox2"
if not defined PD_VOICE_OUT set "PD_VOICE_OUT=D:\PaidLeaveVoices\Engine"
set "PY=%PD_VOX%\env\Scripts\python.exe"
if not exist "%PY%" (
  echo Cannot find the voice program at %PY%
  echo Set PD_VOX to your Vox2 folder, for example:  set PD_VOX=E:\Voices\Vox2
  pause
  exit /b 1
)
set PYTHONUTF8=1
rem Get the latest engine and line list when you are on the game branch (quietly skipped otherwise).
git pull --ff-only --quiet >nul 2>&1
set "ENGINE=%PY% -u tools\voice-engine\engine.py"
:menu
cls
echo.
echo    PAID LEAVE PD   /   VOICE ENGINE
echo.
echo    Clips and log go to %PD_VOICE_OUT%   (log: engine.log)
echo    A live page opens in your browser while it works: http://127.0.0.1:8765
echo.
echo    1   What needs making?          (quick, no voices made)
echo    2   Speed test                  (30 lines old way vs new way, about 10 to 20 min)
echo    3   Quick try: make 20 lines
echo    4   Make all the voices         (overnight; safe to close and start again)
echo    5   Send finished voices to the game and GitHub
echo    6   Turn on the word check      (one-time install, about 200 MB)
echo    7   Open the live page for the last run
echo    0   Exit
echo.
choice /c 12345670 /n /m "Pick a number: "
set "N=%errorlevel%"
if "%N%"=="8" exit /b 0
if "%N%"=="1" %ENGINE% plan
if "%N%"=="2" %ENGINE% bench
if "%N%"=="3" %ENGINE% run --limit 20
if "%N%"=="4" %ENGINE% run
if "%N%"=="5" %ENGINE% send --save
if "%N%"=="6" "%PY%" -m pip install faster-whisper
if "%N%"=="7" %ENGINE% page
echo.
pause
goto menu
