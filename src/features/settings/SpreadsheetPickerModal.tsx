import React from "react";
import { X, FileSpreadsheet } from "lucide-react";
import { useBottomSheet } from "../../hooks/useBottomSheet";
import { BottomSheetDragHandle } from "../../components/ui/BottomSheetDragHandle";
import { SpreadsheetSetupPanel } from "./SpreadsheetSetupPanel";

interface SpreadsheetPickerModalProps {
  currentSpreadsheetId?: string;
  currentUser: any;
  onClose: () => void;
  onSelectSpreadsheet: (rawInput: string, title?: string) => Promise<void>;
  onCreateNewSpreadsheet: () => Promise<void>;
  onSignIn: () => Promise<void>;
}

export const SpreadsheetPickerModal: React.FC<SpreadsheetPickerModalProps> = ({
  currentSpreadsheetId,
  currentUser,
  onClose,
  onSelectSpreadsheet,
  onCreateNewSpreadsheet,
  onSignIn,
}) => {
  const { contentRef, bottomSheetHandlers } = useBottomSheet({ onClose });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={contentRef}
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        {...bottomSheetHandlers}
      >
        <BottomSheetDragHandle />
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <div
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "8px",
                background: "var(--color-primary-surface)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--color-primary-base)",
              }}
            >
              <FileSpreadsheet size={18} />
            </div>
            <div>
              <h2 className="modal-title" style={{ fontSize: "1.15rem", margin: 0 }}>
                Välj Google Kalkylark för synk
              </h2>
              <span style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                Hämta från Google Drive, klistra in länk eller skapa nytt
              </span>
            </div>
          </div>
          <button className="modal-close-btn" onClick={onClose} aria-label="Stäng">
            <X size={20} />
          </button>
        </div>

        <div className="modal-scroll-body">
          <SpreadsheetSetupPanel
            currentSpreadsheetId={currentSpreadsheetId}
            currentUser={currentUser}
            onSelectSpreadsheet={onSelectSpreadsheet}
            onCreateNewSpreadsheet={onCreateNewSpreadsheet}
            onSignIn={onSignIn}
            onDone={onClose}
          />
        </div>
      </div>
    </div>
  );
};
