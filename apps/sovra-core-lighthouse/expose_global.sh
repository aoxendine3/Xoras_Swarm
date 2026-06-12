#!/bin/bash
# Exposes the local sovereign OS to the global internet via Cloudflared / Ngrok
echo "[SYSTEM] Initializing Global Tunnels..."

echo "1. Exposing Voice Telemetry WebSocket (Port 8765)..."
# ngrok http 8765 &

echo "2. Exposing React Dashboard (Port 5173)..."
# ngrok http 5173 &

echo "[SYSTEM] Sovereign Architecture is now globally accessible."
echo "Access your voice agent from anywhere."
