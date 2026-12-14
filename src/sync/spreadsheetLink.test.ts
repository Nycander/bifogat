import test from "node:test";
import assert from "node:assert/strict";
import { extractSpreadsheetId, parseSpreadsheetSelectionInput } from "./spreadsheetLink";

test("extractSpreadsheetId extracts ID from standard Google Sheets URL", () => {
  const id = extractSpreadsheetId(
    "https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0",
  );
  assert.equal(id, "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms");
});

test("extractSpreadsheetId extracts ID from mobile share link and /u/0/ paths", () => {
  assert.equal(
    extractSpreadsheetId(
      "  https://docs.google.com/spreadsheets/d/1AbCdEf_123456-7890xyzABC/edit?usp=drivesdk  ",
    ),
    "1AbCdEf_123456-7890xyzABC",
  );
  assert.equal(
    extractSpreadsheetId(
      "https://docs.google.com/spreadsheets/u/1/d/1AbCdEf_123456-7890xyzABC/edit?usp=sharing",
    ),
    "1AbCdEf_123456-7890xyzABC",
  );
});

test("extractSpreadsheetId extracts ID from Google Drive share links", () => {
  assert.equal(
    extractSpreadsheetId(
      "https://drive.google.com/file/d/1AbCdEf_123456-7890xyzABC/view?usp=sharing",
    ),
    "1AbCdEf_123456-7890xyzABC",
  );
  assert.equal(
    extractSpreadsheetId("https://drive.google.com/open?id=1AbCdEf_123456-7890xyzABC"),
    "1AbCdEf_123456-7890xyzABC",
  );
});

test("extractSpreadsheetId accepts raw spreadsheet ID and rejects invalid URLs or short strings", () => {
  assert.equal(
    extractSpreadsheetId("1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"),
    "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms",
  );
  assert.equal(extractSpreadsheetId("https://docs.google.com/spreadsheets/"), null);
  assert.equal(extractSpreadsheetId("https://example.com/sheet/123"), null);
  assert.equal(extractSpreadsheetId("too-short"), null);
  assert.equal(extractSpreadsheetId("   "), null);
});

test("parseSpreadsheetSelectionInput indicates whether ID was extracted from URL", () => {
  const fromUrl = parseSpreadsheetSelectionInput(
    "https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit",
  );
  assert.deepEqual(fromUrl, {
    ok: true,
    id: "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms",
    wasExtractedFromUrl: true,
  });

  const raw = parseSpreadsheetSelectionInput("1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms");
  assert.deepEqual(raw, {
    ok: true,
    id: "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms",
    wasExtractedFromUrl: false,
  });

  const invalid = parseSpreadsheetSelectionInput("https://docs.google.com/spreadsheets/");
  assert.equal(invalid.ok, false);
});
