param(
  [Parameter(Mandatory=$true)][ValidatePattern('^[0-9a-f]{40}$')][string]$ExpectedRevision,
  [switch]$OfflineConfirmed,
  [switch]$PerformanceOnly,
  [switch]$CollectorComparison
)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$false
Set-StrictMode -Version Latest
$root=(Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $root
$priorEnv=@{}
$evidence=$null
$summary=[ordered]@{ schema=1; revision=$ExpectedRevision; mode=$(if($CollectorComparison){'collector-comparison'}elseif($PerformanceOnly){'performance-only'}else{'full'}); status='NOT RUN'; steps=[ordered]@{} }
function Network-Observation {
  # Read-only Windows observations; never disable adapters or change policy.
  $physical=@(Get-NetAdapter -Physical -ErrorAction Stop | Where-Object Status -eq 'Up').Count
  $routes=@(Get-NetRoute -PolicyStore ActiveStore -ErrorAction Stop | Where-Object {
    $_.DestinationPrefix -eq '0.0.0.0/0' -or $_.DestinationPrefix -eq '::/0'
  }).Count
  [ordered]@{ activePhysicalAdapters=$physical; defaultRoutes=$routes; disconnected=($physical -eq 0 -and $routes -eq 0) }
}
function Run-Check([string]$Name,[string]$Executable,[string[]]$Arguments) {
  Write-Host ([Environment]::NewLine+"=== "+$Name+" ===")
  try {
    & $Executable @Arguments 2>&1 | Tee-Object -FilePath (Join-Path $evidence 'qualification.log') -Append | Out-Host
    $ok=$LASTEXITCODE -eq 0
  } catch {
    $ok=$false
    Write-Host 'Check could not complete. Inspect the local environment.'
  }
  $summary.steps[$Name]=if($ok){'PASS'}else{'FAIL'}
  return $ok
}
function Dist-Digest([string]$Directory) {
  $base=(Resolve-Path $Directory).Path
  $items=@(Get-ChildItem -LiteralPath $base -Recurse -File | Sort-Object FullName | ForEach-Object {
    $relative=$_.FullName.Substring($base.Length).TrimStart([char[]]@([char]92,[char]47)).Replace('\','/')
    $relative+':'+(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash
  })
  if(!$items.Count){throw 'Missing build output.'}
  $bytes=[Text.Encoding]::UTF8.GetBytes(($items -join [char]10))
  [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant()
}
try {
  if($CollectorComparison -and $PerformanceOnly){throw 'Choose one diagnostic mode.'}
  if($env:OS -ne 'Windows_NT'){throw 'Windows qualification required.'}
  $nodeExe=(node -p 'process.execPath').Trim()
  if($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $nodeExe -PathType Leaf)){throw 'Pinned Node executable unavailable.'}
  if((& $nodeExe -p 'process.versions.node') -ne '24.24.0' -or $LASTEXITCODE -ne 0){throw 'Use the pinned isolated Node 24.24.0 runtime.'}
  # npm.cmd can select the system node.exe next to its wrapper even when PATH
  # resolves Node 24. Invoke its existing JS CLI with the verified runtime.
  $npmWrapper=(Get-Command npm.cmd -CommandType Application -ErrorAction Stop | Select-Object -First 1).Path
  $npmCli=Join-Path (Split-Path -Parent $npmWrapper) 'node_modules\npm\bin\npm-cli.js'
  if(!(Test-Path -LiteralPath $npmCli -PathType Leaf)){throw 'Existing npm CLI not found beside npm.cmd; inspect local installation.'}
  $npmVersion=(& $nodeExe $npmCli --version).Trim()
  if($LASTEXITCODE -ne 0 -or $npmVersion -ne '10.9.3'){throw 'Expected existing npm 10.9.3 CLI; no reinstall or upgrade attempted.'}
  if((git rev-parse HEAD) -ne $ExpectedRevision -or $LASTEXITCODE -ne 0){throw 'Revision mismatch.'}
  if((git branch --show-current) -ne 'feat/p1-5-release-pilot' -or $LASTEXITCODE -ne 0){throw 'Wrong branch.'}
  $dirty=git status --porcelain
  if($LASTEXITCODE -ne 0 -or $dirty){throw 'Worktree must be clean.'}
  if(!(Test-Path '.\node_modules\.bin\vite.cmd')){throw 'Existing dependencies missing.'}
  $evidence=Join-Path $env:TEMP ('Collective-P1.5-'+[guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $evidence | Out-Null
  $summary.tree=(git rev-parse 'HEAD^{tree}').Trim()
  if($LASTEXITCODE -ne 0 -or $summary.tree -notmatch '^[a-f0-9]{40}$'){throw 'Source tree unavailable.'}
  $summary.node=& $nodeExe -v
  $summary.npm=$npmVersion
  $summary.npmRuntime='Verified Node 24.24.0 invoking existing npm-cli.js directly'
  $summary.git=git --version
  $summary.os=[Environment]::OSVersion.VersionString
  $summary.lockSha256=(Get-FileHash -LiteralPath 'package-lock.json' -Algorithm SHA256).Hash.ToLowerInvariant()
  if(!$OfflineConfirmed){throw 'Disconnect external networking manually; use -OfflineConfirmed only when that is true.'}
  $summary.networkBefore=Network-Observation
  if(!$summary.networkBefore.disconnected){throw 'Active physical adapter or default route remains. C09 offline run not started.'}
  # Scope only this script process and its children; restore caller environment on exit.
  foreach($entry in [Environment]::GetEnvironmentVariables('Process').GetEnumerator()){
    $priorEnv[[string]$entry.Key]=[string]$entry.Value
  }
  $allowed=@('Path','SystemRoot','windir','SystemDrive','TEMP','TMP','LOCALAPPDATA','APPDATA',
    'USERPROFILE','HOMEDRIVE','HOMEPATH','ProgramFiles','ProgramFiles(x86)','ProgramW6432','ComSpec',
    'PATHEXT','OS','PROCESSOR_ARCHITECTURE','PROCESSOR_IDENTIFIER','NUMBER_OF_PROCESSORS','PSModulePath','CHROME_PATH')
  foreach($name in $priorEnv.Keys){if($allowed -notcontains $name){[Environment]::SetEnvironmentVariable($name,$null,'Process')}}
  $emptyUser=Join-Path $evidence 'empty-user-npmrc'
  $emptyGlobal=Join-Path $evidence 'empty-global-npmrc'
  [IO.File]::WriteAllText($emptyUser,'')
  [IO.File]::WriteAllText($emptyGlobal,'')
  $env:NPM_CONFIG_USERCONFIG=$emptyUser
  $env:NPM_CONFIG_GLOBALCONFIG=$emptyGlobal
  $env:Path=(Split-Path -Parent $nodeExe)+';'+$env:Path
  $env:NPM_CONFIG_OFFLINE='true'
  $env:NPM_CONFIG_ENGINE_STRICT='true'
  $env:NPM_CONFIG_AUDIT='false'
  $env:NPM_CONFIG_FUND='false'
  $env:NPM_CONFIG_UPDATE_NOTIFIER='false'
  $env:GIT_TERMINAL_PROMPT='0'
  $env:COLLECTIVE_P14_SCREENSHOTS=Join-Path $evidence 'browser'
  $env:COLLECTIVE_P15_SCREENSHOTS=Join-Path $evidence 'failure-states'
  $summary.environment='Child process allowlist; no inherited provider credential variables. No OS or account credential stores changed.'
  if($CollectorComparison){
    $null=Run-Check 'collector-comparison' $nodeExe @('test/release/compare-collector.ts')
    $summary.deferredFullChecks=@('build','full-regression','memory','browser','failure-states','C10-benchmark','source-archive','clean-package-install','clean-package-build','reproducible-dist','clean-package-regression')
  }elseif($PerformanceOnly){
    # A failed focused check must not be mistaken for a full release run.
    $built=Run-Check 'build' $nodeExe @($npmCli,'run','build')
    if($built){
      $summary.distSha256=Dist-Digest (Join-Path $root 'dist')
      $focused=Run-Check 'focused-repository-and-release' $nodeExe @('--test','test/repository.test.ts','test/release.test.ts')
      if($focused){$null=Run-Check 'C10-benchmark' $nodeExe @('test/release/benchmark.ts')}
      else{$summary.steps['C10-benchmark']='NOT RUN'}
    }else{
      $summary.steps['focused-repository-and-release']='NOT RUN'
      $summary.steps['C10-benchmark']='NOT RUN'
    }
    $summary.deferredFullChecks=@('full-regression','memory','browser','failure-states','source-archive','clean-package-install','clean-package-build','reproducible-dist','clean-package-regression')
  }else{
    $built=Run-Check 'build' $nodeExe @($npmCli,'run','build')
    if($built){
      $summary.distSha256=Dist-Digest (Join-Path $root 'dist')
      $null=Run-Check 'full-regression' $nodeExe @($npmCli,'test')
      $null=Run-Check 'memory' $nodeExe @($npmCli,'run','memory')
      $null=Run-Check 'browser' $nodeExe @($npmCli,'run','browser')
      $null=Run-Check 'failure-states' $nodeExe @('test/release/browser-states.ts')
      $null=Run-Check 'C10-benchmark' $nodeExe @('test/release/benchmark.ts')
    }else{
      foreach($name in @('full-regression','memory','browser','failure-states','C10-benchmark')){$summary.steps[$name]='NOT RUN'}
    }
    $archive=Join-Path $evidence 'Collective-source.zip'
    $archived=Run-Check 'source-archive' 'git' @('archive','--format=zip',"--output=$archive",$ExpectedRevision)
    if($archived){
      $summary.archiveSha256=(Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
      $package=Join-Path $evidence 'clean-source'
      Expand-Archive -LiteralPath $archive -DestinationPath $package
      Push-Location $package
      try {
        if((Get-FileHash -LiteralPath 'package-lock.json' -Algorithm SHA256).Hash.ToLowerInvariant() -ne $summary.lockSha256){throw 'Packaged lockfile mismatch.'}
        # Cache-only installation in NEW extraction; never reinstall existing dependencies.
        if((& $nodeExe -p 'process.versions.node') -ne '24.24.0' -or $LASTEXITCODE -ne 0){throw 'Packaged runtime mismatch.'}
        $installed=Run-Check 'clean-package-install' $nodeExe @($npmCli,'ci','--offline','--ignore-scripts','--no-audit','--no-fund')
        if($installed){
          $packageBuilt=Run-Check 'clean-package-build' $nodeExe @($npmCli,'run','build')
          if($packageBuilt -and $built){
            $summary.packageDistSha256=Dist-Digest (Join-Path $package 'dist')
            $summary.steps['reproducible-dist']=if($summary.packageDistSha256 -eq $summary.distSha256){'PASS'}else{'FAIL'}
          }else{$summary.steps['reproducible-dist']='NOT RUN'}
          if($packageBuilt){$null=Run-Check 'clean-package-regression' $nodeExe @($npmCli,'test')}
          else{$summary.steps['clean-package-regression']='NOT RUN'}
        }else{
          Write-Host 'Offline cache may be incomplete. No package download or original dependency reinstall attempted.'
          foreach($name in @('clean-package-build','reproducible-dist','clean-package-regression')){$summary.steps[$name]='NOT RUN'}
        }
      }finally{Pop-Location}
    }else{
      foreach($name in @('clean-package-install','clean-package-build','reproducible-dist','clean-package-regression')){$summary.steps[$name]='NOT RUN'}
    }
  }
  $summary.networkAfter=Network-Observation
  $summary.steps['offline-boundary-observation']=if($summary.networkBefore.disconnected -and $summary.networkAfter.disconnected){'PASS'}else{'FAIL'}
  $dirty=git status --porcelain
  $summary.steps['clean-worktree']=if($LASTEXITCODE -eq 0 -and !$dirty -and (git rev-parse HEAD) -eq $ExpectedRevision){'PASS'}else{'FAIL'}
  $summary.status=if(@($summary.steps.Values | Where-Object {$_ -ne 'PASS'}).Count -eq 0){if($CollectorComparison){'DIAGNOSTIC COMPLETE'}elseif($PerformanceOnly){'PERFORMANCE PASS'}else{'AUTOMATED PASS'}}else{'NO-GO'}
} catch {
  $summary.status='NO-GO'
  $summary.blocker='Qualification stopped; inspect local environment and preceding message. No release approval.'
  Write-Host $_.Exception.Message
} finally {
  if($priorEnv.Count){
    foreach($entry in [Environment]::GetEnvironmentVariables('Process').GetEnumerator()){
      if(!$priorEnv.ContainsKey([string]$entry.Key)){[Environment]::SetEnvironmentVariable([string]$entry.Key,$null,'Process')}
    }
    foreach($name in $priorEnv.Keys){[Environment]::SetEnvironmentVariable($name,$priorEnv[$name],'Process')}
  }
  $summary.manualReview='NOT RUN'
  $summary.comparativePilot='NOT RUN'
  $summary.releaseDecision='PENDING; requires reviewed evidence and founder decision'
  $json=$summary | ConvertTo-Json -Depth 8
  if($evidence){[IO.File]::WriteAllText((Join-Path $evidence 'summary.json'),$json);Write-Host ("Evidence folder: "+$evidence)}
  Write-Host $json
  Pop-Location
}
if($summary.status -notin @('AUTOMATED PASS','PERFORMANCE PASS','DIAGNOSTIC COMPLETE')){exit 1}
