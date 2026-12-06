@echo off
setlocal
set "ROOT=%~dp0"
pushd "%ROOT%"

echo ========================================
echo   Aplicacao CNES - inicializacao local
echo ========================================
echo.

where.exe node >nul 2>nul
if errorlevel 1 (
  echo ERRO: Node.js nao foi encontrado no PATH.
  goto :abort
)
where.exe npm.cmd >nul 2>nul
if errorlevel 1 (
  echo ERRO: npm.cmd nao foi encontrado no PATH.
  goto :abort
)

echo Node.js:
node --version
echo npm:
call npm.cmd --version
echo.

set "BACKEND_BUSY="
set "FRONTEND_BUSY="
netstat -ano -p tcp | findstr /R /C:":3000 .*LISTENING" >nul
if not errorlevel 1 set "BACKEND_BUSY=1"
netstat -ano -p tcp | findstr /R /C:":5173 .*LISTENING" >nul
if not errorlevel 1 set "FRONTEND_BUSY=1"

if defined BACKEND_BUSY echo A porta 3000 ja esta em uso. O backend nao sera iniciado novamente.
if defined FRONTEND_BUSY echo A porta 5173 ja esta em uso. O frontend nao sera iniciado novamente.
if defined BACKEND_BUSY goto :already_running
if defined FRONTEND_BUSY goto :already_running

if not exist "%ROOT%backend\.env" (
  echo ERRO: backend\.env nao foi encontrado.
  echo Configure-o localmente a partir de backend\.env.example, sem compartilhar credenciais.
  goto :abort
)

if not exist "%ROOT%backend\node_modules\express\package.json" goto :missing_backend_deps
if not exist "%ROOT%backend\node_modules\pg\package.json" goto :missing_backend_deps
if not exist "%ROOT%backend\node_modules\dotenv\package.json" goto :missing_backend_deps
if not exist "%ROOT%backend\node_modules\.bin\tsc.cmd" goto :missing_backend_deps
call npm.cmd ls --depth=0 --prefix "%ROOT%backend"
if errorlevel 1 goto :missing_backend_deps

if not exist "%ROOT%frontend\node_modules\react\package.json" goto :missing_frontend_deps
if not exist "%ROOT%frontend\node_modules\react-dom\package.json" goto :missing_frontend_deps
if not exist "%ROOT%frontend\node_modules\react-router-dom\package.json" goto :missing_frontend_deps
if not exist "%ROOT%frontend\node_modules\recharts\package.json" goto :missing_frontend_deps
if not exist "%ROOT%frontend\node_modules\vite\package.json" goto :missing_frontend_deps
call npm.cmd ls --depth=0 --prefix "%ROOT%frontend"
if errorlevel 1 goto :missing_frontend_deps

echo Dependencias verificadas. Iniciando os dois servidores em terminais separados...
start "CNES - Backend" /D "%ROOT%backend" cmd /k "npm.cmd run build && npm.cmd start"
start "CNES - Frontend" /D "%ROOT%frontend" cmd /k "npm.cmd run dev"
echo.
echo Aguardando os servidores ficarem disponiveis...

set "BACKEND_READY="
for /L %%I in (1,1,60) do (
  if not defined BACKEND_READY (
    netstat -ano -p tcp | findstr /R /C:":3000 .*LISTENING" >nul
    if not errorlevel 1 set "BACKEND_READY=1"
    if not defined BACKEND_READY timeout /t 1 /nobreak >nul
  )
)
if not defined BACKEND_READY (
  echo ERRO: backend nao abriu a porta 3000 dentro de 60 segundos.
  echo Confira a janela CNES - Backend.
  goto :abort
)

set "FRONTEND_READY="
for /L %%I in (1,1,60) do (
  if not defined FRONTEND_READY (
    netstat -ano -p tcp | findstr /R /C:":5173 .*LISTENING" >nul
    if not errorlevel 1 set "FRONTEND_READY=1"
    if not defined FRONTEND_READY timeout /t 1 /nobreak >nul
  )
)
if not defined FRONTEND_READY (
  echo ERRO: frontend nao abriu a porta 5173 dentro de 60 segundos.
  echo Confira a janela CNES - Frontend.
  goto :abort
)

echo Abrindo a aplicacao no navegador...
start "" "http://127.0.0.1:5173"
echo.
echo Os terminais dos servidores permanecem abertos.
echo Para encerrar, use Ctrl+C em cada terminal CNES.
goto :finish

:missing_backend_deps
echo ERRO: dependencias do backend ausentes ou incompletas.
echo Execute npm.cmd ci manualmente na pasta backend e tente novamente.
goto :abort

:missing_frontend_deps
echo ERRO: dependencias do frontend ausentes ou incompletas.
echo Execute npm.cmd ci manualmente na pasta frontend e tente novamente.
goto :abort

:already_running
echo Nenhum novo servidor foi iniciado e nenhum processo foi encerrado.
echo Encerre manualmente o servidor existente antes de usar este inicializador.
goto :finish

:abort
echo.
echo Inicializacao interrompida. Nenhuma dependencia foi instalada automaticamente.
goto :finish

:finish
echo.
pause
popd
endlocal
