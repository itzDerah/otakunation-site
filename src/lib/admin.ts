import type { APIContext } from "astro";
import { getAuthFromRequest, type AuthContext } from "./auth";

export function getAuth(context: APIContext): AuthContext | null {
  return getAuthFromRequest(context.request);
}

/** Returns the auth context, or a redirect response to the login page. */
export function requireAdmin(context: APIContext): AuthContext | Response {
  const auth = getAuthFromRequest(context.request);
  if (auth) return auth;
  const next = encodeURIComponent(context.url.pathname + context.url.search);
  return context.redirect(`/admin/login?next=${next}`);
}

export function isResponse(value: unknown): value is Response {
  return value instanceof Response;
}

export function safeNext(value: string | null | undefined): string {
  if (!value) return "/admin";
  if (!value.startsWith("/admin") || value.startsWith("//")) return "/admin";
  return value;
}

export function formString(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

export function wantsJson(request: Request): boolean {
  return (request.headers.get("accept") ?? "").includes("application/json");
}
