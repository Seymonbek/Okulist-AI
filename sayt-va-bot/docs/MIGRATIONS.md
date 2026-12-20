# Database Migrations & Backup / Rollback Guide (Faza 0)

## Backup Before Migrating

SQLite (`api/kozim_dev.db`):
```powershell
Copy-Item api/kozim_dev.db "api/kozim_dev.db.bak_$(Get-Date -Format yyyyMMdd_HHmmss)"
```

PostgreSQL:
```bash
pg_dump "$DATABASE_URL" > "backup_$(date +%Y%m%d_%H%M%S).sql"
```

## Run Forward Migrations

```powershell
cd api
.\.venv\Scripts\alembic.exe upgrade head
```

## Rollback

```powershell
cd api
.\.venv\Scripts\alembic.exe downgrade -1
```

If an emergency restore from backup is required on SQLite:
```powershell
Copy-Item api/kozim_dev.db.bak_<timestamp> api/kozim_dev.db -Force
```

