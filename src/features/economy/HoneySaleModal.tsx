import React, { useState, useMemo } from "react";
import { Harvest, Transaction } from "../../domain/types";
import { formatDate } from "../../domain/validation";
import { extractUniqueCustomers } from "../../domain/customers";
import { formatHoneySaleDescription } from "../../domain/honeySale";
import { useBottomSheet } from "../../hooks/useBottomSheet";
import { BottomSheetDragHandle } from "../../components/ui/BottomSheetDragHandle";
import { CustomerPicker, CustomerQuickChips } from "../../components/ui/CustomerPicker";
import {
  X,
  Droplet,
  Plus,
  Minus,
  CreditCard,
  Banknote,
  FileText,
  Smartphone,
  ArrowRight,
  ArrowLeft,
  Check,
} from "lucide-react";

interface HoneySaleModalProps {
  harvests: Harvest[];
  transactions?: Transaction[];
  defaultJarSizeGrams?: number;
  defaultHoneyPriceOre?: number;
  defaultPaymentMethod?: string;
  onClose: () => void;
  onSaveSale: (data: {
    date: string;
    description: string;
    amountOre: number;
    counterparty?: string;
    category: string;
    jarCount: number;
    jarSizeGrams: number;
    harvestId?: string;
  }) => Promise<void>;
}

