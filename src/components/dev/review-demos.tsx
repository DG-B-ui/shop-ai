"use client";

// Review (Task 6) pieces for the dev-only styleguide. Sample copy is
// hardcoded (dev tool, not product UI).

import { useId, useState } from "react";
import { LazyLongDescriptionEditor } from "@/components/products/lazy-long-description-editor";

const SAMPLE_HTML =
  "<h2>Pentru dimineți liniștite</h2><p>Cana are o glazură albastră, aplicată <strong>manual</strong>.</p><ul><li>Capacitate: 350 ml</li><li>Rezistă în mașina de spălat vase</li></ul>";

// The long-description editor with the HTML it reports, as it would be saved
// before the server's sanitizer runs. e2e tests paste into it and read the output.
export function LongDescriptionEditorDemo() {
  const labelId = useId();
  const [html, setHtml] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <span id={labelId} className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Long description
      </span>
      <LazyLongDescriptionEditor
        initialHtml={SAMPLE_HTML}
        onReady={setHtml}
        onChange={setHtml}
        labelledBy={labelId}
      />
      <pre
        data-testid="editor-output"
        className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap break-all"
      >
        {html ?? "(loading)"}
      </pre>
    </div>
  );
}
