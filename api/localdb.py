"""A private, local PostgreSQL cluster for demos and disposable integration tests."""

import secrets
import socket
from contextlib import contextmanager
from pathlib import Path

from psycopg.conninfo import make_conninfo


@contextmanager
def local_postgres(directory: Path):
    import pgserver

    directory = directory.resolve()
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    data = directory / "data"
    password = directory / "password"
    if not (data / "PG_VERSION").is_file():
        if not password.exists():
            password.touch(mode=0o600, exist_ok=False)
            password.write_text(secrets.token_hex(32), encoding="ascii")
        pgserver.initdb(
            ["-U", "demo", "-E", "UTF8", "-A", "scram-sha-256", f"--pwfile={password}"],
            pgdata=data,
        )
    # Let the OS pick a free loopback port. PostgreSQL refuses startup if it
    # becomes occupied between releasing this socket and starting the server.
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    options = f"-h 127.0.0.1 -p {port} -c unix_socket_directories="
    pgserver.pg_ctl(
        ["-l", str(directory / "postgres.log"), "-o", options, "-w", "start"],
        pgdata=data,
    )
    try:
        yield make_conninfo(
            host="127.0.0.1",
            port=port,
            user="demo",
            dbname="postgres",
            password=password.read_text(encoding="ascii").strip(),
        )
    finally:
        pgserver.pg_ctl(["-w", "-m", "fast", "stop"], pgdata=data)
