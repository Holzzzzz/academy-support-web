"use client";

import { useCallback, useEffect, useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { apiRequest } from "@/lib/client/api";
import { roomColorLabel } from "@/lib/domain/status";
import type { AdminStats, RoomSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

const RANGES = [7, 14, 30] as const;

function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function StatCard({
  label,
  value,
  icon,
  tone = "default",
}: {
  label: string;
  value: number;
  icon: IconName;
  tone?: "default" | "amber" | "green" | "red";
}) {
  return (
    <div className="panel flex items-start justify-between gap-3 p-4">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
          {label}
        </p>
        <p
          className={cn(
            "mt-2 font-display text-[28px] font-bold leading-none tracking-[-0.02em] text-ink",
            tone === "amber" && "text-amber",
            tone === "green" && "text-green",
            tone === "red" && "text-red",
          )}
        >
          {value}
        </p>
      </div>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-cream text-muted">
        <Icon name={icon} size={17} />
      </span>
    </div>
  );
}

export function StatsDashboard() {
  const [days, setDays] = useState<number>(14);
  const [roomId, setRoomId] = useState<number | null>(null);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (rangeDays: number, roomFilter: number | null) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ days: String(rangeDays) });
      if (roomFilter !== null) params.set("room_id", String(roomFilter));
      const data = await apiRequest<AdminStats>(
        `/api/admin/stats?${params.toString()}`,
        { cache: "no-store" },
      );
      setStats(data);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Не удалось загрузить статистику.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(days, roomId);
  }, [days, roomId, load]);

  useEffect(() => {
    void apiRequest<{ rooms: RoomSummary[] }>("/api/rooms", { cache: "no-store" })
      .then((data) => setRooms(data.rooms))
      .catch(() => undefined);
  }, []);

  if (loading && !stats) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="skeleton h-24" />
        ))}
      </div>
    );
  }

  if (error && !stats) {
    return (
      <EmptyState
        icon="alertTriangle"
        tone="danger"
        title="Не удалось загрузить статистику"
        description={error}
        action={
          <button
            type="button"
            onClick={() => void load(days, roomId)}
            className="btn-primary"
          >
            <Icon name="refresh" size={16} />
            Попробовать снова
          </button>
        }
      />
    );
  }

  if (!stats) return null;

  const totals = stats.totals;
  const maxDay = Math.max(
    1,
    ...stats.period.flatMap((item) => [item.tickets, item.prevented]),
  );
  const selectedRoom = rooms.find((room) => room.id === stats.room_id) ?? null;
  const scopeLabel = selectedRoom?.title ?? "Все аудитории";

  const exportCsv = () => {
    const lines: string[] = [];
    lines.push(`Период;${stats.period_from} — ${stats.period_to}`);
    lines.push(`Аудитория;${csvCell(scopeLabel)}`);
    lines.push("");
    lines.push("Сводка;Значение");
    lines.push(`Заявок;${stats.totals.tickets}`);
    lines.push(`Открытых;${stats.totals.open_tickets}`);
    lines.push(`Решённых;${stats.totals.resolved}`);
    lines.push(`Предотвращено;${stats.totals.prevented}`);
    lines.push(`Активных пользователей;${stats.totals.users}`);
    lines.push("");
    lines.push(
      "Аудитория;Статус;Заявок;Открытых;Решённых;Предотвращено;Проблемных ПК;Всего ПК",
    );
    for (const room of stats.by_room) {
      lines.push(
        [
          room.title,
          roomColorLabel(room.status_color),
          room.total_tickets,
          room.open_tickets,
          room.resolved_tickets,
          room.prevented,
          room.problem_workstations,
          room.total_workstations,
        ]
          .map(csvCell)
          .join(";"),
      );
    }
    lines.push("");
    lines.push("Дата;Заявок;Предотвращено");
    for (const item of stats.period) {
      lines.push([item.date, item.tickets, item.prevented].map(csvCell).join(";"));
    }
    const blob = new Blob([`\uFEFF${lines.join("\r\n")}\r\n`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `statistika-${stats.days}d${stats.room_id ? `-room-${stats.room_id}` : ""}-${stats.period_to}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-label="Статистика">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">
            <Icon name="chart" size={14} />
            Статистика
          </p>
          <h2 className="mt-1.5 font-display text-[26px] font-bold text-ink sm:text-[30px]">
            Сводка по заявкам
          </h2>
          <p className="mt-1.5 max-w-[600px] text-[13px] leading-5 text-muted">
            Всего обращений, работа ИИ-помощника и активность по аудиториям за
            выбранный период.
          </p>
        </div>
        <div className="flex w-fit rounded-lg border border-line bg-surface p-1" role="group" aria-label="Период">
          {RANGES.map((range) => (
            <button
              key={range}
              type="button"
              onClick={() => setDays(range)}
              aria-pressed={days === range}
              className={cn(
                "rounded-md px-3 py-1.5 text-[12px] font-semibold transition",
                days === range
                  ? "bg-night text-white"
                  : "text-muted hover:bg-cream hover:text-ink",
              )}
            >
              {range} дней
            </button>
          ))}
          {loading && (
            <span className="flex items-center px-2 text-muted">
              <Spinner size={14} />
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label className="flex w-full items-center gap-2 sm:w-auto">
          <span className="shrink-0 text-[11px] font-semibold text-muted">
            Аудитория
          </span>
          <select
            value={roomId ?? ""}
            onChange={(event) =>
              setRoomId(event.target.value ? Number(event.target.value) : null)
            }
            aria-label="Аудитория"
            className="select-field h-10 w-full rounded-lg border border-line bg-surface pl-3 pr-10 text-[12px] text-ink outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10 sm:w-[220px]"
          >
            <option value="">Все аудитории</option>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.title}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={exportCsv}
          className="btn-outline h-10 px-3.5 text-[12px]"
        >
          <Icon name="download" size={15} />
          Экспорт CSV
        </button>
        <span className="text-[11px] leading-4 text-muted">
          Показатели — по заявкам, созданным за период; статусы — текущие.
        </span>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Заявок за период" value={totals.tickets} icon="tickets" />
        <StatCard label="Открытые" value={totals.open_tickets} icon="clock" tone="amber" />
        <StatCard label="Решённые" value={totals.resolved} icon="checkCircle" tone="green" />
        <StatCard label="Предотвращено ИИ" value={totals.prevented} icon="shield" tone="green" />
        <StatCard label="Новые" value={totals.new} icon="message" />
        <StatCard label="В работе" value={totals.in_progress} icon="bolt" tone="amber" />
        <StatCard label="Активные пользователи" value={totals.users} icon="users" />
        <StatCard
          label="Проблемные ПК"
          value={totals.problem_workstations}
          icon="monitor"
          tone="red"
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
        <div className="panel p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-[14px] font-semibold text-ink">Заявки по дням</h3>
            <span className="flex items-center gap-4 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-sm bg-brand" />
                заявки
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-sm bg-green" />
                предотвращено
              </span>
            </span>
          </div>
          <div className="mt-5 flex h-40 items-end gap-1 border-b border-line pb-2">
            {stats.period.map((item, index) => (
              <div
                key={item.date}
                className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                title={`${item.date}: заявок ${item.tickets}, предотвращено ${item.prevented}`}
              >
                <div className="flex h-full w-full items-end justify-center gap-0.5">
                  <span
                    className="w-1.5 rounded-t-sm bg-brand"
                    style={{ height: `${(item.tickets / maxDay) * 100}%` }}
                  />
                  <span
                    className="w-1.5 rounded-t-sm bg-green"
                    style={{ height: `${(item.prevented / maxDay) * 100}%` }}
                  />
                </div>
                <span className="text-[9px] tabular-nums text-muted">
                  {stats.period.length <= 14 || index % 2 === 0
                    ? item.date.slice(8)
                    : ""}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-muted">
            Период: последние {stats.days} дней. Дата — день создания заявки.
          </p>
        </div>

        <div className="panel p-5">
          <h3 className="text-[14px] font-semibold text-ink">
            {stats.room_id ? selectedRoom?.title ?? "Аудитория" : "Корпус"}
          </h3>
          <dl className="mt-4 space-y-3 text-[12px]">
            <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
              <dt className="text-muted">Аудиторий</dt>
              <dd className="font-semibold text-ink">{totals.rooms}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
              <dt className="text-muted">Компьютеров</dt>
              <dd className="font-semibold text-ink">{totals.workstations}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
              <dt className="text-muted">Проблемных ПК</dt>
              <dd className="font-semibold text-red">{totals.problem_workstations}</dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted">Что считается</dt>
              <dd className="max-w-[210px] text-right text-[11px] leading-5 text-ink-soft">
                Статусы ПК «есть заявка» / «требует внимания» и открытые обращения.
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="panel mt-5 overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h3 className="text-[14px] font-semibold text-ink">По аудиториям</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead className="border-b border-line bg-cream/60">
              <tr className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
                <th className="px-4 py-3">Аудитория</th>
                <th className="px-4 py-3">Статус</th>
                <th className="px-4 py-3">Заявок</th>
                <th className="px-4 py-3">Открытых</th>
                <th className="px-4 py-3">Решённых</th>
                <th className="px-4 py-3">Предотвращено</th>
                <th className="px-4 py-3">Проблемных ПК</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {stats.by_room.map((room) => (
                <tr key={room.room_id} className="text-[12px] text-ink-soft">
                  <td className="px-4 py-3">
                    <span className="font-semibold text-ink">{room.title}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={cn(
                          "size-2 rounded-full",
                          room.status_color === "green" && "bg-green",
                          room.status_color === "yellow" && "bg-amber",
                          room.status_color === "red" && "bg-red",
                        )}
                      />
                      {roomColorLabel(room.status_color)}
                    </span>
                  </td>
                  <td className="px-4 py-3">{room.total_tickets}</td>
                  <td className="px-4 py-3">{room.open_tickets}</td>
                  <td className="px-4 py-3">{room.resolved_tickets}</td>
                  <td className="px-4 py-3">{room.prevented}</td>
                  <td className="px-4 py-3">
                    {room.problem_workstations} / {room.total_workstations}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {stats.by_room.length === 0 && (
          <p className="px-4 py-10 text-center text-[12px] text-muted">
            Аудиторий пока нет.
          </p>
        )}
      </div>
    </section>
  );
}
