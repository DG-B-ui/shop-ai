// Which link clicks the unsaved-changes guard intercepts. Pure, so the rules
// are unit-tested; the hook (use-unsaved-changes-guard) passes the click event,
// the clicked <a> and window.location.href.

export interface GuardedClick {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
}

export interface GuardedLink {
  /** The resolved URL (an anchor's .href property). */
  href: string;
  target: string;
  /** The anchor has a download attribute. */
  download: boolean;
}

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

// True when following the link replaces this page in the same tab within the
// app. Clicks that open another tab or window, downloads, jumps to an anchor on
// the same page and other origins are left alone (the browser's beforeunload
// prompt covers leaving the app).
export function shouldGuardNavigation(click: GuardedClick, link: GuardedLink, currentHref: string): boolean {
  if (click.defaultPrevented || click.button !== 0) return false;
  if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return false;
  if ((link.target !== "" && link.target !== "_self") || link.download) return false;

  const to = parse(link.href);
  const from = parse(currentHref);
  if (!to || !from || to.origin === "null" || to.origin !== from.origin) return false;

  const samePage = to.pathname === from.pathname && to.search === from.search;
  if (samePage && to.hash !== "") return false;
  return true;
}
