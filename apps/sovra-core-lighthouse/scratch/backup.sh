#!/bin/bash
# High-Speed Sequential Block-Write Stream Archive
# Bypasses FAT32 latency and splits into 3.5 GB parts safely.

mkdir -p "/Volumes/onn Disk/xoras_archives"

# Terminate any hung split/tar/dd/gzip processes first
pkill -f "xoras_backup_gz" || true
pkill -f "dd obs=4m" || true

echo "Starting sequential block-write stream backup..."
tar -cf - -C "/Users/ajoxendine68/Documents/GitHub" project XORAS_INTEGRITY_CORE XORAS_INTEGRITY_CORE_ARCHIVED | \
gzip -1 | \
dd obs=4m | \
split -b 3500m - "/Volumes/onn Disk/xoras_archives/xoras_backup_gz.part_"

echo "Sequential stream archive complete."
