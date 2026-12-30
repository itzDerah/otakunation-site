#!/usr/bin/env bash
# Deploy the latest feature/homepage commit to this server.
# Usage (on the A1, as a user who owns /srv/apps/otakunation-site and can sudo):
#   bash scripts/deploy.sh
set -euo pipefail

APP_DIR="${OTK_APP_DIR:-/srv/apps/otakunation-site}"
cd "$APP_DIR"

git fetch origin feature/homepage
git checkout -q feature/homepage
git pull -q --ff-only origin feature/homepage

npm ci --no-audit --no-fund
npm run build

sudo systemctl restart otakunation
sleep 1
systemctl is-active otakunation >/dev/null

echo "deployed $(git rev-parse --short HEAD): $(git log -1 --format=%s)"
