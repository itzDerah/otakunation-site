import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { db } from "./db";

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [alg, n, r, p, saltB64, hashB64] = stored.split("$");
    if (alg !== "scrypt") return false;
    const salt = Buffer.from(saltB64, "base64");
    const expected = Buffer.from(hashB64, "base64");
    const actual = scryptSync(password, salt, expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
    });
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export const SESSION_COOKIE = "otk_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

export interface SessionUser {
  id: number;
  username: string;
}

export interface AuthContext {
  user: SessionUser;
  sessionId: string;
  csrf: string;
}

export function sha256hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function createSession(userId: number, ip: string, userAgent: string) {
  const token = randomBytes(32).toString("base64url");
  const id = sha256hex(token);
  const csrf = randomBytes(24).toString("base64url");
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);

  db.prepare("delete from sessions where expires_at <= ?").run(now.toISOString());
  db.prepare(
    `insert into sessions (id, user_id, csrf, ip, user_agent, created_at, expires_at)
     values (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, userId, csrf, ip.slice(0, 120), userAgent.slice(0, 300), now.toISOString(), expires.toISOString());

  return { token, csrf, expiresAt: expires };
}

export function getAuthFromRequest(request: Request): AuthContext | null {
  const cookieHeader = request.headers.get("cookie") ?? "";
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`));
  if (!match) return null;

  let token: string;
  try {
    token = decodeURIComponent(match[1]);
  } catch {
    return null;
  }

  const id = sha256hex(token);
  const row = db
    .prepare(
      `select s.id as session_id, s.csrf as csrf, s.expires_at as expires_at,
              u.id as user_id, u.username as username
       from sessions s join users u on u.id = s.user_id
       where s.id = ?`,
    )
    .get(id) as
    | { session_id: string; csrf: string; expires_at: string; user_id: number; username: string }
    | undefined;

  if (!row) return null;
  if (row.expires_at <= new Date().toISOString()) {
    db.prepare("delete from sessions where id = ?").run(id);
    return null;
  }

  return {
    user: { id: row.user_id, username: row.username },
    sessionId: row.session_id,
    csrf: row.csrf,
  };
}

export function destroySession(sessionId: string): void {
  db.prepare("delete from sessions where id = ?").run(sessionId);
}

export function checkCsrf(auth: AuthContext, submitted: FormDataEntryValue | null): boolean {
  const value = typeof submitted === "string" ? submitted : "";
  if (!value) return false;
  const a = Buffer.from(auth.csrf);
  const b = Buffer.from(value);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function isSecureRequest(request: Request, url: URL): boolean {
  return url.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
}

export function sessionCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim().slice(0, 90);
  return (request.headers.get("x-real-ip") ?? "unknown").slice(0, 90);
}

const LOCK_WINDOW_MINUTES = 15;
const MAX_ATTEMPTS = 5;

export function loginLocked(ip: string, username: string): boolean {
  const since = new Date(Date.now() - LOCK_WINDOW_MINUTES * 60 * 1000).toISOString();
  const row = db
    .prepare(
      `select count(*) as n from login_attempts
       where created_at > ? and (ip = ? or lower(username) = lower(?))`,
    )
    .get(since, ip, username) as { n: number };
  return row.n >= MAX_ATTEMPTS;
}

export function recordLoginFailure(ip: string, username: string): void {
  const now = new Date().toISOString();
  db.prepare("insert into login_attempts (ip, username, created_at) values (?, ?, ?)").run(
    ip,
    username.toLowerCase().slice(0, 120),
    now,
  );
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  db.prepare("delete from login_attempts where created_at < ?").run(cutoff);
}

export function clearLoginFailures(ip: string, username: string): void {
  db.prepare("delete from login_attempts where ip = ? or lower(username) = lower(?)").run(ip, username);
}
