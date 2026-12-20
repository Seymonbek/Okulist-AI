"""Anonymous screening activity, Telegram starts and source for new sessions."""

from alembic import op
import sqlalchemy as sa

revision = "0005_admin_activity"
down_revision = "0004_profile_gender"
branch_labels = None
depends_on = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    if "client_source" not in {col["name"] for col in inspector.get_columns("sessions")}:
        op.add_column("sessions", sa.Column("client_source", sa.String(16)))
    if not inspector.has_table("usage_events"):
        op.create_table(
            "usage_events",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column("source", sa.String(16), nullable=False, index=True),
            sa.Column("kind", sa.String(24), nullable=False),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), index=True),
            sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, index=True),
            sa.Column("finished_at", sa.DateTime(timezone=True), index=True),
        )


def downgrade() -> None:
    op.drop_table("usage_events")
    op.drop_column("sessions", "client_source")
