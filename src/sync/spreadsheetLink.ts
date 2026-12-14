const SPREADSHEET_ID_REGEX = /^[a-zA-Z0-9_-]{15,120}$/;

/**
 * Extracts a Google Spreadsheet ID from either a raw ID or any Google Sheets / Drive URL.
 * Supports mobile share links (`?usp=drivesdk`), `/u/0/d/<id>/edit`, `#gid=...`, and `open?id=<id>`.
 */
export function extractSpreadsheetId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // 1. Standard Google Sheets or Drive `/d/<id>` path (anywhere in URL/text)
  const pathMatch = trimmed.match(
    /https?:\/\/(?:docs|drive)\.google\.com\/(?:spreadsheets|file)(?:\/u\/\d+)?\/d\/([a-zA-Z0-9_-]{15,120})/i,
  );
  if (pathMatch && pathMatch[1]) {
    return pathMatch[1];
  }

  // 2. Legacy/share `?id=<id>` query parameter on google.com URLs
  const queryMatch = trimmed.match(
    /https?:\/\/(?:docs|drive)\.google\.com\/[^\s]*[?&]id=([a-zA-Z0-9_-]{15,120})/i,
  );
  if (queryMatch && queryMatch[1]) {
    return queryMatch[1];
  }

  // 3. Reject unrecognized URLs or strings containing whitespace/slashes
  if (/^https?:\/\//i.test(trimmed) || /[\s/?&#]/.test(trimmed)) {
    return null;
  }

  // 4. Raw spreadsheet ID
  if (SPREADSHEET_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export type SpreadsheetSelectionParseResult =
  | {
      ok: true;
      id: string;
      wasExtractedFromUrl: boolean;
    }
  | {
      ok: false;
      error: string;
    };

export function parseSpreadsheetSelectionInput(rawInput: string): SpreadsheetSelectionParseResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: "Klistra in en länk från Google Kalkylark eller ange ett kalkylarks-ID.",
    };
  }

  const extracted = extractSpreadsheetId(trimmed);
  if (!extracted) {
    return {
      ok: false,
      error:
        "Kunde inte hitta något giltigt kalkylarks-ID. Kopiera länken från Google Kalkylark (t.ex. https://docs.google.com/spreadsheets/d/...) eller kontrollera ID:t.",
    };
  }

  return {
    ok: true,
    id: extracted,
    wasExtractedFromUrl: extracted !== trimmed,
  };
}
