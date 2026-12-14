import React, { useState, useEffect, useCallback } from "react";
import { DriveSpreadsheetFile, listAppSpreadsheets } from "../../sync/driveClient";
import { extractSpreadsheetId, parseSpreadsheetSelectionInput } from "../../sync/spreadsheetLink";
import { getAccessToken } from "../../auth/googleAuth";
import {
  FileSpreadsheet,
  RefreshCw,
  ClipboardPaste,
  Check,
  ExternalLink,
  HelpCircle,
  Key,
  ChevronDown,
  ChevronUp,
  Plus,
} from "lucide-react";

interface SpreadsheetSetupPanelProps {
  currentSpreadsheetId?: string;
  currentUser: any;
  onSelectSpreadsheet: (rawInput: string, title?: string) => Promise<void>;
  onCreateNewSpreadsheet: () => Promise<void>;
  onSignIn: () => Promise<void>;
  onDone?: () => void;
}

export const SpreadsheetSetupPanel: React.FC<SpreadsheetSetupPanelProps> = ({
  currentSpreadsheetId,
  currentUser,
  onSelectSpreadsheet,
  onCreateNewSpreadsheet,
  onSignIn,
  onDone,
}) => {
  const [rawInput, setRawInput] = useState("");
  const [driveFiles, setDriveFiles] = useState<DriveSpreadsheetFile[]>([]);
  const [isLoadingDrive, setIsLoadingDrive] = useState(false);
  const [driveLoadedOnce, setDriveLoadedOnce] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [driveApiDisabled, setDriveApiDisabled] = useState(false);
  const [driveNeedsAuth, setDriveNeedsAuth] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );
  const [showHelp, setShowHelp] = useState(false);

  const previewExtractedId = rawInput.trim() ? extractSpreadsheetId(rawInput) : null;
  const previewIsUrl = Boolean(previewExtractedId && previewExtractedId !== rawInput.trim());

  const loadDriveSpreadsheets = useCallback(async () => {
    if (!currentUser) {
      setDriveFiles([]);
      setDriveNeedsAuth(false);
      setDriveError(null);
      setDriveApiDisabled(false);
      return;
    }

    const token = await getAccessToken();
    if (!token) {
      setDriveFiles([]);
      setDriveNeedsAuth(true);
      setDriveError(null);
      setDriveApiDisabled(false);
      setDriveLoadedOnce(true);
      return;
    }

    setIsLoadingDrive(true);
    setDriveError(null);
    setDriveApiDisabled(false);
    setDriveNeedsAuth(false);

    try {
      const result = await listAppSpreadsheets(token);
      setDriveFiles(result.files);
      setDriveApiDisabled(Boolean(result.apiDisabled));
      setDriveNeedsAuth(Boolean(result.authRequired));
      if (!result.apiDisabled && !result.authRequired && result.error) {
        setDriveError(result.error);
      }
    } catch (err: any) {
      setDriveError(err?.message || "Kunde inte hämta kalkylark från Google Drive.");
    } finally {
      setIsLoadingDrive(false);
      setDriveLoadedOnce(true);
    }
  }, [currentUser]);

  useEffect(() => {
    loadDriveSpreadsheets();
  }, [loadDriveSpreadsheets]);

  const handlePickFile = async (file: DriveSpreadsheetFile) => {
    try {
      setIsSaving(true);
      setStatusMessage(null);
      await onSelectSpreadsheet(file.id, file.name);
      setStatusMessage({
        type: "success",
        text: `Kopplade "${file.name}" och synkroniserade.`,
      });
      onDone?.();
    } catch (err: any) {
      setStatusMessage({
        type: "error",
        text: err?.message || "Kunde inte ansluta valt kalkylark.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleConnectInput = async () => {
    const parsed = parseSpreadsheetSelectionInput(rawInput);
    if (!parsed.ok) {
      setStatusMessage({ type: "error", text: parsed.error });
      return;
    }

    try {
      setIsSaving(true);
      setStatusMessage(null);
      await onSelectSpreadsheet(parsed.id);
      setRawInput("");
      setStatusMessage({
        type: "success",
        text: parsed.wasExtractedFromUrl
          ? "Länken tolkades automatiskt och kalkylarket anslöts!"
          : "Kalkylarket har anslutits!",
      });
      onDone?.();
    } catch (err: any) {
      setStatusMessage({
        type: "error",
        text: err?.message || "Kunde inte ansluta kalkylarket.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      if (!navigator.clipboard?.readText) {
        setStatusMessage({
          type: "error",
          text: "Urklipp stöds inte automatiskt i denna webbläsare — klistra in direkt i fältet.",
        });
        return;
      }
      const clipText = await navigator.clipboard.readText();
      if (!clipText.trim()) {
        setStatusMessage({
          type: "error",
          text: "Urklippet är tomt. Kopiera länken från Google Kalkylark först.",
        });
        return;
      }
      setRawInput(clipText.trim());
      const extracted = extractSpreadsheetId(clipText.trim());
      if (extracted) {
        setStatusMessage({
          type: "success",
          text: "Klistrade in och kände igen kalkylark! Tryck Anslut för att fortsätta.",
        });
      } else {
        setStatusMessage({
          type: "error",
          text: "Texten i urklippet ser inte ut som en Google Kalkylark-länk eller ett ID.",
        });
      }
    } catch {
      setStatusMessage({
        type: "error",
        text: "Kunde inte läsa urklipp automatiskt. Håll in i textfältet och välj Klistra in.",
      });
    }
  };

  const handleCreateNew = async () => {
    try {
      setIsCreating(true);
      setStatusMessage(null);
      await onCreateNewSpreadsheet();
      setStatusMessage({
        type: "success",
        text: "Ett nytt Google Kalkylark har skapats och kopplats!",
      });
      onDone?.();
    } catch (err: any) {
      setStatusMessage({
        type: "error",
        text: err?.message || "Kunde inte skapa kalkylark.",
      });
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      {/* 1. Automatic lookup of existing Bifogat spreadsheets on Google Drive */}
      <div
        className="box-inset"
        style={{
          padding: "0.85rem",
          display: "flex",
          flexDirection: "column",
          gap: "0.65rem",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "0.5rem",
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--color-text-primary)" }}>
            Dina Bifogat-kalkylark på Google Drive
          </span>
          {currentUser && !driveNeedsAuth && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={loadDriveSpreadsheets}
              disabled={isLoadingDrive}
              style={{ padding: "0.25rem 0.6rem", fontSize: "0.75rem" }}
            >
              <RefreshCw size={13} className={isLoadingDrive ? "spin" : ""} />
              <span>{isLoadingDrive ? "Söker..." : "Sök igen"}</span>
            </button>
          )}
        </div>

        {!currentUser ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            <p style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", margin: 0 }}>
              Logga in med ditt Google-konto så kan appen automatiskt hitta kalkylark du skapat med
              Bifogat på andra enheter.
            </p>
            <button type="button" className="btn btn-primary btn-sm" onClick={onSignIn}>
              <span>Logga in med Google</span>
            </button>
          </div>
        ) : driveNeedsAuth ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            <p style={{ fontSize: "0.8rem", color: "var(--color-warning-text)", margin: 0 }}>
              Google-behörigheten har gått ut och behöver förnyas för att hämta dina kalkylark.
            </p>
            <div>
              <button type="button" className="btn btn-primary btn-sm" onClick={onSignIn}>
                <Key size={13} />
                <span>Förnya behörighet</span>
              </button>
            </div>
          </div>
        ) : driveApiDisabled ? (
          <div className="box-warning" style={{ padding: "0.7rem", fontSize: "0.8rem" }}>
            <div style={{ fontWeight: 600, marginBottom: "0.25rem" }}>
              Google Drive API behöver aktiveras för automatisk sökning
            </div>
            <p style={{ margin: "0 0 0.5rem 0", color: "var(--color-text-secondary)" }}>
              Du kan antingen aktivera Drive API nedan eller helt enkelt klistra in länken till ditt
              kalkylark i fältet längre ned.
            </p>
            <a
              href="https://console.developers.google.com/apis/api/drive.googleapis.com/overview?project=377725350344"
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary btn-sm"
              style={{ display: "inline-flex", gap: "0.35rem" }}
            >
              <span>Aktivera Google Drive API</span>
              <ExternalLink size={13} />
            </a>
          </div>
        ) : isLoadingDrive ? (
          <div style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", padding: "0.25rem 0" }}>
            Letar efter kalkylark på ditt Google Drive...
          </div>
        ) : driveError ? (
          <div style={{ fontSize: "0.8rem", color: "var(--color-danger-text)" }}>{driveError}</div>
        ) : driveFiles.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
            {driveFiles.map((file) => {
              const isCurrent = currentSpreadsheetId === file.id;
              const modifiedLabel = file.modifiedTime
                ? new Date(file.modifiedTime).toLocaleDateString("sv-SE", {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                  })
                : null;

              return (
                <div
                  key={file.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.6rem",
                    flexWrap: "wrap",
                    background: "var(--color-surface-bg)",
                    border: `1px solid ${isCurrent ? "var(--color-success-border)" : "var(--color-border-subtle)"}`,
                    borderRadius: "8px",
                    padding: "0.55rem 0.7rem",
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: "0.875rem",
                        color: "var(--color-text-primary)",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.35rem",
                      }}
                    >
                      <FileSpreadsheet size={15} color="var(--color-primary-base)" style={{ flexShrink: 0 }} />
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {file.name}
                      </span>
                    </div>
                    {modifiedLabel && (
                      <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                        Senast ändrad {modifiedLabel}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className={`btn btn-sm ${isCurrent ? "btn-secondary" : "btn-primary"}`}
                    disabled={isSaving || isCurrent}
                    onClick={() => handlePickFile(file)}
                  >
                    {isCurrent ? (
                      <>
                        <Check size={14} />
                        <span>Vald</span>
                      </>
                    ) : (
                      <span>{isSaving ? "Ansluter..." : "Välj & synka"}</span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ) : driveLoadedOnce ? (
          <p style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", margin: 0 }}>
            Inga tidigare kalkylark skapade av Bifogat hittades på kontot. Om du har skapat ditt ark
            själv i Google Kalkylark, klistra bara in delningslänken nedan (eller skapa ett nytt).
          </p>
        ) : null}
      </div>

      {/* 2. Paste full Google Sheets link or ID */}
      <div className="form-group" style={{ marginBottom: 0 }}>
        <label
          htmlFor="spreadsheet-link-input"
          className="form-label"
          style={{ fontWeight: 700, fontSize: "0.85rem" }}
        >
          Klistra in länk från Google Kalkylark (eller ID):
        </label>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <input
            id="spreadsheet-link-input"
            type="text"
            className="form-input"
            style={{ flex: "1 1 210px" }}
            placeholder="https://docs.google.com/spreadsheets/d/... eller ID"
            value={rawInput}
            onChange={(e) => {
              setRawInput(e.target.value);
              if (statusMessage?.type === "error") setStatusMessage(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
                handleConnectInput();
              }
            }}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handlePasteFromClipboard}
            title="Klistra in länk från urklipp"
          >
            <ClipboardPaste size={15} />
            <span>Klistra in</span>
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleConnectInput}
            disabled={!rawInput.trim() || isSaving}
          >
            <span>{isSaving ? "Ansluter..." : "Anslut"}</span>
          </button>
        </div>

        {previewIsUrl && previewExtractedId && (
          <div
            style={{
              fontSize: "0.75rem",
              color: "var(--color-success-text)",
              marginTop: "0.35rem",
              display: "flex",
              alignItems: "center",
              gap: "0.3rem",
              fontWeight: 600,
              wordBreak: "break-all",
            }}
          >
            <Check size={13} style={{ flexShrink: 0 }} />
            <span>Hittade kalkylarks-ID från länken: {previewExtractedId}</span>
          </div>
        )}

        {statusMessage && (
          <div
            style={{
              fontSize: "0.8rem",
              color:
                statusMessage.type === "error"
                  ? "var(--color-danger-text)"
                  : "var(--color-success-text)",
              marginTop: "0.4rem",
              fontWeight: 600,
            }}
          >
            {statusMessage.text}
          </div>
        )}

        {/* Mobile-friendly help guide */}
        <div style={{ marginTop: "0.55rem" }}>
          <button
            type="button"
            onClick={() => setShowHelp((prev) => !prev)}
            style={{
              background: "none",
              border: "none",
              padding: "0.15rem 0",
              color: "var(--color-primary-base)",
              fontSize: "0.8rem",
              fontWeight: 600,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "0.35rem",
            }}
          >
            <HelpCircle size={14} />
            <span>Var hittar jag länken eller ID:t?</span>
            {showHelp ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          {showHelp && (
            <div
              className="box-inset"
              style={{
                marginTop: "0.45rem",
                padding: "0.75rem",
                fontSize: "0.8rem",
                color: "var(--color-text-secondary)",
                display: "flex",
                flexDirection: "column",
                gap: "0.45rem",
              }}
            >
              <div>
                <strong>På telefonen (Google Kalkylark-appen):</strong>
                <ol style={{ margin: "0.25rem 0 0 1.2rem", padding: 0, lineHeight: 1.5 }}>
                  <li>Öppna ditt kalkylark i Google Kalkylark-appen.</li>
                  <li>
                    Tryck på <strong>Dela</strong> (eller <strong>⋮ → Dela och exportera → Kopiera länk</strong>).
                  </li>
                  <li>Kom tillbaka hit och tryck <strong>Klistra in</strong> — appen plockar automatiskt ut ID:t ur länken.</li>
                </ol>
              </div>
              <div>
                <strong>På datorn:</strong> Öppna arket i webbläsaren och kopiera hela adressen i
                adressfältet (eller texten mellan <code>/d/</code> och <code>/edit</code>).
              </div>
              <div>
                <a
                  href="https://docs.google.com/spreadsheets/"
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary btn-sm"
                  style={{ display: "inline-flex", gap: "0.35rem" }}
                >
                  <span>Öppna Google Kalkylark</span>
                  <ExternalLink size={13} />
                </a>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Create brand new spreadsheet if needed */}
      {!currentSpreadsheetId && (
        <div
          style={{
            borderTop: "1px solid var(--color-border-subtle)",
            paddingTop: "0.75rem",
          }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleCreateNew}
            disabled={isCreating || !currentUser}
            style={{ width: "100%" }}
          >
            <Plus size={16} />
            <span>
              {isCreating
                ? "Skapar kalkylark..."
                : 'Skapa nytt "Bifogat - Biodlingsloggbok"'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
