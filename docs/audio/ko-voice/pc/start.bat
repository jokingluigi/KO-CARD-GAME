@echo off
title KO voice
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0ko-voice.ps1"
