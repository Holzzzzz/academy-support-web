"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { TicketCard } from "@/components/tickets/TicketCard";
import { TicketDetailsModal } from "@/components/tickets/TicketDetailsModal";
import { FLOOR_BY_ROOM_NUMBER } from "@/config/floorplan";
import { apiRequest } from "@/lib/client/api";
import { roomColorLabel } from "@/lib/domain/status";
import { TICKET_STATUS_META } from "@/lib/ticket-ui";
import type {
  RoomSummary,
  RoomsResponseData,
  Ticket,
  TicketPriority,
  TicketStats,
  TicketStatus,
  TicketStatusUpdate,
  TicketsResponseData,
} from "@/lib/types";
import { cn, plural, timeAgo } from "@/lib/utils";

interface AdminExperienceProps {
  initialTicketId: number | null;
}

type StatusFilter = "all" | TicketStatus;
type PriorityFilter = "all" | TicketPriority;
type RoomFilter = "all" | number;

const STATUS_CARDS: Array<{
  value: StatusFilter;
  label: string;
  icon: "clipboard" | "sparkles" | "bolt" | "checkCircle";
  tone: "neutral" | "brand" | "amber" | "green";
}> = [
  { value: "all", label: "Всего заявок", icon: "clipboard", tone: "neutral" },
  { value: "new", label: "Новые", icon: "sparkles", tone: "brand" },
  { value: "in_progress", label: "В работе", icon: "bolt", tone: "amber" },
  { value: "resolved", label: "Решённые", icon: "checkCircle", tone: "green" },
];

const TONE_CLASSES = {
  neutral: "bg-paper text-ink-soft",
  brand: "bg-brand-soft text-brand",
  amber: "bg-amber-soft text-amber",
  green: "bg-green-soft text-green",
} as const;

function AdminSkeleton() {
  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="panel flex items-center gap-3.5 p-4">
            <div className="skeleton size-11 rounded-2xl" />
            <div className="flex-1">
              <div className="skeleton h-3 w-20" />
              <div className="skeleton mt-2 h-6 w-12" />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
        <div className="skeleton h-[50px] flex-1" />
        <div className="skeleton h-[50px] sm:w-[190px]" />
        <div className="skeleton h-[50px] sm:w-[180px]" />
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="panel p-5">
            <div className="skeleton h-4 w-32" />
            <div className="mt-4 flex gap-3">
              <div className="skeleton size-12 rounded-2xl" />
              <div className="flex-1">
                <div className="skeleton h-4 w-4/5" />
                <div className="skeleton mt-2 h-4 w-3/5" />
              </div>
            </div>
            <div className="mt-5 skeleton h-8 w-full" />
          </div>
        ))}
      </div>
    </>
  );
}

