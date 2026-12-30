import { randomBytes } from "node:crypto";

export interface FlashFormError {
  values: Record<string, string>;
  errors: Record<string, string>;
  expires: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __otkFlash: Map<string, FlashFormError> | undefined;
}

const store: Map<string, FlashFormError> = (globalThis.__otkFlash ??= new Map());

/** Stash rejected form values + errors so the re-rendered form can show them once. */
export function putFormError(values: Record<string, string>, errors: Record<string, string>): string {
  const id = randomBytes(9).toString("base64url");
  const now = Date.now();
  for (const [key, entry] of store) if (entry.expires < now) store.delete(key);
  store.set(id, { values, errors, expires: now + 10 * 60 * 1000 });
  return id;
}

export function takeFormError(id: string | null): { values: Record<string, string>; errors: Record<string, string> } | null {
  if (!id) return null;
  const entry = store.get(id);
  if (!entry) return null;
  store.delete(id);
  if (entry.expires < Date.now()) return null;
  return { values: entry.values, errors: entry.errors };
}
