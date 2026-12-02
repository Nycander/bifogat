import type { EventType, Harvest, Hive, HiveEvent, Task } from "./types";

export interface HiveObservationHighlight {
  date: string;
  eventId: string;
  summary: string;
  type: EventType;
}

export interface HiveYearBreakdown {
  year: string;
  totalEvents: number;
  byType: Partial<Record<EventType, number>>;
  firstDate: string;
  lastDate: string;
  avgSummerIntervalDays: number | null;
  directHarvestKg: number | null;
  directHarvestJars: number | null;
}

export interface HiveMilestone {
  date: string;
  daysAgo: number;
  title: string;
  notes?: string;
}

export interface HiveAnalyticsReport {
  hiveId: string;
  totalEvents: number;
  eventsThisYear: number;
  currentYear: string;
  firstEventDate: string | null;
  lastEventDate: string | null;
  daysSinceLastEvent: number | null;

  inspectionIntervalSeason: {
    year: string;
    avgDays: number;
    minDays: number;
    maxDays: number;
    visitCount: number;
  } | null;

  eventTypeCounts: Record<EventType, number>;

  milestones: {
    lastInspection: HiveMilestone | null;
    lastTreatment: HiveMilestone | null;
    lastFeeding: HiveMilestone | null;
    lastEquipmentChange: HiveMilestone | null;
    lastColonyChange: HiveMilestone | null;
    lastHarvestEvent: HiveMilestone | null;
  };

  observations: {
    lastBroodOrQueenSeen: HiveObservationHighlight | null;
    broodOrQueenCount: number;
    swarmOrQueenCellEvents: HiveObservationHighlight[];
    temperamentMentions: Array<HiveObservationHighlight & { tone: "calm" | "defensive" }>;
    varroaOrDiseaseMentions: HiveObservationHighlight[];
  };

  tasks: {
    openCount: number;
    overdueCount: number;
    completedCount: number;
    completionRatePercent: number | null;
  };

  directHarvest: {
    batchCount: number;
    totalKg: number;
    totalJars: number;
  } | null;

  years: HiveYearBreakdown[];

  apiaryComparison: {
    otherActiveHivesCount: number;
    apiaryAvgTotalEvents: number | null;
    apiaryAvgEventsThisYear: number | null;
    apiaryMostRecentVisitDate: string | null;
    hivesWithMoreRecentTreatment: number;
  };
}

export function daysBetweenDates(earlierDateStr: string, laterDateStr: string): number {
  const parseUtc = (s: string): number | null => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s.trim());
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  };
  const a = parseUtc(earlierDateStr);
  const b = parseUtc(laterDateStr);
  if (a === null || b === null) return 0;
  return Math.round((b - a) / 86_400_000);
}

function buildSnippet(event: HiveEvent): string {
  const title = (event.title || "").trim();
  const notes = (event.notes || "").trim();
  if (title && notes && !notes.toLowerCase().startsWith(title.toLowerCase())) {
    const firstLine = notes.split(/\r?\n/)[0].trim();
    const combined = `${title} — ${firstLine}`;
    return combined.length > 100 ? `${combined.slice(0, 97)}...` : combined;
  }
  const base = notes || title || "(utan text)";
  const firstLine = base.split(/\r?\n/)[0].trim();
  return firstLine.length > 100 ? `${firstLine.slice(0, 97)}...` : firstLine;
}

function makeEmptyTypeCounts(): Record<EventType, number> {
  return {
    inspection: 0,
    feeding: 0,
    treatment: 0,
    harvest: 0,
    equipment: 0,
    colony_change: 0,
    other: 0,
    unknown: 0,
  };
}

function computeWarmSeasonIntervals(dates: string[]): {
  avgDays: number;
  minDays: number;
  maxDays: number;
  visitCount: number;
} | null {
  const warmDates = Array.from(
    new Set(
      dates.filter((d) => {
        const m = Number(d.substring(5, 7));
        return m >= 4 && m <= 9;
      }),
    ),
  ).sort((a, b) => a.localeCompare(b));

  if (warmDates.length < 2) return null;

  const gaps: number[] = [];
  for (let i = 1; i < warmDates.length; i++) {
    const gap = daysBetweenDates(warmDates[i - 1], warmDates[i]);
    if (gap > 0) gaps.push(gap);
  }
  if (gaps.length === 0) return null;

  const sum = gaps.reduce((acc, g) => acc + g, 0);
  return {
    avgDays: Math.round((sum / gaps.length) * 10) / 10,
    minDays: Math.min(...gaps),
    maxDays: Math.max(...gaps),
    visitCount: warmDates.length,
  };
}

