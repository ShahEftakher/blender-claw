# smoke-test.ps1
# End-to-end check that the bridge is alive and can render to disk.
# Run AFTER Blender is open with the blender-mcp addon enabled.

$ErrorActionPreference = 'Stop'

$projectRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$pingScript  = Join-Path $projectRoot 'blender-claw\scripts\ping_blender.py'
$cubeScript  = Join-Path $projectRoot 'blender-claw\scripts\render_test_cube.py'
$expected    = Join-Path $projectRoot 'blender-claw\renders\test_cube.png'

if (-not (Get-Command uvx -ErrorAction SilentlyContinue)) {
    Write-Host "uvx not on PATH. Install uv first." -ForegroundColor Red
    exit 1
}

Write-Host "1) Ping Blender..." -ForegroundColor Cyan
$env:BLENDER_CLAW_ROOT = (Join-Path $projectRoot 'blender-claw')
$pingOut = & uvx blender-mcp --run-script $pingScript
Write-Host $pingOut

Write-Host "`n2) Render test cube..." -ForegroundColor Cyan
$env:BLENDER_CLAW_PARAMS = '{"width":256,"height":256,"samples":16}'
$renderOut = & uvx blender-mcp --run-script $cubeScript
Write-Host $renderOut

Write-Host "`n3) Verify output file exists..." -ForegroundColor Cyan
if (Test-Path $expected) {
    $size = (Get-Item $expected).Length
    Write-Host ("PASS  ({0:N0} bytes at {1})" -f $size, $expected) -ForegroundColor Green
    exit 0
}

Write-Host ("FAIL  expected file not found: {0}" -f $expected) -ForegroundColor Red
exit 1
