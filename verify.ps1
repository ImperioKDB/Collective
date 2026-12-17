# Run from a trusted checkout. Does not change machine policy or install a browser.
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
  if ($env:OS -ne 'Windows_NT') { throw 'This qualification script requires Windows.' }
  $version = [version](& node -p 'process.versions.node')
  if ($version.Major -ne 24 -or $version.Minor -lt 14) { throw 'Use Node 24.14 or newer within the 24.x line.' }
  & git --version
  if ($LASTEXITCODE -ne 0) { throw 'Git is required.' }
  & npm.cmd ci --ignore-scripts --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw 'Locked dependency installation failed.' }
  & npm.cmd run verify
  if ($LASTEXITCODE -ne 0) { throw 'Build or tests failed.' }
  & npm.cmd run browser
  if ($LASTEXITCODE -ne 0) { throw 'Browser tests failed. Check installed Edge or CHROME_PATH.' }
  Write-Host 'Foundation checks passed. Run npm.cmd start in this checkout for the local diagnostics link.'
} finally {
  Pop-Location
}
