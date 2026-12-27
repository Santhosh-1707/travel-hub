@echo off
title Travel Hub - Public Host Launcher
cd /d "%~dp0.."
echo ===================================================
echo Starting Travel Hub and Creating Public Link...
echo ===================================================
python scripts\start_public.py
pause
