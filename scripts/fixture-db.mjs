import { readFileSync, readdirSync } from "node:fs";
export async function initialize(db) {
  const read = (path) => readFileSync("supabase/" + path, "utf8");
  await db.exec(
    "create role anon; create role authenticated; create role service_role bypassrls;",
  );
  for (const name of readdirSync("supabase/migrations").sort()) {
    if (name.includes("restrict_rls_trigger")) continue; // hosted platform trigger
    // Embedded PostgreSQL lacks pg_cron. Exercise job bodies explicitly.
    const sql = read("migrations/" + name)
      .split("select cron.schedule(")[0]
      .replace("create extension if not exists pg_cron;", "");
    await db.exec(sql);
  }
  await db.exec(
    read("review/lead-retention.sql").split("select cron.schedule(")[0] +
      "commit;",
  );
}
