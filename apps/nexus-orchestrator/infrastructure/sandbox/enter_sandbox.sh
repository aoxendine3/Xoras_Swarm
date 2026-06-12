#!/bin/bash

echo "[*] Initializing Tar Pit Honeypot Sensor..."
docker compose -f docker-compose.sandbox.yml up -d

echo "[*] Sensor deployed successfully."
echo "[*] SSH Honeypot listening on Host Port 2222"
echo "[*] Telnet Honeypot listening on Host Port 2223"
echo "[*] All attacker keystrokes, commands, and passwords will be saved to: ./vault/logs/cowrie.json"
echo "[*] All dropped malware will be quarantined in: ./vault/downloads"
echo ""
echo "To monitor incoming attacks in real-time, run:"
echo "tail -f vault/logs/cowrie.log"
