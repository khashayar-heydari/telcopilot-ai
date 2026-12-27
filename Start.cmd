@echo off
cd /d "%~dp0"
set "OPENAI_API_KEY="
set "DATABASE_URL="
if not exist ".venv\Scripts\python.exe" (
  py -3.12 -m venv .venv || goto fail
)
.venv\Scripts\python.exe -m pip install -r requirements.txt || goto fail
if not exist "web\dist\index.html" (
  call npm --prefix web ci || goto fail
  call npm --prefix web run build || goto fail
)
echo Open http://127.0.0.1:8000 in your browser
.venv\Scripts\python.exe -m uvicorn app.main:app
:fail
pause