function getEffectiveHarvestGramsAndJars(h: Harvest): { grams: number; jars: number } {
  let jarredGrams = 0;
  let jars = 0;
  if (h.fillings && h.fillings.length > 0) {
    for (const f of h.fillings) {
      jarredGrams += (f.jarCount || 0) * (f.jarSizeGrams || 500);
      jars += f.jarCount || 0;
    }
  } else if (h.jarCount !== undefined) {
    jars = h.jarCount;
    jarredGrams = h.jarCount * (h.jarSizeGrams || 500);
  }
  const grams = h.honeyWeightGrams && h.honeyWeightGrams > 0 ? h.honeyWeightGrams : jarredGrams;
  return { grams, jars };
}

const BROOD_OR_QUEEN_POSITIVE =
  /(?:^|[^a-zåäö0-9_])(ägg|yngel[a-zåäö]*|larver|nykläckt[a-zåäö]*|täckta\s+yngel|drottning(?:en)?\s+(?:sågs?|sedd|märkt|tillsatt|finns|lägger)|såg\s+drottning[a-zåäö]*|finns\s+drottning[a-zåäö]*|ny\s+drottning[a-zåäö]*|parningsflykt[a-zåäö]*)(?=$|[^a-zåäö0-9_])/i;
const BROOD_OR_QUEEN_NEGATIVE =
  /(?:^|[^a-zåäö0-9_])(?:(?:ingen|inga|inget|ej|saknar|utan)\s+(?:ägg|yngel[a-zåäö]*|larver|drottning[a-zåäö]*)|drottninglös[a-zåäö]*)(?=$|[^a-zåäö0-9_])/i;

const SWARM_OR_QUEEN_CELL =
  /(?:^|[^a-zåäö0-9_])(svärm[a-zåäö]*|visecell[a-zåäö]*|drottningcell[a-zåäö]*|svärmcell[a-zåäö]*|svärmtendens[a-zåäö]*|spelcell[a-zåäö]*)(?=$|[^a-zåäö0-9_])/i;

const CALM_TEMPERAMENT =
  /(?:^|[^a-zåäö0-9_])(snäll[a-zåäö]*|lugn[a-zåäö]*|from[a-zåäö]*|samarbetsvillig[a-zåäö]*|lätthanterlig[a-zåäö]*)(?=$|[^a-zåäö0-9_])/i;
const DEFENSIVE_TEMPERAMENT =
  /(?:^|[^a-zåäö0-9_])(ilsk[a-zåäö]*|arg[a-zåäö]*|stingslig[a-zåäö]*|orolig[a-zåäö]*|aggressiv[a-zåäö]*|flyger\s+på|följer\s+efter)(?=$|[^a-zåäö0-9_])/i;
const NEGATED_DEFENSIVE =
  /(?:^|[^a-zåäö0-9_])(?:inte|ej|knappt)\s+(?:ilsk[a-zåäö]*|arg[a-zåäö]*|stingslig[a-zåäö]*|orolig[a-zåäö]*|aggressiv[a-zåäö]*)(?=$|[^a-zåäö0-9_])/i;

const VARROA_OR_HEALTH =
  /(?:^|[^a-zåäö0-9_])(varroa[a-zåäö]*|kvalster[a-zåäö]*|oxalsyra[a-zåäö]*|myrsyra[a-zåäö]*|thymol[a-zåäö]*|apiguard[a-zåäö]*|drönarutskärning[a-zåäö]*|kalkyngel[a-zåäö]*|nosema[a-zåäö]*|yngelröta[a-zåäö]*|nedfall[a-zåäö]*)(?=$|[^a-zåäö0-9_])/i;

