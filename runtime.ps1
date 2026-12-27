$ErrorActionPreference="Stop"
Set-Location $PSScriptRoot
# ManimGX ships a Rust extension for the Python 3.13 stable ABI.
$gx="$pwd/src-tauri/gx"
$gxZip="$pwd/src-tauri/python313.zip"
if (!(Test-Path $gxZip)) {Invoke-WebRequest https://www.python.org/ftp/python/3.13.12/python-3.13.12-embed-amd64.zip -OutFile $gxZip}
Expand-Archive $gxZip $gx -Force
Set-Content "$gx/python313._pth" -Value "python313.zip`n.`npackages`nimport site" -Encoding ascii
uv pip install --python "$gx/python.exe" --target "$gx/packages" --link-mode copy -r requirements-gx.txt
if ($LASTEXITCODE) {throw "ManimGX install failed"}
& "$gx/python.exe" -B -c "from manimgx import _engine; import imageio_ffmpeg; print('ManimGX take version', _engine.TAKE_VERSION)"
if ($LASTEXITCODE) {throw "ManimGX runtime check failed"}
$rt="$pwd/src-tauri/runtime"
New-Item -Force -ItemType Directory $rt | Out-Null
$zip="$pwd/src-tauri/python.zip"
if (!(Test-Path $zip)) {Invoke-WebRequest https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip -OutFile $zip}
Expand-Archive $zip $rt -Force
Set-Content "$rt/python312._pth" -Value "python312.zip`n.`npackages`nimport site" -Encoding ascii
uv pip install --python "$rt/python.exe" --target "$rt/packages" --link-mode copy -r requirements.txt
if ($LASTEXITCODE) {throw "Dependency install failed"}
& "$rt/python.exe" -B -m manim --version
if ($LASTEXITCODE) {throw "Runtime check failed"}
# Prepare the portable TeX tree for Tauri. Only the app subprocess uses this PATH.
$texRoot = Join-Path $PSScriptRoot 'src-tauri/tex'
$bin = Join-Path $texRoot 'TinyTeX/bin/windows'
if (!(Test-Path "$bin/latex.exe")) {
    $archive = Join-Path $texRoot 'TinyTeX-1.exe'
    New-Item -ItemType Directory -Force $texRoot | Out-Null
    Invoke-WebRequest 'https://github.com/rstudio/tinytex-releases/releases/download/v2026.12.04/TinyTeX-1-windows-v2026.12.04.exe' -OutFile $archive
    if ((Get-FileHash $archive).Hash -ne '2b2293bfbdf03557b5a680f32a6aaee7f35ec9653a776c4e215522b83155e8c0') { throw 'Unexpected TinyTeX archive' }
    & 7z.exe x $archive "-o$texRoot" -y
    if ($LASTEXITCODE) { throw 'Could not extract TinyTeX' }
}
$oldPath=$env:Path
try {
    $env:Path="$bin;$oldPath"
    $repo='https://ctan.math.illinois.edu/systems/texlive/tlnet'
    if (!(Test-Path "$bin/dvisvgm.exe") -or !(Test-Path "$texRoot/TinyTeX/texmf-dist/tex/generic/babel-english/english.ldf")) {
        & "$bin/tlmgr.bat" --repository $repo update --self
        & "$bin/tlmgr.bat" --repository $repo install standalone preview dvisvgm babel-english type1cm
        if ($LASTEXITCODE) {throw 'TeX package install failed'}
    }
    foreach ($file in 'standalone.cls','preview.sty','english.ldf') {
        & "$bin/kpsewhich.exe" $file
        if ($LASTEXITCODE) {throw "Missing $file"}
    }
    & "$bin/dvisvgm.exe" --version
    if ($LASTEXITCODE) {throw 'dvisvgm check failed'}
} finally {
    $env:Path=$oldPath
}
