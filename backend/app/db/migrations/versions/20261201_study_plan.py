"""Add a per-student study plan."""

import sqlalchemy as sa
from alembic import op


revision = "20261201_study_plan"
down_revision = "20261130_resource_workflow"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "study_tasks",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("scheduled_for", sa.Date(), nullable=False),
        sa.Column("resource_id", sa.Integer(), sa.ForeignKey("resources.id", ondelete="SET NULL"), nullable=True),
        sa.Column(
            "assessment_id", sa.Integer(), sa.ForeignKey("assessment_configs.id", ondelete="SET NULL"), nullable=True
        ),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("resource_id IS NULL OR assessment_id IS NULL", name="ck_study_task_one_source"),
    )
    op.create_index("ix_study_tasks_user_scheduled", "study_tasks", ["user_id", "scheduled_for"])


def downgrade() -> None:
    op.drop_table("study_tasks")
