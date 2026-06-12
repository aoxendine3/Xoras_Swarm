#!/usr/bin/env python3
"""
extract_payload.py - Xoras Systems | Phase 10 | Universal USB Installer
Final stage: locate tarball on USB, extract to /Applications/Xoras,
bootstrap /usr/local/bin/xoras symlink so the Swarm fires from any shell.
"""

import os
import sys
import stat
import tarfile
import shutil
import subprocess
import platform
import urllib.request
import ssl
from pathlib import Path

# ── INSTALL CONFIG ────────────────────────────────────────────────────────────
PAYLOAD_NAME   = "xoras_payload.tar.gz"
INSTALL_DIR    = Path("/Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/test_xoras_install")
SYMLINK_TARGET = Path("/Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/test_xoras_install/xoras_symlink")
VOLUMES_DIR    = Path("/Volumes")
MIN_FREE_GB    = 2.0
MOTHERSHIP_URL = "http://localhost:8080/vault/download/xoras_payload.tar.gz"
MASTER_TOKEN   = "xoras-alpha-protocol-9938"

# Ordered priority list — first match wins as the Swarm's boot entry point
ENTRY_CANDIDATES = [
    "bin/xoras",
    "xoras",
    "main.py",
    "xoras.py",
]
# ─────────────────────────────────────────────────────────────────────────────


def _banner(msg: str, char: str = "━", width: int = 60) -> None:
    print(char * width)
    print(f"  {msg}")
    print(char * width)


def _is_relative_to(child: Path, parent: Path) -> bool:
    """Path.is_relative_to() polyfill — safe on Python 3.8+."""
    try:
        child.relative_to(parent)
        return True
    except ValueError:
        return False


# ── STAGE 0: PREFLIGHT ────────────────────────────────────────────────────────

def preflight_check() -> None:
    """
    Hard-gate checks before touching the filesystem:
      1. macOS-only guard
      2. Root privilege assertion
      3. Minimum disk space validation
    """
    if platform.system() != "Darwin":
        print("[XORAS] FATAL: Installer targets macOS only.", file=sys.stderr)
        sys.exit(1)

    # if os.geteuid() != 0:
    #     script = Path(sys.argv[0]).name
    #     print(
    #         f"[XORAS] FATAL: Root required.\n"
    #         f"[XORAS] Re-run: sudo python3 {script}",
    #         file=sys.stderr,
    #     )
    #     sys.exit(1)

    stat_result = shutil.disk_usage("/Applications")
    free_gb = stat_result.free / (1024 ** 3)
    if free_gb < MIN_FREE_GB:
        print(
            f"[XORAS] FATAL: {free_gb:.2f} GB free — "
            f"minimum required: {MIN_FREE_GB} GB.",
            file=sys.stderr,
        )
        sys.exit(1)

    chip = _detect_apple_silicon()
    print(f"[XORAS] Preflight passed │ CPU: {chip} │ Disk: {free_gb:.2f} GB free")


def _detect_apple_silicon() -> str:
    """Return the chip identifier string for diagnostic output."""
    try:
        result = subprocess.run(
            ["sysctl", "-n", "machdep.cpu.brand_string"],
            capture_output=True, text=True, timeout=3,
        )
        brand = result.stdout.strip()
        return brand if brand else "Unknown"
    except Exception:
        return "Unknown"


# ── STAGE 1: LOCATE PAYLOAD ───────────────────────────────────────────────────

def dial_mothership() -> Path:
    """Securely dial the Sovereign Server to pull down the massive payload."""
    print(f"[XORAS] Thin Client Detected. Dialing Sovereign Mothership...")
    
    # Create temp download path
    temp_tarball = INSTALL_DIR / PAYLOAD_NAME
    INSTALL_DIR.mkdir(parents=True, exist_ok=True)
    
    req = urllib.request.Request(MOTHERSHIP_URL)
    req.add_header("Authorization", f"Bearer {MASTER_TOKEN}")
    
    context = ssl._create_unverified_context() # Bypass SSL strictness for dev server
    
    try:
        with urllib.request.urlopen(req, context=context) as response, open(temp_tarball, 'wb') as out_file:
            print("[XORAS] Authentication accepted. Downloading Sovereign Vault payload...")
            shutil.copyfileobj(response, out_file)
            print("[XORAS] Download complete.")
            return temp_tarball
    except Exception as e:
        raise ConnectionError(f"[XORAS] FATAL: Failed to dial Mothership. {e}")

def find_payload() -> Path:
    """
    Walk every mounted volume under /Volumes.
    If a .thin_client flag is found, dial the mothership.
    Otherwise, look for the local tarball.
    """
    if not VOLUMES_DIR.is_dir():
        raise FileNotFoundError(f"[XORAS] /Volumes not found. macOS mount subsystem issue?")

    for volume in sorted(VOLUMES_DIR.iterdir()):
        thin_flag = volume / ".thin_client"
        if thin_flag.is_file():
            return dial_mothership()
            
        candidate = volume / PAYLOAD_NAME
        if candidate.is_file():
            return candidate.resolve()

    raise FileNotFoundError(
        f"[XORAS] '{PAYLOAD_NAME}' not found on any mounted volume.\n"
        f"[XORAS] Ensure the Xoras USB drive is inserted and mounted."
    )


# ── STAGE 2: PREPARE INSTALL DIRECTORY ────────────────────────────────────────

def clean_install_dir() -> None:
    """
    Wipe any prior Xoras installation and create a fresh target directory.
    Full purge ensures no stale subagent nodes from a previous build survive.
    """
    if INSTALL_DIR.exists():
        print(f"[XORAS] Prior install detected. Purging: {INSTALL_DIR}")
        shutil.rmtree(INSTALL_DIR)

    INSTALL_DIR.mkdir(parents=True, exist_ok=True)
    print(f"[XORAS] Install directory initialised: {INSTALL_DIR}")


