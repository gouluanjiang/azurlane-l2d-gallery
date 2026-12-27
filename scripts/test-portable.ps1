# Run under PowerShell 7 after npm run release:pack. The ZIP stays unchanged.
$ErrorActionPreference = 'Stop'
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$zip = Get-Item -LiteralPath ".local-tools/release/azurlane-l2d-gallery-$version-win-x64.zip"
$hash = (Get-FileHash -LiteralPath $zip.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
if ((Get-Content -LiteralPath "$($zip.FullName).sha256" -Raw).Trim() -cne "$hash  $($zip.Name)") {
    throw 'ZIP checksum mismatch'
}
$temp = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid())
Expand-Archive -LiteralPath $zip.FullName -DestinationPath $temp
$root = Join-Path $temp '碧蓝航线图鉴'
$entry = Get-Item -LiteralPath "$root/碧蓝航线图鉴.exe"
if ($entry.VersionInfo.FileVersion -ne "$version.0") { throw 'Wrong launcher version' }
if (!(Test-Path -LiteralPath "$root/.desktop/resources/ProgramUpdate.exe" -PathType Leaf)) {
    throw 'Missing portable program updater'
}
if ((Test-Path "$root/.desktop-data") -or (Get-ChildItem "$root/assets" -Recurse -Force -File)) {
    throw 'Package includes private data or artwork'
}

# Exercise the actual packaged renderer using only temporary blank JPEGs.
Add-Type -AssemblyName System.Drawing
$blank = [Drawing.Bitmap]::new(1000, 1500)
try { $blank.Save("$temp/blank.jpg", [Drawing.Imaging.ImageFormat]::Jpeg) }
finally { $blank.Dispose() }
$catalog = Get-Content "$root/data/catalog.json" -Raw | ConvertFrom-Json
foreach ($skin in $catalog.skins) {
    if ($skin.artworkPath -cnotmatch '^assets/skins/[a-z0-9-]+\.jpg$') { throw 'Invalid artwork path' }
    Copy-Item -LiteralPath "$temp/blank.jpg" -Destination "$root/$($skin.artworkPath)"
}

$app = Start-Process -FilePath "$root/.desktop/碧蓝航线图鉴.exe" -WorkingDirectory $root -ArgumentList '--self-test' -PassThru -Wait
if ($app.ExitCode -ne 0) {
    Get-Content "$root/verification/desktop-failure.json"
    throw "Desktop test failed ($($app.ExitCode))"
}
$report = Get-Content "$root/verification/desktop-acceptance.json" -Raw | ConvertFrom-Json
if ($report.status -ne 'passed' -or !$report.runtime.packaged -or $report.runtime.platform -ne 'win32' -or
    $report.runtime.arch -ne 'x64' -or $report.runtime.liveSync -or $report.consoleErrors.Count -or
    $report.initial.cards -ne $catalog.skins.Count) { throw 'Invalid desktop acceptance report' }
Copy-Item -LiteralPath "$root/verification/desktop-acceptance.json" -Destination verification
Write-Host "Verified $($report.initial.cards) entries in $($zip.Name) ($hash)"
