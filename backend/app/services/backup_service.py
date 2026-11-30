"""
Safe online SQLite database backup service using sqlite3.Connection.backup().
Handles WAL mode cleanly without corrupting live transactions.
"""
import re
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from app.config import settings

_SAFE_BACKUP_NAME_RE = re.compile(r"^(?:shilpi|scopesign)-backup-\d{8}-\d{6}(?:-\d+)?\.db$")


def _resolve_db_path() -> Path:
    db_path = Path(settings.DATABASE_PATH)
    if db_path.exists():
        return db_path
    url = settings.DATABASE_URL
    if ":///" in url:
        candidate = Path(url.split(":///", 1)[1])
        if candidate.exists():
            return candidate
    return db_path


def get_backup_dir() -> Path:
    bdir = Path(settings.BACKUP_DIR)
    bdir.mkdir(parents=True, exist_ok=True)
    return bdir


def create_sqlite_backup() -> dict:
    src_path = _resolve_db_path()
    if not src_path.exists():
        raise FileNotFoundError(f"Database file not found at {src_path}")

    bdir = get_backup_dir()
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    dest_name = f"shilpi-backup-{stamp}.db"
    dest_path = bdir / dest_name
    counter = 1
    while dest_path.exists():
        dest_name = f"shilpi-backup-{stamp}-{counter}.db"
        dest_path = bdir / dest_name
        counter += 1

    src_conn = sqlite3.connect(str(src_path), timeout=10.0)
    dst_conn = sqlite3.connect(str(dest_path))
    try:
        src_conn.backup(dst_conn)
        dst_conn.commit()
    finally:
        dst_conn.close()
        src_conn.close()

    stat = dest_path.stat()
    return {
        "filename": dest_name,
        "size_bytes": stat.st_size,
        "created_at": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat(),
    }


def list_sqlite_backups() -> list[dict]:
    bdir = get_backup_dir()
    items = []
    for f in sorted(bdir.glob("*-backup-*.db"), key=lambda p: p.stat().st_mtime, reverse=True):
        if not _SAFE_BACKUP_NAME_RE.match(f.name):
            continue
        stat = f.stat()
        items.append({
            "filename": f.name,
            "size_bytes": stat.st_size,
            "created_at": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat(),
        })
    return items


def resolve_safe_backup_path(filename: str) -> Path | None:
    if not _SAFE_BACKUP_NAME_RE.match(filename):
        return None
    target = (get_backup_dir() / filename).resolve()
    if target.parent != get_backup_dir().resolve() or not target.exists():
        return None
    return target
