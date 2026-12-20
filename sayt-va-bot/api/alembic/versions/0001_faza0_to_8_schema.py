"""Faza 0-8 complete schema baseline and upgrade migration.

Revision ID: 0001_faza0_to_8
Revises:
Create Date: 2026-11-29
"""

from alembic import op
import sqlalchemy as sa

from app.db import Base
from app import models  # noqa: F401

revision = "0001_faza0_to_8"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # Create any missing tables cleanly from ORM metadata
    for table in Base.metadata.sorted_tables:
        if table.name not in existing_tables:
            table.create(bind=bind, checkfirst=True)

    # Upgrade legacy columns if tables already existed (preserve all user data)
    if "users" in existing_tables:
        ucols = {c["name"]: c for c in inspector.get_columns("users")}
        with op.batch_alter_table("users") as batch_op:
            if "telegram_id" in ucols and not ucols["telegram_id"]["nullable"]:
                batch_op.alter_column("telegram_id", existing_type=sa.BigInteger(), nullable=True)
            for col_name, col_type, server_def in [
                ("phone_verified_at", sa.DateTime(timezone=True), None),
                ("role", sa.String(24), sa.text("'patient'")),
                ("partner_id", sa.String(36), None),
            ]:
                if col_name not in ucols:
                    batch_op.add_column(
                        sa.Column(col_name, col_type, nullable=(server_def is None), server_default=server_def)
                    )

    if "profiles" in existing_tables:
        pcols = {c["name"] for c in inspector.get_columns("profiles")}
        with op.batch_alter_table("profiles") as batch_op:
            for col_name, col_type, server_def in [
                ("region_id", sa.String(36), None),
                ("district_id", sa.String(36), None),
                ("mahalla_id", sa.String(36), None),
                ("location_updated_at", sa.DateTime(timezone=True), None),
                ("is_minor", sa.Boolean(), sa.text("0")),
                ("guardian_user_id", sa.String(36), None),
                ("guardian_name", sa.String(128), None),
            ]:
                if col_name not in pcols:
                    batch_op.add_column(
                        sa.Column(col_name, col_type, nullable=(server_def is None), server_default=server_def)
                    )

    if "sessions" in existing_tables:
        scols = {c["name"] for c in inspector.get_columns("sessions")}
        with op.batch_alter_table("sessions") as batch_op:
            for col_name, col_type, server_def in [
                ("session_kind", sa.String(24), sa.text("'combined'")),
                ("status", sa.String(24), sa.text("'in_progress'")),
                ("rule_version", sa.String(16), sa.text("'1.2.0'")),
                ("clinical_review_status", sa.String(32), sa.text("'clinical_review_required'")),
                ("calibration_method", sa.String(24), sa.text("'estimated'")),
                ("lighting_ok", sa.Boolean(), None),
            ]:
                if col_name not in scols:
                    batch_op.add_column(
                        sa.Column(col_name, col_type, nullable=(server_def is None), server_default=server_def)
                    )

    if "eye_exercise_logs" in existing_tables:
        ecols = {c["name"] for c in inspector.get_columns("eye_exercise_logs")}
        with op.batch_alter_table("eye_exercise_logs") as batch_op:
            if "exercise_version" not in ecols:
                batch_op.add_column(sa.Column("exercise_version", sa.String(16), nullable=False, server_default=sa.text("'1.0'")))
            if "discomfort_reported" not in ecols:
                batch_op.add_column(sa.Column("discomfort_reported", sa.Boolean(), nullable=False, server_default=sa.text("0")))


def downgrade() -> None:
    bind = op.get_bind()
    for table_name in [
        "access_audit",
        "care_messages",
        "care_threads",
        "clinical_reviews",
        "care_relationships",
        "doctor_areas",
        "doctor_accounts",
        "ai_messages",
        "ai_conversations",
        "exercises_catalog",
        "consents",
        "link_tokens",
        "otp_challenges",
        "locations",
    ]:
        if sa.inspect(bind).has_table(table_name):
            op.drop_table(table_name)

