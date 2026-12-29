"""API integration tests. Always use a fresh, disposable PostgreSQL cluster."""

import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import psycopg
from fastapi.testclient import TestClient

from api.localdb import local_postgres
from api.main import create_app, initialize


def actor(name):
    return {"X-Demo-Actor": name}


class WorkflowTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = cls.enterClassContext(tempfile.TemporaryDirectory())
        cls.url = cls.enterClassContext(local_postgres(Path(temp)))
        cls.client = cls.enterClassContext(TestClient(create_app(cls.url)))

    def setUp(self):
        # This URL can only come from setUpClass's temporary cluster.
        with psycopg.connect(self.url) as db:
            db.execute("TRUNCATE sf_business, sf_member, sf_request RESTART IDENTITY")
        initialize(self.url)

    def board(self, who="alex"):
        response = self.client.get("/api/board", headers=actor(who))
        self.assertEqual(response.status_code, 200)
        return response.json()

    def assign(self, request, member, who="alex"):
        return self.client.put(
            f"/api/requests/{request['id']}/assignment",
            headers=actor(who),
            json={"assignee_id": member, "version": request["version"]},
        )

    def advance(self, request, status, who="alex"):
        return self.client.patch(
            f"/api/requests/{request['id']}/status",
            headers=actor(who),
            json={"status": status, "version": request["version"]},
        )

    def test_health_and_contract(self):
        self.assertEqual(self.client.get("/api/health").json(), {"status": "ok"})
        self.assertEqual(self.client.get("/openapi.json").status_code, 200)
        self.assertEqual(self.client.get("/api/board").status_code, 401)
        self.assertEqual(
            self.client.get("/api/board", headers=actor("unknown")).status_code, 403
        )
        self.assertEqual(
            self.board()["counts"],
            {"new": 3, "assigned": 2, "in_progress": 2, "completed": 2},
        )

    def test_intake_to_completion_survives_restart(self):
        response = self.client.post(
            "/api/requests",
            headers=actor("alex"),
            json={
                "customer": "  Rae Finn  ",
                "service": "Door repair",
                "notes": "Rear entrance",
            },
        )
        self.assertEqual(response.status_code, 201)
        item = response.json()
        self.assertEqual(
            (item["customer"], item["status"], item["assignee_id"]),
            ("Rae Finn", "new", None),
        )
        self.assertEqual(self.board()["counts"]["new"], 4)
        assigned = self.assign(item, "maya").json()
        self.assertIn(assigned, self.board("maya")["requests"])
        started = self.advance(assigned, "in_progress", "maya").json()
        done = self.advance(started, "completed", "maya").json()
        self.assertEqual((done["status"], done["version"]), ("completed", 4))
        with TestClient(create_app(self.url)) as restarted:
            snapshot = restarted.get("/api/board", headers=actor("alex")).json()
            self.assertIn(done, snapshot["requests"])
            self.assertEqual(len(snapshot["requests"]), 10)
            self.assertEqual(snapshot["counts"]["completed"], 3)

    def test_owner_can_progress_assigned_work(self):
        assigned = self.assign(self.board()["requests"][0], "sam").json()
        started = self.advance(assigned, "in_progress").json()
        self.assertEqual(self.advance(started, "completed").status_code, 200)

    def test_employee_scope_and_counts(self):
        data = self.board("noah")
        self.assertEqual(
            data["counts"], {"new": 0, "assigned": 1, "in_progress": 0, "completed": 1}
        )
        self.assertTrue(all(r["assignee_id"] == "noah" for r in data["requests"]))
        other = next(r for r in self.board()["requests"] if r["assignee_id"] == "maya")
        self.assertEqual(self.advance(other, "in_progress", "noah").status_code, 404)
        self.assertEqual(
            self.advance({"id": 9999, "version": 1}, "completed", "noah").status_code,
            404,
        )
        self.assertIn(other, self.board()["requests"])

    def test_employee_cannot_create_or_assign(self):
        req = self.board("maya")["requests"][0]
        self.assertEqual(self.assign(req, "sam", "maya").status_code, 403)
        result = self.client.post(
            "/api/requests",
            headers=actor("maya"),
            json={"customer": "A", "service": "B"},
        )
        self.assertEqual(result.status_code, 403)

    def test_reassignment_revokes_previous_employee_and_unassign_returns_to_new(self):
        original = self.assign(self.board()["requests"][0], "sam").json()
        moved = self.assign(original, "noah").json()
        self.assertEqual(self.advance(original, "in_progress", "sam").status_code, 404)
        self.assertNotIn(
            original["id"], [r["id"] for r in self.board("sam")["requests"]]
        )
        self.assertIn(moved, self.board("noah")["requests"])
        unassigned = self.assign(moved, None).json()
        self.assertEqual(unassigned["status"], "new")
        self.assertIsNone(unassigned["assignee_id"])
        self.assertEqual(self.advance(moved, "in_progress", "noah").status_code, 404)

    def test_second_business_is_out_of_scope(self):
        with psycopg.connect(self.url) as db:
            db.execute("INSERT INTO sf_business VALUES ('other', 'Other team')")
            db.execute(
                "INSERT INTO sf_member VALUES ('other', 'external', 'Taylor', 'employee')"
            )
            db.execute(
                "INSERT INTO sf_member VALUES ('other', 'maya', 'Different Maya', 'employee')"
            )
            outside_id = db.execute("""
                INSERT INTO sf_request (business_id, customer, service, assignee_id, status)
                VALUES ('other', 'Outside', 'Test', 'maya', 'assigned') RETURNING id
            """).fetchone()[0]
        external = {"id": outside_id, "version": 1}
        self.assertNotIn(
            "external", [a["id"] for a in self.client.get("/api/demo").json()["actors"]]
        )
        self.assertEqual(
            self.client.get("/api/board", headers=actor("external")).status_code, 403
        )
        for who in ("alex", "maya"):
            self.assertNotIn(outside_id, [r["id"] for r in self.board(who)["requests"]])
            self.assertEqual(
                self.advance(external, "in_progress", who).status_code, 404
            )
        self.assertEqual(self.assign(external, "maya").status_code, 404)
        self.assertEqual(
            self.assign(self.board()["requests"][0], "external").status_code, 422
        )

    def test_invalid_assignments(self):
        row = self.board()["requests"][0]
        for member in ("alex", "missing", "", 42):
            with self.subTest(member=member):
                self.assertEqual(self.assign(row, member).status_code, 422)
        self.assertEqual(self.assign(row, None).status_code, 409)
        self.assertEqual(self.board()["requests"][0], row)

    def test_skips_reversals_and_terminal_edits_rejected(self):
        item = self.board()["requests"][0]
        self.assertEqual(self.advance(item, "assigned").status_code, 409)
        self.assertEqual(self.advance(item, "in_progress").status_code, 409)
        self.assertEqual(self.advance(item, "invented").status_code, 422)
        assigned = self.assign(item, "maya").json()
        self.assertEqual(self.advance(assigned, "completed", "maya").status_code, 409)
        started = self.advance(assigned, "in_progress").json()
        self.assertEqual(self.advance(started, "assigned").status_code, 409)
        self.assertEqual(self.assign(started, "sam").status_code, 409)
        done = self.advance(started, "completed").json()
        self.assertEqual(self.advance(done, "in_progress").status_code, 409)
        self.assertEqual(self.assign(done, None).status_code, 409)
        self.assertEqual(self.board()["requests"][0], done)

    def test_concurrent_assignments_only_one_version_wins(self):
        item = self.board()["requests"][0]
        with ThreadPoolExecutor(max_workers=2) as pool:
            edits = list(
                pool.map(lambda member: self.assign(item, member), ["maya", "noah"])
            )
        self.assertEqual(sorted(r.status_code for r in edits), [200, 409])
        winner = next(r.json() for r in edits if r.status_code == 200)
        self.assertEqual(self.board()["requests"][0], winner)
        self.assertEqual(self.advance(item, "in_progress").status_code, 409)

    def test_payload_limits_and_protected_fields(self):
        for invalid in (
            {"customer": "  "},
            {"customer": "A" * 81},
            {"service": "a" * 101},
            {"notes": "a" * 501},
            {"notes": "a\0b"},
            {"customer": 5},
            {"role": "owner"},
            {"status": "completed"},
            {"business_id": "other"},
            {"assignee_id": "sam"},
        ):
            with self.subTest(invalid=invalid):
                result = self.client.post(
                    "/api/requests",
                    headers=actor("alex"),
                    json={"customer": "A", "service": "B", **invalid},
                )
                self.assertEqual(result.status_code, 422)
        for version in (0, -1, "1", True):
            self.assertEqual(
                self.assign({"id": 1, "version": version}, "maya").status_code, 422
            )
        self.assertEqual(len(self.board()["requests"]), 9)
