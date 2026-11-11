import { describe, expect, it } from "vitest";
import { getInitials } from "./initials";

describe("getInitials", () => {
  it("takes the first letters of the first two words of the name", () => {
    expect(getInitials("Ana Maria Popescu", "ana@example.com")).toBe("AM");
    expect(getInitials("ion", "ion@example.com")).toBe("I");
  });

  it("keeps Romanian letters", () => {
    expect(getInitials("ștefan țurcanu", "s@example.com")).toBe("ȘȚ");
  });

  it("falls back to the email when the name is blank", () => {
    expect(getInitials("  ", "dan@example.com")).toBe("D");
  });
});
