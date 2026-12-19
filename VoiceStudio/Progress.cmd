@echo off
cd /d "%~dp0"
echo Paid Leave PD. Close this progress window any time. The batch runs separately.
powershell.exe -NoProfile -Command "Get-Content -LiteralPath 'Output\progress.log' -Tail 10 -Wait"
