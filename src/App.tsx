import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  Hive,
  HiveEvent,
  Task,
  Harvest,
  Transaction,
  AppMeta,
  OutboxOp,
  SyncConflict,
  EventType,
  HoneyPreparationType,
} from "./domain/types";
import {
  hiveRepository,
  eventRepository,
  taskRepository,
  harvestRepository,
  transactionRepository,
  metaRepository,
  outboxRepository,
  conflictRepository,
} from "./storage/repositories";
import { exportAllData, clearStore } from "./storage/db";
import { restoreBackup } from "./storage/backup";
import { syncEngine, SyncEngineStatus } from "./sync/syncEngine";
import { sheetsClient } from "./sync/sheetsClient";
import { parseSpreadsheetSelectionInput } from "./sync/spreadsheetLink";
import {
  signInWithGoogle,
  logoutGoogle,
  initAuth,
  getAccessToken,
  getSavedUser,
} from "./auth/googleAuth";
import { HoneySaleModal } from "./features/economy/HoneySaleModal";
import { SwishInboxModal } from "./features/economy/SwishInboxModal";
import { HoneyJarCostModal } from "./features/economy/HoneyJarCostModal";
import { CustomerDemandModal } from "./features/economy/CustomerDemandModal";
import { AnnualSummaryModal } from "./features/economy/AnnualSummaryModal";
import { useOnlineStatus } from "./pwa/useOnlineStatus";
import { PWAInstallButton } from "./pwa/PWAInstallButton";
import { OfflineIndicator } from "./pwa/OfflineIndicator";
import { NavBar, NavTab } from "./components/NavBar";
import { SyncStatusBar } from "./components/SyncStatusBar";
import { useSystemTheme } from "./theme/useTheme";

import { OverviewView } from "./features/overview/OverviewView";
import { HivesView } from "./features/hives/HivesView";
import { HiveDetailModal } from "./features/hives/HiveDetailModal";
import { HiveEditModal } from "./features/hives/HiveEditModal";
import { EventFormModal } from "./features/events/EventFormModal";
import { TaskFormModal } from "./features/tasks/TaskFormModal";
import { HarvestsView } from "./features/harvests/HarvestsView";
import { HarvestFormModal } from "./features/harvests/HarvestFormModal";
import { JarFillingModal } from "./features/harvests/JarFillingModal";
import { EconomyView } from "./features/economy/EconomyView";
import { TransactionFormModal } from "./features/economy/TransactionFormModal";
import { SettingsView } from "./features/settings/SettingsView";
import { ConflictModal } from "./features/settings/ConflictModal";
import { OutboxPreviewModal } from "./features/settings/OutboxPreviewModal";
import { CsvImportModal } from "./features/settings/CsvImportModal";
import { NotesImportModal } from "./features/settings/NotesImportModal";
import { ScenarioManagerModal } from "./features/settings/ScenarioManagerModal";
import { SpreadsheetPickerModal } from "./features/settings/SpreadsheetPickerModal";
import { ParsedNotesResult } from "./import/notesParser";
import { useSwipeNavigation } from "./hooks/useSwipeNavigation";
import { SnackbarProvider, useSnackbar } from "./components/ui/SnackbarContext";
import { FloatingActionButton } from "./components/FloatingActionButton";

export default function App() {
  return (
    <SnackbarProvider>
      <AppContent />
    </SnackbarProvider>
  );
}

