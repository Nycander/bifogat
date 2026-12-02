import React, { useState, useMemo, useEffect } from "react";
import { EventType, Harvest, Hive, HiveEvent, Task } from "../../domain/types";
import { analyzeHive } from "../../domain/hiveAnalytics";
import { useBottomSheet } from "../../hooks/useBottomSheet";
import { BottomSheetDragHandle } from "../../components/ui/BottomSheetDragHandle";
import {
  X,
  Plus,
  Edit2,
  Calendar,
  ClipboardList,
  CheckSquare,
  Trash2,
  Clock,
  Check,
  BarChart2,
  Shield,
  Droplet,
  Sparkles,
  AlertTriangle,
  Activity,
} from "lucide-react";

type HiveDetailTab = "tasks" | "events" | "analytics";

interface HiveDetailModalProps {
  hive: Hive;
  events: HiveEvent[];
  tasks: Task[];
  harvests?: Harvest[];
  allHives?: Hive[];
  initialTab?: HiveDetailTab;
  onClose: () => void;
  onLogEvent: (hiveId: string) => void;
  onEditHive: (hive: Hive) => void;
  onEditEvent?: (event: HiveEvent) => void;
  onDeleteEvent?: (id: string) => Promise<void>;
  onToggleTask: (id: string) => Promise<void>;
  onOpenCreateTask: (hiveId: string) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (id: string) => Promise<void>;
}

const EVENT_TYPE_LABELS: Record<EventType, string> = {
  inspection: "Besiktning",
  feeding: "Foder",
  treatment: "Behandling",
  equipment: "Lådor",
  harvest: "Skörd",
  colony_change: "Koloni",
  other: "Övrigt",
  unknown: "Okänd",
};

const formatDaysAgoLabel = (daysAgo: number | null): string => {
  if (daysAgo === null) return "—";
  if (daysAgo === 0) return "Idag";
  if (daysAgo === 1) return "Igår";
  return `${daysAgo} d sedan`;
};

