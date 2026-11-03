#!/bin/bash

# Quantummint Bookstore - Production Deployment & Nginx Setup
# Domain: api.quantummint.net
# Port: 3000

set -e

DOMAIN="api.quantummint.net"
EMAIL="admin@quantummint.net"
EMAIL="admin@quantummint.net"
PROJECT_DIR="/var/www/$DOMAIN"

echo "🚀 Starting Production Deployment for $DOMAIN..."

# 1. Install Nginx
echo "🌐 Installing Nginx..."
sudo apt update
sudo apt install -y nginx

# 2. Configure Nginx Reverse Proxy
echo "⚙️ Configuring Nginx reverse proxy..."
sudo tee /etc/nginx/sites-available/quantummint > /dev/null <<EOF
server {
    listen 80;
    server_name $DOMAIN;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_cache_bypass \$http_upgrade;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    # HLS Segments Caching
    location /v1/player/hls/ {
        proxy_pass http://localhost:3000;
        expires 1d;
        add_header Cache-Control "public, no-transform";
    }

    # Deny access to .env files
    location ~ /\.env {
        deny all;
    }
}
EOF

# 3. Enable Site and Restart Nginx
echo "🔄 Enabling site configuration..."
sudo ln -sf /etc/nginx/sites-available/quantummint /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl restart nginx

# 4. SSL Setup with Let's Encrypt
echo "🔐 Setting up SSL with Certbot..."
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d $DOMAIN --non-interactive --agree-tos -m $EMAIL

# 5. Final Checks
echo "✅ Nginx and SSL setup complete!"
echo "Your API should now be reachable at https://$DOMAIN"
echo "--------------------------------------------------"
echo "Ensure your Node.js app is running on port 3000 via PM2:"
echo "cd $PROJECT_DIR && pm2 start server.js --name quantummint-api"
echo "--------------------------------------------------"
