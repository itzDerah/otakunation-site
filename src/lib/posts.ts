import { db } from "./db";

export const POST_TYPES = ["news", "event", "opportunity", "gallery", "page"] as const;
export type PostType = (typeof POST_TYPES)[number];

export const TYPE_LABELS: Record<PostType, string> = {
  news: "News",
  event: "Event",
  opportunity: "Opportunity",
  gallery: "Gallery",
  page: "Page",
};

export const NEWS_CATEGORIES = [
  { value: "milestone", label: "Milestone" },
  { value: "preview", label: "Preview" },
  { value: "community", label: "Community" },
] as const;

export type NewsCategory = (typeof NEWS_CATEGORIES)[number]["value"];

export type PostStatus = "draft" | "scheduled" | "published";

export interface PostRow {
  id: number;
  type: PostType;
  slug: string;
  title: string;
  excerpt: string;
  body_md: string;
  cover_image: string | null;
  cover_alt: string | null;
  category: string | null;
  is_draft: number;
  published_at: string;
  meta: string;
  created_at: string;
  updated_at: string;
}

export interface Post extends Omit<PostRow, "meta"> {
  meta: Record<string, string>;
  status: PostStatus;
}

export interface PostInput {
  type: PostType;
  slug: string;
  title: string;
  excerpt: string;
  body_md: string;
  cover_image: string | null;
  cover_alt: string | null;
  category: string | null;
  is_draft: boolean;
  published_at: string;
  meta: Record<string, string>;
}

export const META_FIELDS: Record<PostType, { key: string; label: string; kind: "text" | "datetime" | "url" }[]> = {
  news: [],
  event: [
    { key: "starts_at", label: "Starts at", kind: "datetime" },
    { key: "ends_at", label: "Ends at", kind: "datetime" },
    { key: "location", label: "Location", kind: "text" },
    { key: "mode", label: "Mode (in-person / online)", kind: "text" },
    { key: "link", label: "Link", kind: "url" },
  ],
  opportunity: [
    { key: "kind", label: "Kind (e.g. Contributor, Partner)", kind: "text" },
    { key: "deadline", label: "Deadline", kind: "datetime" },
    { key: "link", label: "Apply link", kind: "url" },
  ],
  gallery: [],
  page: [],
};

export function nowIso(): string {
  return new Date().toISOString();
}

export function isPostType(value: string): value is PostType {
  return (POST_TYPES as readonly string[]).includes(value);
}

export function statusOf(
  post: Pick<PostRow, "is_draft" | "published_at">,
  now = nowIso(),
): PostStatus {
  if (post.is_draft) return "draft";
  if (post.published_at > now) return "scheduled";
  return "published";
}

function parseMeta(raw: string): Record<string, string> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === "string") out[k] = v;
      }
      return out;
    }
  } catch {
    /* ignore */
  }
  return {};
}

function rowToPost(row: PostRow): Post {
  return { ...row, meta: parseMeta(row.meta), status: statusOf(row) };
}

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 80);
}

export function formatDate(iso: string, style: "short" | "long" = "short"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: style === "long" ? "long" : "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/** Date + time in UTC, e.g. "30 Dec 2026, 18:00 UTC". */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
    timeZoneName: "short",
  }).format(date);
}

export function isPastDate(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return !Number.isNaN(t) && t < Date.now();
}

export function categoryLabel(value: string | null): string {
  return NEWS_CATEGORIES.find((c) => c.value === value)?.label ?? (value || "Update");
}

/* ------------------------------- queries ------------------------------- */

export function listPublished(
  type: PostType,
  opts: { limit?: number; offset?: number; category?: string | null } = {},
): Post[] {
  const now = nowIso();
  const clauses = ["type = ?", "is_draft = 0", "published_at <= ?"];
  const params: unknown[] = [type, now];
  if (opts.category) {
    clauses.push("lower(category) = lower(?)");
    params.push(opts.category);
  }
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const offset = Math.max(opts.offset ?? 0, 0);
  const rows = db
    .prepare(
      `select * from posts where ${clauses.join(" and ")}
       order by published_at desc, id desc limit ? offset ?`,
    )
    .all(...params, limit, offset) as PostRow[];
  return rows.map(rowToPost);
}

export function countPublished(type: PostType, category?: string | null): number {
  const now = nowIso();
  const clauses = ["type = ?", "is_draft = 0", "published_at <= ?"];
  const params: unknown[] = [type, now];
  if (category) {
    clauses.push("lower(category) = lower(?)");
    params.push(category);
  }
  const row = db
    .prepare(`select count(*) as n from posts where ${clauses.join(" and ")}`)
    .get(...params) as { n: number };
  return row.n;
}

export function getPublishedBySlug(type: PostType, slug: string): Post | null {
  const row = db
    .prepare(
      `select * from posts where type = ? and slug = ? and is_draft = 0 and published_at <= ?`,
    )
    .get(type, slug, nowIso()) as PostRow | undefined;
  return row ? rowToPost(row) : null;
}

