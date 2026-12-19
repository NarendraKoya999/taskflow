import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { initialize } from "./fixture-db.mjs";
import { snapshot, seal, unlock, rehearse, parseDeletionList } from "./lead-backup.mjs";
const db = new PGlite();
await initialize(db);
for (const day of [1,29,31]) {
  const email = `user${day}@example.invalid`;
  await db.query("insert into public.waitlist_subscribers(email,consent_at,created_at) values ($1,now(),now()-$2::interval)", [email, day+" days"]);
  await db.query("insert into public.contact_inquiries(name,email,subject,message,created_at) values ('Test',$1,'Test',$2,now()-$3::interval)", [email, "Line one\n'☀' test", day+" days"]);
}
// Include both older contacts without IDs and a newer retry-protected inquiry.
await db.exec("update public.contact_inquiries set submission_id=gen_random_uuid() where email='user29@example.invalid'");
const raw = Buffer.from(JSON.stringify((await db.query(snapshot)).rows[0].payload));
await db.close();
const password = "synthetic fixture only";
const bytes = seal(raw, password);
assert(!bytes.includes("example.invalid"));
assert.notDeepEqual(bytes, seal(raw, password));
assert.throws(() => unlock(bytes, password+"!"));
const damaged = Buffer.from(bytes);
damaged[49] ^= 1;
assert.throws(() => unlock(damaged, password));
assert.throws(() => unlock(bytes.subarray(0,-1), password));
const payload = unlock(bytes, password);
assert.deepEqual(payload, JSON.parse(raw.toString()));
assert.equal(payload.contact_inquiries.filter(row => row.submission_id).length, 1);
const addresses = parseDeletionList(Buffer.from("\uFEFF\tUSER1@example.invalid \r\nUSER1@example.invalid\r\n"));
assert.deepEqual(addresses, ["USER1@example.invalid"]);
for (const bad of ["\r\n", "case,email", "a@example.invalid\nbad", "a@\u200bexample.invalid", "a@example.invalid\0"])
  assert.throws(() => parseDeletionList(Buffer.from(bad)));
assert.throws(() => parseDeletionList(Buffer.from([0xff, 0xfe])));
const replayed = await rehearse(payload, addresses);
for (const table of Object.values(replayed))
  assert.deepEqual(table, { restored: 3, remaining: 1 });
const result = await rehearse(payload, ["user1@example.invalid","user1@example.invalid"]);
for (const table of Object.values(result))
  assert.deepEqual(table, { restored: 3, remaining: 1 });
console.log("Encrypted restore, deletion replay, expiry and corrupt file checks passed");
