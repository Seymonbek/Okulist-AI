"""Optional, self-reported gender for aggregate admin statistics.

Revision ID: 0004_profile_gender
Revises: 0003_kiosk_claim_pin
"""

from alembic import op
import sqlalchemy as sa

revision = "0004_profile_gender"
down_revision = "0003_kiosk_claim_pin"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("profiles")}
    if "gender" not in columns:
        op.add_column("profiles", sa.Column("gender", sa.String(16), nullable=True))


def downgrade() -> None:
    op.drop_column("profiles", "gender")
