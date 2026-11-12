import { CircleAlertIcon, TriangleAlertIcon } from "lucide-react";
import { TableCell, TableRow } from "@/components/ui/table";

export type PreviewIssueItem = { kind: "error" | "warning"; key: string; text: string };

// A full-width sub-row under a preview row with its errors and warnings, so
// the full messages are readable without scrolling sideways. The row above
// drops its bottom border (see PREVIEW_ROW_WITH_ISSUES) so the two read as
// one. On narrow screens the table scrolls; the messages stay pinned to the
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
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colSpan} className="pt-0 pb-3 whitespace-normal sm:pl-18">
        <ul className="sticky left-2 flex max-w-[calc(100vw-6rem)] flex-col gap-1 text-sm lg:max-w-[calc(100vw-22rem)]">
          {issues.map((issue) => {
            const Icon = issue.kind === "error" ? CircleAlertIcon : TriangleAlertIcon;
            return (
              <li
                key={`${issue.kind}-${issue.key}`}
                className={
                  issue.kind === "error"
                    ? "flex gap-1.5 text-destructive"
                    : "flex gap-1.5 text-warning"
                }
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

// For the main row when a PreviewIssueRow follows it.
export const PREVIEW_ROW_WITH_ISSUES = "border-b-0";
