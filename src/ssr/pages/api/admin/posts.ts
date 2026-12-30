import type { APIRoute } from "astro";
import { checkCsrf, getAuthFromRequest } from "../../../../lib/auth";
import { createPost, formValues, validatePostForm } from "../../../../lib/posts";
import { putFormError } from "../../../../lib/flash";
import { mediaUrl, saveImageUpload } from "../../../../lib/media";
import { formString } from "../../../../lib/admin";

export const prerender = false;

export const POST: APIRoute = async ({ request, redirect }) => {
  const auth = getAuthFromRequest(request);
  if (!auth) return redirect("/admin/login", 303);

  const form = await request.formData();
  if (!checkCsrf(auth, form.get("csrf"))) {
    return new Response("Invalid CSRF token", { status: 403 });
  }

  let coverError: string | null = null;
  const coverFile = form.get("cover_file");
  if (coverFile instanceof File && coverFile.size > 0) {
    const saved = await saveImageUpload(coverFile, formString(form, "cover_alt"));
    if (saved.ok) form.set("cover_image", mediaUrl(saved.media.filename));
    else coverError = saved.error;
  }

  const result = validatePostForm(form);
  if (!result.ok || coverError) {
    const errors = result.ok ? {} : { ...result.errors };
    if (coverError) errors.cover_image = coverError;
    const values = result.ok ? formValues(form) : result.values;
    const flashId = putFormError(values, errors);
    return redirect(`/admin/posts/new?err=${flashId}`, 303);
  }

  const post = createPost(result.value);
  return redirect(`/admin/posts/${post.id}?created=1`, 303);
};
