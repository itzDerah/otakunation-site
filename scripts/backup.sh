#!/usr/bin/env bash
# Daily backup of the Otakunation database + uploads. Run as root (systemd timer).
set -euo pipefail

BACKUP_DIR="${OTK_BACKUP_DIR:-/var/backups/otakunation}"
DATA_DIR="${OTK_DATA_DIR:-/var/lib/otakunation}"
DB="$DATA_DIR/db.sqlite"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
RETAIN_DAYS="${OTK_BACKUP_RETAIN_DAYS:-14}"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

if [ -f "$DB" ]; then
  python3 - "$DB" "$BACKUP_DIR/db-$STAMP.sqlite" <<'PY'
import sqlite3, sys
src = sqlite3.connect(sys.argv[1])
dst = sqlite3.connect(sys.argv[2])
src.backup(dst)
dst.close()
src.close()
PY
  chmod 600 "$BACKUP_DIR/db-$STAMP.sqlite"
fi

if [ -d "$DATA_DIR/uploads" ]; then
  tar -C "$DATA_DIR" -czf "$BACKUP_DIR/uploads-$STAMP.tar.gz" uploads
  chmod 600 "$BACKUP_DIR/uploads-$STAMP.tar.gz"
fi

find "$BACKUP_DIR" -type f -mtime "+$RETAIN_DAYS" -delete
echo "backup complete: $BACKUP_DIR ($STAMP)"
