import { Harvest, Hive, HiveEvent } from "./types";

export function isNucOrMergedHive(hive: Pick<Hive, "name" | "status">): boolean {
  if (hive.status === "merged" || hive.status === "inactive" || hive.status === "archived") {
    return true;
  }
  const lowerName = (hive.name || "").toLowerCase();
  if (
    lowerName.includes("avläggare") ||
    lowerName.includes("nuc") ||
    lowerName.includes("parningskupa")
  ) {
    return true;
  }
  return false;
}

/**
 * Extracts a creation/split year when a hive's notes describe the colony itself
 * as an avläggare/nuc established in a specific year (e.g. "Egen avläggare 2024").
 * Avoids false positives on mother hives (e.g. "Tog avläggare 2024").
 */
export function getSplitCreationYearFromNotes(notes?: string): string | null {
  if (!notes) return null;
  const suffixYearMatch = notes.match(
    /(?:^|[.,;\n]\s*)(?:egen\s+)?(?:avläggare|nuc|parningskupa)\s*(?:\(|från\s+|i\s+|år\s+)?\s*(20\d{2})\b/i,
  );
  if (suffixYearMatch && suffixYearMatch[1]) {
    return suffixYearMatch[1];
  }
  const prefixYearMatch = notes.match(
    /(?:^|[.,;\n]\s*)(20\d{2})\s*(?:års\s+)?(?:egen\s+)?(?:avläggare|nuc|parningskupa)\b/i,
  );
  if (prefixYearMatch && prefixYearMatch[1]) {
    return prefixYearMatch[1];
  }
  return null;
}

export function isNonProducingSplitInYear(hive: Pick<Hive, "notes">, year: string): boolean {
  const splitYear = getSplitCreationYearFromNotes(hive.notes);
  if (!splitYear) return false;
  return year <= splitYear;
}

export interface YearHivesCountResult {
  count: number;
  autoCount: number;
  isManualOverride: boolean;
}

export function getProductionHivesCountForYear(
  year: string,
  hives: Hive[],
  events: HiveEvent[] = [],
  harvests: Harvest[] = [],
  overrides?: Record<string, number>,
): YearHivesCountResult {
  const existedProductionHives = hives.filter((h) => {
    if (isNucOrMergedHive(h)) return false;
    if (isNonProducingSplitInYear(h, year)) return false;
    const createdYear = h.createdAt ? h.createdAt.substring(0, 4) : "9999";
    return createdYear <= year;
  });

  const hiveMap = new Map(hives.map((h) => [h.id, h]));
  const activeProductionHiveIdsInYear = new Set<string>();

  for (const e of events) {
    if (e.date && e.date.startsWith(year) && e.hiveId) {
      const h = hiveMap.get(e.hiveId);
      if (h && !isNucOrMergedHive(h) && !isNonProducingSplitInYear(h, year)) {
        activeProductionHiveIdsInYear.add(e.hiveId);
      }
    }
  }

  for (const h of harvests) {
    if (h.date && h.date.startsWith(year) && h.hiveId) {
      const hive = hiveMap.get(h.hiveId);
      if (hive && !isNucOrMergedHive(hive) && !isNonProducingSplitInYear(hive, year)) {
        activeProductionHiveIdsInYear.add(h.hiveId);
      }
    }
  }

  const countFromCreated = existedProductionHives.length;
  const countFromActivity = activeProductionHiveIdsInYear.size;
  const rawAuto = countFromActivity > 0 ? countFromActivity : countFromCreated;
  const autoCount = rawAuto > 0 ? rawAuto : 1;

  const manualValue = overrides?.[year];
  if (typeof manualValue === "number" && Number.isFinite(manualValue) && manualValue >= 1) {
    return {
      count: Math.round(manualValue),
      autoCount,
      isManualOverride: true,
    };
  }

  return {
    count: autoCount,
    autoCount,
    isManualOverride: false,
  };
}

export function getActiveProductionHivesCount(hives: Hive[]): number {
  const activeProduction = hives.filter(
    (h) => h.status === "active" && !isNucOrMergedHive(h),
  ).length;
  if (activeProduction > 0) return activeProduction;
  const activeAny = hives.filter((h) => h.status === "active").length;
  if (activeAny > 0) return activeAny;
  return hives.length > 0 ? hives.length : 1;
}

export interface HarvestBottlingSummary {
  jarredGrams: number;
  jarredKg: number;
  totalJars: number;
  jars500g: number;
  nyslungadJars: number;
  rordJars: number;
  hasScaleEstimate: boolean;
  totalExtractedKg: number;
  remainingKg: number;
  isBottlingCompleted: boolean;
  statusLabel: "Färdigtappad" | "Löpande tappning";
}

export function getHarvestBottlingSummary(harvest: Harvest): HarvestBottlingSummary {
  let jarredGrams = 0;
  let totalJars = 0;
  let jars500g = 0;
  let nyslungadJars = 0;
  let rordJars = 0;

  if (harvest.fillings && harvest.fillings.length > 0) {
    for (const f of harvest.fillings) {
      const sz = f.jarSizeGrams || 500;
      const cnt = f.jarCount || 0;
      jarredGrams += cnt * sz;
      totalJars += cnt;
      if (sz === 500) jars500g += cnt;

      if (f.honeyType === "nyslungad") {
        nyslungadJars += cnt;
      } else {
        rordJars += cnt;
      }
    }
  } else if (harvest.jarCount !== undefined) {
    const cnt = harvest.jarCount;
    const sz = harvest.jarSizeGrams || 500;
    totalJars = cnt;
    jarredGrams = cnt * sz;
    if (sz === 500) jars500g = cnt;
    rordJars = cnt;
  }

  const hasScaleEstimate = harvest.honeyWeightGrams !== undefined && harvest.honeyWeightGrams > 0;
  const totalExtractedKg = (harvest.honeyWeightGrams || 0) / 1000;
  const jarredKg = jarredGrams / 1000;
  const remainingKg = Math.max(0, totalExtractedKg - jarredKg);
  const isBottlingCompleted = Boolean(harvest.bottlingCompleted);

  return {
    jarredGrams,
    jarredKg,
    totalJars,
    jars500g,
    nyslungadJars,
    rordJars,
    hasScaleEstimate,
    totalExtractedKg,
    remainingKg,
    isBottlingCompleted,
    statusLabel: isBottlingCompleted ? "Färdigtappad" : "Löpande tappning",
  };
}

