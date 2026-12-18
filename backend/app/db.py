import os
from pathlib import Path
import sqlalchemy as sa
from sqlalchemy.ext.asyncio import create_async_engine

local = sa.URL.create(
    "postgresql+psycopg",
    database="rrex",
    query={"host": str(Path(__file__).resolve().parents[1] / ".pgdata")},
)
url = os.getenv("DATABASE_URL") or local
engine = create_async_engine(url, pool_pre_ping=True)
metadata = sa.MetaData()


def table(name, *columns):
    return sa.Table(
        name,
        metadata,
        *columns,
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        )
    )


def pk():
    return sa.Column("id", sa.Integer, primary_key=True)


def ref(name, target):
    return sa.Column(
        name,
        sa.Integer,
        sa.ForeignKey(target + ".id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )


def string(name):
    return sa.Column(name, sa.Text, nullable=False)


def org():
    return ref("org", "organizations")


def expiry():
    return sa.Column("expires", sa.DateTime(timezone=True), nullable=False, index=True)


users = table(
    "users",
    pk(),
    sa.Column("email", sa.Text, nullable=False, unique=True),
    string("name"),
    string("password_hash"),
)
organizations = table("organizations", pk(), string("name"))
members = table(
    "memberships",
    org(),
    ref("uid", "users"),
    string("role"),
    sa.PrimaryKeyConstraint("org", "uid"),
)
sessions = table(
    "sessions",
    sa.Column("digest", sa.Text, primary_key=True),
    ref("uid", "users"),
    org(),
    expiry(),
    sa.ForeignKeyConstraint(
        ["org", "uid"], ["memberships.org", "memberships.uid"], ondelete="CASCADE"
    ),
)
invites = table(
    "invitations",
    sa.Column("digest", sa.Text, primary_key=True),
    org(),
    string("email"),
    string("role"),
    expiry(),
)
agents = table(
    "ai_agents",
    pk(),
    org(),
    string("name"),
    string("language"),
    string("objective"),
    sa.UniqueConstraint("org", "name"),
    sa.UniqueConstraint("org", "id"),
)
leads = table(
    "leads",
    pk(),
    org(),
    string("name"),
    string("phone"),
    sa.Column("opted_out", sa.Boolean, nullable=False, server_default=sa.false()),
    sa.UniqueConstraint("org", "phone"),
)
campaigns = table(
    "campaigns",
    pk(),
    org(),
    string("name"),
    sa.Column("agent_id", sa.Integer, nullable=False),
    string("status"),
    sa.Column("details", sa.JSON, nullable=False),
    sa.Column("count", sa.Integer, nullable=False),
    sa.ForeignKeyConstraint(["org", "agent_id"], ["ai_agents.org", "ai_agents.id"]),
)
audit = table("audit_logs", pk(), org(), ref("uid", "users"), string("action"))

from pgvector.sqlalchemy import Vector

documents = table(
    "knowledge_documents",
    pk(),
    org(),
    sa.Column("version", sa.Integer, nullable=False),
    sa.Column("approved", sa.Boolean, nullable=False),
    sa.UniqueConstraint("org", "id"),
)


def document_key():
    return sa.ForeignKeyConstraint(
        ["org", "document_id"],
        ["knowledge_documents.org", "knowledge_documents.id"],
        ondelete="CASCADE",
    )


def number(name):
    return sa.Column(name, sa.Integer, nullable=False)


versions = table(
    "knowledge_versions",
    org(),
    number("document_id"),
    number("version"),
    string("title"),
    string("category"),
    string("content"),
    number("author"),
    sa.PrimaryKeyConstraint("org", "document_id", "version"),
    document_key(),
)
assignments = table(
    "agent_knowledge_sources",
    org(),
    number("document_id"),
    number("agent_id"),
    sa.PrimaryKeyConstraint("org", "document_id", "agent_id"),
    document_key(),
    sa.ForeignKeyConstraint(
        ["org", "agent_id"], ["ai_agents.org", "ai_agents.id"], ondelete="CASCADE"
    ),
)
chunks = table(
    "knowledge_chunks",
    org(),
    number("document_id"),
    number("version"),
    number("position"),
    string("body"),
    string("model"),
    sa.Column("embedding", Vector(1024), nullable=False),
    sa.PrimaryKeyConstraint("org", "document_id", "position"),
    sa.ForeignKeyConstraint(
        ["org", "document_id", "version"],
        [
            "knowledge_versions.org",
            "knowledge_versions.document_id",
            "knowledge_versions.version",
        ],
        ondelete="CASCADE",
    ),
)

# Simulation data is never a grant for real outreach.
consents = table(
    "simulation_permissions",
    org(),
    number("lead_id"),
    string("fingerprint"),
    number("author"),
    expiry(),
    sa.PrimaryKeyConstraint("org", "lead_id"),
)
suppressed = table(
    "suppression_list",
    org(),
    string("fingerprint"),
    sa.PrimaryKeyConstraint("org", "fingerprint"),
)
calls = table(
    "call_sessions",
    pk(),
    org(),
    number("agent_id"),
    string("agent"),
    string("customer"),
    string("masked"),
    string("direction"),
    string("language"),
    string("status"),
    string("campaign"),
    sa.Column("lead_id", sa.Integer),
    sa.Column("campaign_id", sa.Integer),
    sa.Column("sample", sa.Integer),
    sa.Column("operator", sa.Integer),
    number("revision"),
    string("reason"),
    sa.Column("ended", sa.DateTime(timezone=True)),
    sa.Column("transcript", sa.JSON, nullable=False),
    sa.UniqueConstraint("org", "campaign_id", "sample"),
)
sa.Index("ix_call_sessions_workspace", calls.c.org, calls.c.ended)

from sqlalchemy.dialects.postgresql import ExcludeConstraint

leads.append_constraint(sa.UniqueConstraint("org", "id", name="uq_lead_workspace_id"))
leads.append_column(
    sa.Column("qualification", sa.Text, nullable=False, server_default="New")
)
leads.append_column(
    sa.Column("preferred_channel", sa.Text, nullable=False, server_default="Phone")
)


def lead_reference():
    return sa.ForeignKeyConstraint(
        ["org", "lead_id"], ["leads.org", "leads.id"], ondelete="CASCADE"
    )


def instant(name):
    return sa.Column(name, sa.DateTime(timezone=True), nullable=False)


appointments = table(
    "appointments",
    pk(),
    org(),
    number("lead_id"),
    number("employee"),
    string("title"),
    instant("starts"),
    instant("ends"),
    string("link"),
    number("reminder"),
    string("status"),
    number("revision"),
    lead_reference(),
    sa.UniqueConstraint("org", "id"),
)
for participant in ("employee", "lead_id"):
    appointments.append_constraint(
        ExcludeConstraint(
            ("org", "="),
            (participant, "="),
            (sa.func.tstzrange(appointments.c.starts, appointments.c.ends, "[)"), "&&"),
            where=sa.text("status = 'Scheduled'"),
            name="no_overlap_" + participant,
            using="gist",
        )
    )
follow_ups = table(
    "follow_ups",
    pk(),
    org(),
    number("lead_id"),
    number("employee"),
    string("title"),
    instant("due"),
    string("channel"),
    string("status"),
    string("message"),
    sa.Column("appointment_id", sa.Integer),
    sa.Column("call_id", sa.Integer),
    sa.UniqueConstraint("org", "call_id"),
    lead_reference(),
    sa.ForeignKeyConstraint(
        ["org", "appointment_id"],
        ["appointments.org", "appointments.id"],
        ondelete="CASCADE",
    ),
)
sa.Index("follow_up_queue", follow_ups.c.org, follow_ups.c.status, follow_ups.c.due)

subscriptions = table(
    "subscriptions",
    org(),
    sa.PrimaryKeyConstraint("org"),
    string("plan"),
    sa.Column("settings", sa.JSON, nullable=False),
    instant("updated"),
)
usage = table(
    "usage_records",
    pk(),
    org(),
    sa.Column("call_id", sa.Integer),
    string("metric"),
    sa.Column("units", sa.Numeric(20, 6), nullable=False),
    sa.Column("rate", sa.Numeric(20, 6), nullable=False),
    sa.Column("cost", sa.Numeric(20, 8), nullable=False),
)
sa.Index("ix_usage_period", usage.c.org, usage.c.created)
calls.append_column(sa.Column("minute_rate", sa.Numeric(20, 6)))
appointments.append_column(sa.Column("call_id", sa.Integer))

phone_settings = table(
    "phone_settings",
    org(),
    sa.PrimaryKeyConstraint("org"),
    sa.Column("config", sa.JSON, nullable=False),
    sa.Column("stopped", sa.Boolean, nullable=False, server_default=sa.false()),
)

ai_settings = table(
    "ai_settings",
    org(),
    sa.PrimaryKeyConstraint("org"),
    sa.Column("config", sa.JSON, nullable=False),
    sa.Column("month", sa.String(7), nullable=False),
    sa.Column("used", sa.Integer, nullable=False),
)

preferences = table(
    "voice_preferences",
    org(),
    ref("uid", "users"),
    sa.PrimaryKeyConstraint("org", "uid"),
    sa.ForeignKeyConstraint(
        ["org", "uid"], ["memberships.org", "memberships.uid"], ondelete="CASCADE"
    ),
    sa.Column("options", sa.JSON, nullable=False),
    expiry(),
)
