"use client";

import { useState, type CSSProperties } from "react";
import type { FloorZone } from "@/config/floorplan";
import { Icon } from "@/components/ui/Icon";
import { plaqueInk, plaqueMetaInk } from "@/lib/domain/contrast";
import { roomColorLabel } from "@/lib/domain/status";
import type { MapPalette, RoomColor, RoomSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

interface FloorPlanProps {
  aspectRatio: string;
  rooms: RoomSummary[];
  zones: FloorZone[];
  palette: MapPalette;
  highlightIds: Set<number> | null;
  onRoomClick: (roomId: number) => void;
}

const SHORT_STATUS: Record<RoomColor, string> = {
  green: "Норма",
  yellow: "Заявки",
  red: "Критично",
};

/** Мягкий перенос в camelCase-названиях (WhisperArts → Whisper|Arts), чтобы не рвать слово случайно. */
function titleWithSoftBreaks(title: string): string {
  return title.replace(/([a-zа-яё])([A-ZА-ЯЁ])/g, "$1\u200b$2");
}

function FloorBlueprint() {
  return (
    <svg
      className="floorplan-blueprint"
      viewBox="0 0 1000 420"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <pattern id="floor-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path
            d="M 40 0 L 0 0 0 40"
            fill="none"
            stroke="var(--blueprint-grid)"
            strokeWidth="1"
          />
        </pattern>
      </defs>
      <rect width="1000" height="420" fill="url(#floor-grid)" />
      {/* Внешний контур здания 3-го этажа. */}
      <rect
        x="20"
        y="14"
        width="960"
        height="340"
        rx="16"
        fill="var(--blueprint-surface)"
        stroke="var(--blueprint-line-strong)"
        strokeWidth="3"
      />
    </svg>
  );
}

function FloorZoneLayer({ zones }: { zones: FloorZone[] }) {
  return (
    <>
      {zones.map((zone) => {
        const style = {
          left: `${zone.svg_coords.x}%`,
          top: `${zone.svg_coords.y}%`,
          width: `${zone.svg_coords.w}%`,
          height: `${zone.svg_coords.h}%`,
        } satisfies CSSProperties;
        return (
          <div
            key={zone.id}
            className="floor-zone"
            data-kind={zone.kind}
            style={style}
            aria-hidden="true"
          >
            {zone.kind === "entrance" ? (
              <span className="floor-zone-entrance" title={zone.label}>
                <Icon name="arrowRight" size={12} aria-hidden="true" />
                <span>Вход</span>
                <span>Выход</span>
              </span>
            ) : (
              <span className="floor-zone-label">{zone.label}</span>
            )}
          </div>
        );
      })}
    </>
  );
}

export function FloorPlan({
  aspectRatio,
  rooms,
  zones,
  palette,
  highlightIds,
  onRoomClick,
}: FloorPlanProps) {
  const [fit, setFit] = useState(false);
  const [zoom, setZoom] = useState(1);
  const fitActive = fit && zoom === 1;
  const showPanHint = !fit || zoom > 1;

  const changeZoom = (delta: number) => {
    setZoom((current) =>
      Math.min(2, Math.max(1, Math.round((current + delta) * 100) / 100)),
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setFit(true);
            setZoom(1);
          }}
          aria-pressed={fitActive}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition",
            fitActive
              ? "border-brand/30 bg-brand-soft text-brand"
              : "border-line bg-surface text-muted hover:border-ink/15 hover:text-ink",
          )}
        >
          <Icon name="fit" size={14} />
          Показать целиком
        </button>
        <div
          role="group"
          aria-label="Масштаб карты"
          className="inline-flex h-8 items-center rounded-lg border border-line bg-surface p-0.5"
        >
          <button
            type="button"
            onClick={() => changeZoom(-0.25)}
            disabled={zoom <= 1}
            aria-label="Уменьшить масштаб"
            className="flex size-7 items-center justify-center rounded-md text-muted transition hover:bg-cream hover:text-ink disabled:opacity-30"
          >
            <Icon name="minus" size={14} />
          </button>
          <span className="w-11 text-center font-mono text-[10px] font-semibold text-muted">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => changeZoom(0.25)}
            disabled={zoom >= 2}
            aria-label="Увеличить масштаб"
            className="flex size-7 items-center justify-center rounded-md text-muted transition hover:bg-cream hover:text-ink disabled:opacity-30"
          >
            <Icon name="plus" size={14} />
          </button>
        </div>
        {(fit || zoom > 1) && (
          <button
            type="button"
            onClick={() => {
              setFit(false);
              setZoom(1);
            }}
            className="h-8 rounded-lg border border-line bg-surface px-2.5 text-[11px] font-semibold text-muted transition hover:border-ink/15 hover:text-ink"
          >
            Сбросить
          </button>
        )}
      </div>
      {showPanHint && (
        <p className="text-[10px] text-muted sm:hidden">
          Проведите пальцем по карте, чтобы посмотреть другую часть этажа.
        </p>
      )}
      <div className="max-h-[72vh] overflow-auto rounded-lg">
        <div
          className={cn(
            "floorplan-shell relative w-full overflow-hidden rounded-lg border border-line",
            fit ? "min-w-0" : "min-w-[680px] sm:min-w-0",
          )}
          data-palette={palette}
          style={{ aspectRatio, zoom }}
        >
          <FloorBlueprint />
          <FloorZoneLayer zones={zones} />
          {rooms.map((room, index) => {
            const statusText = roomColorLabel(room.status_color);
            const aria = `Аудитория ${room.title}. ${statusText}, ${room.total_workstations} ПК.`;
            const dimmed =
              highlightIds !== null && !highlightIds.has(room.id);
            const matched = highlightIds?.has(room.id) ?? false;
            const style = {
              left: `${room.svg_coords.x}%`,
              top: `${room.svg_coords.y}%`,
              width: `${room.svg_coords.w}%`,
              height: `${room.svg_coords.h}%`,
              animationDelay: `${index * 45}ms`,
              "--brand-1": room.brand_color_1,
              "--brand-2": room.brand_color_2 ?? room.brand_color_1,
            } as CSSProperties;

            return (
              <button
                key={room.id}
                type="button"
                className="map-room group"
                data-color={room.status_color}
                data-plaque-ink={plaqueInk(room.brand_color_1)}
                data-plaque-meta-ink={plaqueMetaInk(
                  room.brand_color_2 ?? room.brand_color_1,
                )}
                data-narrow={room.svg_coords.w < 10 ? "true" : undefined}
                data-compact={room.svg_coords.h < 15 ? "true" : undefined}
                data-dimmed={dimmed ? "true" : undefined}
                data-match={matched ? "true" : undefined}
                style={style}
                onClick={() => onRoomClick(room.id)}
                aria-label={aria}
                title={`${room.title} · ${statusText} · ${room.total_workstations} ПК`}
              >
                <span className="map-room-title">
                  {titleWithSoftBreaks(room.title)}
                </span>
                <span className="map-room-meta">
                  <span className="map-room-meta-left">
                    <span className="map-room-status" title={statusText}>
                      <span className="map-room-status-dot" />
                      <span className="map-room-status-text">
                        {SHORT_STATUS[room.status_color]}
                      </span>
                    </span>
                    {room.total_workstations === 0 && (
                      <span className="map-room-empty">пусто</span>
                    )}
                  </span>
                  <span className="map-room-count">
                    {room.total_workstations} ПК
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
