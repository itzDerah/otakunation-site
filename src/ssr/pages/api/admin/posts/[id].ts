import type { APIRoute } from "astro";
import { checkCsrf, getAuthFromRequest } from "../../../../../lib/auth";
import { deletePost, formValues, getPostById, updatePost, validatePostForm } from "../../../../../lib/posts";
import { putFormError } from "../../../../../lib/flash";
import { formString } from "../../../../../lib/admin";
import { mediaUrl, saveImageUpload } from "../../../../../lib/media";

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

  let coverError: string | null = null;
  const coverFile = form.get("cover_file");
  if (coverFile instanceof File && coverFile.size > 0) {
    const saved = await saveImageUpload(coverFile, formString(form, "cover_alt"));
    if (saved.ok) form.set("cover_image", mediaUrl(saved.media.filename));
    else coverError = saved.error;
  }

  const result = validatePostForm(form, id);
  if (!result.ok || coverError) {
    const errors = result.ok ? {} : { ...result.errors };
    if (coverError) errors.cover_image = coverError;
    const values = result.ok ? formValues(form) : result.values;
    const flashId = putFormError(values, errors);
    return redirect(`/admin/posts/${id}?err=${flashId}`, 303);
  }

  updatePost(id, result.value);
  return redirect(`/admin/posts/${id}?saved=1`, 303);
};
