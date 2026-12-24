"""answer checks on test questions

Revision ID: 0009
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("test_cases", sa.Column("expects_refusal", sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column(
        "test_cases",
        sa.Column("forbidden", sa.JSON().with_variant(JSONB, "postgresql"), server_default="[]", nullable=False),
    )


def downgrade() -> None:
    op.drop_column("test_cases", "forbidden")
    op.drop_column("test_cases", "expects_refusal")
