param([Parameter(ValueFromRemainingArguments=$true)][string[]]$SetupArgs)
$ErrorActionPreference = 'Stop'
function Download-WithRetry([string]$Uri, [string]$OutFile, [int]$Attempts = 5) {
  for ($attempt = 1; $attempt -le $Attempts; $attempt++) {
    try {
      Invoke-WebRequest -UseBasicParsing -Uri $Uri -OutFile $OutFile
      return
    } catch {
      if ($attempt -eq $Attempts) { throw }
      Start-Sleep -Seconds ([Math]::Min(8, [Math]::Pow(2, $attempt - 1)))
    }
  }
}
$Root = Split-Path $PSScriptRoot -Parent
$Version = 'v24.22.1'
if (-not [Environment]::Is64BitOperatingSystem -or $env:PROCESSOR_ARCHITECTURE -notin @('AMD64','x86')) { throw 'Only Windows x64 is supported.' }
$ValidNode = $false
if ((Get-Command node -ErrorAction SilentlyContinue) -and (Get-Command npm -ErrorAction SilentlyContinue)) {
  & node -e 'if(parseInt(process.versions.node,10)<24)process.exit(1)'
  $ValidNode = $LASTEXITCODE -eq 0
}
if (-not $ValidNode) {
  $Runtime = Join-Path $Root '.runtime'
  $NodeDir = Join-Path $Runtime "node-$Version-win-x64"
  if (-not (Test-Path (Join-Path $NodeDir 'node.exe'))) {
    New-Item -ItemType Directory -Force -Path $Runtime | Out-Null
    $Stage = Join-Path $Runtime ([guid]::NewGuid().ToString())
    New-Item -ItemType Directory -Path $Stage | Out-Null
    try {
      $Asset = "node-$Version-win-x64.zip"
      $NodeMirrors = if ($env:LINGXI_NODE_MIRRORS) { $env:LINGXI_NODE_MIRRORS -split ',' } elseif ($env:LINGXI_NODE_MIRROR) { @($env:LINGXI_NODE_MIRROR) } else { @('https://nodejs.org/dist') }
      function Download-NodeFile([string]$Relative, [string]$Destination) {
        $last = $null
        foreach ($base in $NodeMirrors) {
          try { Download-WithRetry "$($base.TrimEnd('/'))/$Version/$Relative" $Destination; return } catch { $last = $_ }
        }
        throw "无法下载 Node.js $Relative；请设置 LINGXI_NODE_MIRRORS 为可访问的 Node 镜像（逗号分隔）。$last"
      }
      Download-NodeFile $Asset (Join-Path $Stage $Asset)
      Download-NodeFile 'SHASUMS256.txt' (Join-Path $Stage 'SHASUMS256.txt')
      $Line = Get-Content (Join-Path $Stage 'SHASUMS256.txt') | Where-Object { $_.EndsWith("  $Asset") }
      if (-not $Line -or (Get-FileHash (Join-Path $Stage $Asset) -Algorithm SHA256).Hash.ToLower() -ne $Line.Split(' ')[0]) { throw 'Node checksum mismatch' }
      Expand-Archive (Join-Path $Stage $Asset) -DestinationPath $Runtime
    } finally { Remove-Item -Recurse -Force $Stage }
  }
  $env:PATH = "$NodeDir;$env:PATH"
}
Push-Location $Root
try {
  $DependenciesReady = $false
  try {
    & node -e "require('@number0/iroh')" 2>$null
    $DependenciesReady = $LASTEXITCODE -eq 0
  } catch { $DependenciesReady = $false }
  if (-not $DependenciesReady) {
    $NpmArgs = @('ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', '--fetch-retries', '5', '--fetch-retry-mintimeout', '2000', '--fetch-retry-maxtimeout', '30000')
    if ($env:LINGXI_NPM_REGISTRY) { $NpmArgs += @('--registry', $env:LINGXI_NPM_REGISTRY) }
    & npm.cmd @NpmArgs
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed' }
  }
  & node -e "require('@number0/iroh')"
  if ($LASTEXITCODE -ne 0) { throw 'Runtime dependency is unavailable. Please rerun the online installer.' }
  & node scripts/setup.mjs @SetupArgs
  if ($LASTEXITCODE -ne 0) { throw 'Setup did not complete' }
} finally { Pop-Location }
