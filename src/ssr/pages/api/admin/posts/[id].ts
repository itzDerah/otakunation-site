import type { APIRoute } from "astro";
import { checkCsrf, getAuthFromRequest } from "../../../../../lib/auth";
import { deletePost, getPostById, updatePost, validatePostForm } from "../../../../../lib/posts";
import { putFormError } from "../../../../../lib/flash";
import { formString } from "../../../../../lib/admin";

export const prerender = false;

export const POST: APIRoute = async ({ request, redirect, params }) => {
  const auth = getAuthFromRequest(request);
  if (!auth) return redirect("/admin/login", 303);

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return redirect("/admin/posts", 303);

  const form = await request.formData();
  if (!checkCsrf(auth, form.get("csrf"))) {
    return new Response("Invalid CSRF token", { status: 403 });
  }

  const existing = getPostById(id);
  if (!existing) return redirect("/admin/posts?error=missing", 303);

  if (formString(form, "action") === "delete") {
    deletePost(id);
    return redirect("/admin/posts?deleted=1", 303);
  }

  const result = validatePostForm(form, id);
  if (!result.ok) {
    const flashId = putFormError(result.values, result.errors);
    return redirect(`/admin/posts/${id}?err=${flashId}`, 303);
  }

  updatePost(id, result.value);
  return redirect(`/admin/posts/${id}?saved=1`, 303);
};
