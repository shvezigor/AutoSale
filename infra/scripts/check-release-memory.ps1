$ErrorActionPreference = 'Stop'
# Fail closed before starting another set of Node processes on Docker Desktop.
# On this host the Windows page file is on a mechanical disk. Linux
# MemAvailable does not tell us whether the VM's pages are resident.
$pressure = 0
foreach ($sample in 1..3) {
  if ($sample -gt 1) { Start-Sleep -Seconds 1 }
  $memory = Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory
  if (!$memory -or $memory.AvailableMBytes -lt 4096) {
    throw 'Less than 4 GiB free or memory counters unavailable. Postpone the release.'
  }
  $vm = Get-Process -Name vmmemWSL -ErrorAction SilentlyContinue
  if ($vm -and ($vm.PrivateMemorySize64 - $vm.WorkingSet64) -gt 4GB -and $memory.PageReadsPersec -gt 100) {
    $pressure++
  }
}
if ($pressure -ge 2) { throw 'WSL memory pressure and sustained page reads. Postpone the release.' }
Write-Output 'Release memory preflight passed.'
