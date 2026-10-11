<#
Shane Ducusin
10/10/2026
Proof of Concept

This script sets up a Python environment, installs pyodbc, and checks the
Access database. Run it on Windows after installing the 64-bit Access driver.
#>
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (Get-Command py -ErrorAction SilentlyContinue) {
    $SprigPythonCommand = "py"
    $SprigPythonArgs = @("-3")
} elseif (Get-Command python -ErrorAction SilentlyContinue) {
    $SprigPythonCommand = "python"
    $SprigPythonArgs = @()
} else {
    throw "Install 64-bit Python 3.10 or newer, then run this script again."
}

& $SprigPythonCommand @SprigPythonArgs -c "import struct,sys; print(sys.executable); print('Python architecture:', struct.calcsize('P')*8); sys.exit(0 if sys.version_info >= (3,10) and struct.calcsize('P')*8 == 64 else 1)"
if ($LASTEXITCODE -ne 0) {
    throw "The selected Python must be 64-bit and version 3.10 or newer."
}

if (-not (Test-Path ".venv\Scripts\python.exe")) {
    & $SprigPythonCommand @SprigPythonArgs -m venv .venv
    if ($LASTEXITCODE -ne 0) { throw "Could not create the database-check Python environment." }
}
$SprigVenvPython = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"
& $SprigVenvPython -c "import struct,sys; sys.exit(0 if sys.version_info >= (3,10) and struct.calcsize('P')*8 == 64 else 1)"
if ($LASTEXITCODE -ne 0) {
    throw "The existing .venv uses an incompatible Python. Rename it and rerun with 64-bit Python."
}
& $SprigVenvPython -m pip install -r requirements-database.txt
if ($LASTEXITCODE -ne 0) { throw "Installing pyodbc failed." }

Write-Host "Microsoft's Access ODBC driver is a separate Windows installation."
Write-Host "64-bit runtime: https://support.microsoft.com/en-us/access/download-and-install-microsoft-365-access-runtime"
Write-Host "If Office is already installed, check its architecture before installing the runtime."
& $SprigVenvPython check_database.py --write-test
if ($LASTEXITCODE -ne 0) {
    throw "The database check failed. Follow the reported driver/Python/file-path instructions and rerun."
}
Write-Host "Database setup verified. Give Pasha the files listed in README.md."
