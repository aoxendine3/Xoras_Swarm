#!/bin/bash

# Project Aegis: Autonomous Edge Firewall
# This script reads the Oracle blacklist and injects the IPs into the macOS pf kernel.

BLACKLIST_FILE="/Users/ajoxendine68/Documents/GitHub/Active/nexus-orchestrator/infrastructure/sandbox/vault/blacklist.txt"
AEGIS_RULE_FILE="/tmp/aegis_pf.conf"

echo "[*] Initializing Project Aegis..."

# Ensure we have root privileges
if [ "$EUID" -ne 0 ]; then
  echo "[!] ERROR: Project Aegis modifies the kernel firewall. It must be run with sudo."
  echo "Usage: sudo ./aegis_firewall.sh"
  exit 1
fi

if [ ! -f "$BLACKLIST_FILE" ]; then
    echo "[!] Blacklist not found. Waiting for Oracle to generate intelligence..."
    exit 1
fi

echo "[*] Constructing dynamic kernel ruleset..."
# We create a specific rule file that blocks incoming and outgoing traffic from the blacklisted IPs
echo "table <aegis_blocks> persist file \"$BLACKLIST_FILE\"" > $AEGIS_RULE_FILE
echo "block drop in log quick from <aegis_blocks> to any" >> $AEGIS_RULE_FILE
echo "block drop out log quick from any to <aegis_blocks>" >> $AEGIS_RULE_FILE

echo "[*] Injecting Aegis blocks into pf (Packet Filter)..."
# Load the Apple default rules AND our custom Aegis rules
# Note: we use `pfctl -E` to ensure the firewall is enabled, and `-f` to load.
# To merge rules safely without destroying Apple's default, we load /etc/pf.conf and then our anchor.
# For a raw edge block, loading this directly as a supplementary ruleset works.

# Create an anchor for Aegis in the main pf configuration if it doesn't exist
if ! grep -q "anchor \"aegis\"" /etc/pf.conf; then
    echo "[!] Adding Aegis anchor to /etc/pf.conf..."
    echo "anchor \"aegis\"" >> /etc/pf.conf
    echo "load anchor \"aegis\" from \"$AEGIS_RULE_FILE\"" >> /etc/pf.conf
fi

# Reload the firewall
pfctl -f /etc/pf.conf
pfctl -E

echo "[*] Project Aegis Online. The following hostile IPs are now completely black-holed at the edge:"
cat $BLACKLIST_FILE
echo ""
echo "[*] The perimeter is secure."
