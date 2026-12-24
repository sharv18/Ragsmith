"""answer scoring state on evaluation runs

Revision ID: 0005
"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("eval_runs", sa.Column("source", sa.String(10), server_default="index", nullable=False))
    op.add_column("eval_runs", sa.Column("status", sa.String(10), server_default="done", nullable=False))
    op.add_column("eval_runs", sa.Column("judged", sa.Integer(), server_default="0", nullable=False))
    op.add_column("eval_runs", sa.Column("error", sa.Text()))


def downgrade() -> None:
    for name in ("error", "judged", "status", "source"):
        op.drop_column("eval_runs", name)
