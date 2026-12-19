@echo off
setlocal
cd /d "%~dp0"
:menu
cls
echo    PAID LEAVE PD   /   VOICE STUDIO
echo.
call Run.cmd status
echo.
echo    1   Test six Market Square voices and six dialogue lines
echo    2   Listen to available voices
echo    3   Generate remaining voice references for auditions
echo    4   Market Square      106 lines, including the pilot
echo    5   Other core lines   99 lines
echo    6   Radio variants    863 lines
echo    7   All production   1068 lines, skipping finished work
echo    8   Drafts only       516 lines, excluded from game export
echo    9   Everything       1584 lines plus all voice references
echo    0   Exit
echo.
choice /c 1234567890 /n /m "Select a number: "
set "N=%errorlevel%"
if "%N%"=="10" exit /b
if "%N%"=="1" (
  call Run.cmd pilot
  if not errorlevel 1 call Run.cmd listen
)
if "%N%"=="2" call Run.cmd listen
if "%N%"=="3" call Run.cmd preview
if "%N%"=="4" call Run.cmd market
if "%N%"=="5" call Run.cmd core
if "%N%"=="6" call Run.cmd radio
if "%N%"=="7" call Run.cmd production
if "%N%"=="8" call Run.cmd draft
if "%N%"=="9" call Run.cmd all
pause
goto menu
