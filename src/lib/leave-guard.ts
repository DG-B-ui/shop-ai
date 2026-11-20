// Lets actions that leave the page without a link (signing out) ask the page
// first. The description editor registers a guard while it has unsaved
// changes (use-unsaved-changes-guard); useSignOut calls confirmLeave() and
// stops if it resolves to false. Links are guarded separately, by click.

type LeaveGuard = () => Promise<boolean>;

let current: LeaveGuard | null = null;

// Registers the guard; returns a function that removes it (and only it).
export function setLeaveGuard(guard: LeaveGuard): () => void {
  current = guard;
  return () => {
    if (current === guard) current = null;
  };
}

// True when the page may be left: no guard, or the guard agreed.
export function confirmLeave(): Promise<boolean> {
  return current ? current() : Promise.resolve(true);
}
