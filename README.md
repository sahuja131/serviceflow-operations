# ServiceFlow Operations MVP

A local service operations demo for a small home services team. An owner records a customer request, assigns an employee and tracks it through completion. Employees can see and advance their own assigned work. The demo uses fictional data throughout.

**Local use only.** The Demo view selector lets anyone act as any sample user. The server checks role and assignment rules for the selected identity, but it does not authenticate that identity. Keep the server on loopback and enter only fictional data. This project is independent of any storefront or client system.

## Start here

Use Python 3.12, Node.js 22 or 24, and npm. Use an ordinary non-root account. Setup needs a network connection to fetch open-source dependencies. No hosted services, API keys or separate database installation are required on supported platforms.

From the project root on Linux or macOS, run these commands.

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
npm ci --prefix web
NEXT_TELEMETRY_DISABLED=1 npm run build --prefix web
python run.py
```

In Windows PowerShell, use the following commands.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
npm ci --prefix web
$env:NEXT_TELEMETRY_DISABLED = "1"
npm run build --prefix web
python run.py
```

Open [the dashboard](http://127.0.0.1:8000). Press Ctrl+C to stop it. For subsequent runs, activate the environment and run `python run.py`. Rebuild the web export after changing the interface. Use `--port 8080` if port 8000 is occupied. Only Linux x86-64 with Python 3.12 and Node 24 was exercised for this handoff.

- `python run.py --temporary` starts a new disposable demo. It ignores any configured database URL and leaves your usual data alone.
- `python run.py --api-only` runs the API without a frontend build. Check [health](http://127.0.0.1:8000/api/health) and the [OpenAPI schema](http://127.0.0.1:8000/openapi.json).
- By default, `pgserver` supplies a development PostgreSQL binary. The launcher creates a private cluster and a random password under the ignored `.local/` directory. It starts PostgreSQL on a free loopback port, preserves data between runs and stops the cluster on normal exit. Run one copy at a time per folder. Never commit or share `.local/`.
- To use a separate PostgreSQL instance, set `SERVICEFLOW_DATABASE_URL` in the process environment to a **dedicated empty development database** with table creation privileges. Startup creates the demo tables and sample workspace there. Leave this variable unset for the bundled demo. Never use an existing client database. The portable binary depends on platform wheel availability. If installation is unsupported, use a supported Linux x86-64 Python 3.12 environment for the bundled server and tests.

## Try the handoff

1. Start as **Owner · Alex Chen** at the fictional Linden Home Services. The initial nine requests include three new, two assigned, two in progress and two completed. These counts come from the current database.
2. Click **New request**, enter a fictional customer and service, then click **Create request**. Open the new row, choose **Maya Ellis** under **Assigned to**, and click **Save assignment**.
3. Switch **Demo view** to **Noah Bell**. The new task should be absent. Switch to **Maya Ellis**, open the task, select **Start work**, then reopen it and select **Mark complete**.
4. Switch back to Alex. Check the completed count and search by customer, service or request ID. Select a status tile or teammate to filter the queue. Use **Refresh queue** to pick up changes made in another tab.

The workload count includes assigned and in-progress jobs. Each bar shows the employee's share of all active requests, split by stage. Selecting an employee filters the queue across all statuses. Search and filters change the displayed rows while the summary counts remain scoped to the chosen identity.

## How it works

The Next.js App Router builds a static React and TypeScript interface. FastAPI serves it alongside the JSON endpoints on one origin. Psycopg executes parameterized queries on PostgreSQL. No separate Node server runs after the build.

| Location | Responsibility |
| --- | --- |
| `run.py`, `api/localdb.py` | Local server and PostgreSQL lifecycle |
| `api/schema.sql`, `api/seed.sql` | Business, team, requests and first-run sample data |
| `api/models.py` | Typed payloads, limits, allowed workflow and responses |
| `api/main.py` | Identity lookup, query scope, actions and transaction boundaries |
| `web/app/client.ts` | API contract and fetch helper |
| `web/app/page.tsx`, `dialog.tsx`, `style.css` | Queue, filters, employee view, actions and responsive layout |
| `tests/test_api.py`, `web/e2e/` | PostgreSQL integration tests and browser scenarios |

`GET /api/demo` lists the demo business and available identities. Use `X-Demo-Actor` with `alex`, `maya`, `noah` or `sam` on the following endpoints. The server looks up membership in the fixed demo business and rejects role or business overrides in the request body.

| Endpoint | Access and input |
| --- | --- |
| `GET /api/board` | Owner sees the whole business. Employees see only their own requests and counts. |
| `POST /api/requests` | Owner supplies `customer`, `service` and optional `notes`. Returns 201 and a new row. |
| `PUT /api/requests/{id}/assignment` | Owner supplies `version` and `assignee_id`. Use an employee ID to assign or reassign, or null to return a job to new. |
| `PATCH /api/requests/{id}/status` | Owner or assigned employee supplies `version` and the next `status`, either `in_progress` or `completed`. |

**State rules.** A new request is unassigned. Assigning sets it to `assigned`. Assignments lock once work starts. Only `assigned → in_progress → completed` is allowed through the status endpoint. Completed work is final in this slice.

Each mutation locks the scoped row and checks its version inside a transaction. A successful edit increments the version. A stale change or skipped step returns 409. Refresh and review before trying again. Missing identity returns 401, unknown identity or insufficient role returns 403, invisible or missing jobs return 404, and invalid payloads return 422. A composite foreign key prevents cross-business assignment.

## Verify

With the Python environment activated and the web build completed, run the following from the project root.

```sh
python -m unittest discover -s tests -v
npm run typecheck --prefix web
npm run format:check --prefix web
cd web
npx playwright install chromium
npm run test:e2e
```

The API suite uses its own temporary PostgreSQL cluster. It checks persistence, validation, invalid transitions, cross-business and employee boundaries, reassignment and competing writes. The Playwright suite launches the built app with a separate temporary cluster on port 8143. It exercises the owner-to-employee handoff, mobile filtering, read failures and stale edits. Set `CHROMIUM_PATH` to a suitable existing executable to skip the browser download. Close any process using 8143 first. Both suites ignore `SERVICEFLOW_DATABASE_URL`.

Python versions are pinned in `requirements.txt` from `requirements.in`. The frontend lockfile is `web/package-lock.json`. Dependency directories and build outputs are intentionally excluded.

## Verified behaviour

This AI-assisted portfolio project was tested on Linux x86-64 with Python 3.12.16, Node.js 24.24.0, npm 11.21.3, Next.js 16.5.3, React 19.3.1, TypeScript 5.9.3 and FastAPI 0.170.1. PostgreSQL ran locally through pgserver 0.1.4.

- All 11 PostgreSQL API integration tests passed. Coverage includes employee visibility, workflow validation, competing updates and cross-business isolation.
- All four Playwright 1.66.1 scenarios passed in Chromium 158.0.8127.0. They cover a full handoff, mobile filtering, recovery from a failed read and handling a stale update.
- The production web build, TypeScript, Prettier and Ruff 0.17.8 checks passed. The API test client emitted a deprecation warning about its httpx integration.
- A separate check used the normal launcher and a fresh folder with no external database configured. After creating and assigning one fictional request, the first restart retained the assignment. After the assigned employee completed the job, a second restart showed ten total requests and three completed, with no duplicate seed rows.

To repeat the last check, use the walkthrough above from a fresh copy. Restart after step 2, repeat the employee checks in step 3, then restart before step 4. Use the default persistent mode. A temporary run discards its records on exit.

## Limits and next milestones

This is a single demo business. Customer names live directly on requests. Changes appear after writes, role switches or manual refresh. There is no customer portal, login, audit history, scheduling, billing, employee record management, AI integration or public deployment.

1. For a first extension, add an optional due date. Change the database schema, input and response models, form and queue together. Add tests for invalid dates and employee visibility.
2. Before handling real records, replace the demo selector and headers with verified sessions, enforce organization membership on every query, add audit history and review privacy and retention requirements. Move to a maintained PostgreSQL server with restricted credentials, backups and restore tests. Adopt versioned migrations before changing persisted schemas. The current bootstrap only creates missing tables and seeds a new business. It does not upgrade existing tables or migrate data automatically.
3. Validate the next workflow with users, then add customer intake and status tracking. Keep sales, SOPs, onboarding, offboarding and attendance as later modules. Introduce AI only for a specific measured need with human review.