export function getPostById(id: number): Post | null {
  const row = db.prepare(`select * from posts where id = ?`).get(id) as PostRow | undefined;
  return row ? rowToPost(row) : null;
}

export interface AdminListFilter {
  type?: string | null;
  status?: string | null;
  q?: string | null;
}

export function listAdmin(filter: AdminListFilter = {}): Post[] {
  const now = nowIso();
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (filter.type && isPostType(filter.type)) {
    clauses.push("type = ?");
    params.push(filter.type);
  }
  if (filter.status === "draft") {
    clauses.push("is_draft = 1");
  } else if (filter.status === "scheduled") {
    clauses.push("is_draft = 0 and published_at > ?");
    params.push(now);
  } else if (filter.status === "published") {
    clauses.push("is_draft = 0 and published_at <= ?");
    params.push(now);
  }
  if (filter.q && filter.q.trim()) {
    clauses.push("(title like ? or slug like ? or excerpt like ?)");
    const like = `%${filter.q.trim().replace(/[%_]/g, "\\$&")}%`;
    params.push(like, like, like);
  }

  const where = clauses.length ? `where ${clauses.join(" and ")}` : "";
  const rows = db
    .prepare(`select * from posts ${where} order by updated_at desc, id desc limit 200`)
    .all(...params) as PostRow[];
  return rows.map(rowToPost);
}

export function postCounts(): { total: number; draft: number; scheduled: number; published: number } {
  const now = nowIso();
  const total = (db.prepare("select count(*) as n from posts").get() as { n: number }).n;
  const draft = (db.prepare("select count(*) as n from posts where is_draft = 1").get() as { n: number }).n;
  const scheduled = (
    db.prepare("select count(*) as n from posts where is_draft = 0 and published_at > ?").get(now) as { n: number }
  ).n;
  const published = (
    db.prepare("select count(*) as n from posts where is_draft = 0 and published_at <= ?").get(now) as { n: number }
  ).n;
  return { total, draft, scheduled, published };
}

export function scheduledUpcoming(limit = 5): Post[] {
  const rows = db
    .prepare(
      "select * from posts where is_draft = 0 and published_at > ? order by published_at asc limit ?",
    )
    .all(nowIso(), limit) as PostRow[];
  return rows.map(rowToPost);
}

export function recentlyUpdated(limit = 6): Post[] {
  const rows = db
    .prepare("select * from posts order by updated_at desc, id desc limit ?")
    .all(limit) as PostRow[];
  return rows.map(rowToPost);
}

export function postCountByType(type: PostType): { published: number; total: number } {
  return {
    published: countPublished(type),
    total: (db.prepare("select count(*) as n from posts where type = ?").get(type) as { n: number }).n,
  };
}

/* ------------------------------ validation ----------------------------- */

export type FormValues = Record<string, string>;

/** Extract the string fields a post form submits (for re-rendering after errors). */
export function formValues(form: FormData): FormValues {
  const values: FormValues = {};
  const allowed = new Set([
    "type",
    "title",
    "slug",
    "excerpt",
    "body_md",
    "cover_image",
    "cover_alt",
    "category",
    "published_at",
    "is_draft",
  ]);
  for (const key of allowed) {
    if (key === "is_draft") {
      const all = form.getAll("is_draft").map((v) => String(v).toLowerCase());
      values.is_draft = all.includes("1") || all.includes("on") || all.includes("true") ? "1" : "0";
    } else {
      values[key] = formStringField(form, key);
    }
  }
  for (const [key, value] of form.entries()) {
    if (key.startsWith("meta_") && typeof value === "string") values[key] = value;
  }
  return values;
}

function formStringField(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
}

