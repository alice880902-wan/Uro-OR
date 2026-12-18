@echo off
cd /d "%~dp0"
if exist "AutoHotkey64.exe" (
  start "" "AutoHotkey64.exe" "hospital_ai.ahk"
) else if exist "AutoHotkey32.exe" (
  start "" "AutoHotkey32.exe" "hospital_ai.ahk"
) else (
  echo AutoHotkey64.exe not found. Put the AutoHotkey v2 portable exe in this folder.
  pause
)
