"""documents, rag indexes, index chunks

Revision ID: 0003
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import ARRAY, REAL

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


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
        "documents",
        _id(),
        _col("project_id", sa.Uuid()),
        _col("filename", sa.String(200)),
        _col("content", sa.Text()),
        _col("char_count", sa.Integer()),
        _created(),
        *_keys("documents", "project_id", "projects"),
    )
    op.create_index("ix_documents_project_id", "documents", ["project_id"])
    op.create_table(
        "rag_indexes",
        _id(),
        _col("project_id", sa.Uuid()),
        _col("name", sa.String(80)),
        _col("chunk_size", sa.Integer()),
        _col("chunk_overlap", sa.Integer()),
        _col("embedding_model", sa.String(200)),
        _col("status", sa.String(10)),
        _col("error", sa.Text(), True),
        _col("chunk_count", sa.Integer()),
        _col("embedded_count", sa.Integer()),
        _col("token_count", sa.Integer()),
        _col("build_ms", sa.Float(), True),
        _created(),
        *_keys("rag_indexes", "project_id", "projects"),
    )
    op.create_index("ix_rag_indexes_project_id", "rag_indexes", ["project_id"])
    op.create_table(
        "index_chunks",
        _id(),
        _col("index_id", sa.Uuid()),
        _col("ordinal", sa.Integer()),
        _col("source", sa.String(200)),
        _col("start", sa.Integer()),
        _col("end", sa.Integer()),
        _col("tokens", sa.Integer()),
        _col("content", sa.Text()),
        _col("embedding", sa.JSON().with_variant(ARRAY(REAL), "postgresql")),
        *_keys("index_chunks", "index_id", "rag_indexes"),
    )
    op.create_index("ix_index_chunks_index_id", "index_chunks", ["index_id"])


def downgrade() -> None:
    op.drop_table("index_chunks")
    op.drop_table("rag_indexes")
    op.drop_table("documents")
