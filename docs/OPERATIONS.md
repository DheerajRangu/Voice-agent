# Local operations and release checklist

This build is for fictional simulations. The Compose definition is a local deployment candidate. It has passed YAML parsing only. No live provider, TLS endpoint or physical device was used.

## Docker sandbox

With Docker Compose installed, run from the repository root in one shell. Keep these values in a private environment file or local secret store between runs. Changing DB_PASSWORD after initializing a volume requires a separate database credential rotation. Do not overwrite an existing environment file or share rendered Compose output.

```sh
export DB_PASSWORD=$(openssl rand -hex 32)
export APP_PASSWORD=$(openssl rand -hex 32)
export METRICS_TOKEN=$(openssl rand -hex 32)
docker compose config --quiet
docker compose up --build -d
docker compose ps -a
curl -fsS http://localhost:8080/api/health
```

Use exactly http://localhost:8080 for browser origin checks. Only the web port binds to loopback. Caddy serves the built SPA and proxies HTTP streams and WebSockets. PostgreSQL uses a separate data volume. A one-shot job applies migrations and grants the API role data access. The runtime has no migration credentials. The sandbox does not include Ollama, Whisper weights or macOS speech tools. Select Scripted demo and text input for a first smoke test. Verify registration, workspace switching, a fictional sample, WebSocket updates and CSV export. Stop with `docker compose down`. Keep volumes for subsequent runs.

## Monitoring and checks

GET /api/livez checks process response. GET /api/health reads a migrated column from PostgreSQL. A failed readiness check should take the instance out of service. Check migration status, database connectivity and pool exhaustion before restart.

GET /internal/metrics on the private API port needs an Authorization header with Bearer followed by METRICS_TOKEN. It returns 404 when unconfigured or unauthorized. The web proxy blocks this path. Collect counters per worker. Track 5xx rates, 429 spikes and response-start time. Restarts reset counters and streaming duration is excluded. No collector or alert delivery is configured.

With the README development servers running and Chrome installed, run the following.

```sh
backend/.venv/bin/python backend/load_check.py
node frontend/runtime.cjs
```

The load smoke test uses five clients for 100 readiness requests. Before release, run sustained authenticated workloads against a separate staging database, including concurrent WebSockets, retrieval, speech inference, interrupted streams and report queries. Track error rate, p95, memory, connection pool saturation and model latency.

## Backup and recovery

For the local PostgreSQL socket and isolated test database, run from the repository root.

```sh
export PGHOST="$PWD/backend/.pgdata" PGDATABASE=rrex_test
archive=$(sh ops/backup.sh) && sh ops/recovery.sh "$archive"
```

The dump script writes a private custom-format archive and validates its table of contents before renaming. The drill restores a trusted dump into a new scratch database, checks schema revision presence and membership references, reports aggregate counts, then drops only that scratch database. Compare revision and counts with a quiet source before accepting recovery. It requires PostgreSQL client tools, database creation privileges and matching extensions.

For the Docker sandbox, opt in to daily dumps with `docker compose --profile backups up -d backup`. Inspect `docker compose logs backup` for the completed archive path. Verify the archive volume is writable by postgres. Use `docker compose exec backup sh /ops/recovery.sh /var/lib/postgresql/data/ARCHIVE.dump` with the actual archive name. Backups share the host and are unencrypted. Monitor available disk and backup age. Retention and offsite copies are manual. Before handling customer data, implement encrypted offsite backups, access review, key recovery and tested retention. Set recovery targets and practice cutover with writes stopped, sessions invalidated and the original database retained for rollback.

## Release blockers

- Verify the Linux images, migrations, role grants, backup job and proxy on a Docker host. Pin reviewed image digests and scan dependencies.
- Configure HTTPS, exact APP_ORIGIN and COOKIE_SECURE=1 together. Keep internal services private. The local proxy shares one API rate-limit bucket across clients. Add trusted edge limits and shared enforcement before scaling. Verify HTTP and WebSocket origin rejection through that edge.
- Complete independent authorization and privacy review, retention and deletion controls, audit coverage, account recovery and provider webhook verification before enabling any external contact. Carrier calls, recording and payments remain disabled.
- Test on physical iOS Safari and Android Chrome with fictional data over a trusted secure origin. Check microphone grant, denial and revocation, mute, interruption, audio routing, screen lock and resume, network loss, text fallback, keyboard overlap and reduced motion. Record device, OS, browser and results. Desktop viewport checks cover layout only.
