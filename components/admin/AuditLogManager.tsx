"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { apiRequest } from "@/lib/client/api";
import {
  ADMIN_AUDIT_ACTIONS,
  ADMIN_AUDIT_ACTION_LABELS,
} from "@/lib/domain/audit";
import { roleLabel } from "@/lib/domain/user";
import type {
  AdminAuditAction,
  AdminAuditEntry,
} from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

interface AuditFilterState {
  action: AdminAuditAction | "";
  from: string;
  to: string;
  query: string;
}

const EMPTY_FILTERS: AuditFilterState = {
  action: "",
  from: "",
  to: "",
  query: "",
};

export function AuditLogManager() {
  const [entries, setEntries] = useState<AdminAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<AuditFilterState>(EMPTY_FILTERS);
  const [filters, setFilters] = useState<AuditFilterState>(EMPTY_FILTERS);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (filters.action) params.set("action", filters.action);
      if (filters.from) params.set("from", filters.from);
      if (filters.to) params.set("to", filters.to);
      if (filters.query) params.set("query", filters.query);
      const data = await apiRequest<{ entries: AdminAuditEntry[] }>(
        `/api/admin/audit?${params.toString()}`,
        { cache: "no-store" },
      );
      setEntries(data.entries);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Не удалось загрузить журнал действий.",
      );
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateDraft = <K extends keyof AuditFilterState>(
    key: K,
    value: AuditFilterState[K],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const submitFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (draft.from && draft.to && draft.from > draft.to) {
      setError("Дата «от» не может быть позже даты «до».");
      return;
    }
    setFilters({ ...draft, query: draft.query.trim() });
  };

  const resetFilters = () => {
    setDraft(EMPTY_FILTERS);
    setFilters(EMPTY_FILTERS);
  };

  const hasFilters = Boolean(
    filters.action || filters.from || filters.to || filters.query,
  );

  return (
    <section aria-label="Журнал действий">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">
            <Icon name="clipboard" size={14} />
            Аудит
          </p>
          <h2 className="mt-1.5 font-display text-[26px] font-bold text-ink sm:text-[30px]">
            Журнал действий
          </h2>
          <p className="mt-1.5 max-w-[620px] text-[13px] leading-5 text-muted">
            Смены ролей, удаления, настройки и правки справочников. Фильтруйте
            записи по действию, дате, сотруднику или описанию.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="btn-outline h-10 self-start px-3.5 text-[12px] sm:self-auto"
        >
          {loading ? <Spinner size={15} /> : <Icon name="refresh" size={15} />}
          Обновить
        </button>
      </div>

      <form
        onSubmit={submitFilters}
        aria-label="Фильтр журнала действий"
        className="panel mt-4 flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-end"
      >
        <label className="block">
          <span className="field-label">Действие</span>
          <select
            value={draft.action}
            onChange={(event) =>
              updateDraft("action", event.target.value as AdminAuditAction | "")
            }
            className="select-field h-10 w-full rounded-lg border border-line bg-surface px-3 pr-10 text-[12px] text-ink outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10 sm:w-[190px]"
          >
            <option value="">Все действия</option>
            {ADMIN_AUDIT_ACTIONS.map((action) => (
              <option key={action} value={action}>
                {ADMIN_AUDIT_ACTION_LABELS[action]}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="field-label">От</span>
          <input
            type="date"
            value={draft.from}
            onChange={(event) => updateDraft("from", event.target.value)}
            className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-[12px] text-ink outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10 sm:w-[150px]"
          />
        </label>
        <label className="block">
          <span className="field-label">До</span>
          <input
            type="date"
            value={draft.to}
            onChange={(event) => updateDraft("to", event.target.value)}
            className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-[12px] text-ink outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10 sm:w-[150px]"
          />
        </label>
        <label className="block min-w-0 flex-1">
          <span className="field-label">Кто или что</span>
          <input
            value={draft.query}
            onChange={(event) => updateDraft("query", event.target.value)}
            maxLength={100}
            placeholder="Например, Орлова или заявка №12"
            className="h-10 w-full min-w-[220px] rounded-lg border border-line bg-surface px-3 text-[12px] text-ink outline-none transition placeholder:text-muted focus:border-brand focus:ring-4 focus:ring-brand/10"
          />
        </label>
        <div className="flex gap-2">
          <button type="submit" className="btn-primary h-10 px-3.5 text-[12px]">
            <Icon name="filter" size={15} />
            Применить
          </button>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="btn-outline h-10 px-3.5 text-[12px]"
            >
              Сбросить
            </button>
          )}
        </div>
      </form>

      {error && entries.length > 0 && (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-red/25 bg-red-soft px-3 py-2.5 text-[12px] leading-5 text-red"
        >
          {error}
        </p>
      )}

      <div className="panel mt-4 overflow-hidden">
        {error && entries.length === 0 ? (
          <EmptyState
            icon="alertTriangle"
            tone="danger"
            title="Журнал недоступен"
            description={error}
            action={
              <button type="button" onClick={() => void load()} className="btn-primary">
                <Icon name="refresh" size={16} />
                Повторить
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left">
              <thead className="border-b border-line bg-cream/60">
                <tr className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
                  <th className="px-4 py-3">Когда</th>
                  <th className="px-4 py-3">Кто</th>
                  <th className="px-4 py-3">Действие</th>
                  <th className="px-4 py-3">Что сделано</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {entries.map((entry) => (
                  <tr key={entry.id} className="align-top text-[12px] text-ink-soft">
                    <td className="whitespace-nowrap px-4 py-3 text-[11px] text-muted">
                      <time dateTime={entry.created_at}>
                        {formatDateTime(entry.created_at)}
                      </time>
                    </td>
                    <td className="px-4 py-3">
                      <span className="block font-semibold text-ink">
                        {entry.actor_name}
                      </span>
                      <span className="text-[11px] text-muted">
                        {roleLabel(entry.actor_role)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[11px] font-semibold text-muted">
                      {ADMIN_AUDIT_ACTION_LABELS[entry.action] ?? entry.action}
                    </td>
                    <td className="px-4 py-3 leading-5">{entry.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {entries.length === 0 && !loading && (
              <p className="px-4 py-10 text-center text-[12px] text-muted">
                {hasFilters
                  ? "По выбранным фильтрам ничего нет."
                  : "Действий пока нет."}
              </p>
            )}
            {loading && entries.length === 0 && (
              <div className="flex items-center justify-center px-4 py-10 text-muted">
                <Spinner size={18} />
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
