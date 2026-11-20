"use client";

import Bold from "@tiptap/extension-bold";
import Document from "@tiptap/extension-document";
import Heading from "@tiptap/extension-heading";
import Italic from "@tiptap/extension-italic";
// Subpath imports: the packages' main entries re-export every list and
// utility extension, and those stay in the bundle even when unused.
import { BulletList } from "@tiptap/extension-list/bullet-list";
import { ListItem } from "@tiptap/extension-list/item";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import { UndoRedo } from "@tiptap/extensions/undo-redo";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import {
  BoldIcon,
  Heading2Icon,
  Heading3Icon,
  ItalicIcon,
  ListIcon,
  Redo2Icon,
  Undo2Icon,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DESCRIPTION_HTML_CLASSES } from "./description-html-classes";
import { tablesToParagraphs } from "./paste-tables";

// The long-description editor (Tiptap). Loaded only when editing starts, via
// LazyLongDescriptionEditor, so the product page doesn't ship it otherwise.
//
// Only the nodes and marks of the allowed tags exist (p, h2, h3, ul, li,
// strong, em; src/lib/description-html.ts), so the editor can't produce any
// other tag: pasted HTML is parsed into this schema and everything else is
// reduced to its text; a pasted table becomes one paragraph per row
// (paste-tables.ts). List items hold a single paragraph (flat lists, like
// generated descriptions). The server still sanitizes whatever is submitted.
export const DESCRIPTION_EDITOR_EXTENSIONS = [
  Document,
  Paragraph,
  Text,
  Heading.configure({ levels: [2, 3] }),
  Bold,
  Italic,
  BulletList,
  ListItem.extend({ content: "paragraph" }),
  UndoRedo,
];

export interface LongDescriptionEditorProps {
  /** The stored HTML the editor starts from. */
  initialHtml: string;
  /** Once, with the editor's own serialization of initialHtml. */
  onReady: (html: string) => void;
  /** On every change, with the editor's current HTML. */
  onChange: (html: string) => void;
  /** The id of the field's visible label. */
  labelledBy: string;
  describedBy?: string;
  invalid?: boolean;
}

export function LongDescriptionEditor({
  initialHtml,
  onReady,
  onChange,
  labelledBy,
  describedBy,
  invalid = false,
}: LongDescriptionEditorProps) {
  // The editor is created once; the latest callbacks are read through refs.
  const onReadyRef = useRef(onReady);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onReadyRef.current = onReady;
    onChangeRef.current = onChange;
  });

  const editor = useEditor({
    extensions: DESCRIPTION_EDITOR_EXTENSIONS,
    content: initialHtml,
    // Client-only (never server-rendered), but this also avoids a hydration mismatch.
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editorProps: {
      transformPastedHTML: tablesToParagraphs,
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": labelledBy,
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
        ...(invalid ? { "aria-invalid": "true" } : {}),
        class: cn(DESCRIPTION_HTML_CLASSES, "min-h-48 px-3 py-2 outline-none"),
      },
    },
    onCreate: ({ editor }) => onReadyRef.current(editor.getHTML()),
    onUpdate: ({ editor }) => onChangeRef.current(editor.getHTML()),
  });

  return (
    <div
      className={cn(
        "overflow-hidden rounded-md border border-input bg-background transition-colors",
        "focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background",
        invalid && "border-destructive",
      )}
    >
      {editor && <Toolbar editor={editor} />}
      <EditorContent editor={editor} />
    </div>
  );
}

interface ToolbarState {
  h2: boolean;
  h3: boolean;
  bold: boolean;
  italic: boolean;
  bulletList: boolean;
  canUndo: boolean;
  canRedo: boolean;
}

function Toolbar({ editor }: { editor: Editor }) {
  const t = useTranslations("DescriptionEditor");
  const state = useEditorState<ToolbarState>({
    editor,
    selector: ({ editor }) => ({
      h2: editor.isActive("heading", { level: 2 }),
      h3: editor.isActive("heading", { level: 3 }),
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      bulletList: editor.isActive("bulletList"),
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
    }),
  });

  const run = (command: (chain: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>) => () =>
    command(editor.chain().focus()).run();

  return (
    <div role="toolbar" aria-label={t("toolbar")} className="flex flex-wrap gap-0 border-b bg-muted/50 p-1 md:gap-0.5">
      <ToolButton icon={Heading2Icon} label={t("heading2")} pressed={state.h2} onClick={run((c) => c.toggleHeading({ level: 2 }))} />
      <ToolButton icon={Heading3Icon} label={t("heading3")} pressed={state.h3} onClick={run((c) => c.toggleHeading({ level: 3 }))} />
      <ToolButton icon={BoldIcon} label={t("bold")} pressed={state.bold} onClick={run((c) => c.toggleBold())} />
      <ToolButton icon={ItalicIcon} label={t("italic")} pressed={state.italic} onClick={run((c) => c.toggleItalic())} />
      <ToolButton icon={ListIcon} label={t("bulletList")} pressed={state.bulletList} onClick={run((c) => c.toggleBulletList())} />
      <span aria-hidden="true" className="mx-1 my-2 w-px bg-border" />
      <ToolButton icon={Undo2Icon} label={t("undo")} disabled={!state.canUndo} onClick={run((c) => c.undo())} />
      <ToolButton icon={Redo2Icon} label={t("redo")} disabled={!state.canRedo} onClick={run((c) => c.redo())} />
    </div>
  );
}

function ToolButton({
  icon: Icon,
  label,
  pressed,
  disabled,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  /** Toggle buttons only; undo/redo are plain buttons. */
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      // 40px below md, with no gap between them (the toolbar row): all seven fit on one
      // line in a 375px card, still above WCAG 2.2 AA's 24px target minimum. 36px from md.
      className={cn("size-10 md:size-9", pressed && "bg-accent text-accent-foreground")}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      // Keeps the selection in the editor while clicking.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
}
