$ErrorActionPreference = 'Stop'

function Invoke-CheckedCommand {
    param(
        [Parameter(Mandatory = $true)][string] $Label,
        [Parameter(Mandatory = $true)][string] $Executable,
        [Parameter(Mandatory = $true)][string[]] $Arguments
    )

    Write-Host "`n==> $Label"
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Label failed with exit code $LASTEXITCODE."
    }
}

$OriginalLocation = Get-Location
$failed = $false

try {
    Set-Location -LiteralPath $PSScriptRoot

    if (-not (Test-Path -LiteralPath '.\backend\manage.py')) {
        throw 'backend\manage.py was not found. Run verify.ps1 from the project root.'
    }
    if (-not (Test-Path -LiteralPath '.\frontend\package.json')) {
        throw 'frontend\package.json was not found. Run verify.ps1 from the project root.'
    }

    $Python = if (Test-Path -LiteralPath '.\.venv\Scripts\python.exe') {
        (Resolve-Path -LiteralPath '.\.venv\Scripts\python.exe').Path
    } else {
        'python'
    }

    $env:DJANGO_SETTINGS_MODULE = 'config.settings.test'

    Push-Location -LiteralPath '.\backend'
    try {
        Invoke-CheckedCommand 'Django check' $Python @('manage.py', 'check', '--settings=config.settings.test')
        Invoke-CheckedCommand 'Migration drift check' $Python @('manage.py', 'makemigrations', '--check', '--dry-run', '--settings=config.settings.test')
        Invoke-CheckedCommand 'Django tests with SQLite test settings' $Python @('manage.py', 'test', '--settings=config.settings.test')
    } finally {
        Pop-Location
    }

    Push-Location -LiteralPath '.\frontend'
    try {
        Invoke-CheckedCommand 'Frontend typecheck' 'npm.cmd' @('run', 'typecheck')
        Invoke-CheckedCommand 'Frontend build' 'npm.cmd' @('run', 'build')
    } finally {
        Pop-Location
    }

    Write-Host "`nSUCCESS: IncidentCommand verification passed (Django check, migration check, tests, frontend typecheck, frontend build)." -ForegroundColor Green
} catch {
    Write-Host "`nFAILED: $($_.Exception.Message)" -ForegroundColor Red
    $failed = $true
} finally {
    Set-Location -LiteralPath $OriginalLocation
}

if ($failed) {
    exit 1
}
