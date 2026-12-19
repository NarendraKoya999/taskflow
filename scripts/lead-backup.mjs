import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { initialize } from "./fixture-db.mjs";

const tables = ["waitlist_subscribers", "contact_inquiries"];
const maxBytes = 32 * 1024 * 1024;
// One statement gives both tables the same snapshot. Exclude transient security data.
export const snapshot = `select json_build_object('captured',now(),
  'waitlist_subscribers',array(select w from public.waitlist_subscribers w),
  'contact_inquiries',array(select c from public.contact_inquiries c)) as payload`;

function key(password, salt) {
  if (password.length < 20) throw Error("Short passphrase");
  return scryptSync(password, salt, 32, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 });
}

export function seal(raw, password) {
  if (raw.length > maxBytes) throw Error("Snapshot too large");
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(password, salt), iv);
  const data = Buffer.concat([cipher.update(raw), cipher.final()]);
  return Buffer.concat([Buffer.from("TF01"), salt, iv, cipher.getAuthTag(), data]);
}

export function unlock(bytes, password) {
  if (bytes.length > maxBytes + 48 || bytes.subarray(0, 4).toString() !== "TF01")
    throw Error("Invalid format");
  const decipher = createDecipheriv("aes-256-gcm",
    key(password, bytes.subarray(4, 20)), bytes.subarray(20, 32));
  decipher.setAuthTag(bytes.subarray(32, 48));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(48)), decipher.final()]).toString());
}

// Never accept an external restore destination. Only trusted, reviewed migrations run.
export async function rehearse(payload, deletions = []) {
  if (!Number.isFinite(Date.parse(payload.captured))) throw Error("Missing timestamp");
  const db = new PGlite();
  try {
    await initialize(db);
    const result = {};
    for (const table of tables) {
      const rows = payload[table];
      if (!Array.isArray(rows)) throw Error("Missing table");
      await db.query(`insert into public.${table}
        select * from json_populate_recordset(null::public.${table},$1::json)`,
        [JSON.stringify(rows)]);
      const count = await db.query(`select count(*)::int as n from public.${table}`);
      if (count.rows[0].n !== rows.length) throw Error("Count mismatch");
      result[table] = { restored: rows.length };
    }
    for (const email of deletions)
      await db.query("select taskflow_private.erase_verified_email($1)", [email]);
    await db.exec("select taskflow_private.prune_leads()");
    for (const table of tables) {
      const count = await db.query(`select count(*)::int as n from public.${table}`);
      result[table].remaining = count.rows[0].n;
    }
    return result;
  } finally {
    await db.close();
  }
}

// Only the private, snapshot-specific replay list belongs here.
export function parseDeletionList(bytes) {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const addresses = new Set();
  for (const line of text.split(/\r?\n/)) {
    const address = line.replace(/^[ \t]+|[ \t]+$/g, "");
    if (!address) continue;
    if (address.length > 254 || !/^[^\s@,;<>\p{C}]+@[^\s@,;<>\p{C}]+$/u.test(address))
      throw Error("Invalid deletion list");
    addresses.add(address);
  }
  if (!addresses.size) throw Error("Empty deletion list");
  return [...addresses];
}

async function run() {
  const [, , mode, file, ledger] = process.argv;
  if (!file?.endsWith(".tfenc") || !["save","check"].includes(mode) || process.stdin.isTTY)
    throw Error("Invalid invocation");
  const password = readFileSync(0, "utf8").replace(/\r?\n$/, "");
  if (mode === "save") {
    if (!process.env.PGSERVICE || password.length < 20) throw Error("Missing configuration");
    const raw = execFileSync("psql", ["-XqAtw", "-v", "ON_ERROR_STOP=1", "-c", snapshot], {
      env: { ...process.env, PGCLIENTENCODING: "UTF8", PGOPTIONS: "-c default_transaction_read_only=on -c statement_timeout=30000" },
      maxBuffer: maxBytes, timeout: 45000, stdio: ["ignore", "pipe", "pipe"]
    });
    const encrypted = seal(raw, password);
    const payload = unlock(encrypted, password);
    const report = await rehearse(payload);
    writeFileSync(resolve(file), encrypted, { flag: "wx", mode: 0o600 });
    console.log("Saved encrypted copy", payload.captured, report);
  } else {
    const deletions = ledger ? parseDeletionList(readFileSync(ledger)) : [];
    const payload = unlock(readFileSync(file), password);
    const report = await rehearse(payload, deletions);
    console.log("Disposable restore", payload.captured, report);
    console.log(ledger ? "Deletion list processed. Verify scope and counts." : "No deletion list supplied. Expiry only.");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run().catch(() => {
    console.error("Backup check failed. Verify prerequisites, connection, file, deletion list and passphrase. No restore to a hosted database was attempted.");
    process.exitCode = 1;
  });
