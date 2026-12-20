"""Track kiosk PIN attempts and confirmed Telegram PDF delivery.

Revision ID: 0003_kiosk_claim_pin
Revises: 0002_kiosk_devices
"""

from alembic import op
import sqlalchemy as sa

revision = "0003_kiosk_claim_pin"
down_revision = "0002_kiosk_devices"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("kiosk_claim_tokens")}
    if "pin_attempts" not in columns:
        op.add_column("kiosk_claim_tokens", sa.Column("pin_attempts", sa.Integer(), nullable=False, server_default="0"))
    if "pdf_sent_at" not in columns:
        op.add_column("kiosk_claim_tokens", sa.Column("pdf_sent_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("kiosk_claim_tokens", "pdf_sent_at")
    op.drop_column("kiosk_claim_tokens", "pin_attempts")
