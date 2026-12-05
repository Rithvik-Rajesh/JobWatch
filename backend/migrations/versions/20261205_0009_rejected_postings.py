"""Remember postings whose description showed them to be out of scope

Revision ID: 0009
Revises: 0008
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0009"
down_revision: str | None = "0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "rejected_postings",
        sa.Column(
            "career_site_id", sa.BigInteger(), sa.ForeignKey("career_sites.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column("external_id", sa.Text(), primary_key=True),
        sa.Column("check_key", sa.Text(), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("checked_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("rejected_postings")
