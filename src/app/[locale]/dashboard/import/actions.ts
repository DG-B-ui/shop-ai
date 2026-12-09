"use server";

import { headers } from "next/headers";
import { localeFromCookieHeader } from "@/i18n/api-locale";
import { redirect } from "@/i18n/navigation";
import { checkUploadFile } from "@/lib/import-file";
import type { ImportErrorCode } from "@/lib/import-issues";
import { importMappingSchema, type ImportMapping } from "@/lib/import-mapping";
import { auth } from "@/server/auth";
import {
  confirmImport,
  ImportConflictError,
  previewImport,
  type ConfirmResult,
  type ImportPreview,
} from "@/server/services/csv-import";
import { DemoShopReadOnlyError } from "@/server/services/shop-errors";
import { getShopForOwner } from "@/server/services/shops";

// Thin doors to the CSV import service: they authenticate, take the shop from
// the session (never from the form), validate the upload and the mapping, and
// return codes the UI translates. Server Actions cannot read
// next/root-params, so the redirect locale comes from the NEXT_LOCALE cookie.

type Failure = { ok: false; error: ImportErrorCode };

export type PreviewActionResult = { ok: true; preview: ImportPreview } | Failure;
export type ConfirmActionResult = { ok: true; result: ConfirmResult } | Failure;

type Upload = { shopId: string; file: Uint8Array; mapping: ImportMapping | undefined };

async function readUpload(formData: FormData): Promise<Upload | Failure> {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) {
    return redirect({
      href: "/sign-in",
      locale: localeFromCookieHeader(requestHeaders.get("cookie")),
    });
  }

  const shop = await getShopForOwner(session.user.id);
  if (!shop) return { ok: false, error: "noShop" };

  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "noFile" };
  // Checked before reading the body into memory.
  const fileError = checkUploadFile(file);
  if (fileError) return { ok: false, error: fileError };

  let mapping: ImportMapping | undefined;
  const mappingField = formData.get("mapping");
  if (typeof mappingField === "string") {
    let json: unknown;
    try {
      json = JSON.parse(mappingField);
    } catch {
      return { ok: false, error: "invalidMapping" };
    }
    const parsed = importMappingSchema.safeParse(json);
    if (!parsed.success) return { ok: false, error: "invalidMapping" };
    mapping = parsed.data;
  }

  return { shopId: shop.id, file: new Uint8Array(await file.arrayBuffer()), mapping };
}

export async function previewImportAction(formData: FormData): Promise<PreviewActionResult> {
  const upload = await readUpload(formData);
  if ("error" in upload) return upload;

  try {
    return { ok: true, preview: await previewImport(upload) };
  } catch (error) {
    if (error instanceof DemoShopReadOnlyError) return { ok: false, error: "readOnly" };
    throw error;
  }
}

export async function confirmImportAction(formData: FormData): Promise<ConfirmActionResult> {
  const upload = await readUpload(formData);
  if ("error" in upload) return upload;
  if (!upload.mapping) return { ok: false, error: "invalidMapping" };

  try {
    const result = await confirmImport({ ...upload, mapping: upload.mapping });
    return { ok: true, result };
  } catch (error) {
    if (error instanceof ImportConflictError) return { ok: false, error: "conflict" };
    if (error instanceof DemoShopReadOnlyError) return { ok: false, error: "readOnly" };
    throw error;
  }
}
