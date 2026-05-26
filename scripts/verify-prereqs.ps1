# verify-prereqs.ps1
# Run from project root: powershell -ExecutionPolicy Bypass -File scripts\verify-prereqs.ps1
#
# Reports PASS/FAIL for every prerequisite. Exit code is the count of failures.

$ErrorActionPreference = 'Continue'
$failures = 0

function Test-Cmd {
    param(
        [string]$Name,
        [string]$Command,
        [string]$Args = '--version',
        [version]$MinVersion = $null,
        [string]$VersionPattern = '\d+\.\d+(?:\.\d+)?'
    )

    Write-Host -NoNewline ("{0,-20}" -f $Name)

    $cmd = Get-Command $Command -ErrorAction SilentlyContinue
    if (-not $cmd) {
        Write-Host "FAIL  ($Command not on PATH)" -ForegroundColor Red
        return 1
    }

    try {
        $out = & $Command $Args.Split(' ') 2>&1 | Out-String
    } catch {
        Write-Host "FAIL  (could not run: $_)" -ForegroundColor Red
        return 1
    }

    $match = [regex]::Match($out, $VersionPattern)
    if (-not $match.Success) {
        Write-Host ("WARN  (got '{0}', could not parse version)" -f $out.Trim()) -ForegroundColor Yellow
        return 0
    }

    $found = [version]$match.Value
    if ($MinVersion -and $found -lt $MinVersion) {
        Write-Host ("FAIL  found {0}, need >= {1}" -f $found, $MinVersion) -ForegroundColor Red
        return 1
    }

    Write-Host ("PASS  ({0})" -f $found) -ForegroundColor Green
    return 0
}

Write-Host "Verifying prerequisites for openclaw + blender-claw" -ForegroundColor Cyan
Write-Host ("-" * 60)

$failures += Test-Cmd -Name 'Node.js'  -Command 'node'    -MinVersion ([version]'22.0.0')
$failures += Test-Cmd -Name 'npm'      -Command 'npm'     -MinVersion ([version]'10.0.0')
$failures += Test-Cmd -Name 'Python'   -Command 'python'  -MinVersion ([version]'3.10.0')
$failures += Test-Cmd -Name 'uvx'      -Command 'uvx'
$failures += Test-Cmd -Name 'FFmpeg'   -Command 'ffmpeg'  -Args '-version'
$failures += Test-Cmd -Name 'Git'      -Command 'git'

# nvidia-smi is informational; not a hard requirement on AMD/Apple.
Write-Host -NoNewline ("{0,-20}" -f 'nvidia-smi')
$nvsmi = Get-Command 'nvidia-smi' -ErrorAction SilentlyContinue
if ($nvsmi) {
    $gpu = (& nvidia-smi --query-gpu=name --format=csv,noheader 2>&1) -join ', '
    Write-Host "PASS  ($gpu)" -ForegroundColor Green
} else {
    Write-Host "INFO  (nvidia-smi not found; OK on AMD/Apple)" -ForegroundColor Yellow
}

# Blender presence — best effort, since Blender is rarely on PATH by default.
Write-Host -NoNewline ("{0,-20}" -f 'Blender')
$blender = Get-Command 'blender' -ErrorAction SilentlyContinue
if (-not $blender) {
    $candidates = @(
        'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe',
        'C:\Program Files\Blender Foundation\Blender 4.1\blender.exe',
        'C:\Program Files\Blender Foundation\Blender 4.0\blender.exe'
    )
    $blender = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if ($blender) {
    Write-Host ("PASS  ({0})" -f $blender) -ForegroundColor Green
} else {
    Write-Host "WARN  (not found on PATH or in default install dir; install from blender.org)" -ForegroundColor Yellow
}

# .env presence
Write-Host -NoNewline ("{0,-20}" -f '.env file')
if (Test-Path '.\.env') {
    Write-Host "PASS  (.env exists)" -ForegroundColor Green
} else {
    Write-Host "FAIL  (copy .env.example to .env and fill it in)" -ForegroundColor Red
    $failures += 1
}

# Disk space on the project drive
Write-Host -NoNewline ("{0,-20}" -f 'Disk space')
$drive = (Get-Item -Path '.').PSDrive
$freeGB = [math]::Round($drive.Free / 1GB, 1)
if ($freeGB -lt 20) {
    Write-Host ("WARN  ({0} GB free; recommend >= 20)" -f $freeGB) -ForegroundColor Yellow
} else {
    Write-Host ("PASS  ({0} GB free)" -f $freeGB) -ForegroundColor Green
}

Write-Host ("-" * 60)
if ($failures -gt 0) {
    Write-Host ("{0} hard failure(s). Resolve before continuing." -f $failures) -ForegroundColor Red
    exit $failures
}
Write-Host "All hard requirements met." -ForegroundColor Green
exit 0