export function validatePostForm(
  form: FormData,
  existingId?: number,
): { ok: true; value: PostInput } | { ok: false; errors: Record<string, string>; values: FormValues } {
  const get = (key: string): string => {
    const v = form.get(key);
    return typeof v === "string" ? v : "";
  };

  const errors: Record<string, string> = {};
  const values: FormValues = {};
  for (const key of [
    "type",
    "title",
    "slug",
    "excerpt",
    "body_md",
    "cover_image",
    "cover_alt",
    "category",
    "published_at",
    "is_draft",
  ]) {
    values[key] = get(key);
  }

  const type = get("type").trim();
  if (!isPostType(type)) errors.type = "Choose a valid content type.";
  const postType: PostType = isPostType(type) ? type : "news";

  const title = get("title").trim();
  if (!title) errors.title = "Title is required.";
  else if (title.length > 200) errors.title = "Title must be 200 characters or fewer.";

  let slug = get("slug").trim().toLowerCase();
  if (!slug && title) slug = slugify(title);
  if (!slug) errors.slug = "Slug is required.";
  else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    errors.slug = "Use lowercase letters, numbers and single hyphens only.";
  } else if (slug.length > 80) {
    errors.slug = "Slug must be 80 characters or fewer.";
  } else {
    const clash = db
      .prepare("select id from posts where type = ? and slug = ? and id != ?")
      .get(postType, slug, existingId ?? -1) as { id: number } | undefined;
    if (clash) errors.slug = `Another ${TYPE_LABELS[postType].toLowerCase()} already uses this slug.`;
  }

  const excerpt = get("excerpt").trim();
  if (excerpt.length > 400) errors.excerpt = "Excerpt must be 400 characters or fewer.";

  const body_md = get("body_md").replace(/\r\n/g, "\n");
  if (body_md.length > 200_000) errors.body_md = "Body is too long.";

  const categoryRaw = get("category").trim();
  let category: string | null = null;
  if (postType === "news" && categoryRaw) {
    if (!NEWS_CATEGORIES.some((c) => c.value === categoryRaw)) {
      errors.category = "Choose a valid category.";
    } else {
      category = categoryRaw;
    }
  }

  const cover_image = get("cover_image").trim() || null;
  if (cover_image && !/^(?:\/|https?:\/\/)/.test(cover_image)) {
    errors.cover_image = "Cover image must be a site path or an absolute URL.";
  }
  const cover_alt = get("cover_alt").trim() || null;

  const publishedRaw = get("published_at").trim();
  let published_at = nowIso();
  if (publishedRaw) {
    const d = new Date(publishedRaw);
    if (Number.isNaN(d.getTime())) errors.published_at = "Publish date is not valid.";
    else published_at = d.toISOString();
  }

  const draftValues = form.getAll("is_draft").map((value) => String(value).toLowerCase());
  const is_draft =
    draftValues.includes("1") || draftValues.includes("on") || draftValues.includes("true");
  values.is_draft = is_draft ? "1" : "0";

  const meta: Record<string, string> = {};
  for (const field of META_FIELDS[postType]) {
    const raw = get(`meta_${field.key}`).trim();
    values[`meta_${field.key}`] = raw;
    if (!raw) continue;
    if (field.kind === "datetime") {
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) {
        errors[`meta_${field.key}`] = `${field.label} is not a valid date.`;
        continue;
      }
      meta[field.key] = d.toISOString();
    } else if (field.kind === "url") {
      if (!/^https?:\/\//i.test(raw)) {
        errors[`meta_${field.key}`] = `${field.label} must start with http:// or https://`;
        continue;
      }
      meta[field.key] = raw;
    } else {
      meta[field.key] = raw.slice(0, 300);
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors, values };

  return {
    ok: true,
    value: {
      type: postType,
      slug,
      title,
      excerpt,
      body_md,
      cover_image,
      cover_alt,
      category,
      is_draft,
      published_at,
      meta,
    },
  };
}

/* -------------------------------- writes ------------------------------- */

export function createPost(input: PostInput): Post {
  const now = nowIso();
  const result = db
    .prepare(
      `insert into posts (type, slug, title, excerpt, body_md, cover_image, cover_alt, category, is_draft, published_at, meta, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.type,
      input.slug,
      input.title,
      input.excerpt,
      input.body_md,
      input.cover_image,
      input.cover_alt,
      input.category,
      input.is_draft ? 1 : 0,
      input.published_at,
      JSON.stringify(input.meta),
      now,
      now,
    );
  return getPostById(Number(result.lastInsertRowid))!;
}

export function updatePost(id: number, input: PostInput): Post | null {
  const now = nowIso();
  db.prepare(
    `update posts set type = ?, slug = ?, title = ?, excerpt = ?, body_md = ?, cover_image = ?, cover_alt = ?,
       category = ?, is_draft = ?, published_at = ?, meta = ?, updated_at = ?
     where id = ?`,
  ).run(
    input.type,
    input.slug,
    input.title,
    input.excerpt,
    input.body_md,
    input.cover_image,
    input.cover_alt,
    input.category,
    input.is_draft ? 1 : 0,
    input.published_at,
    JSON.stringify(input.meta),
    now,
    id,
  );
  return getPostById(id);
}

export function deletePost(id: number): void {
  db.prepare("delete from posts where id = ?").run(id);
}

export function publicPostPath(post: Pick<Post, "type" | "slug">): string {
  switch (post.type) {
    case "news":
      return `/news/${post.slug}`;
    case "event":
      return `/events/${post.slug}`;
    case "opportunity":
      return `/opportunities/${post.slug}`;
    case "gallery":
      return `/gallery/${post.slug}`;
    case "page":
      return `/p/${post.slug}`;
  }
}

export function listPathForType(type: PostType): string {
  switch (type) {
    case "news":
      return "/news";
    case "event":
      return "/events";
    case "opportunity":
      return "/opportunities";
    case "gallery":
      return "/gallery";
    case "page":
      return "/p";
  }
}
