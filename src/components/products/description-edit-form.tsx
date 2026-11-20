"use client";

import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, type FormEvent, type ReactNode } from "react";
import { Spinner } from "@/components/states/spinner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  canSave,
  dirtyFields,
  editStateIssues,
  isDirty,
  type EditAction,
  type EditIssueCode,
  type EditIssues,
  type EditState,
  type ReviewErrorCode,
  type TextField,
} from "@/lib/description-edit";
import { DESCRIPTION_LIMITS, fieldCount, LIMITED_FIELDS, type LimitedField } from "@/lib/description-limits";
import { BulletsCount, CharCount } from "./char-count";
import { LazyLongDescriptionEditor } from "./lazy-long-description-editor";
import { SingleLineTextarea } from "./single-line-textarea";

// Editing a version's fields, from props only (the product page drives it
// with editReducer; the styleguide renders fixed states). Same fields, limits
// and counters as a generated description. A field's problems show once it has
// been changed (or the server reported them); Save stays disabled until the
// edit is valid and changes something.
export function DescriptionEditForm({
  state,
  dispatch,
  serverIssues,
  error,
  saving,
  onSave,
  onDiscard,
}: {
  state: EditState;
  dispatch: (action: EditAction) => void;
  /** Issues the server returned for the last save, bullets keyed by id. */
  serverIssues: EditIssues | null;
  /** The last save's error, if any. */
  error: ReviewErrorCode | null;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
}) {
  const t = useTranslations("Review");
  const tFields = useTranslations("ProductPage.fields");
  const id = useId();
  const longLabelId = `${id}-long-label`;
  const statusId = `${id}-status`;

  const dirty = new Set<string>(dirtyFields(state));
  const issues: EditIssues = {};
  for (const [key, code] of Object.entries(editStateIssues(state))) {
    if (dirty.has(key.split(".")[0])) issues[key] = code;
  }
  Object.assign(issues, serverIssues);

  const changed = isDirty(state);
  const valid = canSave(state);
  const statusText = !changed ? t("noChanges") : !valid ? t("fixToSave") : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (valid && !saving) onSave();
  }

  const textField = (field: TextField, multiline: boolean) => (
    <TextFieldInput
      key={field}
      field={field}
      label={tFields(field)}
      value={state[field]}
      multiline={multiline}
      issue={issues[field]}
      onChange={(value) => dispatch({ type: "setField", field, value })}
    />
  );

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <p className="text-sm text-muted-foreground">{t("editingHint", { version: state.base.version })}</p>

      {textField("title", false)}
      {textField("shortDescription", true)}

      <div className="flex flex-col gap-1.5">
        <FieldLabel id={longLabelId}>{tFields("longDescription")}</FieldLabel>
        <LazyLongDescriptionEditor
          // A new key after a reset starts the editor again from the stored HTML.
          key={state.resetCount}
          initialHtml={state.base.longDescription}
          onReady={(html) => dispatch({ type: "editorReady", html })}
          onChange={(html) => dispatch({ type: "setLongDescription", html })}
          labelledBy={longLabelId}
          describedBy={issues.longDescription ? `${id}-long-issue` : undefined}
          invalid={issues.longDescription !== undefined}
        />
        <IssueText id={`${id}-long-issue`} code={issues.longDescription} />
      </div>

      <BulletsEditor state={state} dispatch={dispatch} issues={issues} />

      {textField("metaDescription", true)}

      {error && error !== "invalid" && (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription>{t(`errors.${error}`)}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t pt-5">
        <Button type="submit" disabled={!valid || saving} aria-describedby={statusText ? statusId : undefined}>
          {saving && <Spinner />}
          {saving ? t("saving") : t("save")}
        </Button>
        <Button type="button" variant="outline" onClick={onDiscard} disabled={saving}>
          {changed ? t("discard") : t("cancelEdit")}
        </Button>
        {statusText && (
          <span id={statusId} className="text-sm text-muted-foreground">
            {statusText}
          </span>
        )}
      </div>
    </form>
  );
}

function FieldLabel({ id, htmlFor, children }: { id?: string; htmlFor?: string; children: ReactNode }) {
  const className = "text-xs font-medium tracking-wide text-muted-foreground uppercase";
  return htmlFor ? (
    <Label id={id} htmlFor={htmlFor} className={className}>
      {children}
    </Label>
  ) : (
    <span id={id} className={className}>
      {children}
    </span>
  );
}

