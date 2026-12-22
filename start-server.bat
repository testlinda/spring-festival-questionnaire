@echo off
rem Console output must stay ASCII: cmd splits UTF-8 echo text into bogus commands.

where python >nul 2>nul
if errorlevel 1 (
    echo [ERROR] python not found. Install Python 3: https://www.python.org/downloads/
    pause
    exit /b 1
)

echo ========================================
echo   Spring Festival card - local server
echo ========================================
echo   Index:  http://localhost:8000/index.html
echo   Edit:   http://localhost:8000/edit.html
echo   Result: http://localhost:8000/result.html
echo   Admin:  http://localhost:8000/admin.html
echo.
echo Press Ctrl+C to stop the server.
echo.

python -m http.server 8000
