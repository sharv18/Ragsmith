"""diagnoses and evaluation run settings

Revision ID: 0006
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None

JsonB = sa.JSON().with_variant(JSONB, "postgresql")


def upgrade() -> None:
    op.add_column("eval_runs", sa.Column("config", JsonB))
    op.create_table(
        "diagnoses",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("eval_id", sa.Uuid(), nullable=False),
        sa.Column("case_id", sa.String(36), nullable=False),
        sa.Column("report", JsonB, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_diagnoses"),
        sa.ForeignKeyConstraint(
            ["eval_id"], ["eval_runs.id"], name="fk_diagnoses_eval_id_eval_runs", ondelete="CASCADE"
        ),
        sa.UniqueConstraint("eval_id", "case_id", name="uq_diagnoses_eval_id"),
    )
    op.create_index("ix_diagnoses_eval_id", "diagnoses", ["eval_id"])


def downgrade() -> None:
    op.drop_table("diagnoses")
    op.drop_column("eval_runs", "config")
