"""Store archive sources and freeze the scope of checkouts and practice attempts.

Revision ID: 20261130_resource_workflow
Revises: 20261123_password_reset
"""

import sqlalchemy as sa
from alembic import op


revision = "20261130_resource_workflow"
down_revision = "20261123_password_reset"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("resources", sa.Column("source_note", sa.Text(), nullable=True))
    with op.batch_alter_table("payments") as batch:
        batch.add_column(sa.Column("resource_id", sa.Integer(), nullable=True))
        batch.create_foreign_key(
            "fk_payments_resource_id", "resources", ["resource_id"], ["id"], ondelete="SET NULL"
        )
    op.add_column("assessment_attempts", sa.Column("question_snapshot", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("assessment_attempts", "question_snapshot")
    with op.batch_alter_table("payments") as batch:
        batch.drop_constraint("fk_payments_resource_id", type_="foreignkey")
        batch.drop_column("resource_id")
    op.drop_column("resources", "source_note")
