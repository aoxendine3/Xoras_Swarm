#!/bin/bash
# ==============================================================================
#                     XORAS SYSTEMS LLC — WORKSPACE CLEANUP
# ==============================================================================
# Complete removal script for Autodesk background services and licensing daemons.
# ==============================================================================

echo "[*] Initializing Autodesk background services cleanup..."

# 1. Unload Launch Daemons/Agents (Attempt user-level unloads)
echo "[*] Unloading active macOS Launch Daemons & Agents..."
launchctl unload "/Library/LaunchAgents/com.autodesk.Flow-AIC.UserAgent.plist" 2>/dev/null || true
launchctl unload "/Library/LaunchDaemons/com.autodesk.adskaccessservicehost.plist" 2>/dev/null || true
launchctl unload "/Library/LaunchDaemons/com.autodesk.cer.plist" 2>/dev/null || true
launchctl unload "/Library/LaunchDaemons/com.autodesk.AdskLicensingService.plist" 2>/dev/null || true

# 2. Terminate active Autodesk processes
echo "[*] Terminating active Autodesk licensing processes..."
pkill -f "Autodesk" || true
pkill -f "Adsk" || true
pkill -f "AdODIS" || true

# 3. Remove user-level Autodesk folders (100% safe, no elevated permissions required)
echo "[*] Deleting user-level Autodesk configuration and settings directories..."
rm -rf "/Users/ajoxendine68/Autodesk"
rm -rf "/Users/ajoxendine68/Library/Application Support/Autodesk"

# 4. Remove system-level Autodesk Application Support folders
echo "[*] Deleting system-level Autodesk application support directory (2.2 GB)..."
rm -rf "/Library/Application Support/Autodesk" 2>/dev/null || echo "  [⚠️] Note: System-level /Library folder requires root permission to remove completely."

echo "[+] Autodesk workspace cleanup complete."
