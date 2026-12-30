import type { APIRoute } from "astro";
import { checkCsrf, getAuthFromRequest } from "../../../../lib/auth";
import { createPost, validatePostForm } from "../../../../lib/posts";
import { putFormError } from "../../../../lib/flash";

export const prerender = false;

export const POST: APIRoute = async ({ request, redirect }) => {
  const auth = getAuthFromRequest(request);
  if (!auth) return redirect("/admin/login", 303);

  const form = await request.formData();
  if (!checkCsrf(auth, form.get("csrf"))) {
    return new Response("Invalid CSRF token", { status: 403 });
  }

  const result = validatePostForm(form);
  if (!result.ok) {
    const flashId = putFormError(result.values, result.errors);
    return redirect(`/admin/posts/new?err=${flashId}`, 303);
  }

  const post = createPost(result.value);
  return redirect(`/admin/posts/${post.id}?created=1`, 303);
};
