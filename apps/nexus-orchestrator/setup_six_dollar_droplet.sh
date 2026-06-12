#!/bin/bash
# setup_six_dollar_droplet.sh
# Run this on a clean Ubuntu 22.04 / 24.04 server as root.

set -e

echo "=== 1. Allocating 2 GB Swap File (SSD Virtual Memory) ==="
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
echo "Swap file created and enabled."

echo "=== 2. Updating System Packages ==="
apt-get update && apt-get upgrade -y
apt-get install -y git curl python3-pip python3-venv apt-transport-https ca-certificates gnupg

echo "=== 3. Installing MongoDB ==="
curl -fsSL https://www.mongodb.org/static/pgp/server-7.0.asc | \
   gpg --dearmor -o /usr/share/keyrings/mongodb-server-7.0.gpg
echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | \
   tee /etc/apt/sources.list.d/mongodb-org-7.0.list
apt-get update
apt-get install -y mongodb-org
systemctl start mongod
systemctl enable mongod
echo "MongoDB installed and enabled."

echo "=== 4. Installing Docker & Docker Compose ==="
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  tee /etc/apt/sources.list.d/docker.list > /dev/null
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl start docker
systemctl enable docker
echo "Docker installed and enabled."

echo "=== 5. Cloning Nexus Orchestrator & Setup Virtualenv ==="
cd /opt
git clone https://github.com/ajoxendine68/nexus-orchestrator.git || echo "Repo already exists"
cd nexus-orchestrator/backend
python3 -m venv venv
./venv/bin/pip install --upgrade pip
./venv/bin/pip install -r requirements.txt

# Seed the MongoDB connection environment variables
cat <<EOF > .env
MONGO_URL="mongodb://localhost:27017"
DB_NAME="test_database"
ELEVENLABS_API_KEY="your-key"
GEMINI_API_KEY="your-key"
EOF

echo "=== 6. Creating Systemd Service for Orchestrator ==="
cat <<EOF > /etc/systemd/system/nexus-orchestrator.service
[Unit]
Description=Nexus Swarm Orchestrator FastAPI Daemon
After=network.target mongod.service docker.service

[Service]
User=root
WorkingDirectory=/opt/nexus-orchestrator/backend
ExecStart=/opt/nexus-orchestrator/backend/venv/bin/uvicorn server:app --host 0.0.0.0 --port 8000
Restart=always
RestartSec=5
Environment=PATH=/opt/nexus-orchestrator/backend/venv/bin:/usr/bin:/usr/local/bin

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl start nexus-orchestrator
systemctl enable nexus-orchestrator

echo "=== Setup Complete! Nexus Swarm Orchestrator is running on port 8000 ==="
