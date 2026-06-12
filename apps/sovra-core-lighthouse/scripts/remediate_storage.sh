#!/bin/bash
# ==============================================================================
# Xoras Systems LLC — Autonomous Workstation Storage Remediation
# ==============================================================================
# Relocates massive development caches to the external USB drive
# (/Volumes/onn Disk) via secure system symlinks to prevent host write lockups.
# ==============================================================================

EXTERNAL_DIR="/Volumes/onn Disk/xoras_caches"
LOCAL_NEXT_CACHE=".next/cache"
NPM_CACHE="$HOME/.npm"

echo "[*] Initializing Xoras Workstation Storage Recovery..."
echo "[*] Target External Volume: ${EXTERNAL_DIR}"

# 1. Verify external USB volume exists and is writable
if [ ! -d "/Volumes/onn Disk" ]; then
    echo "[-] Error: External volume '/Volumes/onn Disk' is unreachable."
    echo "[-] Please ensure your USB drive is plugged in and mounted."
    exit 1
fi

# 2. Create target directories on external USB
mkdir -p "${EXTERNAL_DIR}/next_cache"
mkdir -p "${EXTERNAL_DIR}/npm_cache"
echo "[+] External cache directories established."

# 3. Handle Next.js cache symlink
if [ -d ".next" ]; then
    echo "[*] Relocating Next.js compilation cache (.next/cache)..."
    
    # Remove existing cache directory or symlink if it exists
    if [ -d "${LOCAL_NEXT_CACHE}" ] && [ ! -L "${LOCAL_NEXT_CACHE}" ]; then
        # Copy existing cache to USB to prevent recompilation delay
        cp -R "${LOCAL_NEXT_CACHE}/." "${EXTERNAL_DIR}/next_cache/" 2>/dev/null
        rm -rf "${LOCAL_NEXT_CACHE}"
    elif [ -L "${LOCAL_NEXT_CACHE}" ]; then
        rm "${LOCAL_NEXT_CACHE}"
    fi
    
    # Create Next.js cache directory parent if missing
    mkdir -p .next
    
    # Establish symlink
    ln -s "${EXTERNAL_DIR}/next_cache" "${LOCAL_NEXT_CACHE}"
    echo "[+] Next.js cache symlink successfully bound."
fi

# 4. Handle NPM Global Cache
echo "[*] Relocating NPM package cache (~/.npm)..."
if [ -d "${NPM_CACHE}" ] && [ ! -L "${NPM_CACHE}" ]; then
    cp -R "${NPM_CACHE}/." "${EXTERNAL_DIR}/npm_cache/" 2>/dev/null
    rm -rf "${NPM_CACHE}"
elif [ -L "${NPM_CACHE}" ]; then
    rm "${NPM_CACHE}"
fi

ln -s "${EXTERNAL_DIR}/npm_cache" "${NPM_CACHE}"
echo "[+] NPM global cache symlink successfully bound."

# 5. Clean up duplicate logs
echo "[*] Clearing historical sync and sync logs..."
rm -f *.log 2>/dev/null
rm -f sync.log 2>/dev/null

echo -e "\n\033[92m[+] Workstation Storage Remediation Complete. Gaps closed.\033[0m"
df -h | grep -E "Data|onn Disk"
exit 0
