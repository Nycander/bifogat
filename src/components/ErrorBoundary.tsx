import React from "react";

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message = error instanceof Error ? error.message : String(error || "Okänt fel");
    return { hasError: true, errorMessage: message };
  }

  override componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error("Applikationsfel fångat av ErrorBoundary:", error, info);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleResetAndReload = async (): Promise<void> => {
    try {
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // Ignore cleanup failures in restricted contexts
    }
    window.location.reload();
  };

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "1.5rem",
          backgroundColor: "var(--color-bg)",
          color: "var(--color-text-main)",
        }}
      >
        <div className="card" style={{ maxWidth: "460px", width: "100%", padding: "1.5rem" }}>
          <h2 style={{ marginBottom: "0.5rem" }}>Något gick fel vid visning av appen</h2>
          <p style={{ fontSize: "0.9rem", color: "var(--color-text-muted)", marginBottom: "1rem" }}>
            Ett oväntat fel stoppade renderingen. Prova att ladda om sidan.
          </p>
          {this.state.errorMessage && (
            <div
              className="box-inset"
              style={{
                padding: "0.75rem",
                fontSize: "0.8rem",
                marginBottom: "1rem",
                wordBreak: "break-word",
                color: "var(--color-danger-text)",
              }}
            >
              {this.state.errorMessage}
            </div>
          )}
          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-primary" onClick={this.handleReload}>
              Ladda om
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={this.handleResetAndReload}
            >
              Rensa cache &amp; ladda om
            </button>
          </div>
        </div>
      </div>
    );
  }
}
