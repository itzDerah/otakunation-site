import type { APIRoute } from "astro";
import { destroySession, getAuthFromRequest, SESSION_COOKIE } from "../../../../lib/auth";

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const auth = getAuthFromRequest(request);
  if (auth) destroySession(auth.sessionId);
  cookies.delete(SESSION_COOKIE, { path: "/" });
  return redirect("/admin/login", 303);
};
