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
