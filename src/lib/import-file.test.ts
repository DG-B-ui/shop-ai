import { describe, expect, it } from "vitest";
import { MAX_FILE_BYTES } from "./import-issues";
import { checkUploadFile } from "./import-file";

const file = (name: string, type: string, size = 100) => ({ name, type, size });

describe("checkUploadFile", () => {
  it.each([
    ["produse.csv", "text/csv"],
    ["PRODUSE.CSV", ""],
    // Windows with Excel installed reports .csv files as an Excel type.
    ["export.csv", "application/vnd.ms-excel"],
    // A .csv extension is enough; some browsers send no type.
    ["produse.csv", ""],
    // No extension, but the browser says CSV.
    ["produse", "text/csv"],
  ])("accepts %j (%j)", (name, type) => {
    expect(checkUploadFile(file(name, type))).toBeNull();
  });

  it.each([
    ["notite.txt", "text/plain"],
    ["produse.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    ["poza.jpg", "image/jpeg"],
    ["produse.csv.zip", "application/zip"],
    ["fara-extensie", ""],
  ])("rejects %j (%j) as not a CSV", (name, type) => {
    expect(checkUploadFile(file(name, type))).toBe("notCsv");
  });

  it("rejects a CSV over the size limit", () => {
    expect(checkUploadFile(file("mare.csv", "text/csv", MAX_FILE_BYTES + 1))).toBe("tooLarge");
    expect(checkUploadFile(file("limita.csv", "text/csv", MAX_FILE_BYTES))).toBeNull();
  });

  it("reports a file that is neither a CSV nor small as not a CSV", () => {
    expect(checkUploadFile(file("film.mp4", "video/mp4", MAX_FILE_BYTES * 10))).toBe("notCsv");
  });
});
