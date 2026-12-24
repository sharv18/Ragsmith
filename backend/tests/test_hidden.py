from uuid import UUID

from sqlalchemy.orm import Session

from app.db.models import Project
from app.db.session import get_db
from app.main import app


def test_hidden_projects_are_kept_but_not_listed(client):
    kept = client.post("/api/v1/projects", json={"name": "shown"}).json()["id"]
    hidden = client.post("/api/v1/projects", json={"name": "old"}).json()["id"]
    db: Session = next(app.dependency_overrides[get_db]())
    db.get(Project, UUID(hidden)).hidden = True
    db.commit()
    assert [p["id"] for p in client.get("/api/v1/projects").json()] == [kept]
    assert client.get(f"/api/v1/projects/{hidden}").status_code == 404
    assert db.get(Project, UUID(hidden)) is not None  # nothing is deleted