export const HiveDetailModal: React.FC<HiveDetailModalProps> = ({
  hive,
  events,
  tasks,
  harvests = [],
  allHives,
  initialTab,
  onClose,
  onLogEvent,
  onEditHive,
  onEditEvent,
  onDeleteEvent,
  onToggleTask,
  onOpenCreateTask,
  onEditTask,
  onDeleteTask,
}) => {
  const hiveEvents = events.filter((e) => e.hiveId === hive.id);
  const hiveTasks = tasks.filter((t) => t.hiveId === hive.id);
  const openTasks = hiveTasks.filter((t) => t.status === "open");
  const completedTasks = hiveTasks.filter((t) => t.status === "completed");

  const [activeTab, setActiveTab] = useState<HiveDetailTab>(
    initialTab ?? (openTasks.length > 0 ? "tasks" : "events"),
  );
  const [showCompleted, setShowCompleted] = useState(false);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, hive.id]);

  const analytics = useMemo(
    () => analyzeHive(hive, events, tasks, harvests, allHives ?? [hive]),
    [hive, events, tasks, harvests, allHives],
  );

  const getStatusBadge = (status: Hive["status"]) => {
    switch (status) {
      case "active":
        return <span className="badge badge-active">Aktiv</span>;
      case "inactive":
        return <span className="badge badge-inactive">Inaktiv</span>;
      case "merged":
        return <span className="badge badge-merged">Sammanslagen</span>;
      case "archived":
        return <span className="badge badge-archived">Arkiverad</span>;
    }
  };

  const getEventBadge = (type: HiveEvent["type"]) => {
    switch (type) {
      case "inspection":
        return <span className="badge badge-event-inspection">Besiktning</span>;
      case "feeding":
        return <span className="badge badge-event-feeding">Foder</span>;
      case "treatment":
        return <span className="badge badge-event-treatment">Behandling</span>;
      case "harvest":
        return <span className="badge badge-event-harvest">Skörd</span>;
      case "equipment":
        return <span className="badge badge-event-equipment">Lådor</span>;
      case "colony_change":
        return <span className="badge badge-event-colony_change">Koloni</span>;
      default:
        return <span className="badge badge-event-other">Övrigt</span>;
    }
  };

  const isOverdue = (dateStr?: string) => {
    if (!dateStr) return false;
    const today = new Date().toISOString().substring(0, 10);
    return dateStr < today;
  };

  const { contentRef, bottomSheetHandlers } = useBottomSheet({ onClose });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={contentRef}
        className="modal-content"
        style={{ maxWidth: "640px" }}
        onClick={(e) => e.stopPropagation()}
        {...bottomSheetHandlers}
      >
        <BottomSheetDragHandle />
        <div className="modal-header" style={{ flexShrink: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
            <h2 className="modal-title">{hive.name}</h2>
            {getStatusBadge(hive.status)}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => onEditHive(hive)}
              title="Redigera kupuppgifter"
            >
              <Edit2 size={14} />
              <span>Ändra</span>
            </button>
            <button className="modal-close-btn" onClick={onClose} aria-label="Stäng">
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="modal-scroll-body" style={{ flex: 1, minHeight: 0, overflowY: "auto", paddingRight: "4px" }}>
          {hive.notes && (
            <div
              className="box-inset"
              style={{
                padding: "0.75rem",
                marginBottom: "1rem",
              }}
            >
              <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--color-text-secondary)" }}>
                ANTECKNING OM KUPAN
              </div>
              <div
                style={{ fontSize: "0.9rem", color: "var(--color-text-primary)", marginTop: "0.2rem" }}
              >
                {hive.notes}
              </div>
            </div>
          )}

          {/* Tab switcher inside Hive Detail */}
          <div className="tabs-header" style={{ marginBottom: "1rem" }}>
            <button
              className={`tab-btn ${activeTab === "tasks" ? "active" : ""}`}
              onClick={() => setActiveTab("tasks")}
              style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "4px", whiteSpace: "nowrap" }}
            >
              <CheckSquare size={14} />
              <span>Att göra{openTasks.length > 0 ? ` (${openTasks.length})` : ""}</span>
            </button>
            <button
              className={`tab-btn ${activeTab === "events" ? "active" : ""}`}
              onClick={() => setActiveTab("events")}
              style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "4px", whiteSpace: "nowrap" }}
            >
              <ClipboardList size={14} />
              <span>Besök ({hiveEvents.length})</span>
            </button>
            <button
              className={`tab-btn ${activeTab === "analytics" ? "active" : ""}`}
              onClick={() => setActiveTab("analytics")}
              style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "4px", whiteSpace: "nowrap" }}
            >
              <BarChart2 size={14} />
              <span>Statistik</span>
            </button>
        </div>

        {/* Tab: Tasks / Att göra */}
        {activeTab === "tasks" && (
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "0.75rem",
              }}
            >
              <h3 style={{ fontSize: "0.95rem", fontWeight: 700 }}>
                Planerade åtgärder för {hive.name}
              </h3>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => onOpenCreateTask(hive.id)}
              >
                <Plus size={14} />
                <span>Ny uppgift</span>
              </button>
            </div>

            {openTasks.length === 0 ? (
              <div className="empty-state" style={{ padding: "1.75rem 1rem" }}>
                <Check size={28} style={{ color: "var(--color-success)", margin: "0 auto 0.5rem" }} />
                <p className="empty-state-title" style={{ fontSize: "0.95rem" }}>
                  Inga öppna uppgifter för denna kupa
                </p>
                <p className="empty-state-desc" style={{ fontSize: "0.85rem", marginBottom: "0.75rem" }}>
                  Allt är i ordning! Planera nästa åtgärd eller tillsyn vid behov.
                </p>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => onOpenCreateTask(hive.id)}
                >
                  <Plus size={14} />
                  <span>Skapa uppgift för {hive.name}</span>
                </button>
              </div>
            ) : (
              <div className="item-list">
                {openTasks.map((task) => {
                  const overdue = isOverdue(task.dueDate);
                  return (
                    <div key={task.id} className="list-item" style={{ padding: "0.75rem" }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "flex-start",
                          gap: "0.75rem",
                          flex: 1,
                        }}
                      >
                        <input
                          type="checkbox"
                          className="task-checkbox"
                          checked={false}
                          onChange={() => onToggleTask(task.id)}
                          aria-label={`Markera "${task.title}" som klar`}
                          style={{ marginTop: "0.2rem" }}
                        />
                        <div className="list-item-main">
                          <div className="list-item-title">{task.title}</div>
                          {task.dueDate && (
                            <div
                              style={{
                                fontSize: "0.75rem",
                                color: overdue ? "var(--color-danger)" : "var(--color-primary-hover)",
                                fontWeight: 600,
                                display: "flex",
                                alignItems: "center",
                                gap: "0.25rem",
                                marginTop: "0.2rem",
                              }}
                            >
                              <Clock size={12} />
                              {overdue ? `Försenad: ${task.dueDate}` : `Förfaller: ${task.dueDate}`}
                            </div>
                          )}
                          {task.notes && (
                            <div className="list-item-notes" style={{ marginTop: "0.3rem" }}>
                              {task.notes}
                            </div>
                          )}
                        </div>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
                        <button
                          className="btn-icon-only"
                          onClick={() => onEditTask(task)}
                          title="Redigera uppgift"
                          style={{ background: "transparent", border: "none", cursor: "pointer" }}
                        >
                          <Edit2 size={15} color="var(--color-text-muted)" />
                        </button>
                        <button
                          className="btn-icon-only"
                          onClick={() => onDeleteTask(task.id)}
                          title="Ta bort uppgift"
                          style={{ background: "transparent", border: "none", cursor: "pointer" }}
                        >
                          <Trash2 size={15} color="var(--color-danger)" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {completedTasks.length > 0 && (
              <div style={{ marginTop: "1rem" }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowCompleted(!showCompleted)}
                  style={{ width: "100%", justifyContent: "center" }}
                >
                  {showCompleted
                    ? `Dölj avklarade uppgifter (${completedTasks.length})`
                    : `Visa avklarade uppgifter (${completedTasks.length})`}
                </button>

                {showCompleted && (
                  <div className="item-list" style={{ marginTop: "0.5rem" }}>
                    {completedTasks.map((task) => (
                      <div
                        key={task.id}
                        className="list-item"
                        style={{ padding: "0.6rem 0.75rem", opacity: 0.7 }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "0.65rem",
                            flex: 1,
                          }}
                        >
                          <input
                            type="checkbox"
                            className="task-checkbox"
                            checked={true}
                            onChange={() => onToggleTask(task.id)}
                            aria-label={`Markera "${task.title}" som öppen`}
                          />
                          <span
                            className="list-item-title task-title completed"
                            style={{ fontSize: "0.85rem" }}
                          >
                            {task.title}
                          </span>
                        </div>
                        <button
                          className="btn-icon-only"
                          onClick={() => onDeleteTask(task.id)}
                          title="Ta bort avklarad uppgift"
                          style={{ background: "transparent", border: "none", cursor: "pointer" }}
                        >
                          <Trash2 size={14} color="var(--color-text-muted)" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Tab: Events / Besök & historik */}
        {activeTab === "events" && (
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "0.75rem",
              }}
            >
              <h3 style={{ fontSize: "0.95rem", fontWeight: 700 }}>
                Loggade besök & åtgärder ({hiveEvents.length})
              </h3>
              <button className="btn btn-primary btn-sm" onClick={() => onLogEvent(hive.id)}>
                <Plus size={14} />
                <span>Logga besök</span>
              </button>
            </div>

            {hiveEvents.length === 0 ? (
              <div className="empty-state" style={{ padding: "1.75rem 1rem" }}>
                <p className="empty-state-desc">
                  Inga loggade besök ännu för {hive.name}. Tryck på "Logga besök" ovan för att göra din första inspektion.
                </p>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => onLogEvent(hive.id)}
                  style={{ marginTop: "0.5rem" }}
                >
                  <Plus size={14} />
                  <span>Logga första besöket</span>
                </button>
              </div>
            ) : (
              <div className="item-list">
                {hiveEvents.map((event) => (
                  <div key={event.id} className="list-item">
                    <div className="list-item-main">
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.5rem",
                          marginBottom: "0.25rem",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "0.8rem",
                            color: "var(--color-text-muted)",
                            display: "flex",
                            alignItems: "center",
                            gap: "0.25rem",
                          }}
                        >
                          <Calendar size={13} />
                          {event.date}
                        </span>
                        {getEventBadge(event.type)}
                      </div>
                      {event.title && <div className="list-item-title">{event.title}</div>}
                      {event.notes && <div className="list-item-notes">{event.notes}</div>}
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
                      {onEditEvent && (
                        <button
                          className="btn-icon-only"
                          onClick={() => onEditEvent(event)}
                          title="Redigera kupbesök"
                          style={{ background: "transparent", border: "none", cursor: "pointer" }}
                        >
                          <Edit2 size={15} color="var(--color-text-muted)" />
                        </button>
                      )}
                      {onDeleteEvent && (
                        <button
                          className="btn-icon-only"
                          onClick={() => onDeleteEvent(event.id)}
                          title="Ta bort kupbesök"
                          style={{ background: "transparent", border: "none", cursor: "pointer" }}
                        >
                          <Trash2 size={15} color="var(--color-danger)" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab: Analytics / Statistik & analys */}
        {activeTab === "analytics" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
            {analytics.totalEvents === 0 &&
            analytics.tasks.openCount === 0 &&
            analytics.tasks.completedCount === 0 &&
            !analytics.directHarvest ? (
              <div className="empty-state" style={{ padding: "1.75rem 1rem" }}>
                <BarChart2 size={30} style={{ color: "var(--color-text-muted)", margin: "0 auto 0.5rem" }} />
                <p className="empty-state-title" style={{ fontSize: "0.95rem" }}>
                  Ingen historik att analysera ännu
                </p>
                <p className="empty-state-desc" style={{ fontSize: "0.85rem", marginBottom: "0.75rem" }}>
                  Logga besök, fodringar och behandlingar för {hive.name} så visas faktabaserad statistik här.
                </p>
                <button className="btn btn-primary btn-sm" onClick={() => onLogEvent(hive.id)}>
                  <Plus size={14} />
                  <span>Logga besök</span>
                </button>
              </div>
            ) : (
              <>
                {/* 1. Key grounded metrics grid */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
                    gap: "0.6rem",
                  }}
                >
                  <div className="box-inset" style={{ padding: "0.65rem 0.75rem" }}>
                    <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--color-text-muted)", textTransform: "uppercase" }}>
                      Loggade händelser
                    </div>
                    <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--color-text-primary)", marginTop: "2px" }}>
                      {analytics.totalEvents} st
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "var(--color-text-secondary)" }}>
                      {analytics.eventsThisYear} st under {analytics.currentYear}
                    </div>
                  </div>

                  <div className="box-inset" style={{ padding: "0.65rem 0.75rem" }}>
                    <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--color-text-muted)", textTransform: "uppercase" }}>
                      Senaste tillsyn
                    </div>
                    <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "var(--color-text-primary)", marginTop: "2px" }}>
                      {analytics.lastEventDate || "—"}
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "var(--color-text-secondary)" }}>
                      {formatDaysAgoLabel(analytics.daysSinceLastEvent)}
                    </div>
                  </div>

                  {analytics.inspectionIntervalSeason && (
                    <div className="box-inset" style={{ padding: "0.65rem 0.75rem" }}>
                      <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--color-text-muted)", textTransform: "uppercase" }}>
                        Takt apr–sep {analytics.inspectionIntervalSeason.year}
                      </div>
                      <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "var(--color-primary-hover)", marginTop: "2px" }}>
                        Var {analytics.inspectionIntervalSeason.avgDays.toString().replace(".", ",")} d
                      </div>
                      <div style={{ fontSize: "0.75rem", color: "var(--color-text-secondary)" }}>
                        {analytics.inspectionIntervalSeason.minDays}–{analytics.inspectionIntervalSeason.maxDays} d ({analytics.inspectionIntervalSeason.visitCount} besök)
                      </div>
                    </div>
                  )}

                  <div className="box-inset" style={{ padding: "0.65rem 0.75rem" }}>
                    <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--color-text-muted)", textTransform: "uppercase" }}>
                      Uppgiftsfacit
                    </div>
                    <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "var(--color-text-primary)", marginTop: "2px" }}>
                      {analytics.tasks.completedCount} klara
                    </div>
                    <div
                      style={{
                        fontSize: "0.75rem",
                        color: analytics.tasks.overdueCount > 0 ? "var(--color-danger-text)" : "var(--color-text-secondary)",
                        fontWeight: analytics.tasks.overdueCount > 0 ? 600 : 400,
                      }}
                    >
                      {analytics.tasks.openCount} öppna
                      {analytics.tasks.overdueCount > 0 ? ` (${analytics.tasks.overdueCount} försenade)` : ""}
                    </div>
                  </div>

                  {analytics.directHarvest && (
                    <div className="box-inset" style={{ padding: "0.65rem 0.75rem" }}>
                      <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--color-text-muted)", textTransform: "uppercase" }}>
                        Kupspecifik skörd
                      </div>
                      <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "var(--color-honey-text)", marginTop: "2px" }}>
                        {analytics.directHarvest.totalKg.toFixed(1).replace(".", ",")} kg
                      </div>
                      <div style={{ fontSize: "0.75rem", color: "var(--color-text-secondary)" }}>
                        {analytics.directHarvest.totalJars} burkar ({analytics.directHarvest.batchCount} partier)
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Latest Milestones */}
                <div className="box-inset" style={{ padding: "0.75rem" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.4rem",
                      fontSize: "0.82rem",
                      fontWeight: 700,
                      color: "var(--color-text-primary)",
                      marginBottom: "0.55rem",
                    }}
                  >
                    <Activity size={15} color="var(--color-primary-base)" />
                    <span>Senaste åtgärder & milstolpar</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem", fontSize: "0.82rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
                      <span style={{ color: "var(--color-text-secondary)", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                        <Shield size={13} color="var(--color-danger-base)" />
                        Varroabehandling:
                      </span>
                      {analytics.milestones.lastTreatment ? (
                        <span style={{ fontWeight: 600, color: "var(--color-text-primary)" }}>
                          {analytics.milestones.lastTreatment.date} ({formatDaysAgoLabel(analytics.milestones.lastTreatment.daysAgo)})
                        </span>
                      ) : (
                        <span style={{ fontWeight: 600, color: "var(--color-warning-text)" }}>
                          Ingen behandling loggad
                        </span>
                      )}
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
                      <span style={{ color: "var(--color-text-secondary)", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                        <Droplet size={13} color="var(--color-honey-base)" />
                        Fodring:
                      </span>
                      {analytics.milestones.lastFeeding ? (
                        <span style={{ fontWeight: 600, color: "var(--color-text-primary)" }}>
                          {analytics.milestones.lastFeeding.date} ({formatDaysAgoLabel(analytics.milestones.lastFeeding.daysAgo)})
                        </span>
                      ) : (
                        <span style={{ color: "var(--color-text-muted)" }}>Ingen fodring loggad</span>
                      )}
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
                      <span style={{ color: "var(--color-text-secondary)", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                        <ClipboardList size={13} color="var(--color-info-base)" />
                        Besiktning:
                      </span>
                      {analytics.milestones.lastInspection ? (
                        <span style={{ fontWeight: 600, color: "var(--color-text-primary)" }}>
                          {analytics.milestones.lastInspection.date} ({formatDaysAgoLabel(analytics.milestones.lastInspection.daysAgo)})
                        </span>
                      ) : (
                        <span style={{ color: "var(--color-text-muted)" }}>Ingen besiktning loggad</span>
                      )}
                    </div>

                    {analytics.milestones.lastColonyChange && (
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
                        <span style={{ color: "var(--color-text-secondary)", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                          <Sparkles size={13} color="var(--color-primary-base)" />
                          Koloni / drottning:
                        </span>
                        <span style={{ fontWeight: 600, color: "var(--color-text-primary)" }}>
                          {analytics.milestones.lastColonyChange.date} · {analytics.milestones.lastColonyChange.title}
                        </span>
                      </div>
                    )}

                    {analytics.milestones.lastEquipmentChange && (
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
                        <span style={{ color: "var(--color-text-secondary)" }}>Senaste lådändring:</span>
                        <span style={{ fontWeight: 600, color: "var(--color-text-primary)" }}>
                          {analytics.milestones.lastEquipmentChange.date} · {analytics.milestones.lastEquipmentChange.title}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. Grounded Observations from Event Notes */}
                {(analytics.observations.lastBroodOrQueenSeen ||
                  analytics.observations.swarmOrQueenCellEvents.length > 0 ||
                  analytics.observations.temperamentMentions.length > 0 ||
                  analytics.observations.varroaOrDiseaseMentions.length > 0) && (
                  <div className="box-inset" style={{ padding: "0.75rem" }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.4rem",
                        fontSize: "0.82rem",
                        fontWeight: 700,
                        color: "var(--color-text-primary)",
                        marginBottom: "0.55rem",
                      }}
                    >
                      <Sparkles size={15} color="var(--color-honey-base)" />
                      <span>Observationer ur dina anteckningar</span>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem", fontSize: "0.8rem" }}>
                      {analytics.observations.lastBroodOrQueenSeen && (
                        <div>
                          <div style={{ fontWeight: 700, color: "var(--color-success-text)" }}>
                            Senast bekräftat yngel / ägg / drottning ({analytics.observations.broodOrQueenCount} st)
                          </div>
                          <div style={{ color: "var(--color-text-primary)", marginTop: "2px" }}>
                            {analytics.observations.lastBroodOrQueenSeen.date}: {analytics.observations.lastBroodOrQueenSeen.summary}
                          </div>
                        </div>
                      )}

                      {analytics.observations.swarmOrQueenCellEvents.length > 0 && (
                        <div>
                          <div
                            style={{
                              fontWeight: 700,
                              color: "var(--color-warning-text)",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                            }}
                          >
                            <AlertTriangle size={13} />
                            <span>Svärm / viseceller ({analytics.observations.swarmOrQueenCellEvents.length} st)</span>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: "2px", marginTop: "2px" }}>
                            {analytics.observations.swarmOrQueenCellEvents.slice(0, 3).map((obs) => (
                              <div key={obs.eventId} style={{ color: "var(--color-text-primary)" }}>
                                {obs.date}: {obs.summary}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {analytics.observations.temperamentMentions.length > 0 && (
                        <div>
                          <div style={{ fontWeight: 700, color: "var(--color-text-secondary)" }}>
                            Lynne / temperament i loggen
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: "3px", marginTop: "2px" }}>
                            {analytics.observations.temperamentMentions.slice(0, 3).map((obs) => (
                              <div key={obs.eventId} style={{ display: "flex", alignItems: "baseline", gap: "6px", flexWrap: "wrap" }}>
                                <span
                                  className={`badge ${obs.tone === "calm" ? "badge-success" : "badge-danger"}`}
                                  style={{ fontSize: "0.68rem", padding: "1px 6px" }}
                                >
                                  {obs.tone === "calm" ? "Lugn / snäll" : "Orolig / vaktig"}
                                </span>
                                <span style={{ color: "var(--color-text-primary)" }}>
                                  {obs.date}: {obs.summary}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {analytics.observations.varroaOrDiseaseMentions.length > 0 && (
                        <div>
                          <div style={{ fontWeight: 700, color: "var(--color-text-secondary)" }}>
                            Varroa & hälsologgar ({analytics.observations.varroaOrDiseaseMentions.length} st)
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: "2px", marginTop: "2px" }}>
                            {analytics.observations.varroaOrDiseaseMentions.slice(0, 3).map((obs) => (
                              <div key={obs.eventId} style={{ color: "var(--color-text-primary)" }}>
                                {obs.date}: {obs.summary}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 4. Event Type Distribution & Year-by-year History */}
                {analytics.totalEvents > 0 && (
                  <div className="box-inset" style={{ padding: "0.75rem" }}>
                    <div
                      style={{
                        fontSize: "0.82rem",
                        fontWeight: 700,
                        color: "var(--color-text-primary)",
                        marginBottom: "0.55rem",
                      }}
                    >
                      Fördelning & säsonger år för år
                    </div>

                    {/* Type bars */}
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem", marginBottom: "0.85rem" }}>
                      {(Object.keys(analytics.eventTypeCounts) as EventType[])
                        .filter((type) => analytics.eventTypeCounts[type] > 0)
                        .sort((a, b) => analytics.eventTypeCounts[b] - analytics.eventTypeCounts[a])
                        .map((type) => {
                          const cnt = analytics.eventTypeCounts[type];
                          const pct = Math.round((cnt / analytics.totalEvents) * 100);
                          return (
                            <div key={type} style={{ fontSize: "0.78rem" }}>
                              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "2px" }}>
                                <span style={{ color: "var(--color-text-secondary)", fontWeight: 600 }}>
                                  {EVENT_TYPE_LABELS[type]}
                                </span>
                                <span style={{ color: "var(--color-text-primary)", fontWeight: 700 }}>
                                  {cnt} st ({pct}%)
                                </span>
                              </div>
                              <div
                                style={{
                                  height: "6px",
                                  width: "100%",
                                  background: "var(--color-border-default)",
                                  borderRadius: "4px",
                                  overflow: "hidden",
                                }}
                              >
                                <div
                                  style={{
                                    height: "100%",
                                    width: `${pct}%`,
                                    background: "var(--color-primary-base)",
                                    borderRadius: "4px",
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                    </div>

                    {/* Yearly rows */}
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
                      {analytics.years.map((yr) => {
                        const typeParts = (Object.entries(yr.byType) as Array<[EventType, number]>)
                          .filter(([, count]) => count > 0)
                          .sort(([, a], [, b]) => b - a)
                          .map(([type, count]) => `${count} ${EVENT_TYPE_LABELS[type].toLowerCase()}`);

                        return (
                          <div
                            key={yr.year}
                            style={{
                              background: "var(--color-surface-bg)",
                              border: "1px solid var(--color-border-subtle)",
                              borderRadius: "8px",
                              padding: "0.5rem 0.65rem",
                              fontSize: "0.78rem",
                            }}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                              <strong style={{ color: "var(--color-text-primary)" }}>
                                Säsong {yr.year}
                              </strong>
                              <span style={{ color: "var(--color-text-muted)" }}>
                                {yr.firstDate.substring(5)} – {yr.lastDate.substring(5)} · {yr.totalEvents} händelser
                              </span>
                            </div>
                            {typeParts.length > 0 && (
                              <div style={{ color: "var(--color-text-secondary)", marginTop: "2px" }}>
                                {typeParts.join(" · ")}
                                {yr.avgSummerIntervalDays !== null && ` · Snitt var ${yr.avgSummerIntervalDays}:e d`}
                              </div>
                            )}
                            {yr.directHarvestKg !== null && (
                              <div style={{ color: "var(--color-honey-text)", fontWeight: 600, marginTop: "2px" }}>
                                Skörd från kupan: {yr.directHarvestKg.toFixed(1).replace(".", ",")} kg ({yr.directHarvestJars} burkar)
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 5. Comparison with other active hives */}
                {analytics.apiaryComparison.otherActiveHivesCount > 0 && (
                  <div className="box-inset" style={{ padding: "0.75rem", fontSize: "0.8rem" }}>
                    <div style={{ fontWeight: 700, color: "var(--color-text-primary)", marginBottom: "0.35rem" }}>
                      Jämfört med dina {analytics.apiaryComparison.otherActiveHivesCount} andra aktiva kupor
                    </div>
                    <div style={{ color: "var(--color-text-secondary)", display: "flex", flexDirection: "column", gap: "2px" }}>
                      <span>
                        • Loggade händelser totalt: {analytics.totalEvents} st (snitt övriga:{" "}
                        {analytics.apiaryComparison.apiaryAvgTotalEvents?.toString().replace(".", ",")} st)
                      </span>
                      <span>
                        • Händelser under {analytics.currentYear}: {analytics.eventsThisYear} st (snitt övriga:{" "}
                        {analytics.apiaryComparison.apiaryAvgEventsThisYear?.toString().replace(".", ",")} st)
                      </span>
                      {analytics.apiaryComparison.hivesWithMoreRecentTreatment > 0 && (
                        <span style={{ color: "var(--color-warning-text)", fontWeight: 600 }}>
                          • {analytics.apiaryComparison.hivesWithMoreRecentTreatment} annan aktiv kupa har en senare loggad behandling
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
        </div>

        <div
          className="modal-actions"
          style={{
            flexShrink: 0,
            marginTop: "0.75rem",
            paddingTop: "0.75rem",
            borderTop: "1px solid var(--color-border-subtle)",
          }}
        >
          <button className="btn btn-secondary" onClick={onClose}>
            Stäng
          </button>
        </div>
      </div>
    </div>
  );
};
