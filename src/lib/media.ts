import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { db } from "./db";

export const UPLOADS_DIR =
  process.env.OTK_UPLOADS_DIR || path.resolve(process.cwd(), ".data/uploads");
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp", "avif", "gif", "tiff"]);

export interface MediaRow {
  id: number;
  filename: string;
  original_name: string | null;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  alt: string | null;
  created_at: string;
}

export function mediaUrl(filename: string): string {
  return `/uploads/${filename}`;
}

export function listMedia(limit = 120): MediaRow[] {
  return db
    .prepare("select * from media order by created_at desc, id desc limit ?")
    .all(limit) as MediaRow[];
}

export function getMedia(id: number): MediaRow | null {
  return (db.prepare("select * from media where id = ?").get(id) as MediaRow | undefined) ?? null;
}

export function getMediaByFilename(filename: string): MediaRow | null {
  return (
    (db.prepare("select * from media where filename = ?").get(filename) as MediaRow | undefined) ??
    null
  );
}

export type UploadResult =
  | { ok: true; media: MediaRow }
  | { ok: false; error: string };

export async function saveImageUpload(file: File, alt: string): Promise<UploadResult> {
  if (!file || typeof file === "string") return { ok: false, error: "No image was selected." };
  if (file.size === 0) return { ok: false, error: "The selected file is empty." };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: "Images must be 8 MB or smaller." };

  const input = Buffer.from(await file.arrayBuffer());

  let format: string | undefined;
  try {
    const meta = await sharp(input).metadata();
    format = meta.format;
  } catch {
    return { ok: false, error: "That file is not a valid image." };
  }
  if (!format || !ALLOWED_FORMATS.has(format)) {
    return { ok: false, error: "Images only: JPEG, PNG, WebP, AVIF, GIF or TIFF." };
  }

  fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  let output: Buffer;
  try {
    output = await sharp(input, { animated: false })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return { ok: false, error: "The image could not be processed." };
  }

  const info = await sharp(output).metadata();
  const filename = `${Date.now().toString(36)}-${randomBytes(6).toString("hex")}.webp`;
  const dest = path.join(UPLOADS_DIR, filename);
  fs.writeFileSync(dest, output, { mode: 0o600 });

  const now = new Date().toISOString();
  const result = db
    .prepare(
      `insert into media (filename, original_name, mime, size, width, height, alt, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      filename,
      (file.name || "").slice(0, 200) || null,
      "image/webp",
      output.length,
      info.width ?? null,
      info.height ?? null,
      alt.trim().slice(0, 300) || null,
      now,
    );

  return { ok: true, media: getMedia(Number(result.lastInsertRowid))! };
}

export function deleteMedia(id: number): void {
  const row = getMedia(id);
  if (!row) return;
  try {
    fs.unlinkSync(path.join(UPLOADS_DIR, row.filename));
  } catch {
    /* file already gone */
  }
  db.prepare("delete from media where id = ?").run(id);
}

export function safeUploadPath(filename: string): string | null {
  if (!/^[a-z0-9][a-z0-9.-]*\.(webp|png|jpg|jpeg|gif|avif)$/i.test(filename)) return null;
  const resolved = path.join(UPLOADS_DIR, filename);
  if (!resolved.startsWith(path.resolve(UPLOADS_DIR) + path.sep)) return null;
  return resolved;
}
