#!/usr/bin/env bash
# Chaos Club: run by the chaos-club-update timer every 3 minutes (as root). If GitHub main has a new commit:
# pull it, install, build, restart the game. If the build fails, the server keeps running the old build.
set -uo pipefail
APP=/home/ubuntu/gravity-kart
as() { sudo -u ubuntu -H bash -c "cd '$APP' && $*"; }
as "git fetch -q origin main" || exit 0
TARGET=$(as 'git rev-parse origin/main')
[ "$(as 'git rev-parse HEAD')" = "$TARGET" ] && exit 0
FAILED=/var/lib/chaos-club-failed   # a commit whose build failed is not tried again (push a fix to move on)
[ -f "$FAILED" ] && [ "$(cat "$FAILED")" = "$TARGET" ] && exit 0
OLD=$(as 'git rev-parse --short HEAD')
as "git reset -q --hard origin/main"
NEW=$(as 'git rev-parse --short HEAD')
echo "Chaos Club: updating $OLD -> $NEW"
# keep the deploy scripts themselves up to date too
install -m 755 "$APP/deploy/oracle/update.sh" /usr/local/bin/chaos-club-update
if as "npm ci --include=dev --no-audit --no-fund && npm run build"; then
  systemctl restart chaos-club && echo "Chaos Club: now running $NEW"
else
  echo "$TARGET" > "$FAILED"
  echo "Chaos Club: build of $NEW FAILED, going back to $OLD"; as "git reset -q --hard $OLD && npm ci --include=dev --no-audit --no-fund && npm run build"
fi
