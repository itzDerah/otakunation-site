import type { APIRoute } from "astro";
import { db } from "../../../../lib/db";
import {
  clearLoginFailures,
  clientIp,
  createSession,
  isSecureRequest,
  loginLocked,
  recordLoginFailure,
  SESSION_COOKIE,
  sessionCookieOptions,
  verifyPassword,
} from "../../../../lib/auth";
import { formString, safeNext } from "../../../../lib/admin";

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, redirect, url }) => {
  const form = await request.formData();
  const username = formString(form, "username").trim();
  const password = formString(form, "password");
  const next = safeNext(formString(form, "next"));
  const ip = clientIp(request);

  if (loginLocked(ip, username)) {
    return redirect(`/admin/login?error=locked&next=${encodeURIComponent(next)}`, 303);
  }

  const user = db
    .prepare("select id, username, password_hash from users where username = ?")
    .get(username) as { id: number; username: string; password_hash: string } | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    recordLoginFailure(ip, username);
    return redirect(`/admin/login?error=1&next=${encodeURIComponent(next)}`, 303);
  }

  clearLoginFailures(ip, user.username);
  const session = createSession(user.id, ip, request.headers.get("user-agent") ?? "");
  cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(isSecureRequest(request, url)));
  return redirect(next, 303);
};
