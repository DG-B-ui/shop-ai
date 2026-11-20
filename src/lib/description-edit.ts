import { z } from "zod";
import { DESCRIPTION_LIMITS } from "./description-limits";
import { descriptionOutputSchema } from "./description-output";

// Editing a saved description version (Task 6). Shared by the editor and the
// server, which validates again and never trusts the client.

// Server-only caps on what an owner can submit. Generated output is bounded by
// max_tokens; edits are not, so these keep a request from storing megabytes.
// No real description gets near them, so the editor shows no counter for them.
export const LONG_DESCRIPTION_MAX_LENGTH = 20_000;
export const BULLET_MAX_LENGTH = 300;

// The visible limits are the generation schema's (src/lib/description-limits.ts);
// descriptionOutputSchema itself stays untouched because it is also the
// structured-output schema sent to Claude.
export const editedDescriptionSchema = descriptionOutputSchema.extend({
  longDescription: z.string().trim().min(1).max(LONG_DESCRIPTION_MAX_LENGTH),
  bullets: z
    .array(z.string().trim().min(1).max(BULLET_MAX_LENGTH))
    .min(DESCRIPTION_LIMITS.bullets.min)
    .max(DESCRIPTION_LIMITS.bullets.max),
});

export type EditedDescription = z.infer<typeof editedDescriptionSchema>;

export const EDIT_ISSUE_CODES = ["required", "tooLong", "tooFew", "tooMany"] as const;
export type EditIssueCode = (typeof EDIT_ISSUE_CODES)[number];

/**
 * Issue codes by field: "title", "shortDescription", "longDescription",
 * "metaDescription", "bullets" (their number) or "bullets.<index>" (one bullet).
 * The UI translates the codes.
 */
export type EditIssues = Record<string, EditIssueCode>;

function issueCode(issue: z.core.$ZodIssue): EditIssueCode {
  switch (issue.code) {
    case "too_big":
      return issue.origin === "array" ? "tooMany" : "tooLong";
    case "too_small":
      return issue.origin === "array" ? "tooFew" : "required";
    default:
      // Missing or of the wrong type.
      return "required";
  }
}

// The first issue of every field.
export function editIssues(error: z.ZodError): EditIssues {
  const issues: EditIssues = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    issues[key] ??= issueCode(issue);
  }
  return issues;
}
