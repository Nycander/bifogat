export interface DriveSpreadsheetFile {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface DriveListResult {
  files: DriveSpreadsheetFile[];
  apiDisabled?: boolean;
  authRequired?: boolean;
  error?: string;
}

const DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files";

/**
 * Lists Google Spreadsheets accessible to Bifogat on the user's Google Drive
 * (using the existing `drive.file` scope — e.g. sheets created or previously opened by Bifogat).
 */
export async function listAppSpreadsheets(
  accessToken: string,
  searchText?: string,
): Promise<DriveListResult> {
  const qParts = [
    "mimeType='application/vnd.google-apps.spreadsheet'",
    "trashed=false",
  ];
  const cleanSearch = searchText?.trim();
  if (cleanSearch) {
    const escaped = cleanSearch.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    qParts.push(`name contains '${escaped}'`);
  }

  const params = new URLSearchParams({
    q: qParts.join(" and "),
    orderBy: "modifiedTime desc",
    pageSize: "20",
    fields: "files(id,name,modifiedTime,webViewLink)",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });

  const response = await fetch(`${DRIVE_FILES_URL}?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const bodyText = await response.text();
    let message = `Drive API error (${response.status}): ${response.statusText}`;
    try {
      const parsed = JSON.parse(bodyText);
      if (parsed?.error?.message) {
        message = parsed.error.message;
      }
    } catch {
      // ignore non-JSON body
    }

    if (response.status === 401) {
      return {
        files: [],
        authRequired: true,
        error: "Google-behörigheten har gått ut. Förnya inloggningen för att hämta kalkylark.",
      };
    }

    const isApiDisabled =
      response.status === 403 &&
      (message.includes("has not been used") ||
        message.includes("it is disabled") ||
        message.includes("accessNotConfigured"));

    if (isApiDisabled) {
      return {
        files: [],
        apiDisabled: true,
        error: message,
      };
    }

    return {
      files: [],
      error: message,
    };
  }

  const data = await response.json();
  const files: DriveSpreadsheetFile[] = Array.isArray(data?.files)
    ? data.files
        .filter((f: any) => f && typeof f.id === "string" && typeof f.name === "string")
        .map((f: any) => ({
          id: f.id,
          name: f.name,
          modifiedTime: typeof f.modifiedTime === "string" ? f.modifiedTime : undefined,
          webViewLink: typeof f.webViewLink === "string" ? f.webViewLink : undefined,
        }))
    : [];

  return { files };
}
