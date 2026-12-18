# Database backups

`westfield-demo-*.dump` — PostgreSQL custom-format dumps of the local demo
database (all Westfield content, published versions, assets metadata, users,
memberships, shop products/orders). These exist so the demo state survives
losing `.data/postgres`, which is gitignored local-only state.

Restore into a fresh local database:

```sh
# with the embedded postgres running on port 55432
pg_restore -h localhost -p 55432 -U postgres -d tennis_club_saas --clean --if-exists backups/westfield-demo-YYYYMMDD.dump
```

Regenerate a fresh backup after significant demo-data work:

```sh
pg_dump -h localhost -p 55432 -U postgres -Fc tennis_club_saas > backups/westfield-demo-$(date +%Y%m%d).dump
```

## Production Neon restore point — 2026-12-17

A point-in-time copy of the production `courtier` Neon project was created as
branch `production-backup-2026-12-17` (`br-spring-shape-aw9jqmiz`) from
production `main` at LSN `0/21443D8`. Its compute endpoint was suspended after
verification; the branch data remains available and can be restarted or restored
from the Neon console when needed.

Verification performed:

- schema diff against production `main`: empty
- production and backup row counts matched for clubs, courts, court events,
  transactional emails, and schema migrations
- latest migration in both: `0009_communication_emails.sql`
- the earlier manual snapshot `snap-small-sky-awdrrkud` was restored into
  temporary branch `production-restore-test-2026-12-17` with `finalize: false`;
  the restored branch reached `ready` and contained the expected pre-migration
  schema state. Its compute endpoint was also suspended.

No production branch was overwritten or finalized during the restore test.
