import type { APIRoute } from "astro";
import { checkCsrf, getAuthFromRequest } from "../../../../lib/auth";
import { formString, wantsJson } from "../../../../lib/admin";
import { mediaUrl, saveImageUpload } from "../../../../lib/media";

export const prerender = false;

export const POST: APIRoute = async ({ request, redirect }) => {
  const auth = getAuthFromRequest(request);
  if (!auth) return redirect("/admin/login", 303);

  const form = await request.formData();
  if (!checkCsrf(auth, form.get("csrf"))) {
    return new Response("Invalid CSRF token", { status: 403 });
  }

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    if (wantsJson(request)) {
      return new Response(JSON.stringify({ ok: false, error: "No image was selected." }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    }
    return redirect("/admin/media?error=nofile", 303);
  }

  const saved = await saveImageUpload(file, formString(form, "alt"));
  if (!saved.ok) {
    if (wantsJson(request)) {
      return new Response(JSON.stringify({ ok: false, error: saved.error }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    }
    return redirect(`/admin/media?error=${encodeURIComponent(saved.error)}`, 303);
  }

  if (wantsJson(request)) {
    return new Response(
      JSON.stringify({ ok: true, url: mediaUrl(saved.media.filename), media: saved.media }),
      { headers: { "content-type": "application/json" } },
    );
  }
  return redirect("/admin/media?uploaded=1", 303);
};
