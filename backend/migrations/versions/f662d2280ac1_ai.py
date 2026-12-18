"""Per-workspace engine routing and monthly external request cap."""

import sqlalchemy as sa
from alembic import op

revision = "f662d2280ac1"
down_revision = "c974be4d2e01"
branch_labels = depends_on = None


def upgrade():
    op.create_table(
        "ai_settings",
        sa.Column(
            "org",
            sa.Integer,
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("config", sa.JSON, nullable=False),
        sa.Column("month", sa.String(7), nullable=False),
        sa.Column("used", sa.Integer, nullable=False),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_ai_settings_org", "ai_settings", ["org"])


def downgrade():
    op.drop_table("ai_settings")
