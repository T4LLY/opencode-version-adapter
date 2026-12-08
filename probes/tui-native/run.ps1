param(
    [ValidateSet('app', 'setup')][string]$Registration = 'app',
    [string]$Executable = 'opencode',
    [switch]$Adapter
)
$ErrorActionPreference = 'Stop'
$runId = [guid]::NewGuid().ToString('N')
$root = Join-Path ([System.IO.Path]::GetTempPath()) ('ova-tui-probe-' + $runId)
$workspace = Join-Path $root 'workspace'
# Run in a separate pwsh process as documented. Never modify the normal service.
$variables = @('XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'XDG_STATE_HOME', 'XDG_CACHE_HOME', 'OPENCODE_CONFIG_DIR', 'OPENCODE_CONFIG', 'OPENCODE_CONFIG_CONTENT', 'OPENCODE_DISABLE_PROJECT_CONFIG', 'OPENCODE_TUI_CONFIG', 'OVA_TUI_PROBE_RUN_ID')
$saved = @{}
foreach ($name in $variables) { $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
try {
    foreach ($name in $variables) { [Environment]::SetEnvironmentVariable($name, $null, 'Process') }
    $env:OVA_TUI_PROBE_RUN_ID = $runId
    $env:XDG_CONFIG_HOME = Join-Path $root 'config-home'
    $env:XDG_DATA_HOME = Join-Path $root 'data-home'
    $env:XDG_STATE_HOME = Join-Path $root 'state-home'
    $env:XDG_CACHE_HOME = Join-Path $root 'cache-home'
    $env:OPENCODE_CONFIG_DIR = Join-Path $root 'config'
    foreach ($dir in @($workspace, $env:XDG_CONFIG_HOME, $env:XDG_DATA_HOME, $env:XDG_STATE_HOME, $env:XDG_CACHE_HOME, $env:OPENCODE_CONFIG_DIR)) {
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
    }
    if ($Adapter -and $Registration -ne 'app') { throw 'Adapter supports only app registration' }
    $probePath = if ($Adapter) { Join-Path $PSScriptRoot '../tui-adapter' } else { $PSScriptRoot }
    if ($Adapter -and -not (Test-Path (Join-Path $PSScriptRoot '../../dist/tui/index.js'))) { throw 'Run npm run build first' }
    $package = (Resolve-Path $probePath).Path.Replace('\', '/')
    $config = @{ plugins = @(@{ package = $package; options = @{ registration = $Registration } }) }
    $config | ConvertTo-Json -Depth 8 | Set-Content -Encoding utf8NoBOM (Join-Path $workspace 'opencode.json')
    Push-Location $workspace
    try {
        & $Executable --version
        if ($LASTEXITCODE -ne 0) { throw 'OpenCode version check failed' }
        Write-Host "Probe workspace: $workspace"
        Write-Host "Registration mode: $Registration. Adapter: $Adapter. No model prompt should be sent."
        Write-Host 'Use /ova-tui-probe alpha, /ova-tui-probe (select beta), /ova-tui-probe (Escape).'
        & $Executable --standalone
        if ($LASTEXITCODE -ne 0) { throw "OpenCode exited with code $LASTEXITCODE" }
    } finally { Pop-Location }
} finally {
    foreach ($name in $variables) { [Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process') }
    Write-Host "Disposable files retained for inspection: $root"
    Write-Host "Probe run ID: $runId"
    Write-Host "Evidence: $(Join-Path ([System.IO.Path]::GetTempPath()) 'opencode-version-adapter/tui-native')"
}
