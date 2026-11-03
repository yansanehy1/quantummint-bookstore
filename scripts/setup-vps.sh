#!/bin/bash

# Quantummint Bookstore - Hostinger VPS Setup Script
# Target OS: Ubuntu 22.04 / 24.04 LTS

set -e

echo "🚀 Starting Quantummint Bookstore VPS Setup..."

# 1. Update System
echo "🔄 Updating system packages..."
sudo apt update && sudo apt upgrade -y

# 2. Install Essential Tools
echo "🛠 Installing essential tools (Git, Curl, Build-essential)..."
sudo apt install -y git curl build-essential wget

# 3. Install Node.js (LTS)
echo "📦 Installing Node.js 20.x..."
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# 4. Install PostgreSQL
echo "🐘 Installing PostgreSQL..."
sudo apt install -y postgresql postgresql-contrib
sudo systemctl start postgresql
sudo systemctl enable postgresql

# 5. Install FFmpeg (Critical for DRM/Opus)
echo "🎵 Installing FFmpeg with libopus support..."
sudo apt install -y ffmpeg

# 6. Install Redis (For heartbeats and session caching)
echo "💾 Installing Redis..."
sudo apt install -y redis-server
sudo systemctl start redis-server
sudo systemctl enable redis-server

# 7. Install PM2 (Process Manager for Node.js)
echo "🏃 Installing PM2..."
sudo npm install -g pm2

# 8. Configure Firewall (UFW)
echo "🛡 Configuring Firewall..."
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 3000/tcp # Core API
sudo ufw --force enable

# 9. Create Project Directories
echo "📂 Creating storage directories..."
mkdir -p ~/quantummint-bookstore/storage/books
mkdir -p ~/quantummint-bookstore/storage/hls
mkdir -p ~/quantummint-bookstore/uploads

# 10. Summary
echo "✅ Setup Complete!"
echo "--------------------------------------------------"
echo "Next Steps:"
echo "1. Switch to postgres user: sudo -i -u postgres"
echo "2. Create database: createdb quantummint_db"
echo "3. Clone your repo and run 'npm install'"
echo "4. Configure your .env file"
echo "--------------------------------------------------"
