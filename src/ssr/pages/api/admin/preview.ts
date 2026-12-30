import type { APIRoute } from "astro";
import { getAuthFromRequest } from "../../../../lib/auth";
import { renderMarkdown } from "../../../../lib/markdown";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const auth = getAuthFromRequest(request);
  if (!auth) return new Response(JSON.stringify({ error: "Unauthorised" }), { status: 401 });

  let payload: { csrf?: string; body_md?: string };
  try {
    payload = (await request.json()) as { csrf?: string; body_md?: string };
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400 });
  }

  if (!payload.csrf || payload.csrf !== auth.csrf) {
    return new Response(JSON.stringify({ error: "Invalid CSRF token" }), { status: 403 });
  }
  const md = typeof payload.body_md === "string" ? payload.body_md : "";
  if (md.length > 200_000) return new Response(JSON.stringify({ error: "Too long" }), { status: 413 });

  return new Response(JSON.stringify({ html: renderMarkdown(md) }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
};
