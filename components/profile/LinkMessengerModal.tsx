"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { ProviderMark } from "@/components/ui/ProviderMark";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { apiRequest } from "@/lib/client/api";
import type { AuthInitData, AuthStatusData, Provider } from "@/lib/types";

interface LinkMessengerModalProps {
  provider: Provider;
  onClose: () => void;
  onLinked: () => void;
}

const PROVIDER_LABEL: Record<Provider, string> = {
  telegram: "Telegram",
  max: "Max",
};

function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function LinkMessengerModal({
  provider,
  onClose,
  onLinked,
}: LinkMessengerModalProps) {
  const { toast } = useToast();
  const [auth, setAuth] = useState<AuthInitData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [mockBusy, setMockBusy] = useState(false);
  const startedRef = useRef(false);
  const confirmedRef = useRef(false);
  const callbacksRef = useRef({ onClose, onLinked });
  callbacksRef.current = { onClose, onLinked };

  const init = useCallback(async () => {
    setLoading(true);
    setError(null);
    setExpired(false);
    try {
      const data = await apiRequest<AuthInitData>("/api/auth/link/init", {
        method: "POST",
        body: JSON.stringify({ provider }),
      });
      setAuth(data);
      setSecondsLeft(data.expires_in);
    } catch (initError) {
      setError(
        initError instanceof Error
          ? initError.message
          : "Не удалось получить код привязки.",
      );
      setAuth(null);
    } finally {
      setLoading(false);
    }
  }, [provider]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void init();
  }, [init]);

  useEffect(() => {
    if (!auth || expired) return;
    const update = () => {
      const left = Math.max(
        0,
        Math.ceil((new Date(auth.expires_at).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(left);
      if (left <= 0) setExpired(true);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [auth, expired]);

  useEffect(() => {
    if (!auth || expired) return;
    let cancelled = false;
    const tick = async () => {
      if (cancelled || confirmedRef.current) return;
      try {
        const data = await apiRequest<AuthStatusData>(
          `/api/auth/link/status?token=${encodeURIComponent(auth.token)}`,
          { cache: "no-store" },
        );
        if (data.status === "confirmed") {
          confirmedRef.current = true;
          toast({
            title: `${PROVIDER_LABEL[provider]} привязан`,
            tone: "success",
          });
          callbacksRef.current.onLinked();
          callbacksRef.current.onClose();
        } else if (data.status === "expired") {
          setExpired(true);
        }
      } catch {
        // Временная ошибка сети не должна закрывать окно привязки.
      }
    };
    void tick();
    const timer = window.setInterval(() => void tick(), 1500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [auth, expired, provider, toast]);

  const confirmMock = async () => {
    if (!auth || mockBusy) return;
    setMockBusy(true);
    setError(null);
    try {
      await apiRequest("/api/dev/auth/confirm", {
        method: "POST",
        body: JSON.stringify({ token: auth.token }),
      });
    } catch (mockError) {
      setError(
        mockError instanceof Error
          ? mockError.message
          : "Локальное подтверждение недоступно.",
      );
    } finally {
      setMockBusy(false);
    }
  };

  const copyCode = async () => {
    if (!auth) return;
    try {
      await navigator.clipboard.writeText(auth.code);
      toast({ title: "Код скопирован", tone: "success" });
    } catch {
      toast({ title: "Не удалось скопировать код", tone: "error" });
    }
  };

  const label = PROVIDER_LABEL[provider];
  return (
    <Modal
      open
      onClose={() => {
        if (!mockBusy) onClose();
      }}
      labelledBy="link-messenger-title"
      className="max-w-[460px]"
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow">
              <ProviderMark provider={provider} size={22} />
              Привязка аккаунта
            </p>
            <h2
              id="link-messenger-title"
              className="mt-1.5 font-display text-[26px] font-bold leading-tight text-ink"
            >
              Привязать {label}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="icon-button -mr-1 -mt-1 shrink-0"
            aria-label="Закрыть"
          >
            <Icon name="x" size={18} />
          </button>
        </div>
        <p className="mt-2 text-[12px] leading-5 text-muted">
          Откройте бота в {label} и отправьте ему код ниже. После подтверждения
          этот мессенджер будет входить в тот же профиль.
        </p>

        {loading && (
          <div className="mt-5 flex items-center gap-2 rounded-lg border border-line bg-cream/60 px-4 py-3 text-[12px] text-muted">
            <Spinner size={16} />
            Готовим код…
          </div>
        )}
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-red/25 bg-red-soft px-3 py-2.5 text-[12px] leading-5 text-red"
          >
            {error}
          </p>
        )}

        {auth && !loading && (
          <>
            <div className="mt-5 rounded-lg border border-line bg-cream/50 px-4 py-4 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                Одноразовый код
              </p>
              <p className="mt-2 font-mono text-[36px] font-bold tracking-[0.16em] text-ink">
                {auth.code.slice(0, 3)} {auth.code.slice(3)}
              </p>
              <button
                type="button"
                onClick={() => void copyCode()}
                className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand hover:underline"
              >
                <Icon name="copy" size={13} />
                Скопировать код
              </button>
              {auth.deep_link && (
                <a
                  href={auth.deep_link}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-brand mt-4 h-10 w-full rounded-lg py-2 text-[12px]"
                >
                  <Icon name="externalLink" size={15} />
                  Открыть бота в {label}
                </a>
              )}
              {expired ? (
                <p className="mt-3 text-[12px] text-red">
                  Срок действия кода истёк.
                </p>
              ) : (
                <p className="mt-3 text-[11px] text-muted">
                  Код действует ещё {formatCountdown(secondsLeft)}
                </p>
              )}
            </div>

            {expired ? (
              <button
                type="button"
                onClick={() => void init()}
                className="btn-outline mt-4 w-full"
              >
                <Icon name="refresh" size={15} />
                Получить новый код
              </button>
            ) : auth.mock_auth_enabled ? (
              <div className="mt-4 rounded-lg border border-dashed border-line bg-surface p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
                  Локальный режим
                </p>
                <p className="mt-1 text-[11px] leading-5 text-muted">
                  Бот не подключён. Подтвердите привязку тестовым аккаунтом.
                </p>
                <button
                  type="button"
                  onClick={() => void confirmMock()}
                  disabled={mockBusy}
                  className="btn-outline mt-3 h-9 w-full text-[12px]"
                >
                  {mockBusy ? <Spinner size={14} /> : <Icon name="check" size={14} />}
                  Подтвердить локально
                </button>
              </div>
            ) : null}
          </>
        )}

        <div className="mt-5 flex justify-end">
          <button type="button" onClick={onClose} className="btn-outline h-9 px-4 text-[12px]">
            Закрыть
          </button>
        </div>
      </div>
    </Modal>
  );
}
