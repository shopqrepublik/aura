"""
SQLAlchemy engine/session against Supabase Postgres. DATABASE_URL is the
Session Pooler connection string from Supabase's Database settings (port
5432 -- suits a long-running Fly.io process, not the Transaction pooler
meant for serverless/many-short-lived-connections use cases).
"""
import os
import time

from sqlalchemy import create_engine
from sqlalchemy.exc import InterfaceError, OperationalError, TimeoutError as PoolTimeoutError
from sqlalchemy.orm import sessionmaker

DATABASE_URL = os.environ.get("DATABASE_URL")

# None when DATABASE_URL is unset (e.g. local UI-only dev without a .env) --
# get_db() below turns that into a clear 503 instead of a confusing crash at
# import time, same "degrade, don't crash" convention as OPENAI_API_KEY.
#
# connect_timeout bounds how long a visitor waits when the database host is
# unreachable; libpq otherwise falls back to the OS TCP timeout (minutes).
_connect_args = (
    {"connect_timeout": int(os.environ.get("DATABASE_CONNECT_TIMEOUT_SECONDS", "5"))}
    if (DATABASE_URL or "").startswith("postgres")
    else {}
)
engine = create_engine(DATABASE_URL, pool_pre_ping=True, connect_args=_connect_args) if DATABASE_URL else None
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False) if engine else None


# Errors that mean "the database cannot be reached", as opposed to a bad query
# or a violated constraint, which must keep surfacing as real defects.
DATABASE_OUTAGE_ERRORS = (OperationalError, InterfaceError, PoolTimeoutError)
DATABASE_OUTAGE_COOLDOWN_SECONDS = float(os.environ.get("DATABASE_OUTAGE_COOLDOWN_SECONDS", "15"))
_database_unavailable_until = 0.0


def mark_database_unavailable() -> None:
    """Remember an outage briefly so one scan does not pay for many timeouts."""
    global _database_unavailable_until
    _database_unavailable_until = time.monotonic() + DATABASE_OUTAGE_COOLDOWN_SECONDS


def mark_database_available() -> None:
    global _database_unavailable_until
    _database_unavailable_until = 0.0


def database_recently_unavailable() -> bool:
    return time.monotonic() < _database_unavailable_until


def get_db():
    if SessionLocal is None:
        from fastapi import HTTPException

        raise HTTPException(status_code=503, detail="database not configured (DATABASE_URL missing)")
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
