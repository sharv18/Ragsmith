"""datasets, test cases, evaluation runs

Revision ID: 0004
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

JsonB = sa.JSON().with_variant(JSONB, "postgresql")


def _id():
    return sa.Column("id", sa.Uuid(), nullable=False)


def _created():
    return sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def _col(name, type_, nullable=False):
    return sa.Column(name, type_, nullable=nullable)


def _keys(table, column, target):
    return (
        sa.PrimaryKeyConstraint("id", name=f"pk_{table}"),
        sa.ForeignKeyConstraint([column], [f"{target}.id"], name=f"fk_{table}_{column}_{target}", ondelete="CASCADE"),
    )


def upgrade() -> None:
    op.create_table(
        "datasets",
        _id(),
        _col("project_id", sa.Uuid()),
        _col("name", sa.String(80)),
        _created(),
        *_keys("datasets", "project_id", "projects"),
        sa.UniqueConstraint("project_id", "name", name="uq_datasets_project_id"),
    )
    op.create_index("ix_datasets_project_id", "datasets", ["project_id"])
    op.create_table(
        "test_cases",
        _id(),
        _col("dataset_id", sa.Uuid()),
        _col("position", sa.Integer()),
        _col("question", sa.Text()),
        _col("expected_answer", sa.Text(), True),
        _col("expected_sources", JsonB),
        *_keys("test_cases", "dataset_id", "datasets"),
    )
    op.create_index("ix_test_cases_dataset_id", "test_cases", ["dataset_id"])
    op.create_table(
        "eval_runs",
        _id(),
        _col("project_id", sa.Uuid()),
        _col("dataset_name", sa.String(80)),
        _col("label", sa.String(120)),
        _col("summary", JsonB),
        _col("results", JsonB),
        _created(),
        *_keys("eval_runs", "project_id", "projects"),
    )
    op.create_index("ix_eval_runs_project_id", "eval_runs", ["project_id"])


def downgrade() -> None:
    op.drop_table("eval_runs")
    op.drop_table("test_cases")
    op.drop_table("datasets")
