#!/bin/sh
set -eu
umask 077
dir=${BACKUP_DIR:-backups}
mkdir -p "$dir"
file="$dir/rrex-$(date -u +%Y%m%dT%H%M%SZ)-$$.dump"
pg_dump -Fc --no-acl --no-owner -d "${PGDATABASE:-rrex}" -f "$file.part"
pg_restore -l "$file.part" >/dev/null
mv "$file.part" "$file"
printf '%s\n' "$file"
