$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$artifact = Join-Path $root 'artifacts'
[void](New-Item -ItemType Directory -Path $artifact -Force)
$zip = Join-Path $artifact 'zodiac-step-minigame.zip'
$files = @(
  '.gitignore', 'game.js', 'game.json', 'project.config.json', 'README.md',
  ((-join [char[]](0x5b9e,0x6d4b,0x62a5,0x544a)) + '.md'),
  ((-join [char[]](0x53cc,0x51fb,0x8bd5,0x73a9)) + '.html'),
  'src/art.js', 'src/coats.js', 'src/eyes.js', 'src/config.js', 'src/core.js', 'src/new-years.js', 'src/ui.js', 'src/werun.js',
  'src/race-motion.js', 'src/race-camera.js', 'src/race-track.js', 'src/race-audio.js', 'src/audio.js', 'tests/race.test.js',
  'server/werun.js', 'tests/game.test.js', 'tests/coats.test.js', 'tools/preview.html', 'tools/preview.js', 'tools/package.ps1',
  'tools/build-offline.js', 'tools/browser-entry.js', 'tools/fetch-sports-art.js', 'src/sports-art.js', 'tests/sports-art.test.js', 'assets/sports/LICENSE.txt', 'assets/sports/ATTRIBUTION.md'
)
Push-Location -LiteralPath $root
try { $assetIds = & node -p "require('./src/art').IDS.join(' ')" } finally { Pop-Location }
if ($LASTEXITCODE -ne 0 -or -not $assetIds) { throw 'Unable to load the runtime asset manifest.' }
$files += (($assetIds -split ' ') | ForEach-Object { "assets/zodiac/$_.png" })
Push-Location -LiteralPath $root
try { $sportIds = & node -p "Object.values(require('./src/sports-art').SPORTS_ART).join(' ')" } finally { Pop-Location }
if ($LASTEXITCODE -ne 0 -or -not $sportIds) { throw 'Unable to load sports asset manifest.' }
$files += (($sportIds -split ' ') | ForEach-Object { "assets/sports/$_.png" })
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
# Fail before writing the ZIP if this is not the public demo configuration.
if ((Get-Content -LiteralPath (Join-Path $root 'project.config.json') -Raw | ConvertFrom-Json).appid -ne 'touristappid' -or
    (Get-Content -LiteralPath (Join-Path $root 'src/config.js') -Raw) -notmatch "stepEndpoint:\s*''\s*}") {
  throw 'Restore the public demo AppID and blank step endpoint before packaging.'
}
& node (Join-Path $root 'tools/build-offline.js') --check
if ($LASTEXITCODE -ne 0) { throw 'Build a fresh offline HTML before packaging.' }
foreach ($name in $files) { if (-not (Test-Path -LiteralPath (Join-Path $root $name) -PathType Leaf)) { throw "Missing: $name" } }
$stream = [System.IO.File]::Create($zip)
try {
  $archive = New-Object System.IO.Compression.ZipArchive($stream, [System.IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($name in $files) {
      [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Join-Path $root $name), $name, [System.IO.Compression.CompressionLevel]::Optimal)
    }
  } finally { $archive.Dispose() }
} finally { $stream.Dispose() }
Write-Output $zip
