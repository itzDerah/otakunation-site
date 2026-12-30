import type { APIRoute } from "astro";
import fs from "node:fs";
import { safeUploadPath } from "../../../lib/media";

export const prerender = false;

const TYPES: Record<string, string> = {
  webp: "image/webp",
  png: "image/png",
  gif: "image/gif",
  avif: "image/avif",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};

export const GET: APIRoute = async ({ params }) => {
  const file = params.file ?? "";
  const resolved = safeUploadPath(file);
  if (!resolved) return new Response("Not found", { status: 404 });

  try {
    const data = fs.readFileSync(resolved);
    const ext = file.split(".").pop()?.toLowerCase() ?? "";
    return new Response(data, {
      headers: {
        "content-type": TYPES[ext] ?? "application/octet-stream",
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
};
