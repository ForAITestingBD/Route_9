#!/usr/bin/env bash
# Nightly logical backup for the Aristo Route database.
#
# Required: SUPABASE_DB_URL (session pooler/direct URL with sslmode=require), BACKUP_DIR.
# Optional: BACKUP_RETAIN_DAYS (default 14), BACKUP_PASSPHRASE (encrypts with age if available).
#
# The dump contains personal data (names, phones). Keep BACKUP_DIR on encrypted storage and never
# commit it. Test a restore before relying on it.
set -euo pipefail

: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL (never commit it)}"
: "${BACKUP_DIR:?Set BACKUP_DIR to a private directory}"

command -v pg_dump >/dev/null 2>&1 || {
  echo "pg_dump is required (install postgresql-client)." >&2
  exit 1
}

umask 077
mkdir -p "$BACKUP_DIR"

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
dump="$BACKUP_DIR/aristo-route-$stamp.dump"

echo "→ dumping database to $dump"
pg_dump "$SUPABASE_DB_URL" \
  --no-owner \
  --no-privileges \
  --format=custom \
  --file "$dump"

if [[ -n "${BACKUP_PASSPHRASE:-}" ]]; then
  if command -v age >/dev/null 2>&1; then
    echo "→ encrypting with age"
    age --passphrase --output "$dump.age" "$dump" <<<"$BACKUP_PASSPHRASE"
    rm -f "$dump"
    dump="$dump.age"
  else
    echo "! BACKUP_PASSPHRASE set but age is not installed; leaving dump unencrypted." >&2
  fi
fi

sha256sum "$dump" > "$dump.sha256"
chmod 600 "$dump" "$dump.sha256"
echo "✓ backup complete: $dump"

retain="${BACKUP_RETAIN_DAYS:-14}"
find "$BACKUP_DIR" -type f -name 'aristo-route-*' -mtime "+$retain" -print -delete || true
echo "✓ removed backups older than $retain days"
