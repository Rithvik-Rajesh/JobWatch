"""store built resumes: content, PDF object key and last update

Revision ID: 0006
Revises: 0005
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("resume_versions", sa.Column("content", postgresql.JSONB(), nullable=True))
    op.add_column("resume_versions", sa.Column("storage_key", sa.Text(), nullable=True))
    op.add_column("resume_versions", sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("resume_versions", "updated_at")
    op.drop_column("resume_versions", "storage_key")
    op.drop_column("resume_versions", "content")
