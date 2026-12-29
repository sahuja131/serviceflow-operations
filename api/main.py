"""FastAPI endpoints for a single fictional workspace. No authenticated identities."""

from collections import Counter
from pathlib import Path as FilePath
from typing import Annotated, get_args

import psycopg
from fastapi import Depends, FastAPI, Header, HTTPException, Path
from fastapi.staticfiles import StaticFiles
from psycopg.rows import dict_row
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .models import (
    NEXT,
    Assignment,
    Board,
    Demo,
    Intake,
    Member,
    ServiceRequest,
    Status,
    Transition,
)

HERE = FilePath(__file__).resolve().parent
BUSINESS = "linden"
FIELDS = "id, service, customer, notes, assignee_id, status, version"
RequestID = Annotated[int, Path(ge=1, le=2147483647)]


def initialize(conninfo: str):
    with psycopg.connect(conninfo) as db:
        db.execute((HERE / "schema.sql").read_text(encoding="utf-8"))
        created = db.execute(
            "INSERT INTO sf_business VALUES (%s, %s) ON CONFLICT DO NOTHING RETURNING id",
            (BUSINESS, "Linden Home Services"),
        ).fetchone()
        if created:
            db.execute((HERE / "seed.sql").read_text(encoding="utf-8"))


def require_owner(actor: Member):
    if actor.role != "owner":
        raise HTTPException(403, "Only the owner can do this.")


def visibility(actor: Member):
    # Keep list and mutation scope identical. Never accept business or role from JSON.
    if actor.role == "owner":
        return "business_id=%s", (BUSINESS,)
    return "business_id=%s AND assignee_id=%s", (BUSINESS, actor.id)


def lock_request(db, actor: Member, request_id: int, version: int):
    where, params = visibility(actor)
    row = db.execute(
        f"SELECT status, assignee_id, version FROM sf_request WHERE {where} AND id=%s FOR UPDATE",
        (*params, request_id),
    ).fetchone()
    if not row:
        raise HTTPException(404, "Request not found.")
    if row["version"] != version:
        raise HTTPException(409, "The request changed. Refresh and try again.")
    return row


def create_app(conninfo: str, web: FilePath | None = None) -> FastAPI:
    initialize(conninfo)
    app = FastAPI(
        title="ServiceFlow • local demo",
        version="0.1.0",
        description="Fictional data. X-Demo-Actor selects a demo view. No authentication.",
        docs_url=None,
        redoc_url=None,
    )
    app.add_middleware(
        TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"]
    )

    def connect():
        # Commit on success, roll back on exception, then close before sending a response.
        with psycopg.connect(conninfo, row_factory=dict_row) as db:
            yield db

    Database = Annotated[psycopg.Connection, Depends(connect, scope="function")]

    def current_actor(
        db: Database, x_demo_actor: Annotated[str | None, Header()] = None
    ):
        if not x_demo_actor:
            raise HTTPException(401, "Select a demo view.")
        row = db.execute(
            "SELECT id, name, role FROM sf_member WHERE business_id=%s AND id=%s",
            (BUSINESS, x_demo_actor),
        ).fetchone()
        if not row:
            raise HTTPException(403, "Unknown demo identity.")
        return Member(**row)

    Actor = Annotated[Member, Depends(current_actor, scope="function")]

    @app.get("/api/health")
    def health(db: Database):
        db.execute("SELECT 1")
        return {"status": "ok"}

    @app.get("/api/demo", response_model=Demo)
    def demo(db: Database):
        business = db.execute(
            "SELECT name FROM sf_business WHERE id=%s", (BUSINESS,)
        ).fetchone()
        actors = db.execute(
            "SELECT id, name, role FROM sf_member WHERE business_id=%s ORDER BY role DESC, name",
            (BUSINESS,),
        ).fetchall()
        return {"business": business["name"], "actors": actors}

    @app.get("/api/board", response_model=Board)
    def board(db: Database, actor: Actor):
        where, params = visibility(actor)
        rows = db.execute(
            f"SELECT {FIELDS} FROM sf_request WHERE {where} ORDER BY id DESC", params
        ).fetchall()
        counts = Counter(row["status"] for row in rows)
        return {
            "actor": actor,
            "requests": rows,
            "counts": {status: counts[status] for status in get_args(Status)},
        }

    @app.post("/api/requests", status_code=201, response_model=ServiceRequest)
    def create(payload: Intake, db: Database, actor: Actor):
        require_owner(actor)
        return db.execute(
            f"""INSERT INTO sf_request (business_id, customer, service, notes)
                VALUES (%s, %s, %s, %s) RETURNING {FIELDS}""",
            (BUSINESS, payload.customer, payload.service, payload.notes),
        ).fetchone()

    @app.put("/api/requests/{request_id}/assignment", response_model=ServiceRequest)
    def assign(request_id: RequestID, payload: Assignment, db: Database, actor: Actor):
        require_owner(actor)
        row = lock_request(db, actor, request_id, payload.version)
        if row["status"] not in ("new", "assigned"):
            raise HTTPException(409, "Assignments are locked once work starts.")
        if row["assignee_id"] == payload.assignee_id:
            raise HTTPException(409, "Choose a different assignment.")
        if payload.assignee_id is not None:
            member = db.execute(
                "SELECT 1 FROM sf_member WHERE business_id=%s AND id=%s AND role='employee'",
                (BUSINESS, payload.assignee_id),
            ).fetchone()
            if not member:
                raise HTTPException(422, "Choose an employee from this business.")
        return db.execute(
            f"""UPDATE sf_request SET assignee_id=%s, status=%s, version=version+1
                WHERE business_id=%s AND id=%s RETURNING {FIELDS}""",
            (
                payload.assignee_id,
                "assigned" if payload.assignee_id else "new",
                BUSINESS,
                request_id,
            ),
        ).fetchone()

    @app.patch("/api/requests/{request_id}/status", response_model=ServiceRequest)
    def transition(
        request_id: RequestID, payload: Transition, db: Database, actor: Actor
    ):
        row = lock_request(db, actor, request_id, payload.version)
        if NEXT.get(row["status"]) != payload.status:
            raise HTTPException(
                409, "Assign first, then start work before completing it."
            )
        return db.execute(
            f"""UPDATE sf_request SET status=%s, version=version+1
                WHERE business_id=%s AND id=%s RETURNING {FIELDS}""",
            (payload.status, BUSINESS, request_id),
        ).fetchone()

    if web is not None:
        app.mount("/", StaticFiles(directory=web, html=True), name="web")
    return app
