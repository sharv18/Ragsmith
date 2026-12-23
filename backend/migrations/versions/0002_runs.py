"""api keys, query runs, retrieved chunks

Revision ID: 0002
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

JsonB = sa.JSON().with_variant(JSONB, "postgresql")


def _id():
    return sa.Column("id", sa.Uuid(), nullable=False)


def _created():
    return sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def _fk(table, column, target):
    return sa.ForeignKeyConstraint(
        [column], [f"{target}.id"], name=f"fk_{table}_{column}_{target}", ondelete="CASCADE"
    )


def upgrade() -> None:
    op.create_table(
        "api_keys",
        _id(),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("prefix", sa.String(12), nullable=False),
        sa.Column("key_hash", sa.String(64), nullable=False),
        _created(),
        sa.Column("revoked_at", sa.DateTime(timezone=True)),
        sa.PrimaryKeyConstraint("id", name="pk_api_keys"),
        sa.UniqueConstraint("key_hash", name="uq_api_keys_key_hash"),
        _fk("api_keys", "project_id", "projects"),
    )
    op.create_index("ix_api_keys_project_id", "api_keys", ["project_id"])
    op.create_table(
        "query_runs",
        _id(),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("query", sa.Text(), nullable=False),
        sa.Column("answer", sa.Text()),
        sa.Column("model", sa.String(200)),
        sa.Column("latency_ms", sa.Float()),
        sa.Column("input_tokens", sa.Integer()),
        sa.Column("output_tokens", sa.Integer()),
        sa.Column("metadata", JsonB, nullable=False),
        _created(),
        sa.PrimaryKeyConstraint("id", name="pk_query_runs"),
        _fk("query_runs", "project_id", "projects"),
    )
    op.create_index("ix_query_runs_project_id", "query_runs", ["project_id"])
    op.create_table(
        "retrieved_chunks",
        _id(),
        sa.Column("run_id", sa.Uuid(), nullable=False),
        sa.Column("rank", sa.Integer(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("source", sa.String(500)),
        sa.Column("score", sa.Float()),
        sa.Column("metadata", JsonB, nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_retrieved_chunks"),
        _fk("retrieved_chunks", "run_id", "query_runs"),
    )
    op.create_index("ix_retrieved_chunks_run_id", "retrieved_chunks", ["run_id"])


def downgrade() -> None:
    op.drop_table("retrieved_chunks")
    op.drop_table("query_runs")
    op.drop_table("api_keys")
