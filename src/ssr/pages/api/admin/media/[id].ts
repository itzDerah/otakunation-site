import type { APIRoute } from "astro";
import { checkCsrf, getAuthFromRequest } from "../../../../../lib/auth";
import { deleteMedia } from "../../../../../lib/media";

export const prerender = false;

export const POST: APIRoute = async ({ request, redirect, params }) => {
  const auth = getAuthFromRequest(request);
  if (!auth) return redirect("/admin/login", 303);

  const form = await request.formData();
  if (!checkCsrf(auth, form.get("csrf"))) {
    return new Response("Invalid CSRF token", { status: 403 });
  }

  const id = Number(params.id);
  if (Number.isInteger(id) && id > 0) deleteMedia(id);
  return redirect("/admin/media?deleted=1", 303);
};
