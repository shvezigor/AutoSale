param(
  [Parameter(Mandatory = $true)][string]$EnvFile,
  [switch]$Prepare
)
$ErrorActionPreference = 'Stop'
$deploymentEnv = (Resolve-Path -LiteralPath $EnvFile).Path
$runner = Join-Path $PSScriptRoot '../infra/scripts/rollout.mjs'
$mode = if ($Prepare) { 'prepare' } else { 'rollout' }
& node $runner $mode $deploymentEnv
if ($LASTEXITCODE -ne 0) { throw "Deployment phase $mode failed. See the release recovery runbook." }
