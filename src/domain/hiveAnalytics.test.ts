import test from "node:test";
import assert from "node:assert/strict";
import type { Harvest, Hive, HiveEvent, Task } from "./types.ts";
import { analyzeHive, daysBetweenDates } from "./hiveAnalytics.ts";

const hiveA: Hive = {
  id: "hive-a",
  name: "Kupa A",
  status: "active",
  notes: "Produktionssamhälle",
  createdAt: "2024-04-01T10:00:00Z",
  updatedAt: "2026-08-01T10:00:00Z",
};

const hiveB: Hive = {
  id: "hive-b",
  name: "Kupa B",
  status: "active",
  createdAt: "2024-06-01T10:00:00Z",
  updatedAt: "2026-08-01T10:00:00Z",
};

const makeEvent = (
  id: string,
  hiveId: string,
  date: string,
  type: HiveEvent["type"],
  title: string,
  notes = "",
): HiveEvent => ({
  id,
  hiveId,
  date,
  type,
  title,
  notes,
  createdAt: `${date}T12:00:00Z`,
  updatedAt: `${date}T12:00:00Z`,
});

test("daysBetweenDates computes UTC calendar day differences cleanly", () => {
  assert.equal(daysBetweenDates("2026-05-01", "2026-05-15"), 14);
  assert.equal(daysBetweenDates("2026-05-15", "2026-05-15"), 0);
});

test("analyzeHive extracts grounded milestones, warm-season visit cadence, and ignores negated brood notes", () => {
  const events: HiveEvent[] = [
    makeEvent("e1", "hive-a", "2025-05-10", "inspection", "Vårkoll", "Mycket ägg och täckt yngel. Snäll."),
    makeEvent("e2", "hive-a", "2025-12-10", "treatment", "Oxalsyra", "Droppbehandling"),
    makeEvent("e3", "hive-a", "2026-05-01", "inspection", "Vårgenomgång", "Drottningen sågs, fin yngelklot"),
    makeEvent("e4", "hive-a", "2026-05-15", "inspection", "Svärmkoll", "Hittade två viseceller, rev dem"),
    makeEvent("e5", "hive-a", "2026-05-29", "inspection", "Kontroll", "Lugnt samhälle, inga ägg sedda ännu efter svärmrisk"),
    makeEvent("e6", "hive-a", "2026-09-10", "feeding", "Invintring", "Sockerlösning 6 kg"),
    // Other hive events for comparison
    makeEvent("b1", "hive-b", "2026-06-01", "inspection", "Koll"),
    makeEvent("b2", "hive-b", "2026-08-20", "treatment", "Myrsyra"),
  ];

  const tasks: Task[] = [
    {
      id: "t1",
      hiveId: "hive-a",
      title: "Oxalsyra vinter",
      status: "open",
      dueDate: "2026-10-01",
      createdAt: "2026-09-01T10:00:00Z",
      updatedAt: "2026-09-01T10:00:00Z",
    },
    {
      id: "t2",
      hiveId: "hive-a",
      title: "Sätt skattlåda",
      status: "completed",
      createdAt: "2026-05-01T10:00:00Z",
      updatedAt: "2026-05-10T10:00:00Z",
    },
  ];

  const report = analyzeHive(hiveA, events, tasks, [], [hiveA, hiveB], "2026-10-15");

  assert.equal(report.totalEvents, 6);
  assert.equal(report.eventsThisYear, 4);
  assert.equal(report.lastEventDate, "2026-09-10");
  assert.equal(report.daysSinceLastEvent, 35);

  assert.equal(report.milestones.lastTreatment?.date, "2025-12-10");
  assert.equal(report.milestones.lastFeeding?.date, "2026-09-10");

  // Warm season 2026 visits: 2026-05-01, 2026-05-15 (14d), 2026-05-29 (14d), 2026-09-10 (104d)
  assert.equal(report.inspectionIntervalSeason?.year, "2026");
  assert.equal(report.inspectionIntervalSeason?.visitCount, 4);
  assert.equal(report.inspectionIntervalSeason?.minDays, 14);
  assert.equal(report.inspectionIntervalSeason?.maxDays, 104);

  // Negated "inga ägg" on e5 should NOT match lastBroodOrQueenSeen; it must pick e3 ("Drottningen sågs...")
  assert.equal(report.observations.lastBroodOrQueenSeen?.date, "2026-05-01");
  assert.equal(report.observations.broodOrQueenCount, 2);

  // Swarm/queen cell detection picks both e5 (svärmrisk) and e4 (viseceller), newest first
  assert.equal(report.observations.swarmOrQueenCellEvents.length, 2);
  assert.equal(report.observations.swarmOrQueenCellEvents[0].date, "2026-05-29");
  assert.equal(report.observations.swarmOrQueenCellEvents[1].date, "2026-05-15");

  // Temperament picks calm notes from e1 & e5
  assert.equal(report.observations.temperamentMentions.length, 2);
  assert.equal(report.observations.temperamentMentions[0].tone, "calm");

  // Tasks breakdown
  assert.equal(report.tasks.openCount, 1);
  assert.equal(report.tasks.overdueCount, 1);
  assert.equal(report.tasks.completedCount, 1);
  assert.equal(report.tasks.completionRatePercent, 50);

  // No direct harvest linked by hiveId -> must stay null (never fabricated)
  assert.equal(report.directHarvest, null);

  // Apiary comparison vs hiveB
  assert.equal(report.apiaryComparison.otherActiveHivesCount, 1);
  assert.equal(report.apiaryComparison.apiaryAvgTotalEvents, 2);
  assert.equal(report.apiaryComparison.hivesWithMoreRecentTreatment, 1);
});

test("analyzeHive includes direct harvests only when Harvest.hiveId matches the hive", () => {
  const harvests: Harvest[] = [
    {
      id: "harv-whole",
      date: "2026-07-01",
      honeyWeightGrams: 40000, // Whole apiary (no hiveId)
      createdAt: "2026-07-01T10:00:00Z",
      updatedAt: "2026-07-01T10:00:00Z",
    },
    {
      id: "harv-a",
      date: "2026-08-01",
      hiveId: "hive-a",
      fillings: [
        { id: "f1", date: "2026-08-05", jarCount: 24, jarSizeGrams: 500, createdAt: "2026-08-05T10:00:00Z" },
      ],
      createdAt: "2026-08-01T10:00:00Z",
      updatedAt: "2026-08-05T10:00:00Z",
    },
  ];

  const report = analyzeHive(hiveA, [], [], harvests, [hiveA], "2026-09-01");
  assert.deepEqual(report.directHarvest, {
    batchCount: 1,
    totalKg: 12,
    totalJars: 24,
  });
  assert.equal(report.years[0].directHarvestKg, 12);
});
