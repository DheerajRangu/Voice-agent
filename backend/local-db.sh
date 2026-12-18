#!/bin/sh
set -eu
cd "$(dirname "$0")"
dir="$PWD/.pgdata"
if [ ! -f "$dir/PG_VERSION" ]; then
  initdb -D "$dir" --auth-local=peer --auth-host=reject --encoding=UTF8 --locale=C
  printf "\nlisten_addresses = ''\nunix_socket_directories = '%s'\n" "$dir" >> "$dir/postgresql.conf"
fi
if ! pg_ctl -D "$dir" status >/dev/null; then
  pg_ctl -D "$dir" -l "$dir/server.log" start
fi
for db in rrex rrex_test; do
  if ! psql -h "$dir" -d postgres -Atc "select datname from pg_database" | grep -qx "$db"; then
    createdb -h "$dir" "$db"
  fi
done