export const HoneySaleModal: React.FC<HoneySaleModalProps> = ({
  harvests,
  transactions = [],
  defaultJarSizeGrams = 500,
  defaultHoneyPriceOre = 7500,
  defaultPaymentMethod = "Swish",
  onClose,
  onSaveSale,
}) => {
  const [step, setStep] = useState<1 | 2>(1);

  // Default price in SEK from meta or fallback
  const initialPrice = Math.round(defaultHoneyPriceOre / 100);

  const [jarCount, setJarCount] = useState<number>(1);
  const [jarSizeGrams, setJarSizeGrams] = useState<number>(defaultJarSizeGrams);
  const [pricePerJar, setPricePerJar] = useState<number>(initialPrice);
  const [paymentMethod, setPaymentMethod] = useState<"Swish" | "Kontant" | "Faktura" | "Övrigt">(
    (defaultPaymentMethod as any) || "Swish",
  );
  const [counterparty, setCounterparty] = useState<string>("");
  const [date, setDate] = useState(formatDate(new Date()));

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Extract past unique customers
  const allCustomers = useMemo(() => extractUniqueCustomers(transactions), [transactions]);

  const totalSek = jarCount * pricePerJar;
  const totalWeightKg = (jarCount * jarSizeGrams) / 1000;

  const handlePriceChange = (val: number) => {
    setPricePerJar(val);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("bifogat_honey_price_per_jar", val.toString());
      } catch {
        // ignore storage errors
      }
    }
  };

  const handleNextStep = () => {
    if (jarCount < 1) {
      setError("Minst 1 burk måste väljas");
      return;
    }
    setError(null);
    setStep(2);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;

    if (totalSek < 0) {
      setError("Totalsumman kan inte vara negativ");
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const amountOre = Math.round(totalSek * 100);
      const counterpartyClean = counterparty.trim() || undefined;

      const description = formatHoneySaleDescription({
        jarCount,
        jarSizeGrams,
        paymentMethod,
        counterparty: counterpartyClean,
      });

      await onSaveSale({
        date,
        description,
        amountOre,
        counterparty: counterpartyClean,
        category: "Honungsförsäljning",
        jarCount,
        jarSizeGrams,
        harvestId: harvests[0]?.id || undefined,
      });

      onClose();
    } catch (err: any) {
      setError(err.message || "Kunde inte spara försäljningen");
      setIsSubmitting(false);
    }
  };

  const { contentRef, backdropRef, bottomSheetHandlers } = useBottomSheet({ onClose });

  const jarPresets = [1, 2, 3, 4, 5, 10];
  const jarSizes = [
    { size: 500, label: "500 g" },
    { size: 350, label: "350 g" },
    { size: 250, label: "250 g" },
    { size: 700, label: "700 g" },
  ];

  return (
    <div ref={backdropRef} className="modal-backdrop" onClick={onClose}>
      <div
        ref={contentRef}
        className="modal-content zero-scroll-modal"
        style={{ maxWidth: "540px" }}
        onClick={(e) => e.stopPropagation()}
        {...bottomSheetHandlers}
      >
        <BottomSheetDragHandle />

        {/* Modal Header */}
        <div className="modal-header wizard-header">
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <div className="wizard-icon-badge honey-badge">
              <Droplet size={18} />
            </div>
            <div>
              <h2 className="modal-title" style={{ fontSize: "1.1rem", margin: 0 }}>
                Bokför honungssälj
              </h2>
              <span className="wizard-subtitle">
                Steg {step} av 2: {step === 1 ? "Antal & Pris" : "Betalsätt & Köpare"}
              </span>
            </div>
          </div>
          <button className="modal-close-btn" onClick={onClose} aria-label="Stäng">
            <X size={20} />
          </button>
        </div>

        {/* Step Progress Dots */}
        <div className="wizard-progress-track">
          <div className={`wizard-step-dot ${step >= 1 ? "active" : ""}`}>1</div>
          <div className={`wizard-step-line ${step >= 2 ? "active" : ""}`} />
          <div className={`wizard-step-dot ${step >= 2 ? "active" : ""}`}>2</div>
        </div>

        {error && <div className="form-error wizard-error-alert">{error}</div>}

        {/* STEP 1: Antal burkar & Pris */}
        {step === 1 && (
          <div className="wizard-step-content">
            {/* Big Stepper */}
            <div className="honey-stepper-card">
              <span className="honey-stepper-title">Antal sålda burkar</span>
              <div className="honey-stepper-controls">
                <button
                  type="button"
                  className="honey-stepper-btn"
                  onClick={() => {
                    if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(8);
                    setJarCount((prev) => Math.max(1, prev - 1));
                  }}
                  aria-label="Minska antal"
                >
                  <Minus size={22} />
                </button>
                <div className="honey-stepper-display">
                  <span className="honey-stepper-num">{jarCount}</span>
                  <span className="honey-stepper-unit">st</span>
                </div>
                <button
                  type="button"
                  className="honey-stepper-btn"
                  onClick={() => {
                    if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(8);
                    setJarCount((prev) => prev + 1);
                  }}
                  aria-label="Öka antal"
                >
                  <Plus size={22} />
                </button>
              </div>

              {/* Quick jar chips */}
              <div className="honey-preset-chips">
                {jarPresets.map((count) => (
                  <button
                    key={count}
                    type="button"
                    className={`honey-preset-chip ${jarCount === count ? "selected" : ""}`}
                    onClick={() => {
                      if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(8);
                      setJarCount(count);
                    }}
                  >
                    {count} st
                  </button>
                ))}
              </div>
            </div>

            {/* Jar Size Pills & Price Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: "0.65rem", marginBottom: "0.85rem" }}>
              <div>
                <label className="form-label" style={{ fontSize: "0.8rem", marginBottom: "4px" }}>Burkstorlek</label>
                <div className="jar-size-selector">
                  {jarSizes.map((js) => (
                    <button
                      key={js.size}
                      type="button"
                      className={`jar-size-chip ${jarSizeGrams === js.size ? "selected" : ""}`}
                      onClick={() => setJarSizeGrams(js.size)}
                    >
                      {js.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="form-label" style={{ fontSize: "0.8rem", marginBottom: "4px" }}>Pris/burk (kr)</label>
                <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    style={{ fontSize: "1rem", fontWeight: 700, padding: "7px 10px", textAlign: "center" }}
                    value={pricePerJar}
                    onChange={(e) => handlePriceChange(Math.max(0, parseInt(e.target.value, 10) || 0))}
                  />
                  <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--color-text-muted)" }}>kr</span>
                </div>
              </div>
            </div>

            {/* Total Banner */}
            <div className="honey-total-banner">
              <div>
                <span className="honey-total-label">Totalsumma att bokföra</span>
                <span className="honey-total-sub">{jarCount} st à {pricePerJar} kr ({totalWeightKg.toFixed(1)} kg)</span>
              </div>
              <div className="honey-total-amount">
                {totalSek.toFixed(0)} kr
              </div>
            </div>

            <div className="wizard-actions">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Avbryt
              </button>
              <button type="button" className="btn btn-primary" onClick={handleNextStep}>
                <span>Fortsätt till betalning</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Betalsätt & Köpare (Zero-Scroll Compact) */}
        {step === 2 && (
          <div className="wizard-step-content">
            <div className="wizard-context-banner" style={{ marginBottom: "6px" }}>
              <span className="wizard-context-pill">{jarCount} st ({jarSizeGrams}g)</span>
              <span className="wizard-context-pill font-bold" style={{ color: "var(--color-honey-base)" }}>{totalSek.toFixed(0)} kr</span>
            </div>

            {/* Payment Method 4-Grid */}
            <div style={{ marginBottom: "6px" }}>
              <label className="form-label" style={{ fontSize: "0.8rem", marginBottom: "3px" }}>Hur betalar kunden? *</label>
              <div className="payment-method-grid">
                {[
                  { id: "Swish" as const, label: "Swish", icon: Smartphone, color: "var(--color-success-base)" },
                  { id: "Kontant" as const, label: "Kontant", icon: Banknote, color: "var(--color-info-base)" },
                  { id: "Faktura" as const, label: "Faktura", icon: FileText, color: "var(--color-warning-base)" },
                  { id: "Övrigt" as const, label: "Annat", icon: CreditCard, color: "var(--color-text-muted)" },
                ].map((m) => {
                  const Icon = m.icon;
                  const isSelected = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`payment-method-card ${isSelected ? "selected" : ""}`}
                      onClick={() => setPaymentMethod(m.id)}
                    >
                      <Icon size={15} color={isSelected ? "var(--color-primary-text)" : m.color} />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Combined Buyer & Date Grid (Side-by-side to save vertical space) */}
            <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: "8px", marginBottom: "4px" }}>
              <CustomerPicker
                id="sale-counterparty"
                label="Köpare / Kund"
                value={counterparty}
                onChange={setCounterparty}
                allCustomers={allCustomers}
                showChips={false}
              />

              <div>
                <label className="form-label" htmlFor="sale-date" style={{ fontSize: "0.8rem", marginBottom: "3px" }}>
                  Datum
                </label>
                <input
                  id="sale-date"
                  type="date"
                  className="form-input"
                  style={{ padding: "6px 6px", fontSize: "0.85rem" }}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  autoComplete="off"
                  required
                />
              </div>
            </div>

            {/* Quick Customer Chips */}
            {allCustomers.length > 0 && (
              <CustomerQuickChips
                value={counterparty}
                onChange={setCounterparty}
                chips={allCustomers.slice(0, 4)}
                chipLabel="Tidigare:"
              />
            )}

            <div className="wizard-actions" style={{ marginTop: "auto", paddingTop: "8px" }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setStep(1)}
                disabled={isSubmitting}
              >
                <ArrowLeft size={16} />
                <span>Tillbaka</span>
              </button>
              <button
                type="button"
                className="btn btn-primary btn-save-wizard"
                onClick={() => handleSubmit()}
                disabled={isSubmitting}
              >
                <Check size={18} />
                <span>{isSubmitting ? "Bokför..." : `Bokför (${totalSek.toFixed(0)} kr)`}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