export function analyzeHive(
  hive: Hive,
  allEvents: HiveEvent[],
  allTasks: Task[],
  allHarvests: Harvest[] = [],
  allHives: Hive[] = [],
  todayStr: string = new Date().toISOString().substring(0, 10),
): HiveAnalyticsReport {
  const currentYear = todayStr.substring(0, 4);

  const hiveEvents = [...allEvents]
    .filter((e) => e.hiveId === hive.id && Boolean(e.date))
    .sort((a, b) => {
      const cmp = b.date.localeCompare(a.date);
      if (cmp !== 0) return cmp;
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    });

  const eventTypeCounts = makeEmptyTypeCounts();
  for (const e of hiveEvents) {
    eventTypeCounts[e.type] = (eventTypeCounts[e.type] || 0) + 1;
  }

  const lastEventDate = hiveEvents.length > 0 ? hiveEvents[0].date : null;
  const firstEventDate = hiveEvents.length > 0 ? hiveEvents[hiveEvents.length - 1].date : null;
  const daysSinceLastEvent =
    lastEventDate !== null ? Math.max(0, daysBetweenDates(lastEventDate, todayStr)) : null;

  const eventsThisYear = hiveEvents.filter((e) => e.date.startsWith(currentYear)).length;

  const toMilestone = (e: HiveEvent | undefined): HiveMilestone | null => {
    if (!e) return null;
    return {
      date: e.date,
      daysAgo: Math.max(0, daysBetweenDates(e.date, todayStr)),
      title: e.title || buildSnippet(e),
      notes: e.notes || undefined,
    };
  };

  const milestones = {
    lastInspection: toMilestone(hiveEvents.find((e) => e.type === "inspection")),
    lastTreatment: toMilestone(hiveEvents.find((e) => e.type === "treatment")),
    lastFeeding: toMilestone(hiveEvents.find((e) => e.type === "feeding")),
    lastEquipmentChange: toMilestone(hiveEvents.find((e) => e.type === "equipment")),
    lastColonyChange: toMilestone(hiveEvents.find((e) => e.type === "colony_change")),
    lastHarvestEvent: toMilestone(hiveEvents.find((e) => e.type === "harvest")),
  };

  // Text observations grounded directly in event notes & titles
  let lastBroodOrQueenSeen: HiveObservationHighlight | null = null;
  let broodOrQueenCount = 0;
  const swarmOrQueenCellEvents: HiveObservationHighlight[] = [];
  const temperamentMentions: Array<HiveObservationHighlight & { tone: "calm" | "defensive" }> = [];
  const varroaOrDiseaseMentions: HiveObservationHighlight[] = [];

  for (const e of hiveEvents) {
    const text = `${e.title || ""} ${e.notes || ""}`;
    const highlight: HiveObservationHighlight = {
      date: e.date,
      eventId: e.id,
      summary: buildSnippet(e),
      type: e.type,
    };

    if (BROOD_OR_QUEEN_POSITIVE.test(text) && !BROOD_OR_QUEEN_NEGATIVE.test(text)) {
      broodOrQueenCount += 1;
      if (!lastBroodOrQueenSeen) {
        lastBroodOrQueenSeen = highlight;
      }
    }

    if (SWARM_OR_QUEEN_CELL.test(text)) {
      swarmOrQueenCellEvents.push(highlight);
    }

    if (DEFENSIVE_TEMPERAMENT.test(text) && !NEGATED_DEFENSIVE.test(text)) {
      temperamentMentions.push({ ...highlight, tone: "defensive" });
    } else if (CALM_TEMPERAMENT.test(text)) {
      temperamentMentions.push({ ...highlight, tone: "calm" });
    }

    if (e.type === "treatment" || VARROA_OR_HEALTH.test(text)) {
      varroaOrDiseaseMentions.push(highlight);
    }
  }

  // Group events & direct harvests by year
  const directHarvests = allHarvests.filter((h) => h.hiveId === hive.id);
  const yearMap = new Map<
    string,
    {
      dates: string[];
      byType: Partial<Record<EventType, number>>;
      harvestGrams: number;
      harvestJars: number;
      hasDirectHarvest: boolean;
    }
  >();

  for (const e of hiveEvents) {
    const yr = e.date.substring(0, 4);
    if (!/^\d{4}$/.test(yr)) continue;
    let entry = yearMap.get(yr);
    if (!entry) {
      entry = {
        dates: [],
        byType: {},
        harvestGrams: 0,
        harvestJars: 0,
        hasDirectHarvest: false,
      };
      yearMap.set(yr, entry);
    }
    entry.dates.push(e.date);
    entry.byType[e.type] = (entry.byType[e.type] || 0) + 1;
  }

  for (const h of directHarvests) {
    const yr = h.date.substring(0, 4);
    if (!/^\d{4}$/.test(yr)) continue;
    let entry = yearMap.get(yr);
    if (!entry) {
      entry = {
        dates: [],
        byType: {},
        harvestGrams: 0,
        harvestJars: 0,
        hasDirectHarvest: false,
      };
      yearMap.set(yr, entry);
    }
    const { grams, jars } = getEffectiveHarvestGramsAndJars(h);
    entry.harvestGrams += grams;
    entry.harvestJars += jars;
    entry.hasDirectHarvest = true;
  }

  const years: HiveYearBreakdown[] = Array.from(yearMap.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([year, data]) => {
      const sortedDates = [...data.dates].sort((a, b) => a.localeCompare(b));
      const warmStats = computeWarmSeasonIntervals(data.dates);
      return {
        year,
        totalEvents: data.dates.length,
        byType: data.byType,
        firstDate: sortedDates[0] || `${year}-01-01`,
        lastDate: sortedDates[sortedDates.length - 1] || `${year}-12-31`,
        avgSummerIntervalDays: warmStats ? warmStats.avgDays : null,
        directHarvestKg: data.hasDirectHarvest
          ? Math.round((data.harvestGrams / 1000) * 10) / 10
          : null,
        directHarvestJars: data.hasDirectHarvest ? data.harvestJars : null,
      };
    });

  // Most recent season with >= 2 warm-season visits
  let inspectionIntervalSeason: HiveAnalyticsReport["inspectionIntervalSeason"] = null;
  for (const yrData of Array.from(yearMap.entries()).sort(([a], [b]) => b.localeCompare(a))) {
    const warmStats = computeWarmSeasonIntervals(yrData[1].dates);
    if (warmStats) {
      inspectionIntervalSeason = {
        year: yrData[0],
        ...warmStats,
      };
      break;
    }
  }

  // Tasks stats
  const hiveTasks = allTasks.filter((t) => t.hiveId === hive.id);
  const openTasks = hiveTasks.filter((t) => t.status === "open");
  const completedTasks = hiveTasks.filter((t) => t.status === "completed");
  const overdueCount = openTasks.filter((t) => Boolean(t.dueDate && t.dueDate < todayStr)).length;
  const totalTaskCount = hiveTasks.length;
  const completionRatePercent =
    totalTaskCount > 0 ? Math.round((completedTasks.length / totalTaskCount) * 100) : null;

  // Direct harvests linked specifically to this hiveId
  let directHarvest: HiveAnalyticsReport["directHarvest"] = null;
  if (directHarvests.length > 0) {
    let totalGrams = 0;
    let totalJars = 0;
    for (const h of directHarvests) {
      const { grams, jars } = getEffectiveHarvestGramsAndJars(h);
      totalGrams += grams;
      totalJars += jars;
    }
    directHarvest = {
      batchCount: directHarvests.length,
      totalKg: Math.round((totalGrams / 1000) * 10) / 10,
      totalJars,
    };
  }

  // Apiary comparison against other active hives
  const otherActiveHives = allHives.filter((h) => h.id !== hive.id && h.status === "active");
  let apiaryAvgTotalEvents: number | null = null;
  let apiaryAvgEventsThisYear: number | null = null;
  let apiaryMostRecentVisitDate: string | null = null;
  let hivesWithMoreRecentTreatment = 0;

  if (otherActiveHives.length > 0) {
    const otherActiveIds = new Set(otherActiveHives.map((h) => h.id));
    const eventsByOtherHive = new Map<string, HiveEvent[]>();
    for (const id of otherActiveIds) {
      eventsByOtherHive.set(id, []);
    }
    for (const e of allEvents) {
      if (otherActiveIds.has(e.hiveId)) {
        eventsByOtherHive.get(e.hiveId)!.push(e);
      }
    }

    let totalSum = 0;
    let thisYearSum = 0;
    const thisTreatmentDate = milestones.lastTreatment?.date || "";

    for (const list of eventsByOtherHive.values()) {
      totalSum += list.length;
      thisYearSum += list.filter((e) => e.date.startsWith(currentYear)).length;

      for (const e of list) {
        if (!apiaryMostRecentVisitDate || e.date > apiaryMostRecentVisitDate) {
          apiaryMostRecentVisitDate = e.date;
        }
      }

      const otherLatestTreatment = list
        .filter((e) => e.type === "treatment")
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      if (otherLatestTreatment && (!thisTreatmentDate || otherLatestTreatment.date > thisTreatmentDate)) {
        hivesWithMoreRecentTreatment += 1;
      }
    }

    apiaryAvgTotalEvents = Math.round((totalSum / otherActiveHives.length) * 10) / 10;
    apiaryAvgEventsThisYear = Math.round((thisYearSum / otherActiveHives.length) * 10) / 10;
  }

  return {
    hiveId: hive.id,
    totalEvents: hiveEvents.length,
    eventsThisYear,
    currentYear,
    firstEventDate,
    lastEventDate,
    daysSinceLastEvent,
    inspectionIntervalSeason,
    eventTypeCounts,
    milestones,
    observations: {
      lastBroodOrQueenSeen,
      broodOrQueenCount,
      swarmOrQueenCellEvents,
      temperamentMentions,
      varroaOrDiseaseMentions,
    },
    tasks: {
      openCount: openTasks.length,
      overdueCount,
      completedCount: completedTasks.length,
      completionRatePercent,
    },
    directHarvest,
    years,
    apiaryComparison: {
      otherActiveHivesCount: otherActiveHives.length,
      apiaryAvgTotalEvents,
      apiaryAvgEventsThisYear,
      apiaryMostRecentVisitDate,
      hivesWithMoreRecentTreatment,
    },
  };
}
