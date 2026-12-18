#!/bin/sh
# Run from repository root. Disposable development environment, separate from main accounts.
set -eu
host=${1:-$(ipconfig getifaddr en0)}
test -f frontend/dist/index.html
sh backend/local-db.sh
sock="$PWD/backend/.pgdata"
if ! psql -h "$sock" -d postgres -Atc 'select datname from pg_database' | grep -qx rrex_mobile; then
  createdb -h "$sock" rrex_mobile
fi
export DATABASE_URL="$(cd backend && .venv/bin/python -c 'from sqlalchemy import URL;import os;print(URL.create("postgresql+psycopg",database="rrex_mobile",query={"host":os.getcwd()+"/.pgdata"}))')"
export APP_ORIGIN="https://$host:4443" COOKIE_SECURE=1
(cd backend && .venv/bin/alembic upgrade head)
(cd backend && exec env -i HOME="$HOME" PATH="$PATH" DATABASE_URL="$DATABASE_URL" APP_ORIGIN="$APP_ORIGIN" COOKIE_SECURE=1 .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8027 --no-access-log) &
api=$!
trap 'kill "$api" 2>/dev/null || true' EXIT
sleep 2
kill -0 "$api"
RREX_MOBILE_ISOLATED=1 sh ops/mobile.sh "$host"
