"use client";

import { useCallback, useEffect, useRef } from "react";

// With Cache Components, a page left by navigation is hidden in <Activity>,
// not unmounted: its inputs keep their values and its state stays as it was
// (e.g. `pending` set when a successful sign-in started). Spread the returned
// props on the <form>: the ref's cleanup runs when the page is hidden (and on
// unmount), empties every field and calls `onReset` to reset the component's
// state. So a password never stays in the hidden page, and coming back, by
// link or the Back button, shows an empty form.
//
// It resets only a form that was typed in or submitted since it was last
// reset (the `shouldReset` pattern from Next's preserving-UI-state guide). In
// development, StrictMode runs every ref cleanup once on mount; without the
// flag that would clear what the user typed before the page hydrated.
//
// The flag alone wasn't enough: StrictMode's extra cleanup runs with the
// passive effects, after the hydrated form already takes input, so a field
// filled right after hydration was marked and then emptied (seen in the e2e
// auth specs, ~1 run in 20, once more client effects were on the page). So
// the reset also waits a task and checks the form is really gone or hidden
// (Activity hides with display: none); after StrictMode's re-attach it is
// still visible and keeps its values.
//
// The ref is stable on purpose: an inline ref callback would be detached and
// reattached on every render.
//
// `markUsed` is for values set from code rather than typed, such as the
// invite code taken from the URL (sign-up form): they are emptied on hide too.
export function useResetWhenHidden(onReset: () => void) {
  const onResetRef = useRef(onReset);
  const shouldReset = useRef(false);
  useEffect(() => {
    onResetRef.current = onReset;
  });

  const ref = useCallback((form: HTMLFormElement | null) => {
    if (!form) return;
    return () => {
      if (!shouldReset.current) return;
      setTimeout(() => {
        const shown = form.isConnected && form.getClientRects().length > 0;
        if (shown || !shouldReset.current) return;
        shouldReset.current = false;
        form.reset();
        onResetRef.current();
      }, 0);
    };
  }, []);

  const markUsed = useCallback(() => {
    shouldReset.current = true;
  }, []);

  return { formProps: { ref, onInput: markUsed, onSubmitCapture: markUsed }, markUsed };
}
