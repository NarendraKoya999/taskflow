import assert from "node:assert/strict";
import { initialize } from "./fixture-db.mjs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const query = async (sql, args = []) => (await db.query(sql, args)).rows;
const scalar = async (sql) => Object.values((await query(sql))[0])[0];
await initialize(db);
const wait = "public.waitlist_subscribers",
  contact = "public.contact_inquiries";
for (const role of ["anon", "authenticated", "service_role"]) {
  await db.exec("set role " + role);
  for (const table of [wait, contact]) {
    assert.equal(
      await scalar(
        "select has_table_privilege(current_user,'" + table + "','INSERT')",
      ),
      role === "service_role",
    );
    await assert.rejects(query("select * from " + table), { code: "42501" });
  }
  await assert.rejects(query("select taskflow_private.prune_leads()"), {
    code: "42501",
  });
  await assert.rejects(
    query("select taskflow_private.erase_verified_email('a@example.invalid')"),
    { code: "42501" },
  );
  await db.exec("reset role");
}
await db.exec("set role service_role");
const add =
  "insert into " +
  wait +
  "(email,consent_at) values ('a@example.invalid',now())";
await query(add);
await assert.rejects(query(add), { code: "23505" });
await query(
  "insert into " +
    contact +
    "(name,email,subject,message) values ('Test','a@example.invalid','Example','Synthetic only')",
);
// Roll back this fixture so the retention tests keep their original counts.
await db.exec("begin");
const submitOnce = "insert into public.contact_inquiries(name,email,subject,message,submission_id) values ('Test','a@example.invalid','Example','Synthetic only','3717c015-9d25-464c-b578-4a789de604c1')";
await query(submitOnce);
await assert.rejects(query(submitOnce), {
  code: "23505",
  constraint: "contact_inquiries_submission_id_key",
});
await db.exec("rollback");
const redeem = "select public.taskflow_redeem_turnstile_token(repeat('a',64))";
assert.equal(await scalar(redeem), "redeemed");
assert.equal(await scalar(redeem), "duplicate");
await db.exec("begin");
for (const [endpoint, limit, global] of [
  ["contact", 2, 5],
  ["waitlist", 3, 10],
]) {
  for (let i = 0; i <= limit; i++)
    assert.equal(
      await scalar(
        "select public.taskflow_take_client_submission_slot('" +
          endpoint +
          "',repeat('b',64))",
      ),
      i < limit,
    );
  for (let i = 0; i <= global; i++)
    assert.equal(
      await scalar(
        "select public.taskflow_take_submission_slot('" + endpoint + "')",
      ),
      i < global,
    );
}
await db.exec("commit; reset role");
await db.exec(
  "insert into " +
    wait +
    "(email,consent_at,created_at) values ('old@example.invalid',now(),now()-interval '32 days'); insert into " +
    contact +
    "(name,email,subject,message,created_at) values ('Old','old@example.invalid','Old','Expired inquiry',now()-interval '32 days')",
);
assert.equal(Number(await scalar("select taskflow_private.prune_leads()")), 2);
const snapshot = await db.dumpDataDir();
assert.equal(
  Number(
    await scalar(
      "select taskflow_private.erase_verified_email(' A@example.invalid ')",
    ),
  ),
  2,
);
for (const table of [wait, contact])
  assert.equal(Number(await scalar("select count(*) from " + table)), 0);
await db.close();
const restored = new PGlite({ loadDataDir: snapshot });
for (const table of [wait, contact])
  assert.deepEqual((await restored.query("select email from " + table)).rows, [
    { email: "a@example.invalid" },
  ]);
await assert.rejects(restored.exec("set role anon; select * from " + wait), {
  code: "42501",
});
await restored.close();
console.log(
  "Embedded PostgreSQL passed: grants, duplicate, replay, quotas, retention, erasure and restore.",
);
