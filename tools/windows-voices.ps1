# One command to voice every new line on Eric's Windows PC (the cloud can't run the voice program).
# Run it from the modding folder, in PowerShell:
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools\windows-voices.ps1
# Options:  -Relist (remake the line list, slow)   -Cpu (ignore the graphics card)
#
# Same job as tools/mac-voices.sh:
#   1. checks the programs it needs and tells you exactly what to install if one is missing
#   2. gets the latest game from GitHub (the game branch, whatever branch you were on)
#   3. makes a clip for each line that has none (saved as it goes, safe to stop and rerun)
#   4. commits ONLY the voice files to a new voices/<date> branch, pushes it, opens the pull request
#   5. puts you back on the branch you started on
# With an NVIDIA graphics card it uses the card (much faster); otherwise the normal processor.
# Keep this file plain ASCII: older Windows PowerShell misreads fancy characters.
param([switch]$Relist, [switch]$Cpu)

$Game = 'claude/practical-edison-bwcrqu'
$Repo = 'NoLipLearning/modding'
$VoiceFiles = @('content/voices', 'packages/client/public/voice', 'content/dialogue/lineLengths.json')
$ErrorActionPreference = 'Continue'   # git writes progress to stderr; we check exit codes ourselves

Set-Location (Split-Path -Parent $PSScriptRoot)
$root = (Get-Location).Path

function Say($m) { Write-Host $m }
function Stop-Here($m) { Write-Host ''; Write-Host $m -ForegroundColor Yellow; exit 1 }
function Have($name) { return [bool](Get-Command $name -ErrorAction SilentlyContinue) }
function Run {   # run a program quietly; true if it worked
  param([string]$Exe)
  & $Exe @args *> $null
  return ($LASTEXITCODE -eq 0)
}

# ---- 1. Check the programs we need -------------------------------------------------------------
$missing = @()
if (-not (Have 'git')) { $missing += ,@('winget install --id Git.Git -e', 'Git: also gives the voice step its shell') }
if (-not (Have 'node') -or -not (Have 'npm')) { $missing += ,@('winget install --id OpenJS.NodeJS.LTS -e', 'Node.js: runs the game tools') }
if (-not (Have 'ffmpeg')) { $missing += ,@('winget install --id Gyan.FFmpeg -e', 'ffmpeg: makes the small audio files') }

# Python 3.10 to 3.12 (the voice program does not work on 3.13 yet). Try the Windows launcher first.
$python = $null
$tries = @(@('py', '-3.12'), @('py', '-3.11'), @('py', '-3.10'), @('python'), @('python3'))
foreach ($t in $tries) {
  if (-not (Have $t[0])) { continue }
  $extra = @(); if ($t.Count -gt 1) { $extra = $t[1..($t.Count - 1)] }
  $out = & $t[0] @extra -c "import sys; print(sys.executable if (3,10) <= sys.version_info[:2] <= (3,12) else '')" 2>$null
  if ($LASTEXITCODE -eq 0 -and $out -and (Test-Path "$out")) { $python = "$out".Trim(); break }
}
if (-not $python) { $missing += ,@('winget install --id Python.Python.3.12 -e', 'Python 3.12: runs the voice program; 3.13 is too new') }

if ($missing.Count -gt 0) {
  Write-Host ''
  Write-Host 'Almost ready. These programs are missing. Copy ONLY the blue line under each program, one at a time:' -ForegroundColor Yellow
  foreach ($m in $missing) {
    Write-Host ''
    Write-Host "  $($m[1])"
    Write-Host "      $($m[0])" -ForegroundColor Cyan
  }
  Write-Host ''
  Write-Host 'Then CLOSE this PowerShell window, open a new one, go back to the modding folder and run the same command again.'
  Write-Host '(If a line says winget is not found, install "App Installer" from the Microsoft Store, or download the program from its website.)'
  exit 1
}

# GitHub CLI is optional: without it we open the pull request page in your browser instead.
$haveGh = (Have 'gh') -and (Run gh auth status)
if (-not $haveGh) { Say 'Note: GitHub CLI (gh) is not installed or not signed in, so at the end I will open the pull request page for you to press the button.' }

# Git's own bash runs the clip maker (the same script the Mac uses). Skip the WSL "bash" in System32.
$gitExe = (Get-Command git).Source
$gitRoot = Split-Path -Parent (Split-Path -Parent $gitExe)
$bash = $null
foreach ($c in @("$gitRoot\bin\bash.exe", "$gitRoot\usr\bin\bash.exe", "$env:ProgramFiles\Git\bin\bash.exe")) {
  if (Test-Path $c) { $bash = $c; break }
}
if (-not $bash) { Stop-Here 'I could not find Git Bash. Reinstall Git for Windows (winget install --id Git.Git -e) and run this again.' }

