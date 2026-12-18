"""User and workspace scoped, expiring Studio preferences."""

from alembic import op
import sqlalchemy as sa

revision = "b195f883ea16"
down_revision = "f662d2280ac1"
branch_labels = depends_on = None


def upgrade():
    op.create_table(
        "voice_preferences",
        sa.Column(
            "org",
            sa.Integer,
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "uid",
            sa.Integer,
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.ForeignKeyConstraint(
            ["org", "uid"], ["memberships.org", "memberships.uid"], ondelete="CASCADE"
        ),
        sa.Column("options", sa.JSON, nullable=False),
        sa.Column("expires", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    for field in ("uid", "org", "expires"):
        op.create_index("ix_voice_preferences_" + field, "voice_preferences", [field])


def downgrade():
    op.drop_table("voice_preferences")
