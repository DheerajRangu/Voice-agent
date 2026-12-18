#!/bin/sh
# Only trusted local dumps. No writes to the source database.
set -eu
archive=${1:?Supply a local pg_dump archive}
target="rrex_drill_$(date +%s)_$$"
createdb -T template0 "$target"
trap 'dropdb "$target"' EXIT
pg_restore --no-owner --no-acl --exit-on-error -d "$target" "$archive"
psql -X -v ON_ERROR_STOP=1 -d "$target" <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM alembic_version) THEN
    RAISE EXCEPTION 'Missing schema revision';
  END IF;
  IF EXISTS (SELECT 1 FROM memberships m LEFT JOIN users u ON m.uid=u.id WHERE u.id IS NULL) THEN
    RAISE EXCEPTION 'Broken memberships';
  END IF;
END $$;
SELECT version_num FROM alembic_version;
SELECT count(*) AS workspaces FROM organizations;
SELECT count(*) AS calls FROM call_sessions;
SELECT count(*) AS usage_events FROM usage_records;
SELECT count(*) AS invalid_members FROM memberships m LEFT JOIN users u ON m.uid=u.id WHERE u.id IS NULL;
SQL
