# Local static server for the Spring Festival card site.
# Console output must stay ASCII: Windows PowerShell 5.1 reads BOM-less files
# with the system code page, so non-ASCII text breaks parsing.

$port = 8000

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] python not found. Install Python 3: https://www.python.org/downloads/" -ForegroundColor Red
    exit 1
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Spring Festival card - local server" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Index:  http://localhost:$port/index.html"
Write-Host "  Edit:   http://localhost:$port/edit.html"
Write-Host "  Result: http://localhost:$port/result.html"
Write-Host "  Admin:  http://localhost:$port/admin.html"
Write-Host ""
Write-Host "Press Ctrl+C to stop the server." -ForegroundColor Yellow
Write-Host ""

python -m http.server $port
