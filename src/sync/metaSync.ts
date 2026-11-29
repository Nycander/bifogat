import type { AppMeta } from "../domain/types";
import { SCHEMAS, SHEET_TABS } from "./sheetsClient";

export const SYNCED_META_KEYS = [
  "importedHistoricalBalanceOre",
  "defaultJarSizeGrams",
  "defaultJarCount",
  "defaultHoneyPriceOre",
  "defaultHoneyPricePerKgOre",
  "defaultWaterThresholdPercent",
  "defaultPaymentMethod",
  "apiaryName",
  "productionHivesByYear",
  "customerChannelOverrides",
] as const;

export type SyncedMetaKey = (typeof SYNCED_META_KEYS)[number];

export const META_DEFAULTS = {
  defaultJarSizeGrams: 500,
  defaultJarCount: 24,
  defaultHoneyPriceOre: 7500,
  defaultHoneyPricePerKgOre: 15000,
  defaultWaterThresholdPercent: 18.0,
  defaultPaymentMethod: "Swish",
} as const;

export const META_KEY_LABELS: Record<SyncedMetaKey, string> = {
  importedHistoricalBalanceOre: "Historiskt ingående saldo",
  defaultJarSizeGrams: "Standardburkstorlek (g)",
  defaultJarCount: "Standardantal burkar",
  defaultHoneyPriceOre: "Standardpris per burk (öre)",
  defaultHoneyPricePerKgOre: "Standardpris per kg (öre)",
  defaultWaterThresholdPercent: "Vattenhaltströskel (%)",
  defaultPaymentMethod: "Standardbetalsätt",
  apiaryName: "Bigårdens namn",
  productionHivesByYear: "Skördade kupor per år",
  customerChannelOverrides: "Kund- & kanalklassificering",
};

export function isSyncedMetaKey(key: string): key is SyncedMetaKey {
  return (SYNCED_META_KEYS as readonly string[]).includes(key);
}

export function serializeMetaValue(key: SyncedMetaKey, value: unknown): string {
  if (value === undefined || value === null) return "";
  switch (key) {
    case "productionHivesByYear":
    case "customerChannelOverrides":
      return JSON.stringify(value);
    case "importedHistoricalBalanceOre":
    case "defaultJarSizeGrams":
    case "defaultJarCount":
    case "defaultHoneyPriceOre":
    case "defaultHoneyPricePerKgOre":
    case "defaultWaterThresholdPercent":
      return Number.isFinite(Number(value)) ? String(value) : "";
    case "defaultPaymentMethod":
    case "apiaryName":
      return String(value);
  }
}

export function parseMetaValue(key: SyncedMetaKey, raw: string | undefined): any {
  const trimmed = (raw ?? "").trim();
  switch (key) {
    case "importedHistoricalBalanceOre":
    case "defaultJarSizeGrams":
    case "defaultJarCount":
    case "defaultHoneyPriceOre":
    case "defaultHoneyPricePerKgOre": {
      if (trimmed === "") return undefined;
      const n = Number(trimmed.replace(/\s/g, "").replace(",", "."));
      return Number.isFinite(n) ? Math.round(n) : undefined;
    }
    case "defaultWaterThresholdPercent": {
      if (trimmed === "") return undefined;
      const n = Number(trimmed.replace(/\s/g, "").replace(",", "."));
      return Number.isFinite(n) ? n : undefined;
    }
    case "defaultPaymentMethod":
    case "apiaryName":
      return trimmed === "" ? undefined : trimmed;
    case "productionHivesByYear": {
      if (trimmed === "") return {};
      try {
        const parsed = JSON.parse(trimmed);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
        const clean: Record<string, number> = {};
        for (const [yr, cnt] of Object.entries(parsed)) {
          if (/^\d{4}$/.test(yr) && typeof cnt === "number" && Number.isFinite(cnt) && cnt >= 1) {
            clean[yr] = Math.round(cnt);
          }
        }
        return clean;
      } catch {
        return undefined;
      }
    }
    case "customerChannelOverrides": {
      if (trimmed === "") return {};
      try {
        const parsed = JSON.parse(trimmed);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
        const clean: Record<string, "consumer" | "channel"> = {};
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof k === "string" && (v === "consumer" || v === "channel")) {
            clean[k] = v;
          }
        }
        return clean;
      } catch {
        return undefined;
      }
    }
  }
}

export function buildMetaRow(payload: any, fallbackKey?: string): any[] {
  const p = payload || {};
  const key = (p.key || fallbackKey || "") as string;
  const updatedAt = p.updatedAt || new Date().toISOString();
  let serialized = "";
  if (typeof p.value === "string") {
    serialized = p.value;
  } else if (isSyncedMetaKey(key)) {
    serialized = serializeMetaValue(key, p.value);
  }
  return SCHEMAS[SHEET_TABS.APP_META].map((col) => {
    switch (col) {
      case "key":
        return key;
      case "value":
        return serialized;
      case "updatedAt":
        return updatedAt;
      default:
        return "";
    }
  });
}

export function hasCustomLocalMetaValue(key: SyncedMetaKey, meta: AppMeta): boolean {
  const val = meta[key];
  switch (key) {
    case "importedHistoricalBalanceOre":
      return typeof val === "number" && Number.isFinite(val);
    case "productionHivesByYear":
    case "customerChannelOverrides":
      return !!val && typeof val === "object" && Object.keys(val).length > 0;
    case "apiaryName":
      return typeof val === "string" && val.trim() !== "";
    case "defaultJarSizeGrams":
      return val !== undefined && val !== META_DEFAULTS.defaultJarSizeGrams;
    case "defaultJarCount":
      return val !== undefined && val !== META_DEFAULTS.defaultJarCount;
    case "defaultHoneyPriceOre":
      return val !== undefined && val !== META_DEFAULTS.defaultHoneyPriceOre;
    case "defaultHoneyPricePerKgOre":
      return val !== undefined && val !== META_DEFAULTS.defaultHoneyPricePerKgOre;
    case "defaultWaterThresholdPercent":
      return val !== undefined && val !== META_DEFAULTS.defaultWaterThresholdPercent;
    case "defaultPaymentMethod":
      return val !== undefined && val !== META_DEFAULTS.defaultPaymentMethod;
  }
}
