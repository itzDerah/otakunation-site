import type { APIRoute } from "astro";
import { categoryLabel, formatDate, listPublished } from "../../../lib/posts";
import { markdownToText } from "../../../lib/markdown";

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? "20") || 20, 1), 50);
  const offset = Math.max(Number(url.searchParams.get("offset") ?? "0") || 0, 0);
  const category = url.searchParams.get("category");

  const items = listPublished("news", { limit, offset, category: category || null });

  const payload = {
    items: items.map((post) => ({
      id: post.id,
      slug: post.slug,
      title: post.title,
      excerpt: post.excerpt || markdownToText(post.body_md, 180),
      category: post.category,
      categoryLabel: categoryLabel(post.category),
      publishedAt: post.published_at,
      dateLabel: formatDate(post.published_at),
      coverImage: post.cover_image,
      coverAlt: post.cover_alt,
      url: `/news/${post.slug}`,
    })),
  };

  return new Response(JSON.stringify(payload), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=30",
      "access-control-allow-origin": "*",
    },
  });
};
