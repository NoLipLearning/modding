# Making voice clips on Windows

One command does everything the Mac script does (`tools/mac-voices.sh`), and uses an NVIDIA card when there is one.

**One-time setup:** install Git, Node.js (LTS), Python 3.12, ffmpeg and (optional) the GitHub CLI.
If any is missing the script prints the exact `winget install ...` line to paste. After installing, close
PowerShell and open a new one.

**Every time** (PowerShell, in the modding folder):

    powershell -NoProfile -ExecutionPolicy Bypass -File tools\windows-voices.ps1

It is safe to stop (Ctrl+C) and rerun; it carries on. Options: `-Cpu` ignores the graphics card, `-Relist` remakes the line list.
The first run downloads the voice program (GPU build is a few GB). Delete `.voices-cache` to redo the GPU/CPU choice.
Clips come out as `.m4a`, the same as on the Mac.
