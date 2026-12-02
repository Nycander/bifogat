import test from "node:test";
import assert from "node:assert/strict";
import { Harvest, Hive, HiveEvent, JarFilling } from "./types.ts";
import {
  getProductionHivesCountForYear,
  getSplitCreationYearFromNotes,
  getActiveProductionHivesCount,
  getHarvestBottlingSummary,
} from "./harvestStats.ts";

test("harvest effective yield calculation computes from jar fillings when scale weight is absent", () => {
  const harvestWithoutScaleWeight: Harvest = {
    id: "harvest-1",
    date: "2026-06-15",
    batchName: "Vårskörd 2026",
    honeyWeightGrams: undefined, // Beekeeper did not weigh at sling time
    fillings: [
      {
        id: "fill-1",
        date: "2026-06-18",
        jarCount: 20,
        jarSizeGrams: 500,
        honeyType: "nyslungad",
        createdAt: "2026-06-18T10:00:00Z",
      },
      {
        id: "fill-2",
        date: "2026-06-25",
        jarCount: 40,
        jarSizeGrams: 500,
        honeyType: "rörd",
        createdAt: "2026-06-25T10:00:00Z",
      },
    ],
    createdAt: "2026-06-15T12:00:00Z",
    updatedAt: "2026-06-25T10:00:00Z",
  };

  const jarredGrams = (harvestWithoutScaleWeight.fillings || []).reduce(
    (sum, f) => sum + f.jarCount * f.jarSizeGrams,
    0,
  );

  const effectiveYieldGrams =
    harvestWithoutScaleWeight.honeyWeightGrams && harvestWithoutScaleWeight.honeyWeightGrams > 0
      ? harvestWithoutScaleWeight.honeyWeightGrams
      : jarredGrams;

  assert.equal(effectiveYieldGrams, 30000); // 30 kg from jar fillings
  assert.equal(effectiveYieldGrams / 1000, 30);
});

test("honey preparation type categorizes nyslungad vs rörd honey", () => {
  const fillings: JarFilling[] = [
    {
      id: "f1",
      date: "2026-06-16",
      jarCount: 12,
      jarSizeGrams: 500,
      honeyType: "nyslungad",
      createdAt: "2026-06-16T12:00:00Z",
    },
    {
      id: "f2",
      date: "2026-06-24",
      jarCount: 24,
      jarSizeGrams: 500,
      honeyType: "rörd",
      createdAt: "2026-06-24T12:00:00Z",
    },
  ];

  const nyslungadJars = fillings
    .filter((f) => f.honeyType === "nyslungad")
    .reduce((sum, f) => sum + f.jarCount, 0);

  const rordJars = fillings
    .filter((f) => f.honeyType === "rörd")
    .reduce((sum, f) => sum + f.jarCount, 0);

  assert.equal(nyslungadJars, 12);
  assert.equal(rordJars, 24);
});

test("getSplitCreationYearFromNotes parses split creation year without matching mother hives", () => {
  assert.equal(getSplitCreationYearFromNotes("Egen avläggare 2024"), "2024");
  assert.equal(getSplitCreationYearFromNotes("Avläggare från 2025. Snäll."), "2025");
  assert.equal(getSplitCreationYearFromNotes("Avläggare m drottning från österlen."), null);
  assert.equal(getSplitCreationYearFromNotes("Tog avläggare 2024 från denna."), null);
});

