"""optimizations

Revision ID: 0007
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None

JsonB = sa.JSON().with_variant(JSONB, "postgresql")


def _fk(column, target):
    return sa.ForeignKeyConstraint(
        [column], [f"{target}.id"], name=f"fk_optimizations_{column}_{target}", ondelete="CASCADE"
    )


def upgrade() -> None:
    op.create_table(
        "optimizations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("eval_id", sa.Uuid(), nullable=False),
        sa.Column("budget", sa.Integer(), nullable=False),
        sa.Column("start", JsonB, nullable=False),
        sa.Column("experiments", JsonB, nullable=False),
        sa.Column("best", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(10), nullable=False),
        sa.Column("stop_reason", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_optimizations"),
        _fk("project_id", "projects"),
        _fk("eval_id", "eval_runs"),
    )
    op.create_index("ix_optimizations_project_id", "optimizations", ["project_id"])
    op.create_index("ix_optimizations_eval_id", "optimizations", ["eval_id"])


def downgrade() -> None:
    op.drop_table("optimizations")
