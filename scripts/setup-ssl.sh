#!/bin/bash

# SSL Setup Script for WatchP
# This script sets up SSL certificates using Let's Encrypt

set -e

# Configuration
DOMAIN="watchp.com"
EMAIL="admin@watchp.com"
WEBROOT="/var/www/html"

echo "🔒 Setting up SSL certificates for $DOMAIN"

# Check if running as root
if [[ $EUID -ne 0 ]]; then
   echo "This script must be run as root" 
   exit 1
fi

# Update system
echo "📦 Updating system packages..."
apt-get update -y

# Install required packages
echo "📦 Installing required packages..."
apt-get install -y nginx certbot python3-certbot-nginx ufw curl

# Create nginx user if it doesn't exist
if ! id "nginx" &>/dev/null; then
    useradd -r -s /bin/false nginx
fi

# Create web directory
mkdir -p $WEBROOT
chown -R nginx:nginx $WEBROOT

# Basic nginx configuration for certificate verification
cat > /etc/nginx/sites-available/default << EOF
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name $DOMAIN www.$DOMAIN;
    
    root $WEBROOT;
    index index.html;
    
    location /.well-known/acme-challenge/ {
        root $WEBROOT;
        try_files \$uri =404;
    }
    
    location / {
        return 301 https://\$server_name\$request_uri;
    }
}
EOF

# Test nginx configuration
echo "🔧 Testing nginx configuration..."
nginx -t

# Start nginx
echo "🚀 Starting nginx..."
systemctl enable nginx
systemctl restart nginx

# Configure firewall
echo "🔥 Configuring firewall..."
ufw --force enable
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 3000/tcp  # SpacetimeDB
ufw allow 3001/tcp  # Auth server
ufw reload

# Obtain SSL certificate
echo "🔐 Obtaining SSL certificate..."
certbot certonly \
    --webroot \
    --webroot-path=$WEBROOT \
    --email $EMAIL \
    --agree-tos \
    --no-eff-email \
    --domains $DOMAIN,www.$DOMAIN

# Generate strong DH parameters
echo "🔐 Generating DH parameters..."
if [ ! -f /etc/letsencrypt/ssl-dhparams.pem ]; then
    openssl dhparam -out /etc/letsencrypt/ssl-dhparams.pem 2048
fi

# Copy our nginx configuration
echo "🔧 Installing WatchP nginx configuration..."
cp /path/to/watchp/nginx.conf /etc/nginx/sites-available/watchp
ln -sf /etc/nginx/sites-available/watchp /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default

# Test configuration
nginx -t

# Reload nginx with SSL
echo "🔄 Reloading nginx with SSL configuration..."
systemctl reload nginx

# Set up auto-renewal
echo "🔄 Setting up certificate auto-renewal..."
cat > /etc/cron.d/certbot << EOF
# Certbot auto-renewal
0 12 * * * root test -x /usr/bin/certbot -a \! -d /run/systemd/system && perl -e 'sleep int(rand(43200))' && certbot -q renew --nginx
EOF

# Create monitoring script
cat > /usr/local/bin/ssl-check.sh << 'EOF'
#!/bin/bash
# SSL Certificate monitoring script

DOMAIN="watchp.com"
DAYS_BEFORE_EXPIRY=30

# Check certificate expiry
EXPIRY_DATE=$(openssl x509 -enddate -noout -in /etc/letsencrypt/live/$DOMAIN/cert.pem | cut -d= -f2)
EXPIRY_TIMESTAMP=$(date -d "$EXPIRY_DATE" +%s)
CURRENT_TIMESTAMP=$(date +%s)
DAYS_REMAINING=$(( ($EXPIRY_TIMESTAMP - $CURRENT_TIMESTAMP) / 86400 ))

echo "SSL Certificate Status for $DOMAIN:"
echo "Expires: $EXPIRY_DATE"
echo "Days remaining: $DAYS_REMAINING"

if [ $DAYS_REMAINING -lt $DAYS_BEFORE_EXPIRY ]; then
    echo "⚠️  Certificate expires in $DAYS_REMAINING days!"
    # Here you could add notification logic (email, webhook, etc.)
else
    echo "✅ Certificate is valid"
fi
EOF

chmod +x /usr/local/bin/ssl-check.sh

# Test SSL configuration
echo "🧪 Testing SSL configuration..."
sleep 5
curl -I https://$DOMAIN/ || echo "Note: Application not yet deployed"

# SSL Security test
echo "🛡️  Running SSL security test..."
curl -I https://$DOMAIN/ | grep -i "strict-transport-security" || echo "HSTS header will be added by nginx"

echo "✅ SSL setup complete!"
echo ""
echo "📋 Summary:"
echo "   • SSL certificates installed for $DOMAIN"
echo "   • Nginx configured with security headers"
echo "   • Auto-renewal set up via cron"
echo "   • Firewall configured"
echo "   • DH parameters generated"
echo ""
echo "🔧 Next steps:"
echo "   1. Deploy your WatchP application"
echo "   2. Update DNS to point to this server"
echo "   3. Test the application at https://$DOMAIN"
echo ""
echo "📊 Commands to remember:"
echo "   • Check SSL status: /usr/local/bin/ssl-check.sh"
echo "   • Test nginx config: nginx -t"
echo "   • Reload nginx: systemctl reload nginx"
echo "   • View certificates: certbot certificates"
echo "   • Manual renewal: certbot renew --nginx"
EOF