import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import path from "node:path";

const pg = new EmbeddedPostgres({
  databaseDir: process.env.EMBEDDED_PG_DATA || ".data/postgres",
  user: "postgres",
  password: "password",
  port: Number(process.env.EMBEDDED_PG_PORT || 55432),
  persistent: true,
  autoRehydrateSymlinks: true
});

async function main() {
  const marker = path.join(process.env.EMBEDDED_PG_DATA || ".data/postgres", "PG_VERSION");
  if (!fs.existsSync(marker)) await pg.initialise();
  await pg.start();
  console.log(`PostgreSQL listening on localhost:${Number(process.env.EMBEDDED_PG_PORT || 55432)}`);
  console.log("DATABASE_URL=postgres://postgres:password@localhost:55432/tennis_club_saas");
  const keepAlive = () => new Promise(() => undefined);
  process.on("SIGINT", async () => {
    await pg.stop();
    process.exit(0);
  });
  process.on("SIGTERM", async () => {
    await pg.stop();
    process.exit(0);
  });
  await keepAlive();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