test("getProductionHivesCountForYear excludes merged hives, creation-year avläggare, and respects manual overrides", () => {
  const hives: Hive[] = [
    {
      id: "h-a",
      name: "Kupa A",
      status: "active",
      createdAt: "2026-11-11T10:00:00Z",
      updatedAt: "2026-11-11T10:00:00Z",
    },
    {
      id: "h-b",
      name: "Kupa B",
      status: "active",
      notes: "Egen avläggare 2024",
      createdAt: "2026-11-11T10:00:00Z",
      updatedAt: "2026-11-11T10:00:00Z",
    },
    {
      id: "h-c",
      name: "Kupa C",
      status: "active",
      notes: "Avläggare m drottning från österlen. Snälla.",
      createdAt: "2026-11-11T10:00:00Z",
      updatedAt: "2026-11-11T10:00:00Z",
    },
    {
      id: "h-av24",
      name: "Avläggare 2024",
      status: "merged",
      createdAt: "2026-11-11T10:00:00Z",
      updatedAt: "2026-11-11T10:00:00Z",
    },
    {
      id: "h-av26",
      name: "Avläggare 2026",
      status: "merged",
      createdAt: "2026-11-11T10:00:00Z",
      updatedAt: "2026-11-11T10:00:00Z",
    },
  ];

  const events: HiveEvent[] = [
    // 2024 feeding/wintering events across A, B, C, Avläggare 2024
    ...["h-a", "h-b", "h-c", "h-av24"].map((hiveId, i) => ({
      id: `e24-${i}`,
      hiveId,
      date: "2024-08-29",
      type: "feeding" as const,
      title: "Invintring",
      notes: "",
      createdAt: "2026-11-11T10:00:00Z",
      updatedAt: "2026-11-11T10:00:00Z",
    })),
    // 2025 & 2026 events across A, B, C
    ...["h-a", "h-b", "h-c"].map((hiveId, i) => ({
      id: `e25-${i}`,
      hiveId,
      date: "2025-05-15",
      type: "inspection" as const,
      title: "Vårkoll",
      notes: "",
      createdAt: "2026-11-11T10:00:00Z",
      updatedAt: "2026-11-11T10:00:00Z",
    })),
    ...["h-a", "h-b", "h-c", "h-av26"].map((hiveId, i) => ({
      id: `e26-${i}`,
      hiveId,
      date: "2026-06-10",
      type: "inspection" as const,
      title: "Skattlåda",
      notes: "",
      createdAt: "2026-11-11T10:00:00Z",
      updatedAt: "2026-11-11T10:00:00Z",
    })),
  ];

  // 2024 automatically excludes Kupa B ("Egen avläggare 2024") and Avläggare 2024 (merged)
  const auto2024 = getProductionHivesCountForYear("2024", hives, events, []);
  assert.equal(auto2024.count, 2);
  assert.equal(auto2024.isManualOverride, false);

  // 2025 & 2026 include Kupa A, B, C (3) while excluding merged avläggare
  assert.equal(getProductionHivesCountForYear("2025", hives, events, []).count, 3);
  assert.equal(getProductionHivesCountForYear("2026", hives, events, []).count, 3);

  // Manual override sets 2024 to 1 while leaving 2025 & 2026 untouched
  const override2024 = getProductionHivesCountForYear("2024", hives, events, [], { "2024": 1 });
  assert.equal(override2024.count, 1);
  assert.equal(override2024.autoCount, 2);
  assert.equal(override2024.isManualOverride, true);
  assert.equal(getProductionHivesCountForYear("2025", hives, events, [], { "2024": 1 }).count, 3);

  assert.equal(getActiveProductionHivesCount(hives), 3);
});

test("getHarvestBottlingSummary tracks ongoing vs completed bottling status cleanly", () => {
  const baseHarvest: Harvest = {
    id: "h-status-1",
    date: "2026-07-10",
    batchName: "Sommarskörd 2026",
    fillings: [
      {
        id: "f1",
        date: "2026-07-12",
        jarCount: 24,
        jarSizeGrams: 500,
        honeyType: "rörd",
        createdAt: "2026-07-12T10:00:00Z",
      },
    ],
    createdAt: "2026-07-10T10:00:00Z",
    updatedAt: "2026-07-12T10:00:00Z",
  };

  const ongoing = getHarvestBottlingSummary(baseHarvest);
  assert.equal(ongoing.isBottlingCompleted, false);
  assert.equal(ongoing.statusLabel, "Löpande tappning");
  assert.equal(ongoing.jarredKg, 12);
  assert.equal(ongoing.totalJars, 24);

  const completed = getHarvestBottlingSummary({ ...baseHarvest, bottlingCompleted: true });
  assert.equal(completed.isBottlingCompleted, true);
  assert.equal(completed.statusLabel, "Färdigtappad");

  const withEstimateCompleted = getHarvestBottlingSummary({
    ...baseHarvest,
    honeyWeightGrams: 13500,
    bottlingCompleted: true,
  });
  assert.equal(withEstimateCompleted.hasScaleEstimate, true);
  assert.equal(withEstimateCompleted.remainingKg, 1.5);
  assert.equal(withEstimateCompleted.isBottlingCompleted, true);
});


