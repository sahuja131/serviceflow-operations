"""Run the local demo. Serve the static Next.js export and FastAPI on one origin."""

import argparse
import os
from contextlib import ExitStack
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn

from api.localdb import local_postgres
from api.main import create_app

ROOT = Path(__file__).resolve().parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--api-only", action="store_true")
    parser.add_argument(
        "--temporary",
        action="store_true",
        help="Use a disposable cluster and ignore SERVICEFLOW_DATABASE_URL.",
    )
    args = parser.parse_args()
    web = None if args.api_only else ROOT / "web" / "out"
    if web and not (web / "index.html").is_file():
        parser.error("First run npm ci and npm run build in web/, or pass --api-only.")
    url = os.environ.get("SERVICEFLOW_DATABASE_URL")
    with ExitStack() as stack:
        if args.temporary:
            directory = Path(stack.enter_context(TemporaryDirectory()))
            conninfo = stack.enter_context(local_postgres(directory))
        elif url:
            conninfo = url
        else:
            conninfo = stack.enter_context(local_postgres(ROOT / ".local"))
        uvicorn.run(create_app(conninfo, web), host="127.0.0.1", port=args.port)


if __name__ == "__main__":
    main()
