#!/usr/bin/env bash
# Chaos Club: one-time setup of the game server on an Oracle Cloud Always Free VM (Ubuntu 22.04 / 24.04, Arm or AMD).
# Run it on the VM as the 'ubuntu' user:
#   curl -fsSL https://raw.githubusercontent.com/yash09vedak-droid/gravity-kart/main/deploy/oracle/setup.sh | bash
# Optional: your own free name instead of <ip>.sslip.io, e.g.  DOMAIN=chaosclub.duckdns.org bash setup.sh
# What it does: swap space, Node 22, the game from GitHub, a 'chaos-club' service that restarts by itself,
# Caddy for https (free certificate), opens ports 80/443 in the VM's own firewall, and checks GitHub every
# 3 minutes so a 'git push' updates the server by itself (like Render's auto-deploy).
set -euo pipefail
REPO=https://github.com/yash09vedak-droid/gravity-kart.git
APP=/home/ubuntu/gravity-kart
say() { printf '\n\033[1;32m== %s\033[0m\n' "$*"; }

say "1/7 Swap space (the build needs more memory than the small VM has)"
if ! swapon --show | grep -q /swapfile; then
  sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile >/dev/null && sudo swapon /swapfile
  grep -q /swapfile /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

say "2/7 Packages: git, Node 22, Caddy, firewall tools"
sudo apt-get update -y
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y git curl ca-certificates gnupg iptables-persistent
if ! sudo DEBIAN_FRONTEND=noninteractive apt-get install -y caddy; then # not in every Ubuntu version: use Caddy's own package list
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  sudo apt-get update -y && sudo DEBIAN_FRONTEND=noninteractive apt-get install -y caddy
fi
if ! node -v 2>/dev/null | grep -q '^v22'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y nodejs
fi
node -v

say "3/7 The game from GitHub"
if [ -d "$APP/.git" ]; then git -C "$APP" fetch -q origin main && git -C "$APP" reset -q --hard origin/main
else git clone -q "$REPO" "$APP"; fi
cd "$APP" && npm ci --include=dev --no-audit --no-fund && npm run build

say "4/7 The game service (starts at boot, restarts if it crashes)"
sudo tee /etc/systemd/system/chaos-club.service >/dev/null <<UNIT
[Unit]
Description=Chaos Club game server
After=network-online.target
Wants=network-online.target

[Service]
User=ubuntu
WorkingDirectory=$APP
Environment=PORT=8787
Environment=NODE_ENV=production
EnvironmentFile=-/etc/chaos-club.env
ExecStart=/usr/bin/node server/index.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload && sudo systemctl enable --now chaos-club && sudo systemctl restart chaos-club

say "5/7 Firewall on the VM: allow web traffic (ports 80 and 443)"
for p in 80 443; do
  sudo iptables -C INPUT -p tcp --dport $p -m conntrack --ctstate NEW -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 1 -p tcp --dport $p -m conntrack --ctstate NEW -j ACCEPT
done
sudo netfilter-persistent save >/dev/null

say "6/7 https with Caddy"
IP=$(curl -fsS https://api.ipify.org || curl -fsS https://ifconfig.me)
DOMAIN=${DOMAIN:-${IP//./-}.sslip.io}
sudo tee /etc/caddy/Caddyfile >/dev/null <<CADDY
$DOMAIN {
	encode zstd gzip
	reverse_proxy localhost:8787
}
CADDY
sudo systemctl enable caddy >/dev/null 2>&1 || true
sudo systemctl reload caddy || sudo systemctl restart caddy
echo "$DOMAIN" | sudo tee /etc/chaos-club.domain >/dev/null

say "7/7 Auto-update from GitHub every 3 minutes"
sudo install -m 755 "$APP/deploy/oracle/update.sh" /usr/local/bin/chaos-club-update
sudo tee /etc/systemd/system/chaos-club-update.service >/dev/null <<UNIT
[Unit]
Description=Chaos Club: pull the latest game from GitHub and restart if it changed
[Service]
Type=oneshot
ExecStart=/usr/local/bin/chaos-club-update
UNIT
sudo tee /etc/systemd/system/chaos-club-update.timer >/dev/null <<UNIT
[Unit]
Description=Check GitHub for a new Chaos Club version every 3 minutes
[Timer]
OnBootSec=2min
OnUnitActiveSec=3min
[Install]
WantedBy=timers.target
UNIT
sudo systemctl daemon-reload && sudo systemctl enable --now chaos-club-update.timer

sleep 3
if curl -fsS -o /dev/null http://localhost:8787/; then say "Game server is running"; else echo "!! The game server did not answer. Look at: sudo journalctl -u chaos-club -n 50"; fi
say "Done. Open:  https://$DOMAIN   (the first visit can take a minute while the certificate is issued)"
