"""CLI utility to create a safe online SQLite backup of SHILPI."""
from app.services.backup_service import create_sqlite_backup

if __name__ == "__main__":
    info = create_sqlite_backup()
    print(f"Backup created: {info['filename']} ({info['size_bytes']} bytes)")
