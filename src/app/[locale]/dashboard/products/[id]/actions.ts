"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { localeFromCookieHeader } from "@/i18n/api-locale";
import { redirect } from "@/i18n/navigation";
import type { EditIssues, ReviewErrorCode } from "@/lib/description-edit";
import type { DescriptionDto } from "@/lib/generation-events";
import { auth } from "@/server/auth";
import {
  approveVersion,
  DescriptionValidationError,
  saveEditedVersion,
  UnchangedEditError,
  unapproveVersion,
  VersionNotFoundError,
} from "@/server/services/description-review";
import { ProductNotFoundError } from "@/server/services/descriptions";
import { DemoShopReadOnlyError } from "@/server/services/shop-errors";
import { getShopForOwner } from "@/server/services/shops";

// Thin doors to the description review service (src/server/services/
// description-review.ts): they authenticate, take the shop from the session
// (never from the input), check the ids' shape and return codes the UI
// translates. The service validates the edited fields and checks ownership.
// Server Actions cannot read next/root-params, so the redirect locale comes
// from the NEXT_LOCALE cookie.

type Failure = { ok: false; error: Exclude<ReviewErrorCode, "invalid"> } | { ok: false; error: "invalid"; fields: EditIssues };

export type SaveEditResult = { ok: true; description: DescriptionDto } | Failure;
export type ApproveResult = { ok: true; version: number; replacedVersion: number | null } | Failure;
export type UnapproveResult = { ok: true; version: number | null } | Failure;

const saveInput = z.object({ productId: z.uuid(), parentId: z.uuid(), values: z.unknown() });
const approveInput = z.object({ productId: z.uuid(), descriptionId: z.uuid() });
const unapproveInput = z.object({ productId: z.uuid() });

const NOT_FOUND = { ok: false, error: "notFound" } as const;

// The signed-in owner's shop id, or null when they have none. Without a
// session it redirects to sign-in (redirect throws).
async function ownShopId(): Promise<string | null> {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) {
    return redirect({ href: "/sign-in", locale: localeFromCookieHeader(requestHeaders.get("cookie")) });
  }
  const shop = await getShopForOwner(session.user.id);
  return shop?.id ?? null;
}

function failure(error: unknown): Failure {
  if (error instanceof ProductNotFoundError || error instanceof VersionNotFoundError) return NOT_FOUND;
  if (error instanceof DescriptionValidationError) return { ok: false, error: "invalid", fields: error.issues };
  if (error instanceof UnchangedEditError) return { ok: false, error: "unchanged" };
  if (error instanceof DemoShopReadOnlyError) return { ok: false, error: "readOnly" };
  console.error("Description review action failed", error);
  return { ok: false, error: "unavailable" };
}

// Saves the edited fields as a new version based on parentId.
export async function saveEditedVersionAction(input: z.input<typeof saveInput>): Promise<SaveEditResult> {
  const shopId = await ownShopId();
  const parsed = saveInput.safeParse(input);
  if (!shopId || !parsed.success) return NOT_FOUND;

  try {
    const { productId, parentId, values } = parsed.data;
    const description = await saveEditedVersion({ shopId, productId, parentId, values });
    refresh();
    return { ok: true, description };
  } catch (error) {
    return failure(error);
  }
}

// Approves one version; the previously approved one goes back to draft.
export async function approveVersionAction(input: z.input<typeof approveInput>): Promise<ApproveResult> {
  const shopId = await ownShopId();
  const parsed = approveInput.safeParse(input);
  if (!shopId || !parsed.success) return NOT_FOUND;

  try {
    const { approved, replacedVersion } = await approveVersion({ shopId, ...parsed.data });
    refresh();
    return { ok: true, version: approved.version, replacedVersion };
  } catch (error) {
    return failure(error);
  }
}

// Returns the product's approved version to draft.
export async function unapproveVersionAction(input: z.input<typeof unapproveInput>): Promise<UnapproveResult> {
  const shopId = await ownShopId();
  const parsed = unapproveInput.safeParse(input);
  if (!shopId || !parsed.success) return NOT_FOUND;

  try {
    const { unapprovedVersion } = await unapproveVersion({ shopId, ...parsed.data });
    refresh();
    return { ok: true, version: unapprovedVersion };
  } catch (error) {
    return failure(error);
  }
}
