"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FLOORPLAN } from "@/config/floorplan";
import { FloorPlan } from "@/components/map/FloorPlan";
import { QrScannerModal } from "@/components/qr/QrScannerModal";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { apiRequest } from "@/lib/client/api";
import { roomColorLabel } from "@/lib/domain/status";
import type { RoomSummary, RoomsResponseData } from "@/lib/types";
import { cn, plural } from "@/lib/utils";

function MapSkeleton() {
  return (
    <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="panel p-3 sm:p-5">
        <div className="flex items-center justify-between px-2 pb-4 pt-2">
          <div>
            <div className="skeleton h-3 w-24" />
            <div className="skeleton mt-2 h-6 w-44" />
          </div>
          <div className="skeleton size-10 rounded-xl" />
        </div>
        <div className="floorplan-shell relative aspect-[1000/720] overflow-hidden rounded-[24px] border border-ink/[0.06]">
          <div className="absolute inset-x-[3%] top-[5%] grid h-[35%] grid-cols-2 gap-[8%]">
            <div className="skeleton h-full rounded-[22px]" />
            <div className="skeleton h-full rounded-[22px]" />
          </div>
          <div className="absolute inset-x-[3%] bottom-[6%] grid h-[38%] grid-cols-2 gap-[8%]">
            <div className="skeleton h-full rounded-[22px]" />
            <div className="skeleton h-full rounded-[22px]" />
          </div>
        </div>
        <div className="flex gap-4 px-2 pb-1 pt-4">
          <div className="skeleton h-4 w-24" />
          <div className="skeleton h-4 w-24" />
          <div className="skeleton h-4 w-24" />
        </div>
      </div>
      <div className="flex flex-col gap-5">
        <div className="skeleton h-[260px] rounded-[30px]" />
        <div className="panel p-5">
          <div className="skeleton h-5 w-32" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="flex items-center gap-3">
                <div className="skeleton size-11 rounded-xl" />
                <div className="flex-1">
                  <div className="skeleton h-3.5 w-32" />
                  <div className="skeleton mt-2 h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const LEGEND = [
  { color: "green", label: "Всё исправно" },
  { color: "yellow", label: "Есть заявки" },
  { color: "red", label: "Нужна помощь" },
] as const;

export function MapExperience() {
  const router = useRouter();
  const [data, setData] = useState<RoomsResponseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [floorId, setFloorId] = useState(FLOORPLAN.floors[0]?.id ?? "");

  const load = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
      setError(null);
    }
    try {
      const response = await apiRequest<RoomsResponseData>("/api/rooms", {
        cache: "no-store",
      });
      setData(response);
      setError(null);
    } catch (loadError) {
      if (!silent) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Не удалось загрузить карту аудиторий.",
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
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [load]);

  const floor = FLOORPLAN.floors.find((item) => item.id === floorId) ?? FLOORPLAN.floors[0];
  const roomsByNumber = useMemo(
    () => new Map((data?.rooms ?? []).map((room) => [room.number, room])),
    [data],
  );
  const orderedRooms = useMemo(() => {
    if (!data) return [];
    return FLOORPLAN.floors
      .flatMap((item) => item.rooms)
      .map((layout) => {
        const room = roomsByNumber.get(layout.number);
        return room ? { layout, room } : null;
      })
      .filter(
        (entry): entry is { layout: (typeof FLOORPLAN.floors)[number]["rooms"][number]; room: RoomSummary } =>
          Boolean(entry),
      );
  }, [data, roomsByNumber]);

  const meta = data?.meta;

  return (
    <main id="main-content" className="container-app pb-12 pt-7 sm:pt-9">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[680px]">
          <p className="eyebrow">
            <Icon name="map" size={14} />
            Карта академии
          </p>
          <h1 className="mt-2.5 text-balance text-[34px] font-extrabold leading-[1.02] tracking-[-0.05em] text-ink sm:text-[44px] xl:text-[50px]">
            Найдите свою аудиторию
          </h1>
          <p className="mt-3 max-w-[560px] text-pretty text-[14px] leading-6 text-muted">
            Зелёные аудитории в порядке, жёлтые — с открытыми заявками, красные
            требуют внимания. Нажмите на аудиторию, чтобы выбрать ПК и описать
            проблему.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="btn-brand h-[52px] w-full shrink-0 rounded-[18px] px-5 sm:w-auto"
          aria-haspopup="dialog"
        >
          <Icon name="qr" size={19} />
          Сканировать QR на мониторе
        </button>
      </div>

      {loading && !data ? (
        <MapSkeleton />
      ) : error && !data ? (
        <div className="mt-7">
          <EmptyState
            icon="alertTriangle"
            title="Карта пока не загрузилась"
            description={error}
            action={
              <button type="button" onClick={() => void load()} className="btn-primary">
                <Icon name="refresh" size={17} />
                Попробовать снова
              </button>
            }
          />
        </div>
      ) : !data || data.rooms.length === 0 ? (
        <div className="mt-7">
          <EmptyState
            icon="map"
            title="Аудиторий пока нет"
            description="Как только администратор добавит аудитории и компьютеры, они появятся на этой карте."
          />
        </div>
      ) : (
        <div className="mt-7 grid animate-fade-up gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="panel min-w-0 p-3 sm:p-5" aria-label="Схема этажа">
            <div className="flex flex-wrap items-start justify-between gap-3 px-1.5 pb-4 pt-1.5 sm:px-2">
              <div>
                <p className="eyebrow">
                  <Icon name="monitor" size={14} />
                  Схема этажа
                </p>
                <h2 className="mt-1.5 text-[22px] font-extrabold tracking-[-0.035em] text-ink sm:text-[25px]">
                  {floor?.title ?? "Этаж"}
                </h2>
                <p className="mt-0.5 text-[12px] text-muted">
                  {FLOORPLAN.building} · {floor?.subtitle ?? FLOORPLAN.subtitle}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {FLOORPLAN.floors.length > 1 && (
                  <div className="mr-1 flex rounded-full bg-paper p-1">
                    {FLOORPLAN.floors.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setFloorId(item.id)}
                        aria-pressed={floor?.id === item.id}
                        className={cn(
                          "rounded-full px-3 py-1.5 text-[11px] font-bold transition",
                          floor?.id === item.id
                            ? "bg-surface text-ink shadow-sm"
                            : "text-muted hover:text-ink",
                        )}
                      >
                        {item.title}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => void load(true)}
                  disabled={refreshing}
                  className="icon-button"
                  aria-label="Обновить карту"
                  title="Обновить карту"
                >
                  {refreshing ? <Spinner size={17} /> : <Icon name="refresh" size={17} />}
                </button>
              </div>
            </div>

            {floor && (
              <FloorPlan
                floor={floor}
                rooms={data.rooms}
                onRoomClick={(roomId) => router.push(`/rooms/${roomId}`)}
              />
            )}

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1.5 pb-1 pt-4 sm:px-2">
              {LEGEND.map((item) => (
                <span
                  key={item.color}
                  className="inline-flex items-center gap-2 text-[11px] font-semibold text-muted"
                >
                  <span
                    className={cn(
                      "size-2.5 rounded-full",
                      item.color === "green" && "bg-green",
                      item.color === "yellow" && "bg-amber",
                      item.color === "red" && "bg-red",
                    )}
                  />
                  {item.label}
                </span>
              ))}
              <span className="ml-auto hidden text-[11px] text-muted lg:inline">
                Обновляется автоматически
              </span>
            </div>
          </section>

          <aside className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-[94px] lg:self-start">
            <div className="relative overflow-hidden rounded-[30px] bg-night p-6 text-white shadow-float">
              <div
                className="pointer-events-none absolute inset-0 opacity-60"
                style={{
                  backgroundImage:
                    "linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)",
                  backgroundSize: "34px 34px",
                }}
              />
              <div className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-brand/40 blur-[70px]" />
              <div className="pointer-events-none absolute -bottom-24 -left-16 size-52 rounded-full bg-[#ffb648]/10 blur-[70px]" />
              <div className="relative flex items-center justify-between gap-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">
                  Статус корпуса
                </p>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.12em] text-emerald-300">
                  <span className="relative flex size-1.5">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-300 opacity-60" />
                    <span className="relative inline-flex size-1.5 rounded-full bg-emerald-300" />
                  </span>
                  live
                </span>
              </div>
              <div className="relative mt-5 flex items-end gap-2.5">
                <span className="text-[62px] font-extrabold leading-[0.85] tracking-[-0.07em]">
                  {meta?.open_tickets ?? 0}
                </span>
                <span className="pb-0.5 text-[12px] leading-4 text-white/45">
                  {plural(
                    meta?.open_tickets ?? 0,
                    "открытая заявка",
                    "открытые заявки",
                    "открытых заявок",
                  )}
                </span>
              </div>
              <p className="relative mt-4 text-[12px] leading-5 text-white/50">
                {meta && meta.open_tickets > 0
                  ? "Администратор уже видит эти заявки и разбирается с ними."
                  : "Открытых заявок нет — техника в порядке."}
              </p>
              <div className="relative mt-5 grid grid-cols-3 gap-2">
                {[
                  { color: "green", count: meta?.green ?? 0, label: "В порядке" },
                  { color: "yellow", count: meta?.yellow ?? 0, label: "С заявками" },
                  { color: "red", count: meta?.red ?? 0, label: "Критично" },
                ].map((tile) => (
                  <div
                    key={tile.color}
                    className="rounded-2xl border border-white/10 bg-white/[0.055] px-2.5 py-3"
                  >
                    <span
                      className={cn(
                        "block size-2 rounded-full",
                        tile.color === "green" && "bg-emerald-400",
                        tile.color === "yellow" && "bg-amber-300",
                        tile.color === "red" && "bg-red-400",
                      )}
                    />
                    <p className="mt-2 text-[23px] font-extrabold leading-none">
                      {tile.count}
                    </p>
                    <p className="mt-1.5 truncate text-[9px] font-semibold text-white/40">
                      {tile.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel p-4 sm:p-5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                  Аудитории
                </h2>
                <span className="rounded-full bg-paper px-2.5 py-1 font-mono text-[10px] font-semibold text-muted">
                  {orderedRooms.length}
                </span>
              </div>
              <div className="mt-2 divide-y divide-ink/[0.05]">
                {orderedRooms.map(({ layout, room }) => (
                  <Link
                    key={room.id}
                    href={`/rooms/${room.id}`}
                    className="group flex items-center gap-3 rounded-2xl px-1.5 py-2.5 transition hover:bg-cream"
                  >
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] border border-ink/[0.05] bg-paper font-mono text-[13px] font-semibold text-ink-soft transition group-hover:border-brand/20 group-hover:bg-brand-soft group-hover:text-brand">
                      {room.number}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-bold text-ink">
                        {layout.title}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            room.status_color === "green" && "bg-green",
                            room.status_color === "yellow" && "bg-amber",
                            room.status_color === "red" && "bg-red",
                          )}
                        />
                        {roomColorLabel(room.status_color)}
                        <span className="text-muted/50">·</span>
                        {room.total_workstations} ПК
                      </span>
                    </span>
                    <Icon
                      name="chevronRight"
                      size={16}
                      className="shrink-0 text-muted/40 transition group-hover:translate-x-0.5 group-hover:text-brand"
                    />
                  </Link>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}

      <QrScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} />
    </main>
  );
}
