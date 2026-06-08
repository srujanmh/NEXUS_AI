@echo off
title NEXUS AI - Startup Control Panel
cls

echo =====================================================================
echo                     NEXUS AI - STARTUP CONTROL PANEL                 
echo =====================================================================
echo.

:: Check if Docker is installed
where docker >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Docker is not installed or not in your PATH.
    echo Please install Docker Desktop for Windows: https://www.docker.com/products/docker-desktop
    echo.
    pause
    exit /b 1
)

:: Check if Docker daemon is running
docker info >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Docker is not running.
    echo Please start Docker Desktop and try running this script again.
    echo.
    pause
    exit /b 1
)

:: Check for .env file
if not exist .env (
    echo [INFO] .env file not found. Creating .env from template...
    if exist .env.example (
        copy .env.example .env >nul
        echo [WARNING] A new .env file has been created.
        echo Please open .env and enter your API keys.
    ) else (
        echo GEMINI_API_KEY=your_gemini_api_key_here > .env
        echo OPENAI_API_KEY= >> .env
        echo ANTHROPIC_API_KEY= >> .env
        echo [WARNING] A default .env file has been created.
    )
    echo.
    echo Press any key to open .env for editing in Notepad...
    pause
    start notepad.exe .env
    echo.
    echo Please configure your API keys in the opened Notepad window,
    echo save the file, and then return here to continue.
    pause
)

:menu
cls
echo =====================================================================
echo                     NEXUS AI - STARTUP CONTROL PANEL                 
echo =====================================================================
echo.
echo Please select an action:
echo   [1] Start NEXUS AI in Foreground (Show container logs)
echo   [2] Start NEXUS AI in Background (Detached mode)
echo   [3] Stop NEXUS AI Containers
echo   [4] Clean Rebuild (Rebuild containers and wipe volumes)
echo   [5] Open Environment Variables (.env)
echo   [6] View Active Container Status
echo   [7] Exit
echo.
set /p choice="Enter your choice (1-7): "

if "%choice%"=="1" goto foreground
if "%choice%"=="2" goto background
if "%choice%"=="3" goto stop
if "%choice%"=="4" goto rebuild
if "%choice%"=="5" goto open_env
if "%choice%"=="6" goto status
if "%choice%"=="7" goto exit
goto menu

:foreground
echo.
echo [INFO] Starting NEXUS AI in foreground...
echo Press Ctrl+C in this window to stop.
echo.
docker compose up --build
goto end

:background
echo.
echo [INFO] Starting NEXUS AI in background...
docker compose up --build -d
if %errorlevel% equ 0 (
    echo.
    echo =====================================================================
    echo                     NEXUS AI IS RUNNING!                             
    echo =====================================================================
    echo Frontend is accessible at: http://localhost:3000
    echo Backend API is accessible at: http://localhost:8000
    echo.
) else (
    echo [ERROR] Failed to start containers.
)
pause
goto menu

:stop
echo.
echo [INFO] Stopping NEXUS AI containers...
docker compose down
echo Containers stopped successfully.
pause
goto menu

:rebuild
echo.
echo [WARNING] This will stop containers and delete all docker volumes (wiping databases/cahce).
set /p confirm="Are you sure you want to perform a clean rebuild? (Y/N): "
if /i "%confirm%" neq "Y" (
    echo Operation cancelled.
    pause
    goto menu
)
echo [INFO] Stopping containers and clearing volumes...
docker compose down --volumes --remove-orphans
echo.
echo [INFO] Performing clean rebuild and start in background...
docker compose up --build -d
if %errorlevel% equ 0 (
    echo.
    echo =====================================================================
    echo                     NEXUS AI REBUILT AND RUNNING!                    
    echo =====================================================================
    echo Frontend is accessible at: http://localhost:3000
    echo Backend API is accessible at: http://localhost:8000
    echo.
) else (
    echo [ERROR] Rebuild failed.
)
pause
goto menu

:open_env
echo Opening .env in Notepad...
start notepad.exe .env
goto menu

:status
echo.
echo =====================================================================
echo                     ACTIVE CONTAINER STATUS                          
echo =====================================================================
docker ps --filter name=nexus_
echo.
pause
goto menu

:exit
echo Thank you for using NEXUS AI!
exit /b 0

:end