# ---- Graphics card ------------------------------------------------------------------------------
$env:VOICES_PYTHON = $python
Remove-Item Env:\VOICES_TORCH_INDEX -ErrorAction SilentlyContinue
$venvReady = Test-Path (Join-Path $root '.voices-cache\kvenv\Scripts\python.exe')
if (-not $Cpu -and -not $venvReady -and (Have 'nvidia-smi')) {
  $info = (& nvidia-smi --query-gpu=name,driver_version --format=csv,noheader 2>$null | Select-Object -First 1)
  if ($LASTEXITCODE -eq 0 -and $info) {
    $name, $driver = ($info -split ',') | ForEach-Object { $_.Trim() }
    $major = 0; [void][int]::TryParse(($driver -split '\.')[0], [ref]$major)
    if ($major -ge 570) { $env:VOICES_TORCH_INDEX = 'https://download.pytorch.org/whl/cu128' }
    elseif ($major -ge 551) { $env:VOICES_TORCH_INDEX = 'https://download.pytorch.org/whl/cu124' }
    if ($env:VOICES_TORCH_INDEX) { Say "NVIDIA card found ($name). The voices will use it." }
    else { Say "NVIDIA card found ($name) but its driver ($driver) is old, so I will use the processor. For GPU speed, update the driver from nvidia.com/drivers and delete the .voices-cache folder." }
  }
}
elseif ($venvReady) { Say 'Voice program already installed here; keeping it as it is. (Delete the .voices-cache folder to redo the GPU/CPU choice.)' }
elseif ($Cpu) { Say 'Using the processor only (-Cpu).' }
else { Say 'No NVIDIA card found; using the processor. It works, just slower.' }

# ---- 2. Latest game, your edits put aside -----------------------------------------------------
$startBranch = (& git rev-parse --abbrev-ref HEAD).Trim()
$branch = 'voices/' + (Get-Date -Format 'yyyyMMdd-HHmm')
$stashed = $false
if (& git status --porcelain --untracked-files=no) {
  if (Run git stash push --quiet -m 'put aside by windows-voices.ps1') {
    $stashed = $true
    Say 'Put your unsaved edits aside; they come back at the end.'
  } else { Stop-Here 'Could not put your unsaved edits aside. Save or discard them, then run this again.' }
}

function Go-Back {
  [void](Run git checkout --quiet -- package-lock.json)
  [void](Run git checkout --quiet $startBranch)
  if ($stashed) { if (-not (Run git stash pop --quiet)) { Say 'Your put-aside edits are safe: see "git stash list".' } }
}

try {
  Say '1/4 Getting the latest game...'
  if (-not (Run git fetch --quiet origin $Game)) { throw 'Could not reach GitHub. Check your internet and that you are signed in to Git.' }
  if (-not (Run git checkout --quiet -B $branch "origin/$Game")) { throw 'Could not switch to the latest game.' }
  & npm ci --silent
  if ($LASTEXITCODE -ne 0) { & npm install --silent }
  if ($LASTEXITCODE -ne 0) { throw 'npm could not install the game tools.' }

  if ($Relist) {
    Say '2/4 Listing every line the game can say (the slow part; Ctrl+C is safe, rerun to resume)...'
    & npm run --silent voices
  } else {
    Say '2/4 Using the line list that came with the game (add -Relist to remake it).'
  }

  # ---- 3. Make the clips ---------------------------------------------------------------------
  Say '3/4 Making clips for lines that have none (the first run also installs the voice program: a few minutes)...'
  # Run an LF copy of the clip maker so Windows line endings can never break it.
  $lf = Join-Path $root '.voices-cache\make-voices.lf.sh'
  New-Item -ItemType Directory -Force (Split-Path $lf) | Out-Null
  $text = (Get-Content -Raw (Join-Path $root 'tools\make-voices.sh')) -replace "`r`n", "`n"
  [System.IO.File]::WriteAllText($lf, $text, (New-Object System.Text.UTF8Encoding($false)))
  & $bash $lf
  if ($LASTEXITCODE -ne 0) { throw 'The clip maker stopped early. Run this same command again: it carries on from where it stopped.' }
  & npm run --silent voices:status

  # ---- 4. Save to GitHub ---------------------------------------------------------------------
  Say '4/4 Saving the voice files to GitHub...'
  & git add -- @VoiceFiles
  if (Run git diff --cached --quiet) { Say "Nothing new to voice. You're done."; return }
  [void](Run git commit --quiet -m 'Voice the new lines')
  if (-not (Run git push --quiet -u origin $branch)) { throw "Could not push $branch. Sign in to GitHub when asked, then run this again." }
  $url = "https://github.com/$Repo/compare/$Game...${branch}?expand=1"
  if ($haveGh -and (Run gh pr create --repo $Repo --base $Game --head $branch --title 'Voice the new lines' --body 'Made by tools/windows-voices.ps1.')) {
    Say "Done. Pull request opened for $branch. Tell the Claude thread: voices are up."
  } else {
    Say "Done. Pushed $branch. Opening the page to create the pull request..."
    Start-Process $url
  }
}
catch {
  Write-Host ''
  Write-Host "$_" -ForegroundColor Yellow
  $script:failed = $true
}
finally {
  Go-Back
}
if ($script:failed) { exit 1 }