export function AdminExperience({ initialTicketId }: AdminExperienceProps) {
  const { toast } = useToast();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [prevented, setPrevented] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [roomFilter, setRoomFilter] = useState<RoomFilter>("all");
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("all");
  const [search, setSearch] = useState("");
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const initialOpenedRef = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
      setError(null);
    }
    try {
      const [ticketData, roomData] = await Promise.all([
        apiRequest<TicketsResponseData>("/api/tickets", { cache: "no-store" }),
        apiRequest<RoomsResponseData>("/api/rooms", { cache: "no-store" }).catch(
          () => null,
        ),
      ]);
      setTickets(ticketData.tickets);
      setPrevented(ticketData.meta.prevented);
      if (roomData) setRooms(roomData.rooms);
      setError(null);
    } catch (loadError) {
      if (!silent) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Не удалось загрузить заявки.",
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, 20_000);
    return () => window.clearInterval(interval);
  }, [load]);

  useEffect(() => {
    if (loading || initialOpenedRef.current) return;
    initialOpenedRef.current = true;
    if (
      initialTicketId !== null &&
      tickets.some((ticket) => ticket.id === initialTicketId)
    ) {
      setSelectedTicketId(initialTicketId);
    }
  }, [initialTicketId, loading, tickets]);

  useEffect(() => {
    if (
      selectedTicketId !== null &&
      tickets.length > 0 &&
      !tickets.some((ticket) => ticket.id === selectedTicketId)
    ) {
      setSelectedTicketId(null);
    }
  }, [selectedTicketId, tickets]);

  const stats = useMemo<TicketStats>(() => {
    return {
      total: tickets.length,
      new: tickets.filter((ticket) => ticket.status === "new").length,
      in_progress: tickets.filter((ticket) => ticket.status === "in_progress").length,
      resolved: tickets.filter((ticket) => ticket.status === "resolved").length,
      prevented,
    };
  }, [prevented, tickets]);

  const filteredTickets = useMemo(() => {
    const query = search.trim().toLowerCase();
    return tickets.filter((ticket) => {
      if (statusFilter !== "all" && ticket.status !== statusFilter) return false;
      if (roomFilter !== "all" && ticket.room_id !== roomFilter) return false;
      if (priorityFilter !== "all" && ticket.priority !== priorityFilter) return false;
      if (!query) return true;
      const haystack = [
        String(ticket.id),
        `#${ticket.id}`,
        ticket.description,
        ticket.ai_summary ?? "",
        ticket.room.number,
        ticket.author.first_name,
        ticket.author.last_name,
        ticket.author.group_name ?? "",
        ticket.author.username ?? "",
        ...ticket.workstations.map((station) => station.label),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [priorityFilter, roomFilter, search, statusFilter, tickets]);

  const selectedTicket =
    selectedTicketId === null
      ? null
      : tickets.find((ticket) => ticket.id === selectedTicketId) ?? null;

  const hasFilters =
    statusFilter !== "all" ||
    roomFilter !== "all" ||
    priorityFilter !== "all" ||
    search.trim().length > 0;

  const resetFilters = () => {
    setStatusFilter("all");
    setRoomFilter("all");
    setPriorityFilter("all");
    setSearch("");
  };

  const openTicket = (ticketId: number) => {
    setSelectedTicketId(ticketId);
    window.history.replaceState(null, "", `/admin?ticket=${ticketId}`);
  };

  const closeTicket = () => {
    setSelectedTicketId(null);
    window.history.replaceState(null, "", "/admin");
  };

  const changeStatus = async (ticket: Ticket, nextStatus: TicketStatus) => {
    if (updatingId !== null) return;
    setUpdatingId(ticket.id);
    try {
      const result = await apiRequest<TicketStatusUpdate>(
        `/api/tickets/${ticket.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: nextStatus }),
        },
      );
      setTickets((current) =>
        current.map((item) => (item.id === result.ticket.id ? result.ticket : item)),
      );
      toast({
        title: `Заявка №${ticket.id} — ${TICKET_STATUS_META[nextStatus].label}`,
        description: `Аудитория ${result.ticket.room.number}: ${roomColorLabel(result.room_status_color).toLowerCase()}.`,
        tone: nextStatus === "resolved" ? "success" : "info",
      });
    } catch (statusError) {
      toast({
        title: "Не удалось изменить статус",
        description:
          statusError instanceof Error
            ? statusError.message
            : "Попробуйте ещё раз.",
        tone: "error",
      });
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <main className="container-app pb-12 pt-7 sm:pt-9">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[690px]">
          <p className="eyebrow">
            <Icon name="admin" size={14} />
            Администрирование
          </p>
          <h1 className="mt-2.5 text-balance text-[34px] font-extrabold leading-[1.02] tracking-[-0.05em] text-ink sm:text-[44px] xl:text-[50px]">
            Заявки академии
          </h1>
          <p className="mt-3 max-w-[560px] text-[14px] leading-6 text-muted">
            Следите за очередью, берите обращения в работу и закрывайте их
            после ремонта. Цвет аудитории на карте обновится автоматически.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="flex items-center gap-3 rounded-[18px] border border-line bg-surface px-3.5 py-2.5 shadow-sm">
            <span className="flex size-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <Icon name="sparkles" size={17} />
            </span>
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.11em] text-muted">
                ИИ предотвратил
              </p>
              <p className="mt-0.5 text-[16px] font-extrabold leading-none text-ink">
                {stats.prevented}{" "}
                <span className="text-[10px] font-semibold text-muted">
                  {plural(stats.prevented, "заявку", "заявки", "заявок")}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={refreshing}
            className="btn-outline h-[50px] w-[50px] shrink-0 rounded-[18px] p-0"
            aria-label="Обновить список заявок"
            title="Обновить"
          >
            {refreshing ? <Spinner size={18} /> : <Icon name="refresh" size={18} />}
          </button>
        </div>
      </div>

      {loading && tickets.length === 0 ? (
        <AdminSkeleton />
      ) : error && tickets.length === 0 ? (
        <div className="mt-7">
          <EmptyState
            icon="alertTriangle"
            tone="danger"
            title="Не удалось загрузить заявки"
            description={error}
            action={
              <button type="button" onClick={() => void load()} className="btn-primary">
                <Icon name="refresh" size={16} />
                Попробовать снова
              </button>
            }
          />
        </div>
      ) : tickets.length === 0 ? (
        <div className="mt-7">
          <EmptyState
            icon="checkCircle"
            tone="brand"
            title="Заявок пока нет"
            description="Очередь пуста — значит, всё оборудование в порядке. Новые обращения появятся здесь автоматически."
          />
        </div>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {STATUS_CARDS.map((card) => {
              const active = statusFilter === card.value;
              const count =
                card.value === "all"
                  ? stats.total
                  : card.value === "new"
                    ? stats.new
                    : card.value === "in_progress"
                      ? stats.in_progress
                      : stats.resolved;
              return (
                <button
                  key={card.value}
                  type="button"
                  onClick={() => setStatusFilter(card.value)}
                  aria-pressed={active}
                  className={cn(
                    "group relative flex items-center gap-3.5 rounded-[24px] border bg-surface p-4 text-left shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-ink/15 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15",
                    active
                      ? "border-brand ring-4 ring-brand/10"
                      : "border-line",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-105",
                      TONE_CLASSES[card.tone],
                    )}
                  >
                    <Icon name={card.icon} size={20} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[10px] font-bold uppercase tracking-[0.08em] text-muted">
                      {card.value === "all" ? (
                        <>
                          <span className="lg:hidden">Всего</span>
                          <span className="hidden lg:inline">{card.label}</span>
                        </>
                      ) : (
                        card.label
                      )}
                    </span>
                    <span className="mt-1 block text-[28px] font-extrabold leading-none tracking-[-0.04em] text-ink">
                      {count}
                    </span>
                  </span>
                  {active && (
                    <span className="absolute right-3 top-3 size-2 rounded-full bg-brand" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Icon
                name="search"
                size={18}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
              />
              <label htmlFor="admin-search" className="sr-only">
                Поиск по заявкам
              </label>
              <input
                id="admin-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Поиск по заявкам…"
                aria-label="Поиск по номеру, аудитории, ПК, автору или тексту"
                className="field-input h-[50px] py-0 pl-11"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-3 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-muted transition hover:bg-paper hover:text-ink"
                  aria-label="Очистить поиск"
                >
                  <Icon name="x" size={14} />
                </button>
              )}
            </div>
            <label htmlFor="admin-room" className="sr-only">
              Фильтр по аудитории
            </label>
            <select
              id="admin-room"
              value={roomFilter}
              onChange={(event) =>
                setRoomFilter(
                  event.target.value === "all" ? "all" : Number(event.target.value),
                )
              }
              className="field-input select-field h-[50px] py-0 sm:w-[200px]"
            >
              <option value="all">Все аудитории</option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.number} ·{" "}
                  {FLOOR_BY_ROOM_NUMBER.get(room.number)?.room.title ?? "Аудитория"}
                </option>
              ))}
            </select>
            <label htmlFor="admin-priority" className="sr-only">
              Фильтр по приоритету
            </label>
            <select
              id="admin-priority"
              value={priorityFilter}
              onChange={(event) =>
                setPriorityFilter(event.target.value as PriorityFilter)
              }
              className="field-input select-field h-[50px] py-0 sm:w-[180px]"
            >
              <option value="all">Любой приоритет</option>
              <option value="normal">Обычные</option>
              <option value="critical">Критические</option>
            </select>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="btn-ghost h-[50px] shrink-0 px-3 text-[12px] text-muted"
              >
                <Icon name="x" size={15} />
                Сбросить
              </button>
            )}
          </div>

          {filteredTickets.length === 0 ? (
            <div className="mt-5">
              <EmptyState
                icon="filter"
                title="По этому фильтру заявок нет"
                description="Попробуйте изменить запрос, выбрать другую аудиторию или сбросить фильтры."
                action={
                  <button type="button" onClick={resetFilters} className="btn-outline">
                    Сбросить фильтры
                  </button>
                }
              />
            </div>
          ) : (
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              {filteredTickets.map((ticket) => {
                const nextStatus: TicketStatus | null =
                  ticket.status === "new"
                    ? "in_progress"
                    : ticket.status === "in_progress"
                      ? "resolved"
                      : null;
                const isUpdating = updatingId === ticket.id;
                return (
                  <TicketCard
                    key={ticket.id}
                    ticket={ticket}
                    onOpen={() => openTicket(ticket.id)}
                    footer={
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-1.5 text-[11px] text-muted">
                          <Icon name="clock" size={12} />
                          Обновлена {timeAgo(ticket.updated_at)}
                        </span>
                        {nextStatus ? (
                          <button
                            type="button"
                            onClick={() => void changeStatus(ticket, nextStatus)}
                            disabled={updatingId !== null}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-night px-3 text-[11px] font-bold text-white transition hover:bg-brand-solid focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {isUpdating ? (
                              <Spinner size={14} />
                            ) : (
                              <Icon
                                name={nextStatus === "in_progress" ? "bolt" : "check"}
                                size={14}
                              />
                            )}
                            {nextStatus === "in_progress"
                              ? "Взять в работу"
                              : "Отметить решённой"}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-green-soft px-2.5 py-1 text-[10px] font-bold text-green">
                            <Icon name="checkCircle" size={12} />
                            Закрыта
                          </span>
                        )}
                      </div>
                    }
                  />
                );
              })}
            </div>
          )}
        </>
      )}

      <TicketDetailsModal
        open={selectedTicket !== null}
        ticket={selectedTicket}
        onClose={closeTicket}
        admin
        updating={selectedTicket !== null && updatingId === selectedTicket.id}
        onStatusChange={(nextStatus) => {
          if (selectedTicket) void changeStatus(selectedTicket, nextStatus);
        }}
      />
    </main>
  );
}
