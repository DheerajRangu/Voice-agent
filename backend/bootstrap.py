"""Compose migration job for the dedicated sandbox database."""

import os
from alembic import command
from alembic.config import Config
import psycopg
from psycopg import sql

command.upgrade(Config("alembic.ini"), "head")
with psycopg.connect(
    os.environ["DATABASE_URL"].replace("postgresql+psycopg:", "postgresql:")
) as db:
    if not db.execute("SELECT 1 FROM pg_roles WHERE rolname='rrex_app'").fetchone():
        db.execute("CREATE ROLE rrex_app LOGIN")
    db.execute(
        sql.SQL("ALTER ROLE rrex_app PASSWORD {}").format(
            sql.Literal(os.environ["APP_PASSWORD"])
        )
    )
    db.execute("REVOKE CREATE ON SCHEMA public FROM PUBLIC")
    db.execute("GRANT USAGE ON SCHEMA public TO rrex_app")
    db.execute(
        "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO rrex_app"
    )
    db.execute("REVOKE ALL ON alembic_version FROM rrex_app")
    db.execute("GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO rrex_app")
