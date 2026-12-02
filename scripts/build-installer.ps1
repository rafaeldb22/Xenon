$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Push-Location $root
try {
    $version = (Get-Content package.json -Raw | ConvertFrom-Json).version
    if (!$env:TAURI_SIGNING_PRIVATE_KEY) {
        $env:TAURI_SIGNING_PRIVATE_KEY = [IO.File]::ReadAllText((Resolve-Path .toolchain/xenon-updater.key)).Trim()
    }
    npm run tauri -- build --bundles nsis
    if ($LASTEXITCODE -ne 0) { throw 'Falló la compilación del instalador.' }
    $target = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { 'src-tauri/target' }
    $directory = Join-Path $target 'release/bundle/nsis'
    $name = "Xenon_${version}_x64-setup.exe"
    $signature = [IO.File]::ReadAllText((Resolve-Path (Join-Path $directory "$name.sig"))).Trim()
    $asset = @{ signature = $signature; url = "https://github.com/rafaeldb22/Xenon/releases/download/v$version/$name" }
    $manifest = @{ version = $version; platforms = @{ 'windows-x86_64' = $asset } }
    [IO.File]::WriteAllText((Join-Path (Resolve-Path $directory) 'latest.json'), ($manifest | ConvertTo-Json -Depth 5))
} finally { Pop-Location }
