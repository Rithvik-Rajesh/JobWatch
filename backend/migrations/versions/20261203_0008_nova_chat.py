"""Nova chats: message history, interview mode, and saved prompts

Revision ID: 0008
Revises: 0007
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

DEFAULT_PROMPTS = [
    (
        "Tell me about yourself",
        "Interview",
        "Help me write a 60-second answer to 'Tell me about yourself' for {role} at {company}, using only what my resume shows.",
    ),
    (
        "Toughest questions",
        "Interview",
        "What are the hardest questions {company} could ask me for {role}, given what my resume lacks? Give a one-line tip for each.",
    ),
    ("Mock interview", "Interview", "/interview"),
    (
        "Tailor my summary",
        "Resume",
        "Rewrite my resume summary in three lines for {role} at {company}. Keep only claims my resume supports.",
    ),
    (
        "Best projects for this job",
        "Resume",
        "Which of my projects fit this job best, and why? Rank them and say what to emphasise in each.",
    ),
    (
        "Referral request",
        "Outreach",
        "Draft a short LinkedIn message asking an employee at {company} for a referral for {role}.",
    ),
    (
        "Follow-up email",
        "Outreach",
        "Draft a polite follow-up email to send a week after applying for {role} at {company}.",
    ),
]


def upgrade() -> None:
    op.add_column(
        "interview_sessions",
        sa.Column("messages", postgresql.JSONB(), server_default=sa.text("'[]'::jsonb"), nullable=False),
    )
    op.add_column("interview_sessions", sa.Column("interview_index", sa.Integer()))
    op.alter_column("interview_sessions", "questions", server_default=sa.text("'[]'::jsonb"))
    prompts = op.create_table(
        "nova_prompts",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("tag", sa.Text(), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.bulk_insert(prompts, [{"title": t, "tag": g, "body": b} for t, g, b in DEFAULT_PROMPTS])


def downgrade() -> None:
    op.drop_table("nova_prompts")
    op.alter_column("interview_sessions", "questions", server_default=None)
    op.drop_column("interview_sessions", "interview_index")
    op.drop_column("interview_sessions", "messages")
