"""Allow course resources to reference hosted YouTube lessons."""

import sqlalchemy as sa
from alembic import op


revision = "20261202_course_video_resources"
down_revision = "20261201_study_plan"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("resources", sa.Column("video_url", sa.String(length=500), nullable=True))


def downgrade() -> None:
    op.drop_column("resources", "video_url")
