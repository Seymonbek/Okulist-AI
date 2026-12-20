"""Kiosk devices and Telegram QR claim tokens schema migration.

Revision ID: 0002_kiosk_devices
Revises: 0001_faza0_to_8
Create Date: 2026-11-29
"""

from alembic import op
import sqlalchemy as sa

from app.db import Base
from app import models  # noqa: F401

revision = "0002_kiosk_devices"
down_revision = "0001_faza0_to_8"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    for table in Base.metadata.sorted_tables:
        if table.name not in existing_tables:
            table.create(bind=bind, checkfirst=True)

    if "sessions" in existing_tables:
        scols = {c["name"] for c in inspector.get_columns("sessions")}
        if "kiosk_device_id" not in scols:
            with op.batch_alter_table("sessions") as batch_op:
                batch_op.add_column(sa.Column("kiosk_device_id", sa.String(36), nullable=True))


def downgrade() -> None:
    op.drop_table("kiosk_claim_tokens")
    op.drop_table("kiosk_devices")
