from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy import event, text
from app.config import settings

engine = create_async_engine(
    settings.DATABASE_URL,
    echo=False,
    connect_args={"check_same_thread": False},
)


@event.listens_for(engine.sync_engine, "connect")
def _set_sqlite_pragma(dbapi_conn, _):
    cursor = dbapi_conn.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA synchronous=NORMAL")
    cursor.execute("PRAGMA busy_timeout=5000")
    cursor.close()


AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


async def _ensure_column(conn, table: str, column: str, sql_type: str):
    res = await conn.execute(text(f"PRAGMA table_info({table})"))
    cols = {row[1] for row in res.fetchall()}
    if column not in cols:
        await conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {sql_type}"))


async def init_db():
    async with engine.begin() as conn:
        import app.models  # noqa: F401
        await conn.run_sync(Base.metadata.create_all)

        # Forward migrations for existing SQLite files (preserves all existing records)
        await _ensure_column(conn, "change_orders", "client_request_id", "VARCHAR(64)")
        await conn.execute(
            text("CREATE UNIQUE INDEX IF NOT EXISTS uq_site_client_request_idx ON change_orders (site_id, client_request_id)")
        )
        await _ensure_column(conn, "change_orders", "specs_json", "TEXT")
        await _ensure_column(conn, "change_orders", "requested_by_role", "VARCHAR(30) DEFAULT 'supervisor' NOT NULL")
        await _ensure_column(conn, "change_orders", "parent_change_order_id", "INTEGER")
        await _ensure_column(conn, "change_orders", "linked_materials_order_id", "INTEGER")
        await _ensure_column(conn, "change_orders", "total_price_paise", "INTEGER DEFAULT 0 NOT NULL")
        await _ensure_column(conn, "change_orders", "approved_total_price_paise", "INTEGER")
        await _ensure_column(conn, "change_orders", "supervisor_confirmed_at", "DATETIME")
        await _ensure_column(conn, "change_orders", "supervisor_confirmed_version", "INTEGER")

        # Backfill paise columns from legacy float values safely if 0
        await conn.execute(
            text(
                "UPDATE change_orders "
                "SET total_price_paise = CAST(ROUND(COALESCE(total_price, 0) * 100) AS INTEGER) "
                "WHERE total_price_paise = 0 AND COALESCE(total_price, 0) > 0"
            )
        )
        await conn.execute(
            text(
                "UPDATE change_orders "
                "SET approved_total_price_paise = CAST(ROUND(approved_total_price * 100) AS INTEGER) "
                "WHERE approved_total_price_paise IS NULL AND approved_total_price IS NOT NULL"
            )
        )
        await conn.execute(
            text(
                "UPDATE change_orders "
                "SET supervisor_confirmed_at = COALESCE(sent_at, created_at), "
                "    supervisor_confirmed_version = version "
                "WHERE status != 'draft' AND supervisor_confirmed_at IS NULL AND confirmed_text IS NOT NULL"
            )
        )

        # Users migrations
        await _ensure_column(conn, "users", "voice_profile_json", "TEXT")
        await _ensure_column(conn, "users", "voice_enrollment_phrase", "VARCHAR(300)")
        await _ensure_column(conn, "users", "voice_enrolled_at", "DATETIME")
        await _ensure_column(conn, "users", "voice_consent_given_at", "DATETIME")
        await _ensure_column(conn, "users", "email_verified", "BOOLEAN DEFAULT 1 NOT NULL")
        await _ensure_column(conn, "users", "email_verified_at", "DATETIME")
        await _ensure_column(conn, "users", "onboarding_completed", "BOOLEAN DEFAULT 0 NOT NULL")
        await _ensure_column(conn, "users", "deleted_at", "DATETIME")

        # Approval records migrations
        await _ensure_column(conn, "approval_records", "step1_confirmed_at", "DATETIME")
        await _ensure_column(conn, "approval_records", "voice_transcript", "TEXT")
        await _ensure_column(conn, "approval_records", "voice_match_score", "FLOAT")
        await _ensure_column(conn, "approval_records", "audio_proof_base64", "TEXT")
        await _ensure_column(conn, "approval_records", "total_price_paise_at_decision", "INTEGER")
        await _ensure_column(conn, "approval_records", "snapshot_json", "TEXT")
        await _ensure_column(conn, "approval_records", "approval_method", "VARCHAR(50) DEFAULT 'authenticated_account' NOT NULL")
        await _ensure_column(conn, "approval_records", "voice_consent_given", "BOOLEAN DEFAULT 0 NOT NULL")

        await conn.execute(
            text(
                "UPDATE approval_records "
                "SET total_price_paise_at_decision = CAST(ROUND(COALESCE(total_price_at_decision, 0) * 100) AS INTEGER) "
                "WHERE total_price_paise_at_decision IS NULL"
            )
        )
