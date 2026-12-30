#!/usr/bin/env node
/**
 * Create or update an admin user.
 *
 *   node scripts/create-admin.mjs <username> [--password <password>]
 *
 * If no password is given, a strong random one is generated and printed once.
 * Reads OTK_DB_PATH (defaults to .data/otakunation.sqlite in the current dir).
 */
import Database from "better-sqlite3";
import { randomBytes, scryptSync } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const username = args.find((a) => !a.startsWith("--"));
if (!username) {
  console.error("Usage: node scripts/create-admin.mjs <username> [--password <password>]");
  process.exit(1);
}

let password = process.env.OTK_ADMIN_PASSWORD || "";
const pIdx = args.indexOf("--password");
if (pIdx >= 0) password = args[pIdx + 1] || "";

let generated = false;
if (!password) {
  generated = true;
  const alphabet = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(28);
  password = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

const dbPath = process.env.OTK_DB_PATH || path.resolve(process.cwd(), ".data/otakunation.sqlite");
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`);

const salt = randomBytes(16);
const hash = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
const stored = `scrypt$16384$8$1$${salt.toString("base64")}$${hash.toString("base64")}`;
const now = new Date().toISOString();

const existing = db.prepare("select id from users where username = ?").get(username);
if (existing) {
  db.prepare("update users set password_hash = ?, updated_at = ? where id = ?").run(stored, now, existing.id);
  console.log(`Updated password for admin user "${username}".`);
} else {
  db.prepare("insert into users (username, password_hash, created_at, updated_at) values (?, ?, ?, ?)").run(
    username,
    stored,
    now,
    now,
  );
  console.log(`Created admin user "${username}".`);
}

if (generated) console.log(`Password: ${password}`);
db.close();
