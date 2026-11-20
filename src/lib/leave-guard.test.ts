import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmLeave, setLeaveGuard } from "./leave-guard";

let unregister: (() => void) | undefined;

afterEach(() => {
  unregister?.();
  unregister = undefined;
});

describe("confirmLeave", () => {
  it("allows leaving when no guard is registered", async () => {
    expect(await confirmLeave()).toBe(true);
  });

  it("asks the registered guard", async () => {
    const guard = vi.fn().mockResolvedValue(false);
    unregister = setLeaveGuard(guard);

    expect(await confirmLeave()).toBe(false);
    expect(guard).toHaveBeenCalledTimes(1);
  });

  it("allows leaving again once the guard is unregistered", async () => {
    setLeaveGuard(async () => false)();

    expect(await confirmLeave()).toBe(true);
  });

  it("keeps a newer guard when an older one unregisters", async () => {
    const unregisterOld = setLeaveGuard(async () => true);
    unregister = setLeaveGuard(async () => false);

    unregisterOld();

    expect(await confirmLeave()).toBe(false);
  });
});