function TextFieldInput({
  field,
  label,
  value,
  multiline,
  issue,
  onChange,
}: {
  field: TextField;
  label: string;
  value: string;
  multiline: boolean;
  issue: EditIssueCode | undefined;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const issueId = `${id}-issue`;
  const props = {
    id,
    value,
    "aria-invalid": issue !== undefined || undefined,
    "aria-describedby": issue ? issueId : undefined,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {(LIMITED_FIELDS as readonly string[]).includes(field) && (
          <CharCount field={field as LimitedField} text={value} />
        )}
      </div>
      {multiline ? <Textarea rows={3} {...props} /> : <SingleLineTextarea {...props} />}
      <IssueText id={issueId} code={issue} field={field} text={value} />
    </div>
  );
}

// The message for one issue; over a visible limit it says by how much.
function IssueText({
  id,
  code,
  field,
  text,
}: {
  id: string;
  code: EditIssueCode | undefined;
  field?: TextField;
  text?: string;
}) {
  const t = useTranslations("Review.issues");
  if (!code) return null;
  let message: string;
  if (code === "tooLong" && field && text !== undefined) {
    const { count, limit } = fieldCount(field, text);
    message = count > limit ? t("tooLongBy", { over: count - limit }) : t("tooLong");
  } else if (code === "tooFew") {
    message = t("tooFew", { min: DESCRIPTION_LIMITS.bullets.min });
  } else if (code === "tooMany") {
    message = t("tooMany", { max: DESCRIPTION_LIMITS.bullets.max });
  } else {
    message = t(code);
  }
  return (
    <p id={id} className="flex items-start gap-1.5 text-sm text-destructive">
      <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {message}
    </p>
  );
}

// The key points as a list of inputs: edit, add (up to 6), remove (down to 3)
// and move up or down. Every row keeps its id, so focus and messages follow it.
function BulletsEditor({
  state,
  dispatch,
  issues,
}: {
  state: EditState;
  dispatch: (action: EditAction) => void;
  issues: EditIssues;
}) {
  const t = useTranslations("Review.bullets");
  const tFields = useTranslations("ProductPage.fields");
  const id = useId();
  const labelId = `${id}-label`;
  const { min, max } = DESCRIPTION_LIMITS.bullets;
  const count = state.bullets.length;

  // "Add a point" moves the focus to the new (last) input; mounting a form
  // that already has more points than its base never steals the focus.
  const listRef = useRef<HTMLOListElement>(null);
  const previousCount = useRef(count);
  useEffect(() => {
    if (count > previousCount.current) {
      listRef.current?.querySelector<HTMLTextAreaElement>("li:last-child textarea")?.focus();
    }
    previousCount.current = count;
  }, [count]);

  return (
    <fieldset className="flex flex-col gap-1.5" aria-labelledby={labelId}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <FieldLabel id={labelId}>{tFields("bullets")}</FieldLabel>
        <BulletsCount count={count} />
      </div>
      <ol ref={listRef} className="flex flex-col gap-2">
        {state.bullets.map((bullet, index) => {
          const number = index + 1;
          const issue = issues[`bullets.${bullet.id}`];
          const issueId = `${id}-${bullet.id}-issue`;
          return (
            <li key={bullet.id} className="flex flex-col gap-1">
              {/* Narrow screens: the buttons go under the input, so it keeps its width. */}
              <div className="flex flex-col gap-1 sm:flex-row sm:items-start">
                <SingleLineTextarea
                  aria-label={t("point", { number })}
                  value={bullet.text}
                  aria-invalid={issue !== undefined || undefined}
                  aria-describedby={issue ? issueId : undefined}
                  onChange={(event) => dispatch({ type: "setBullet", id: bullet.id, text: event.target.value })}
                  // Enter in the last point adds a new one (up to the maximum).
                  onEnter={
                    index === count - 1 && count < max ? () => dispatch({ type: "addBullet" }) : undefined
                  }
                />
                <div className="flex justify-end gap-1">
                  <IconButton
                    label={t("moveUp", { number })}
                    icon={<ArrowUpIcon aria-hidden="true" />}
                    disabled={index === 0}
                    onClick={() => dispatch({ type: "moveBullet", id: bullet.id, direction: "up" })}
                  />
                  <IconButton
                    label={t("moveDown", { number })}
                    icon={<ArrowDownIcon aria-hidden="true" />}
                    disabled={index === count - 1}
                    onClick={() => dispatch({ type: "moveBullet", id: bullet.id, direction: "down" })}
                  />
                  <IconButton
                    label={t("remove", { number })}
                    icon={<XIcon aria-hidden="true" />}
                    disabled={count <= min}
                    onClick={() => dispatch({ type: "removeBullet", id: bullet.id })}
                  />
                </div>
              </div>
              <IssueText id={issueId} code={issue} />
            </li>
          );
        })}
      </ol>
      <div>
        <Button type="button" variant="outline" size="sm" disabled={count >= max} onClick={() => dispatch({ type: "addBullet" })}>
          <PlusIcon aria-hidden="true" />
          {t("add")}
        </Button>
      </div>
      <IssueText id={`${id}-count-issue`} code={issues.bullets} />
    </fieldset>
  );
}

function IconButton({
  label,
  icon,
  disabled,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button type="button" variant="ghost" size="icon" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      {icon}
    </Button>
  );
}
