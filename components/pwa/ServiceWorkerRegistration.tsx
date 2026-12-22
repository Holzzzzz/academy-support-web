"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";

export function ServiceWorkerRegistration() {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    const enabled =
      process.env.NODE_ENV === "production" ||
      process.env.NEXT_PUBLIC_SW_IN_DEV === "true";
    if (!enabled) return;

    let refreshTimer: number | null = null;
    let disposed = false;
    const hadController = Boolean(navigator.serviceWorker.controller);

    const handleControllerChange = () => {
      if (hadController && navigator.serviceWorker.controller) {
        setUpdateReady(true);
      }
    };
    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);

    const register = async () => {
      try {
        const current = await navigator.serviceWorker.register("/sw.js");
        if (disposed) return;
        if (current.waiting) setUpdateReady(true);
        current.addEventListener("updatefound", () => {
          const worker = current.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (
              worker.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              setUpdateReady(true);
            }
          });
        });
        refreshTimer = window.setInterval(() => {
          void current.update().catch(() => undefined);
        }, 15 * 60 * 1000);
      } catch {
        // В dev/preview Service Worker может быть недоступен — интерфейс не ломаем.
      }
    };

    const handleLoad = () => {
      void register();
    };
    if (document.readyState === "complete") {
      void register();
    } else {
      window.addEventListener("load", handleLoad);
    }
    return () => {
      disposed = true;
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        handleControllerChange,
      );
      window.removeEventListener("load", handleLoad);
      if (refreshTimer !== null) window.clearInterval(refreshTimer);
    };
  }, []);

  if (!updateReady) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-4 bottom-24 z-[170] mx-auto flex max-w-[540px] items-center gap-3 rounded-lg border border-line bg-surface/95 p-3 shadow-float backdrop-blur sm:bottom-6"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
        <Icon name="refresh" size={17} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-bold text-ink">Доступна новая версия</p>
        <p className="text-[11px] leading-4 text-muted">
          Обновите страницу, чтобы загрузить изменения.
        </p>
      </div>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="btn-brand h-9 shrink-0 px-3 text-[12px]"
      >
        Обновить
      </button>
      <button
        type="button"
        onClick={() => setUpdateReady(false)}
        className="icon-button size-8 shrink-0"
        aria-label="Скрыть уведомление"
      >
        <Icon name="x" size={15} />
      </button>
    </div>
  );
}
