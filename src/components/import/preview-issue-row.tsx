import { CircleAlertIcon, TriangleAlertIcon } from "lucide-react";
import { TableCell, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type PreviewIssueItem = { kind: "error" | "warning"; key: string; text: string };

// Tint shared by a preview row and its issue strip, so they read as one
// block: the destructive tint if the row has any error, else the warning
// tint. Status text stays AA on both tints in both themes.
const TINT = {
  error: "bg-destructive-muted hover:bg-destructive-muted",
  warning: "bg-warning-muted hover:bg-warning-muted",
} as const;

function tone(issues: PreviewIssueItem[]): keyof typeof TINT | null {
  if (issues.length === 0) return null;
  return issues.some((issue) => issue.kind === "error") ? "error" : "warning";
}

// Classes for the main row: the tint, and no bottom border (the border comes
// after the strip). Empty when the row has no issues.
export function previewRowIssueClass(issues: PreviewIssueItem[]): string {
  const rowTone = tone(issues);
  return rowTone ? cn("border-b-0", TINT[rowTone]) : "";
}

// A full-width strip directly under a preview row with its errors and
// warnings. It starts at the table's left edge (same padding as the first
// column). On narrow screens the table scrolls; the messages stay within the
// visible width of the scroll box.
export function PreviewIssueRow({
  colSpan,
  rowLabel,
  issues,
}: {
  colSpan: number;
  /** Screen-reader prefix tying the messages to their row, e.g. "Line in file 4". */
  rowLabel: string;
  issues: PreviewIssueItem[];
}) {
  const rowTone = tone(issues);
  if (!rowTone) return null;

  return (
    <TableRow className={TINT[rowTone]}>
      <TableCell colSpan={colSpan} className="px-2 pt-0 pb-2 whitespace-normal">
        <ul className="sticky left-2 flex max-w-[calc(100vw-6rem)] flex-col gap-1 text-sm lg:max-w-[calc(100vw-22rem)]">
          {issues.map((issue) => {
            const Icon = issue.kind === "error" ? CircleAlertIcon : TriangleAlertIcon;
            return (
              <li
                key={`${issue.kind}-${issue.key}`}
                className={cn(
                  "flex gap-1.5",
                  issue.kind === "error" ? "text-destructive" : "text-warning",
                )}
              >
                <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span>
                  <span className="sr-only">{rowLabel}: </span>
                  {issue.text}
                </span>
              </li>
            );
          })}
        </ul>
      </TableCell>
    </TableRow>
  );
}