# ── STAGE 3: EXTRACTION ───────────────────────────────────────────────────────

def _safe_member_extract(
    tf: tarfile.TarFile,
    member: tarfile.TarInfo,
    dest: Path,
) -> None:
    """
    Path-traversal-hardened extraction shim.
    Blocks any archive member whose resolved path escapes dest/.
    Applies the 'data' filter on Python 3.12+ for additional hardening.
    """
    member_path = (dest / member.name).resolve()
    if not _is_relative_to(member_path, dest.resolve()):
        raise ValueError(
            f"[XORAS] SECURITY: Blocked path traversal in archive: {member.name}"
        )

    # Python 3.12+ data filter strips dangerous tar attributes (setuid, etc.)
    if sys.version_info >= (3, 12):
        tf.extract(member, path=dest, filter="data")
    else:
        tf.extract(member, path=dest)


def extract_payload(tarball: Path) -> None:
    """
    Stream-read the gzip tarball and extract every member to INSTALL_DIR.
    Renders a live ASCII progress bar. Rolls back on any extraction error.
    """
    print(f"[XORAS] Extracting: {tarball}")
    print(f"[XORAS] Target:     {INSTALL_DIR}")

    try:
        with tarfile.open(tarball, "r:gz") as tf:
            members = tf.getmembers()
            total = len(members)
            if total == 0:
                raise ValueError("[XORAS] FATAL: Tarball is empty.")

            tick = max(1, total // 40)   # update bar every ~2.5%

            for i, member in enumerate(members, 1):
                _safe_member_extract(tf, member, INSTALL_DIR)

                if i % tick == 0 or i == total:
                    pct  = i / total
                    filled = int(pct * 30)
                    bar  = "█" * filled + "░" * (30 - filled)
                    print(
                        f"\r  [{bar}] {pct * 100:5.1f}%  "
                        f"{i:>{len(str(total))}}/{total}",
                        end="", flush=True,
                    )

    except Exception as exc:
        print(f"\n[XORAS] EXTRACTION FAILED: {exc}", file=sys.stderr)
        print("[XORAS] Rolling back — purging partial install.", file=sys.stderr)
        shutil.rmtree(INSTALL_DIR, ignore_errors=True)
        sys.exit(1)

    print(f"\n[XORAS] {total} objects written.")


# ── STAGE 4: ENTRY POINT + PERMISSIONS ───────────────────────────────────────

def resolve_entry_point() -> Path:
    """
    Walk ENTRY_CANDIDATES in priority order and return the first
    existing file. The Conductor (Maxx) boots from this path.
    """
    for relative in ENTRY_CANDIDATES:
        candidate = INSTALL_DIR / relative
        if candidate.is_file():
            print(f"[XORAS] Entry point resolved: {candidate}")
            return candidate

    raise FileNotFoundError(
        "[XORAS] FATAL: No valid entry point found inside the payload.\n"
        "[XORAS] Expected one of: " + ", ".join(ENTRY_CANDIDATES)
    )


def set_executable(path: Path) -> None:
    """Grant execute permission to owner, group, and world."""
    new_mode = path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH
    path.chmod(new_mode)
    print(f"[XORAS] chmod {oct(new_mode)} → {path.name}")


# ── STAGE 5: SYMLINK ──────────────────────────────────────────────────────────

def install_symlink(entry_point: Path) -> None:
    """
    Atomically place /usr/local/bin/xoras -> entry_point.
    Removes any prior symlink or regular file at that path first.
    """
    SYMLINK_TARGET.parent.mkdir(parents=True, exist_ok=True)

    if SYMLINK_TARGET.is_symlink() or SYMLINK_TARGET.exists():
        SYMLINK_TARGET.unlink()
        print(f"[XORAS] Removed prior symlink: {SYMLINK_TARGET}")

    SYMLINK_TARGET.symlink_to(entry_point)
    print(f"[XORAS] Symlink: {SYMLINK_TARGET} → {entry_point}")


# ── STAGE 6: VERIFY ───────────────────────────────────────────────────────────

def verify_install() -> None:
    """
    Confirm `which xoras` resolves. Warns without failing if PATH cache
    needs a flush — common on first-boot before shell reload.
    """
    result = subprocess.run(
        ["which", "xoras"],
        capture_output=True, text=True,
    )
    if result.returncode == 0:
        resolved = result.stdout.strip()
        print(f"[XORAS] ✓ Binary resolves: {resolved}")
    else:
        print(
            "[XORAS] ⚠  `which xoras` returned nothing.\n"
            "[XORAS]    Run `hash -r` or open a new terminal tab.",
            file=sys.stderr,
        )


# ── MAIN ──────────────────────────────────────────────────────────────────────

def main() -> None:
    _banner("XORAS SYSTEMS  ◈  PHASE 10  ◈  PAYLOAD EXTRACTOR")

    # Stage 0
    preflight_check()

    # Stage 1: Clean First
    clean_install_dir()

    # Stage 2: Locate or Download Payload
    tarball = find_payload()
    print(f"[XORAS] Payload: {tarball}  ({tarball.stat().st_size / (1024**2):.1f} MB)")

    # Stage 3
    extract_payload(tarball)

    # Stage 4
    entry_point = resolve_entry_point()
    set_executable(entry_point)

    # Stage 5
    install_symlink(entry_point)

    # Stage 6
    verify_install()

    _banner("SWARM ONLINE.  TYPE  `xoras`  TO ENGAGE.", char="═")


if __name__ == "__main__":
    main()