function AppContent() {
  const isOnline = useOnlineStatus();
  useSystemTheme();
  const { showSnackbar } = useSnackbar();

  // Navigation with synchronized two-way push & slide transitions
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [exitingTab, setExitingTab] = useState<NavTab | null>(null);
  const [slideDirection, setSlideDirection] = useState<"right" | "left">("right");
  const transitionTimerRef = useRef<number | null>(null);

  const tabOrder = useMemo<NavTab[]>(
    () => ["overview", "hives", "harvests", "economy", "settings"],
    [],
  );

  // Scroll position store per tab
  const scrollPositionsRef = useRef<Record<NavTab, number>>({
    overview: 0,
    hives: 0,
    harvests: 0,
    economy: 0,
    settings: 0,
  });

  const handleSelectTab = useCallback(
    (newTab: NavTab) => {
      if (newTab === activeTab) return;

      // Save current scroll position for departing tab
      scrollPositionsRef.current[activeTab] = window.scrollY || document.documentElement.scrollTop || 0;

      const prevIndex = tabOrder.indexOf(activeTab);
      const nextIndex = tabOrder.indexOf(newTab);
      const movingRight = nextIndex >= prevIndex;

      if (transitionTimerRef.current) {
        window.clearTimeout(transitionTimerRef.current);
      }

      setExitingTab(activeTab);
      setSlideDirection(movingRight ? "right" : "left");
      setActiveTab(newTab);

      // Restore scroll position for entering tab
      const targetScroll = scrollPositionsRef.current[newTab] || 0;
      requestAnimationFrame(() => {
        window.scrollTo({ top: targetScroll, behavior: "instant" as ScrollBehavior });
      });

      transitionTimerRef.current = window.setTimeout(() => {
        setExitingTab(null);
        transitionTimerRef.current = null;
      }, 370);
    },
    [activeTab, tabOrder],
  );

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  // Application Data in Local Working Memory
  const [hives, setHives] = useState<Hive[]>([]);
  const [events, setEvents] = useState<HiveEvent[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [harvests, setHarvests] = useState<Harvest[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [meta, setMeta] = useState<AppMeta>({ key: "config", schemaVersion: 1 });
  const [outboxOps, setOutboxOps] = useState<OutboxOp[]>([]);
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);

  // Auth & Sync State
  const [currentUser, setCurrentUser] = useState<any>(() => getSavedUser());
  const [syncStatus, setSyncStatus] = useState<SyncEngineStatus>(syncEngine.getStatusSync());

  // Modals
  const [showEventModal, setShowEventModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<HiveEvent | undefined>();
  const [preselectedHiveId, setPreselectedHiveId] = useState<string | undefined>();
  const [showHiveModal, setShowHiveModal] = useState(false);
  const [editingHive, setEditingHive] = useState<Hive | undefined>();
  const [selectedHiveDetail, setSelectedHiveDetail] = useState<Hive | null>(null);
  const [hivesSubTab, setHivesSubTab] = useState<"hives" | "tasks">("hives");

  const [showTaskModal, setShowTaskModal] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | undefined>();
  const [taskInitialHiveId, setTaskInitialHiveId] = useState<string | undefined>();

  const [showHarvestModal, setShowHarvestModal] = useState(false);
  const [editingHarvest, setEditingHarvest] = useState<Harvest | undefined>();
  const [showJarFillingModal, setShowJarFillingModal] = useState(false);
  const [fillingBatchId, setFillingBatchId] = useState<string | undefined>();

  const [showHoneySaleModal, setShowHoneySaleModal] = useState(false);
  const [showSwishInboxModal, setShowSwishInboxModal] = useState(false);
  const [showHoneyJarCostModal, setShowHoneyJarCostModal] = useState(false);
  const [showCustomerDemandModal, setShowCustomerDemandModal] = useState(false);
  const [showTxModal, setShowTxModal] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | undefined>();

  const [showConflictModal, setShowConflictModal] = useState(false);
  const [showOutboxPreviewModal, setShowOutboxPreviewModal] = useState(false);
  const [showCsvImportModal, setShowCsvImportModal] = useState(false);
  const [showNotesImportModal, setShowNotesImportModal] = useState(false);
  const [showScenarioModal, setShowScenarioModal] = useState(false);
  const [showAnnualSummaryModal, setShowAnnualSummaryModal] = useState(false);
  const [showSpreadsheetPickerModal, setShowSpreadsheetPickerModal] = useState(false);

  // Check if any modal is currently visible to prevent swipe gestures while interacting with dialogs
  const isAnyModalOpen = Boolean(
    showEventModal ||
      showHiveModal ||
      selectedHiveDetail ||
      showTaskModal ||
      showHarvestModal ||
      showJarFillingModal ||
      showHoneySaleModal ||
      showSwishInboxModal ||
      showHoneyJarCostModal ||
      showCustomerDemandModal ||
      showTxModal ||
      showConflictModal ||
      showOutboxPreviewModal ||
      showCsvImportModal ||
      showNotesImportModal ||
      showScenarioModal ||
      showAnnualSummaryModal ||
      showSpreadsheetPickerModal,
  );

  const swipeHandlers = useSwipeNavigation({
    activeTab,
    tabOrder,
    onSelectTab: handleSelectTab,
    isModalOpen: isAnyModalOpen,
  });

  // Load all local data from IndexedDB
  const reloadData = useCallback(async () => {
    try {
      const [hList, eList, tList, harList, txList, m, oList, cList] = await Promise.all([
        hiveRepository.getAll(),
        eventRepository.getAll(),
        taskRepository.getAll(),
        harvestRepository.getAll(),
        transactionRepository.getAll(),
        metaRepository.get(),
        outboxRepository.getAll(),
        conflictRepository.getAll(),
      ]);

      // Seed initial sample hives if completely empty
      if (hList.length === 0 && txList.length === 0) {
        const hiveA = await hiveRepository.create({
          name: "Kupa A",
          status: "active",
          notes: "Stark koloni på Svea-ram. Drottning från 2025.",
        });
        await hiveRepository.create({
          name: "Kupa B",
          status: "active",
          notes: "Ny avläggare från maj 2026.",
        });
        await taskRepository.create({
          title: "Vårkontroll och koll av yngelsättning",
          notes: "Kontrollera foderstatus och att drottningen lägger ägg.",
          dueDate: new Date().toISOString().substring(0, 10),
          status: "open",
          hiveId: hiveA.id,
        });

        // reload seeded
        const [freshH, freshT] = await Promise.all([
          hiveRepository.getAll(),
          taskRepository.getAll(),
        ]);
        setHives(freshH);
        setTasks(freshT);
      } else {
        setHives(hList);
        setTasks(tList);
      }

      setEvents(eList);
      setHarvests(harList);
      setTransactions(txList);
      setMeta(m);
      setOutboxOps(oList);
      setConflicts(cList);

      const status = await syncEngine.getStatus();
      setSyncStatus(status);
    } catch (err) {
      console.error("Failed to load IndexedDB data:", err);
    }
  }, []);

  // Initial load and Auth listener setup
  useEffect(() => {
    reloadData();

    // Listen to Firebase auth changes
    initAuth(
      (user) => {
        setCurrentUser(user);
        syncEngine
          .triggerSync()
          .then(() => reloadData())
          .catch(() => {});
      },
      () => {
        setCurrentUser(null);
      },
    );

    // Sync engine status listener
    const unsubscribeSync = syncEngine.subscribe((status) => {
      setSyncStatus(status);
    });

    // Auto-trigger sync when returning to app foreground on Android/mobile
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        syncEngine.triggerSync().then(() => reloadData()).catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      unsubscribeSync();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [reloadData]);

  // Keep detail hive up-to-date if hives change
  useEffect(() => {
    if (selectedHiveDetail) {
      const updated = hives.find((h) => h.id === selectedHiveDetail.id);
      if (updated) setSelectedHiveDetail(updated);
    }
  }, [hives, selectedHiveDetail]);

  /* ==========================================================================
     Actions
     ========================================================================== */
  const handleSyncNow = async () => {
    const res = await syncEngine.triggerSync();
    await reloadData();
    if (!res.success) {
      showSnackbar({
        message: res.error || "Synkroniseringen misslyckades",
        type: "error",
      });
    } else {
      showSnackbar({
        message: "Synkronisering slutförd",
        type: "success",
      });
    }
  };

  const handleSignIn = async () => {
    try {
      const res = await signInWithGoogle();
      if (res?.user) {
        setCurrentUser(res.user);
        const currentMeta = await metaRepository.get();
        if (currentMeta.spreadsheetId) {
          await syncEngine.triggerSync();
          await reloadData();
        } else {
          await reloadData();
          setShowSpreadsheetPickerModal(true);
        }
      }
    } catch (err: any) {
      if (err?.code === 'auth/unauthorized-domain' || err?.message?.includes('unauthorized-domain')) {
        alert(
          `Firebase-fel (auth/unauthorized-domain):\n\n` +
          `Domänen 'nycander.github.io' är inte auktoriserad i Firebase.\n\n` +
          `Gör så här:\n` +
          `1. Gå till Firebase Console (console.firebase.google.com)\n` +
          `2. Välj ditt projekt och gå till Authentication -> Settings -> Authorized domains\n` +
          `3. Lägg till 'nycander.github.io'`
        );
      } else {
        alert(`Inloggning misslyckades: ${err.message}`);
      }
    }
  };

  const handleSignOut = async () => {
    await logoutGoogle();
    setCurrentUser(null);
  };

  const handleSaveSpreadsheetId = async (rawInput: string, knownTitle?: string) => {
    const parsed = parseSpreadsheetSelectionInput(rawInput);
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }

    let resolvedTitle = knownTitle;
    if (!resolvedTitle) {
      try {
        const token = await getAccessToken();
        if (token) {
          const info = await sheetsClient.getSpreadsheetInfo(token, parsed.id);
          resolvedTitle = info.title;
        }
      } catch {
        // Proceed with saving the valid ID; syncEngine will surface any API/access errors clearly.
      }
    }

    await metaRepository.save({ spreadsheetId: parsed.id, spreadsheetTitle: resolvedTitle });
    await reloadData();
    const syncRes = await syncEngine.triggerSync();
    await reloadData();
    if (syncRes.success) {
      showSnackbar({
        message: `Anslöt och synkroniserade "${resolvedTitle || "kalkylark"}"`,
        type: "success",
      });
    } else {
      showSnackbar({
        message: `Kalkylark sparat${currentUser ? "" : " — logga in med Google för att synka"}`,
        type: "info",
      });
    }
  };

  const handleCreateNewSpreadsheet = async () => {
    const token = await getAccessToken();
    if (!token) throw new Error("Logga in med Google först");
    const created = await sheetsClient.createSpreadsheet(token, "Bifogat - Biodlingsloggbok");
    await handleSaveSpreadsheetId(created.id, created.title);
  };

  // Hive Handlers
  const handleSaveHive = async (data: { name: string; status: Hive["status"]; notes?: string }) => {
    if (editingHive) {
      await hiveRepository.update(editingHive.id, data);
    } else {
      await hiveRepository.create(data);
    }
    await reloadData();
    setEditingHive(undefined);
  };

  // Event Handlers
  const handleSaveEvent = async (data: {
    id?: string;
    hiveId: string;
    date: string;
    type: EventType;
    title: string;
    notes: string;
    completedTaskIds?: string[];
    newTasks?: Array<{ title: string; dueDate?: string }>;
  }) => {
    let savedEvent: HiveEvent;
    if (data.id) {
      savedEvent = await eventRepository.update(data.id, {
        hiveId: data.hiveId,
        date: data.date,
        type: data.type,
        title: data.title,
        notes: data.notes,
      });
    } else {
      savedEvent = await eventRepository.create({
        hiveId: data.hiveId,
        date: data.date,
        type: data.type,
        title: data.title,
        notes: data.notes,
      });
    }

    const targetHive = hives.find((h) => h.id === data.hiveId);
    const createdNewTaskIds: string[] = [];

    // Mark any checked tasks as completed
    if (data.completedTaskIds && data.completedTaskIds.length > 0) {
      for (const taskId of data.completedTaskIds) {
        await taskRepository.update(taskId, {
          status: "completed",
          completedAt: new Date().toISOString(),
        });
      }
    }

    // Create any new tasks for next visit
    if (data.newTasks && data.newTasks.length > 0) {
      for (const nt of data.newTasks) {
        const createdTask = await taskRepository.create({
          title: nt.title,
          hiveId: data.hiveId,
          dueDate: nt.dueDate,
          status: "open",
          notes: `Planerad under kupbesök ${data.date}`,
        });
        createdNewTaskIds.push(createdTask.id);
      }
    }

    await reloadData();
    setEditingEvent(undefined);

    showSnackbar({
      message: data.id ? `Kupbesök uppdaterat: ${data.title || "Besök"}` : `Kupbesök sparat: ${data.title || "Besök"}`,
      submessage: targetHive ? targetHive.name : undefined,
      type: "success",
      actionLabel: data.id ? undefined : "Ångra",
      onAction: data.id
        ? undefined
        : async () => {
            await eventRepository.delete(savedEvent.id);
            if (data.completedTaskIds && data.completedTaskIds.length > 0) {
              for (const taskId of data.completedTaskIds) {
                await taskRepository.update(taskId, {
                  status: "open",
                  completedAt: undefined,
                });
              }
            }
            for (const newTid of createdNewTaskIds) {
              await taskRepository.delete(newTid);
            }
            await reloadData();
            showSnackbar({ message: "Kupbesöket ångrades", type: "info" });
          },
    });
  };

  const handleDeleteEvent = async (id: string) => {
    const existing = events.find((e) => e.id === id);
    await eventRepository.delete(id);
    await reloadData();

    if (existing) {
      showSnackbar({
        message: `Kupbesök borttaget: ${existing.title || "Besök"}`,
        type: "info",
        actionLabel: "Ångra",
        onAction: async () => {
          await eventRepository.create({
            hiveId: existing.hiveId,
            date: existing.date,
            type: existing.type,
            title: existing.title,
            notes: existing.notes,
          });
          await reloadData();
          showSnackbar({ message: "Kupbesöket återställdes", type: "success" });
        },
      });
    }
  };

  // Task Handlers
  const handleToggleTask = async (id: string) => {
    const existing = tasks.find((t) => t.id === id);
    await taskRepository.toggleComplete(id);
    await reloadData();

    if (existing && existing.status === "open") {
      showSnackbar({
        message: `Uppgift markerad som klar: ${existing.title}`,
        type: "success",
        actionLabel: "Ångra",
        onAction: async () => {
          await taskRepository.toggleComplete(id);
          await reloadData();
        },
      });
    }
  };

  const handleSaveTask = async (data: {
    title: string;
    notes?: string;
    hiveId?: string;
    hiveIds?: string[];
    dueDate?: string;
  }) => {
    if (editingTask) {
      await taskRepository.update(editingTask.id, {
        title: data.title,
        notes: data.notes,
        hiveId: data.hiveId,
        dueDate: data.dueDate,
      });
    } else if (data.hiveIds && data.hiveIds.length > 0) {
      for (const hId of data.hiveIds) {
        await taskRepository.create({
          title: data.title,
          notes: data.notes,
          dueDate: data.dueDate,
          hiveId: hId,
          status: "open",
        });
      }
    } else {
      await taskRepository.create({
        title: data.title,
        notes: data.notes,
        dueDate: data.dueDate,
        hiveId: data.hiveId,
        status: "open",
      });
    }
    await reloadData();
    setEditingTask(undefined);
  };

  const handleDeleteTask = async (id: string) => {
    const existing = tasks.find((t) => t.id === id);
    await taskRepository.delete(id);
    await reloadData();

    if (existing) {
      showSnackbar({
        message: `Uppgift borttagen: ${existing.title}`,
        type: "info",
        actionLabel: "Ångra",
        onAction: async () => {
          await taskRepository.create({
            title: existing.title,
            notes: existing.notes,
            dueDate: existing.dueDate,
            hiveId: existing.hiveId,
            status: existing.status,
            completedAt: existing.completedAt,
          });
          await reloadData();
          showSnackbar({ message: "Uppgiften återställdes", type: "success" });
        },
      });
    }
  };

  // Harvest Handlers
  const handleSaveHarvest = async (data: {
    batchName?: string;
    date: string;
    collectedDates?: string;
    dragPeriod?: string;
    hiveId?: string;
    honeyWeightGrams?: number;
    waterContentPercent?: number;
    bottlingCompleted?: boolean;
    notes?: string;
  }) => {
    if (editingHarvest) {
      await harvestRepository.update(editingHarvest.id, data);
    } else {
      await harvestRepository.create(data);
    }
    await reloadData();
    setEditingHarvest(undefined);
  };

  const handleToggleHarvestBottlingCompleted = async (harvestId: string, completed: boolean) => {
    await harvestRepository.update(harvestId, {
      bottlingCompleted: completed ? true : undefined,
    });
    await reloadData();

    if (completed) {
      showSnackbar({
        message: "Partiet markerat som färdigtappat",
        type: "success",
        actionLabel: "Ångra",
        onAction: async () => {
          await harvestRepository.update(harvestId, { bottlingCompleted: undefined });
          await reloadData();
          showSnackbar({ message: "Tappning återöppnad", type: "info" });
        },
      });
    } else {
      showSnackbar({ message: "Tappning återöppnad", type: "info" });
    }
  };

  const handleDeleteHarvest = async (id: string) => {
    const existing = harvests.find((h) => h.id === id);
    await harvestRepository.delete(id);
    await reloadData();

    if (existing) {
      showSnackbar({
        message: `Skörd borttagen: ${existing.batchName || existing.date}`,
        type: "info",
        actionLabel: "Ångra",
        onAction: async () => {
          await harvestRepository.create({
            batchName: existing.batchName,
            date: existing.date,
            collectedDates: existing.collectedDates,
            dragPeriod: existing.dragPeriod,
            hiveId: existing.hiveId,
            honeyWeightGrams: existing.honeyWeightGrams,
            waterContentPercent: existing.waterContentPercent,
            fillings: existing.fillings,
            bottlingCompleted: existing.bottlingCompleted,
            notes: existing.notes,
          });
          await reloadData();
          showSnackbar({ message: "Skörden återställdes", type: "success" });
        },
      });
    }
  };

  const handleSaveFilling = async (
    harvestId: string,
    fillingData: {
      date: string;
      jarCount: number;
      jarSizeGrams: number;
      honeyType?: HoneyPreparationType;
      notes?: string;
      markCompleted?: boolean;
    },
  ) => {
    const { markCompleted, ...fillingFields } = fillingData;
    await harvestRepository.addFilling(harvestId, fillingFields);
    if (markCompleted) {
      await harvestRepository.update(harvestId, { bottlingCompleted: true });
    }
    await reloadData();
  };

  const handleDeleteFilling = async (harvestId: string, fillingId: string) => {
    await harvestRepository.deleteFilling(harvestId, fillingId);
    await reloadData();
  };

  // Transaction Handlers
  const handleSaveTransaction = async (data: {
    date: string;
    description: string;
    amountOre: number;
    counterparty?: string;
    category?: string;
  }) => {
    if (editingTx) {
      await transactionRepository.update(editingTx.id, data);
    } else {
      await transactionRepository.create({ ...data, source: "manual" });
    }
    await reloadData();
    setEditingTx(undefined);
  };

  const handleDeleteTransaction = async (id: string) => {
    const existing = transactions.find((t) => t.id === id);
    await transactionRepository.delete(id);
    await reloadData();

    if (existing) {
      showSnackbar({
        message: `Transaktion borttagen: ${existing.description}`,
        type: "info",
        actionLabel: "Ångra",
        onAction: async () => {
          await transactionRepository.create({
            date: existing.date,
            description: existing.description,
            amountOre: existing.amountOre,
            counterparty: existing.counterparty,
            category: existing.category,
            source: existing.source,
          });
          await reloadData();
          showSnackbar({ message: "Transaktionen återställdes", type: "success" });
        },
      });
    }
  };

  const handleSaveHoneySale = async (data: {
    date: string;
    description: string;
    amountOre: number;
    counterparty?: string;
    category: string;
    jarCount: number;
    jarSizeGrams: number;
    harvestId?: string;
  }) => {
    const createdTx = await transactionRepository.create({
      date: data.date,
      description: data.description,
      amountOre: data.amountOre,
      counterparty: data.counterparty,
      category: data.category,
      source: "manual",
    });
    await reloadData();

    const sek = (data.amountOre / 100).toFixed(0);
    showSnackbar({
      message: `Försäljning bokförd: ${data.jarCount} burkar (${sek} kr)`,
      submessage: data.counterparty ? `Köpare: ${data.counterparty}` : undefined,
      type: "success",
      actionLabel: "Ångra",
      onAction: async () => {
        await transactionRepository.delete(createdTx.id);
        await reloadData();
        showSnackbar({ message: "Försäljningen ångrades", type: "info" });
      },
    });
  };

  const swishBookedSessionCountRef = useRef(0);

  const handleSaveSwishSale = async (data: {
    date: string;
    description: string;
    amountOre: number;
    counterparty?: string;
    category?: string;
    externalReference: string;
  }): Promise<string> => {
    const createdTx = await transactionRepository.create({
      date: data.date,
      description: data.description,
      amountOre: data.amountOre,
      counterparty: data.counterparty,
      category: data.category || "Honungsförsäljning",
      source: "manual",
      externalReference: data.externalReference,
    });
    swishBookedSessionCountRef.current += 1;
    return createdTx.id;
  };

  const handleDeleteSwishSale = async (txId: string): Promise<void> => {
    await transactionRepository.delete(txId);
    swishBookedSessionCountRef.current = Math.max(0, swishBookedSessionCountRef.current - 1);
  };

  const handleCloseSwishInbox = async () => {
    setShowSwishInboxModal(false);
    const count = swishBookedSessionCountRef.current;
    swishBookedSessionCountRef.current = 0;
    if (count > 0) {
      await reloadData();
      showSnackbar({
        message: `${count} ${count === 1 ? "Swish-försäljning bokförd" : "Swish-försäljningar bokförda"}`,
        type: "success",
      });
    }
  };

  // Conflict Resolution
  const handleResolveConflict = async (conflictId: string, keepLocal: boolean) => {
    await conflictRepository.resolveConflict(conflictId, keepLocal);
    await reloadData();
    if (keepLocal) {
      await syncEngine.pushPendingOutbox();
    } else {
      await syncEngine.triggerSync();
    }
    await reloadData();
  };

  const handleResolveAllConflicts = async (keepLocal: boolean) => {
    await conflictRepository.resolveAll(keepLocal);
    await reloadData();
    if (keepLocal) {
      await syncEngine.pushPendingOutbox();
    } else {
      await syncEngine.triggerSync();
    }
    await reloadData();
  };

  // Safe Push Outbox to Sheets
  const handleConfirmPushOutbox = async () => {
    const res = await syncEngine.pushPendingOutbox();
    await reloadData();
    if (!res.success) {
      throw new Error(
        res.error ||
          "Kunde inte skriva ändringar till Google Sheets. Vänligen förnya behörigheten i Inställningar.",
      );
    }
  };

  // Clear Outbox without pushing
  const handleClearOutbox = async () => {
    await outboxRepository.clear();
    await reloadData();
  };

  // Toggle manual write confirmation
  const handleToggleManualConfirmation = async (enabled: boolean) => {
    await metaRepository.save({ requireManualWriteConfirmation: enabled });
    await reloadData();
  };

  // Save Meta Settings (Defaults)
  const handleSaveMetaSettings = async (updates: Partial<AppMeta>) => {
    await metaRepository.save(updates);
    await reloadData();
  };

  // CSV Import
  const handleConfirmCsvImport = async (
    transactionsToImport: Transaction[],
    lastBalanceOre: number | null,
  ) => {
    for (const tx of transactionsToImport) {
      await transactionRepository.create({
        date: tx.date,
        description: tx.description,
        amountOre: tx.amountOre,
        counterparty: tx.counterparty,
        category: tx.category,
        source: "import",
      });
    }
    if (lastBalanceOre !== null) {
      await metaRepository.save({ importedHistoricalBalanceOre: lastBalanceOre });
    }
    await reloadData();
    setActiveTab("economy");
  };

  // Notes Import
  const handleConfirmNotesImport = async (result: ParsedNotesResult) => {
    // 1. Create any new discovered hives
    const hiveNameToIdMap = new Map<string, string>();
    for (const h of hives) {
      hiveNameToIdMap.set(h.name.toLowerCase().trim(), h.id);
    }

    for (const h of result.detectedHives) {
      const lower = h.name.toLowerCase().trim();
      if (!hiveNameToIdMap.has(lower)) {
        const created = await hiveRepository.create({
          name: h.name,
          status: "active",
          notes: "Skapad automatiskt vid import av anteckningar",
        });
        hiveNameToIdMap.set(lower, created.id);
      }
    }

    // 2. Create tasks
    for (const t of result.tasks) {
      await taskRepository.create({
        title: t.title,
        notes: t.notes,
        status: t.status,
      });
    }

    // 3. Create events
    for (const e of result.events) {
      const hId = hiveNameToIdMap.get(e.hiveName.toLowerCase().trim()) || hives[0]?.id;
      if (hId) {
        await eventRepository.create({
          hiveId: hId,
          date: e.date,
          type: e.type,
          title: e.title,
          notes: e.notes,
        });
      }
    }

    // 4. Create harvests
    for (const h of result.harvests) {
      const hId = h.hiveName ? hiveNameToIdMap.get(h.hiveName.toLowerCase().trim()) : undefined;
      await harvestRepository.create({
        date: h.date,
        hiveId: hId,
        honeyWeightGrams: h.honeyWeightGrams,
        jarCount: h.jarCount,
        jarSizeGrams: h.jarSizeGrams,
        notes: h.notes,
      });
    }

    await reloadData();
    setActiveTab("overview");
  };

  // Full Data Export
  const handleExportBackup = async () => {
    const backup = await exportAllData();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bifogat-biodling-backup-${new Date().toISOString().substring(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Full Data Restore
  const handleRestoreBackup = async (file: File) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const { accepted, rejected } = await restoreBackup(data);
      await reloadData();
      alert(
        rejected > 0
          ? `Säkerhetskopian har återställts (${accepted} poster). ${rejected} ogiltiga poster hoppades över.`
          : `Säkerhetskopian har återställts (${accepted} poster)!`,
      );
    } catch (err: any) {
      alert(`Kunde inte återställa säkerhetskopia: ${err.message}`);
    }
  };

  // Clear Local Data
  const handleClearLocalData = async () => {
    await clearStore("hives");
    await clearStore("events");
    await clearStore("tasks");
    await clearStore("harvests");
    await clearStore("transactions");
    await clearStore("outbox");
    await clearStore("conflicts");
    await metaRepository.resetSyncedState();
    await reloadData();
  };

  const renderTabContent = (tab: NavTab) => {
    switch (tab) {
      case "overview":
        return (
          <OverviewView
            hives={hives}
            events={events}
            tasks={tasks}
            harvests={harvests}
            transactions={transactions}
            syncStatus={syncStatus}
            hasSpreadsheetConnected={Boolean(meta.spreadsheetId)}
            hasSignedInUser={Boolean(currentUser)}
            onOpenSheetSetup={() => setShowSpreadsheetPickerModal(true)}
            onSignIn={handleSignIn}
            onToggleTask={handleToggleTask}
            onNavigateToTab={(navTab, subTab) => {
              handleSelectTab(navTab);
              if (subTab) setHivesSubTab(subTab);
            }}
          />
        );
      case "hives":
        return (
          <HivesView
            hives={hives}
            events={events}
            tasks={tasks}
            initialSubTab={hivesSubTab}
            onOpenHiveDetail={(hive) => setSelectedHiveDetail(hive)}
            onOpenCreateHive={() => {
              setEditingHive(undefined);
              setShowHiveModal(true);
            }}
            onLogEventForHive={(hiveId) => {
              setPreselectedHiveId(hiveId);
              setShowEventModal(true);
            }}
            onToggleTask={handleToggleTask}
            onOpenCreateTask={(hiveId) => {
              setTaskInitialHiveId(hiveId);
              setEditingTask(undefined);
              setShowTaskModal(true);
            }}
            onEditTask={(task) => {
              setTaskInitialHiveId(task.hiveId);
              setEditingTask(task);
              setShowTaskModal(true);
            }}
            onDeleteTask={handleDeleteTask}
            onOpenHoneySale={() => setShowHoneySaleModal(true)}
          />
        );
      case "harvests":
        return (
          <HarvestsView
            harvests={harvests}
            hives={hives}
            events={events}
            productionHivesByYear={meta.productionHivesByYear}
            onUpdateProductionHivesForYear={async (year, count) => {
              const next = { ...meta.productionHivesByYear };
              if (count === undefined || count < 1) {
                delete next[year];
              } else {
                next[year] = Math.round(count);
              }
              await handleSaveMetaSettings({ productionHivesByYear: next });
            }}
            onOpenCreateHarvest={() => {
              setEditingHarvest(undefined);
              setShowHarvestModal(true);
            }}
            onEditHarvest={(harvest) => {
              setEditingHarvest(harvest);
              setShowHarvestModal(true);
            }}
            onDeleteHarvest={handleDeleteHarvest}
            onToggleBottlingCompleted={handleToggleHarvestBottlingCompleted}
            onOpenJarFilling={(harvestId) => {
              setFillingBatchId(harvestId);
              setShowJarFillingModal(true);
            }}
            onDeleteFilling={handleDeleteFilling}
            onOpenHoneySale={() => setShowHoneySaleModal(true)}
          />
        );
      case "economy":
        return (
          <EconomyView
            transactions={transactions}
            importedHistoricalBalanceOre={meta.importedHistoricalBalanceOre}
            onOpenCreateTransaction={() => {
              setEditingTx(undefined);
              setShowTxModal(true);
            }}
            onOpenHoneySale={() => setShowHoneySaleModal(true)}
            onOpenSwishInbox={() => setShowSwishInboxModal(true)}
            onOpenHoneyJarCost={() => setShowHoneyJarCostModal(true)}
            onOpenCustomerDemand={() => setShowCustomerDemandModal(true)}
            onOpenAnnualSummary={() => setShowAnnualSummaryModal(true)}
            onEditTransaction={(tx) => {
              setEditingTx(tx);
              setShowTxModal(true);
            }}
            onDeleteTransaction={handleDeleteTransaction}
          />
        );
      case "settings":
        return (
          <SettingsView
            meta={meta}
            currentUser={currentUser}
            syncStatus={syncStatus}
            outboxOps={outboxOps}
            conflicts={conflicts}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onSaveSpreadsheetId={handleSaveSpreadsheetId}
            onCreateNewSpreadsheet={handleCreateNewSpreadsheet}
            onSyncNow={handleSyncNow}
            onOpenConflicts={() => setShowConflictModal(true)}
            onOpenOutboxPreview={() => setShowOutboxPreviewModal(true)}
            onToggleManualConfirmation={handleToggleManualConfirmation}
            onSaveMetaSettings={handleSaveMetaSettings}
            onOpenCsvImport={() => setShowCsvImportModal(true)}
            onOpenNotesImport={() => setShowNotesImportModal(true)}
            onOpenScenarioManager={() => setShowScenarioModal(true)}
            onExportBackup={handleExportBackup}
            onRestoreBackup={handleRestoreBackup}
            onClearLocalData={handleClearLocalData}
          />
        );
    }
  };

  return (
    <div className="app-container">
      <OfflineIndicator />

      {/* Top Application Bar */}
      <header className="app-header">
        <a
          href="#"
          className="header-brand"
          onClick={(e) => {
            e.preventDefault();
            handleSelectTab("overview");
          }}
        >
          <img
            src={`${import.meta.env.BASE_URL}icon-v2.svg`}
            alt="Bifogat Logo"
            className="header-logo"
            width={32}
            height={32}
            onError={(e) => {
              const target = e.currentTarget;
              if (target.src.includes("icon-v2.svg")) {
                target.src = `${import.meta.env.BASE_URL}icon.svg`;
              }
            }}
          />
          <div className="header-title-group">
            <span className="header-title">Bifogat</span>
            <span className="header-subtitle">Biodlingsloggbok</span>
          </div>
        </a>

        <div className="header-actions">
          <PWAInstallButton />
          <SyncStatusBar
            status={syncStatus}
            isOnline={isOnline}
            onSyncNow={handleSyncNow}
            onOpenConflicts={() => setShowConflictModal(true)}
            onOpenOutboxPreview={() => setShowOutboxPreviewModal(true)}
            onSignIn={handleSignIn}
          />
        </div>
      </header>

      {/* Main View Area with Synchronized Two-Way Slide Transition & Swipe Navigation */}
      <main className="main-content-viewport" {...swipeHandlers}>
        {exitingTab && (
          <div
            key={`exit-${exitingTab}`}
            className={`view-slide-pane ${
              slideDirection === "right" ? "view-slide-out-to-left" : "view-slide-out-to-right"
            }`}
            style={{ pointerEvents: "none" }}
            aria-hidden="true"
          >
            {renderTabContent(exitingTab)}
          </div>
        )}
        <div
          key={`enter-${activeTab}`}
          className={`view-slide-pane ${
            exitingTab
              ? slideDirection === "right"
                ? "view-slide-in-from-right"
                : "view-slide-in-from-left"
              : ""
          }`}
        >
          {renderTabContent(activeTab)}
        </div>
      </main>

      {/* Bottom Navigation for Mobile and Quick Desktop Access */}
      <NavBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        openTaskCount={tasks.filter((t) => t.status === "open").length}
        hasSyncAlert={syncStatus.state === "needs_auth" || syncStatus.state === "error" || conflicts.length > 0}
      />

      {/* Material 3 Speed Dial Floating Action Button */}
      <FloatingActionButton
        onLogVisit={() => {
          setPreselectedHiveId(undefined);
          setEditingEvent(undefined);
          setShowEventModal(true);
        }}
        onSellHoney={() => setShowHoneySaleModal(true)}
        onCreateTask={() => {
          setTaskInitialHiveId(undefined);
          setEditingTask(undefined);
          setShowTaskModal(true);
        }}
        onCreateHarvest={() => {
          setEditingHarvest(undefined);
          setShowHarvestModal(true);
        }}
        isModalOpen={isAnyModalOpen}
      />

      {/* Modals */}
      {showOutboxPreviewModal && (
        <OutboxPreviewModal
          outboxOps={outboxOps}
          syncStatus={syncStatus}
          onClose={() => setShowOutboxPreviewModal(false)}
          onConfirmPush={handleConfirmPushOutbox}
          onClearOutbox={handleClearOutbox}
          onSignIn={handleSignIn}
        />
      )}
      {showEventModal && (
        <EventFormModal
          event={editingEvent}
          hives={hives}
          initialHiveId={preselectedHiveId}
          tasks={tasks}
          isStacked={Boolean(selectedHiveDetail)}
          onClose={() => {
            setShowEventModal(false);
            setEditingEvent(undefined);
          }}
          onSave={handleSaveEvent}
          onDelete={handleDeleteEvent}
        />
      )}

      {showHiveModal && (
        <HiveEditModal
          hive={editingHive}
          isStacked={Boolean(selectedHiveDetail)}
          onClose={() => setShowHiveModal(false)}
          onSave={handleSaveHive}
        />
      )}

      {selectedHiveDetail && (
        <HiveDetailModal
          hive={selectedHiveDetail}
          events={events}
          tasks={tasks}
          harvests={harvests}
          allHives={hives}
          onClose={() => setSelectedHiveDetail(null)}
          onLogEvent={(hiveId) => {
            setPreselectedHiveId(hiveId);
            setEditingEvent(undefined);
            setShowEventModal(true);
          }}
          onEditHive={(hive) => {
            setEditingHive(hive);
            setShowHiveModal(true);
          }}
          onEditEvent={(eventToEdit) => {
            setEditingEvent(eventToEdit);
            setShowEventModal(true);
          }}
          onDeleteEvent={handleDeleteEvent}
          onToggleTask={handleToggleTask}
          onOpenCreateTask={(hiveId) => {
            setTaskInitialHiveId(hiveId);
            setEditingTask(undefined);
            setShowTaskModal(true);
          }}
          onEditTask={(task) => {
            setTaskInitialHiveId(task.hiveId);
            setEditingTask(task);
            setShowTaskModal(true);
          }}
          onDeleteTask={handleDeleteTask}
        />
      )}

      {showTaskModal && (
        <TaskFormModal
          task={editingTask}
          hives={hives}
          initialHiveId={taskInitialHiveId}
          isStacked={Boolean(selectedHiveDetail)}
          onClose={() => {
            setShowTaskModal(false);
            setTaskInitialHiveId(undefined);
          }}
          onSave={handleSaveTask}
        />
      )}

      {showHarvestModal && (
        <HarvestFormModal
          harvest={editingHarvest}
          hives={hives}
          harvests={harvests}
          onClose={() => setShowHarvestModal(false)}
          onSave={handleSaveHarvest}
        />
      )}

      {showJarFillingModal && (
        <JarFillingModal
          harvests={harvests}
          initialHarvestId={fillingBatchId}
          defaultJarSizeGrams={meta.defaultJarSizeGrams}
          defaultJarCount={meta.defaultJarCount}
          onClose={() => {
            setShowJarFillingModal(false);
            setFillingBatchId(undefined);
          }}
          onSaveFilling={handleSaveFilling}
        />
      )}

      {showHoneySaleModal && (
        <HoneySaleModal
          harvests={harvests}
          transactions={transactions}
          defaultJarSizeGrams={meta.defaultJarSizeGrams}
          defaultHoneyPriceOre={meta.defaultHoneyPriceOre}
          defaultPaymentMethod={meta.defaultPaymentMethod}
          onClose={() => setShowHoneySaleModal(false)}
          onSaveSale={handleSaveHoneySale}
        />
      )}

      {showHoneyJarCostModal && (
        <HoneyJarCostModal
          transactions={transactions}
          onClose={() => setShowHoneyJarCostModal(false)}
          onSaveTransaction={handleSaveTransaction}
        />
      )}

      {showCustomerDemandModal && (
        <CustomerDemandModal
          transactions={transactions}
          channelOverrides={meta.customerChannelOverrides}
          onUpdateChannelOverrides={(next) =>
            handleSaveMetaSettings({ customerChannelOverrides: next })
          }
          onClose={() => setShowCustomerDemandModal(false)}
        />
      )}

      {showSwishInboxModal && (
        <SwishInboxModal
          transactions={transactions}
          defaultJarSizeGrams={meta.defaultJarSizeGrams}
          defaultHoneyPriceOre={meta.defaultHoneyPriceOre}
          onClose={handleCloseSwishInbox}
          onSaveSwishSale={handleSaveSwishSale}
          onDeleteSwishSale={handleDeleteSwishSale}
        />
      )}

      {showTxModal && (
        <TransactionFormModal
          transaction={editingTx}
          transactions={transactions}
          onClose={() => setShowTxModal(false)}
          onSave={handleSaveTransaction}
        />
      )}

      {showConflictModal && (
        <ConflictModal
          conflicts={conflicts}
          onClose={() => setShowConflictModal(false)}
          onResolve={handleResolveConflict}
          onResolveAll={handleResolveAllConflicts}
        />
      )}

      {showCsvImportModal && (
        <CsvImportModal
          existingTransactions={transactions}
          onClose={() => setShowCsvImportModal(false)}
          onConfirmImport={handleConfirmCsvImport}
          onExportBackup={handleExportBackup}
        />
      )}

      {showNotesImportModal && (
        <NotesImportModal
          existingHives={hives}
          onClose={() => setShowNotesImportModal(false)}
          onConfirmImport={handleConfirmNotesImport}
          onExportBackup={handleExportBackup}
        />
      )}

      {showScenarioModal && (
        <ScenarioManagerModal
          onClose={() => setShowScenarioModal(false)}
          onScenarioRestored={() => reloadData()}
        />
      )}

      {showAnnualSummaryModal && (
        <AnnualSummaryModal
          transactions={transactions}
          onClose={() => setShowAnnualSummaryModal(false)}
        />
      )}

      {showSpreadsheetPickerModal && (
        <SpreadsheetPickerModal
          currentSpreadsheetId={meta.spreadsheetId}
          currentUser={currentUser}
          onClose={() => setShowSpreadsheetPickerModal(false)}
          onSelectSpreadsheet={handleSaveSpreadsheetId}
          onCreateNewSpreadsheet={handleCreateNewSpreadsheet}
          onSignIn={handleSignIn}
        />
      )}
    </div>
  );
}
