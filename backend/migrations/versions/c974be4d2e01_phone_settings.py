"""Workspace telephony test settings. No secrets."""

from alembic import op
import sqlalchemy as sa

revision = "c974be4d2e01"
down_revision = "d7ed755471cd"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "phone_settings",
        sa.Column(
            "org",
            sa.Integer(),
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("config", sa.JSON(), nullable=False),
        sa.Column("stopped", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_phone_settings_org", "phone_settings", ["org"])


def downgrade():
    op.drop_table("phone_settings")
