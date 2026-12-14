"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { ApiClientError, apiRequest } from "@/lib/client/api";
import type {
  AuthInitData,
  AuthStatusData,
  Provider,
  SessionUser,
} from "@/lib/types";
import { cn } from "@/lib/utils";

type Step = "idle" | "waiting";

const PROVIDER_LABEL: Record<Provider, string> = {
  telegram: "Telegram",
  max: "Max",
};

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function LoginPreview() {
  return (
    <div
      className="relative mt-10 hidden max-w-[570px] lg:block"
      aria-hidden="true"
    >
      <div className="rounded-[28px] border border-white/10 bg-white/[0.055] p-4 shadow-[0_35px_80px_-40px_rgba(0,0,0,0.7)] backdrop-blur-xl">
        <div className="flex items-center justify-between px-1.5">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-white/55">
            <span className="flex size-5 items-center justify-center rounded-lg bg-white/10">
              <Icon name="map" size={12} />
            </span>
            Карта корпуса
          </div>
          <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-300/80">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-300 opacity-60" />
              <span className="relative inline-flex size-1.5 rounded-full bg-emerald-300" />
            </span>
            live
          </span>
        </div>
        <div className="mt-3.5 grid grid-cols-2 gap-2.5">
          {[
            { room: "201", title: "Информатика", color: "#2fbd85", soft: "rgba(47,189,133,.13)", status: "Всё исправно" },
            { room: "202", title: "Программирование", color: "#f2b334", soft: "rgba(242,179,52,.13)", status: "1 заявка" },
            { room: "203", title: "Сети и системы", color: "#f06b62", soft: "rgba(240,107,98,.14)", status: "3 ПК" },
            { room: "204", title: "Робототехника", color: "#2fbd85", soft: "rgba(47,189,133,.13)", status: "Всё исправно" },
          ].map((room, index) => (
            <div
              key={room.room}
              className="relative overflow-hidden rounded-[18px] border border-white/10 bg-white/[0.06] p-3.5"
              style={{ animation: `var(--animate-fade-up)`, animationDelay: `${0.15 + index * 0.08}s` }}
            >
              <div
                className="absolute -bottom-8 -right-6 size-24 rounded-full blur-2xl"
                style={{ background: room.soft }}
              />
              <div className="flex items-center justify-between">
                <span className="font-mono text-[18px] font-semibold tracking-tight text-white">
                  {room.room}
                </span>
                <span
                  className="size-2 rounded-full shadow-[0_0_0_4px_rgba(255,255,255,0.06)]"
                  style={{ background: room.color }}
                />
              </div>
              <p className="mt-1 text-[11px] font-semibold text-white/80">{room.title}</p>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-[10px] text-white/40">{room.status}</span>
                <span className="flex gap-1">
                  {[0, 1, 2, 3].map((dot) => (
                    <span
                      key={dot}
                      className="size-1 rounded-full"
                      style={{ background: room.color, opacity: dot < 3 ? 0.85 : 0.25 }}
                    />
                  ))}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="absolute -bottom-5 -right-3 hidden animate-float items-center gap-3 rounded-2xl border border-white/10 bg-[#141d31]/95 px-4 py-3 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.75)] backdrop-blur-xl xl:flex">
        <span className="flex size-9 items-center justify-center rounded-xl bg-red-400/15 text-red-300">
          <Icon name="monitor" size={18} />
        </span>
        <div>
          <p className="text-[11px] font-bold text-white">PC-04 · нет изображения</p>
          <p className="mt-0.5 text-[10px] text-white/40">Заявка №108 · 2 минуты назад</p>
        </div>
      </div>
    </div>
  );
}

function ProviderButton({
  provider,
  loading,
  disabled,
  onClick,
}: {
  provider: Provider;
  loading: boolean;
  disabled: boolean;
  onClick: (provider: Provider) => void;
}) {
  const isTelegram = provider === "telegram";
  return (
    <button
      type="button"
      onClick={() => onClick(provider)}
      disabled={disabled}
      aria-busy={loading}
      className={cn(
        "group flex w-full items-center gap-3.5 rounded-[22px] p-3 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25 active:scale-[0.985] disabled:cursor-wait",
        isTelegram
          ? "bg-night text-white shadow-button hover:bg-[#1a2742]"
          : "border border-line bg-surface text-ink hover:border-ink/15 hover:bg-cream",
      )}
    >
      <span
        className={cn(
          "flex size-12 shrink-0 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-105",
          isTelegram
            ? "bg-[#2aa9e8] text-white"
            : "bg-gradient-to-br from-[#7267ff] to-[#2e9bff] text-white",
        )}
      >
        <Icon name={provider} size={25} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">Войти через {PROVIDER_LABEL[provider]}</span>
        <span
          className={cn(
            "mt-0.5 block text-[12px]",
            isTelegram ? "text-white/45" : "text-muted",
          )}
        >
          {isTelegram ? "Откроем бота и подтвердим вход" : "Альтернативный вход через Max"}
        </span>
      </span>
      {loading ? (
        <Spinner size={18} className={isTelegram ? "text-white/80" : "text-brand"} />
      ) : (
        <Icon
          name="arrowRight"
          size={18}
          className={cn(
            "shrink-0 transition-transform duration-200 group-hover:translate-x-1",
            isTelegram ? "text-white/45" : "text-muted",
          )}
        />
      )}
    </button>
  );
}

export function LoginExperience() {
  const router = useRouter();
  const { toast } = useToast();
  const [step, setStep] = useState<Step>("idle");
  const [provider, setProvider] = useState<Provider>("telegram");
  const [auth, setAuth] = useState<AuthInitData | null>(null);
  const [initLoading, setInitLoading] = useState<Provider | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const [mockError, setMockError] = useState<string | null>(null);
  const [mockBusy, setMockBusy] = useState<"user" | "admin" | null>(null);
  const [expired, setExpired] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [finishing, setFinishing] = useState(false);
  const finishingRef = useRef(false);

  const finishLogin = useCallback(
    (user: SessionUser) => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      setFinishing(true);
      const destination = user.is_profile_complete
        ? user.role === "admin"
          ? "/admin"
          : "/map"
        : "/onboarding";
      window.setTimeout(() => {
        router.replace(destination);
        router.refresh();
      }, 550);
    },
    [router],
  );

  const startAuth = useCallback(async (nextProvider: Provider) => {
    setInitLoading(nextProvider);
    setInitError(null);
    setMockError(null);
    setPollError(null);
    setExpired(false);
    setAuth(null);
    try {
      const data = await apiRequest<AuthInitData>("/api/auth/init", {
        method: "POST",
        body: JSON.stringify({ provider: nextProvider }),
      });
      setProvider(data.provider);
      setAuth(data);
      setSecondsLeft(data.expires_in);
      setStep("waiting");
    } catch (error) {
      setInitError(
        error instanceof Error
          ? error.message
          : "Не удалось начать вход. Попробуйте ещё раз.",
      );
      setStep("idle");
    } finally {
      setInitLoading(null);
    }
  }, []);

  const pollOnce = useCallback(
    async (silent: boolean) => {
      if (!auth || finishingRef.current) return;
      try {
        const data = await apiRequest<AuthStatusData>(
          `/api/auth/status?token=${encodeURIComponent(auth.token)}`,
          { cache: "no-store" },
        );
        if (data.status === "expired") {
          setExpired(true);
          return;
        }
        if (data.status === "confirmed" && data.user) {
          setPollError(null);
          finishLogin(data.user);
        }
      } catch (error) {
        if (error instanceof ApiClientError && error.code === "TOKEN_INVALID") {
          setExpired(true);
          return;
        }
        if (!silent) {
          setPollError(
            error instanceof Error
              ? error.message
              : "Не удалось проверить подтверждение. Попробуем ещё раз.",
          );
        }
      }
    },
    [auth, finishLogin],
  );

  useEffect(() => {
    if (step !== "waiting" || !auth || expired || finishing) return;
    let cancelled = false;
    const tick = async () => {
      if (cancelled) return;
      await pollOnce(true);
    };
    void tick();
    const interval = window.setInterval(tick, 1400);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [step, auth, expired, finishing, pollOnce]);

  useEffect(() => {
    if (!auth || step !== "waiting") return;
    const update = () => {
      const left = Math.max(
        0,
        Math.ceil((new Date(auth.expires_at).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(left);
      if (left <= 0) setExpired(true);
    };
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [auth, step]);

  const resetToIdle = () => {
    if (finishingRef.current) return;
    setStep("idle");
    setAuth(null);
    setExpired(false);
    setInitError(null);
    setPollError(null);
    setMockError(null);
  };

  const copyCode = async () => {
    if (!auth) return;
    try {
      await navigator.clipboard.writeText(auth.code);
      toast({ title: "Код скопирован", tone: "success" });
    } catch {
      toast({
        title: "Не удалось скопировать",
        description: "Выделите код и скопируйте его вручную.",
        tone: "error",
      });
    }
  };

  const confirmMock = async (asAdmin: boolean) => {
    if (!auth || mockBusy) return;
    setMockBusy(asAdmin ? "admin" : "user");
    setMockError(null);
    setPollError(null);
    try {
      await apiRequest("/api/dev/auth/confirm", {
        method: "POST",
        body: JSON.stringify({ token: auth.token, as_admin: asAdmin }),
      });
      await pollOnce(false);
    } catch (error) {
      setMockError(
        error instanceof Error
          ? error.message
          : "Локальное подтверждение не сработало.",
      );
    } finally {
      setMockBusy(null);
    }
  };

  const formattedCode = auth ? `${auth.code.slice(0, 3)} ${auth.code.slice(3)}` : "";

  return (
    <main className="relative min-h-dvh overflow-hidden bg-paper">
      <div className="pointer-events-none absolute -right-44 top-36 size-[520px] rounded-full bg-brand/10 blur-[110px]" />
      <div className="pointer-events-none absolute -left-40 bottom-0 size-[460px] rounded-full bg-amber/10 blur-[110px]" />

      <div className="relative mx-auto flex min-h-dvh max-w-[1500px] flex-col lg:flex-row">
        <section className="relative isolate flex flex-col overflow-hidden bg-night px-6 pb-20 pt-7 text-white sm:px-10 sm:pb-24 lg:w-[55%] lg:justify-between lg:rounded-r-[48px] lg:px-12 lg:pb-12 lg:pt-11 xl:px-16">
          <div
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)",
              backgroundSize: "44px 44px",
            }}
          />
          <div className="pointer-events-none absolute -right-36 -top-40 size-[560px] rounded-full bg-brand/30 blur-[120px]" />
          <div className="pointer-events-none absolute -bottom-52 -left-20 size-[480px] rounded-full bg-[#ffb648]/10 blur-[120px]" />
          <div className="pointer-events-none absolute right-[18%] top-[34%] size-40 rounded-full border border-white/5" />
          <div className="pointer-events-none absolute right-[12%] top-[24%] size-72 rounded-full border border-white/[0.035]" />

          <Logo inverted href="/" className="relative" />

          <div className="relative mt-10 max-w-[590px] lg:mt-0">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.17em] text-white/65">
              <span className="relative flex size-1.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#ffc35c] opacity-60" />
                <span className="relative inline-flex size-1.5 rounded-full bg-[#ffc35c]" />
              </span>
              Сервис неисправностей академии
            </span>
            <h1 className="mt-6 text-balance text-[42px] font-extrabold leading-[0.98] tracking-[-0.055em] sm:text-[56px] xl:text-[68px]">
              Техника подвела?
              <br />
              <span className="text-[#ffc56b]">Мы уже рядом.</span>
            </h1>
            <p className="mt-6 hidden max-w-[500px] text-pretty text-[15px] leading-7 text-white/55 sm:block">
              Выберите аудиторию, отметьте неисправные ПК и опишите проблему.
              ИИ-помощник подскажет, что можно исправить прямо сейчас, а админ
              получит заявку с фото и видео.
            </p>
            <div className="mt-7 hidden flex-wrap gap-2 sm:flex">
              {[
                { icon: "lock" as const, label: "Без паролей" },
                { icon: "bolt" as const, label: "Заявка за минуту" },
                { icon: "sparkles" as const, label: "Подсказки ИИ" },
              ].map((chip) => (
                <span
                  key={chip.label}
                  className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[11px] font-semibold text-white/60"
                >
                  <Icon name={chip.icon} size={13} className="text-white/45" />
                  {chip.label}
                </span>
              ))}
            </div>
          </div>

          <LoginPreview />
        </section>

        <section className="relative flex flex-1 items-start justify-center px-4 pb-12 sm:px-8 lg:items-center lg:px-12 lg:py-12">
          <div className="relative -mt-14 w-full max-w-[430px] animate-fade-up rounded-[30px] border border-line bg-surface p-5 shadow-float sm:p-8 lg:mt-0 lg:border-transparent lg:bg-transparent lg:p-0 lg:shadow-none">
            <div className="mb-3 flex items-center justify-end">
              <ThemeToggle />
            </div>
            {finishing ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <span className="relative flex size-20 items-center justify-center">
                  <span className="absolute inline-flex size-16 animate-ping rounded-full bg-green/15" />
                  <span className="relative flex size-16 items-center justify-center rounded-full bg-green-soft text-green">
                    <Icon name="check" size={30} strokeWidth={2.4} />
                  </span>
                </span>
                <h2 className="mt-6 text-[26px] font-extrabold tracking-[-0.04em] text-ink">
                  Вход подтверждён
                </h2>
                <p className="mt-2 text-sm text-muted">Открываем карту аудиторий…</p>
              </div>
            ) : step === "idle" ? (
              <div className="animate-fade-in">
                <p className="eyebrow">
                  <Icon name="shield" size={14} />
                  Вход в сервис
                </p>
                <h2 className="mt-3 text-[32px] font-extrabold leading-[1.05] tracking-[-0.045em] text-ink sm:text-[38px]">
                  Давайте начнём
                </h2>
                <p className="mt-3 max-w-[380px] text-[14px] leading-6 text-muted">
                  Войдите через удобный мессенджер. Пароль не нужен — бот
                  подтвердит, что вы свой.
                </p>

                <div className="mt-7 flex flex-col gap-2.5">
                  <ProviderButton
                    provider="telegram"
                    loading={initLoading === "telegram"}
                    disabled={initLoading !== null}
                    onClick={(next) => void startAuth(next)}
                  />
                  <ProviderButton
                    provider="max"
                    loading={initLoading === "max"}
                    disabled={initLoading !== null}
                    onClick={(next) => void startAuth(next)}
                  />
                </div>

                {initError && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2.5 rounded-2xl border border-red/20 bg-red-soft px-3.5 py-3 text-[13px] leading-5 text-red"
                  >
                    <Icon name="alertCircle" size={17} className="mt-0.5 shrink-0" />
                    <span>{initError}</span>
                  </div>
                )}

                <div className="mt-6 flex items-start gap-3 rounded-[20px] border border-line bg-cream/80 p-4">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface text-ink-soft shadow-sm">
                    <Icon name="user" size={17} />
                  </span>
                  <div>
                    <p className="text-[13px] font-bold text-ink">Первый раз здесь?</p>
                    <p className="mt-0.5 text-[12px] leading-5 text-muted">
                      Аккаунт создастся автоматически. Останется указать имя,
                      фамилию, роль и группу.
                    </p>
                  </div>
                </div>

                <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-muted">
                  <Icon name="lock" size={12} />
                  Вход защищён одноразовым кодом, срок действия — 5 минут
                </p>
              </div>
            ) : (
              <div className="animate-fade-in">
                <button
                  type="button"
                  onClick={resetToIdle}
                  className="btn-ghost -ml-2 h-9 px-2 text-[12px]"
                >
                  <Icon name="arrowLeft" size={15} />
                  Назад
                </button>

                <div className="mt-3 flex items-center gap-2.5">
                  <span
                    className={cn(
                      "flex size-9 items-center justify-center rounded-xl text-white",
                      provider === "telegram"
                        ? "bg-[#2aa9e8]"
                        : "bg-gradient-to-br from-[#7267ff] to-[#2e9bff]",
                    )}
                  >
                    <Icon name={provider} size={20} />
                  </span>
                  <div>
                    <p className="eyebrow !tracking-[0.13em]">Подтверждение входа</p>
                    <p className="text-[13px] font-semibold text-ink-soft">
                      {PROVIDER_LABEL[provider]}
                    </p>
                  </div>
                </div>

                {expired ? (
                  <div className="py-10 text-center">
                    <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-amber-soft text-amber">
                      <Icon name="clock" size={28} />
                    </span>
                    <h2 className="mt-5 text-[26px] font-extrabold tracking-[-0.04em] text-ink">
                      Код истёк
                    </h2>
                    <p className="mx-auto mt-2 max-w-[300px] text-[13px] leading-5 text-muted">
                      Одноразовый код действует 5 минут. Получите новый — это
                      займёт секунду.
                    </p>
                    <button
                      type="button"
                      onClick={() => void startAuth(provider)}
                      disabled={initLoading !== null}
                      className="btn-primary mt-6 w-full"
                    >
                      {initLoading ? <Spinner size={17} /> : <Icon name="refresh" size={17} />}
                      Получить новый код
                    </button>
                    {initError && (
                      <p role="alert" className="mt-3 text-[12px] text-red">
                        {initError}
                      </p>
                    )}
                  </div>
                ) : (
                  <>
                    <h2 className="mt-5 text-[27px] font-extrabold leading-tight tracking-[-0.04em] text-ink sm:text-[31px]">
                      Остался один шаг
                    </h2>
                    <p className="mt-2 text-[13px] leading-5 text-muted">
                      {auth?.deep_link
                        ? `Откройте бота в ${PROVIDER_LABEL[provider]} и отправьте ему код ниже.`
                        : `Откройте бота в ${PROVIDER_LABEL[provider]} и отправьте ему код ниже. Ссылка на бота пока не настроена — используйте код.`}
                    </p>

                    <div className="mt-5 rounded-[24px] border border-ink/[0.07] bg-cream p-4 text-center sm:p-5">
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                        Одноразовый код
                      </p>
                      <div
                        className="mt-2.5 whitespace-nowrap font-mono text-[36px] font-semibold leading-none tracking-[0.08em] text-ink sm:text-[40px]"
                        aria-label={`Код ${auth ? auth.code.split("").join(" ") : ""}`}
                      >
                        {formattedCode}
                      </div>
                      <button
                        type="button"
                        onClick={() => void copyCode()}
                        className="btn-ghost mx-auto mt-2 h-8 px-3 text-[12px]"
                      >
                        <Icon name="copy" size={14} />
                        Скопировать код
                      </button>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
                        <div
                          className="h-full rounded-full bg-brand transition-[width] duration-1000 ease-linear"
                          style={{ width: `${Math.max(0, Math.min(100, (secondsLeft / 300) * 100))}%` }}
                        />
                      </div>
                      <p className="mt-2 text-[11px] tabular-nums text-muted">
                        Действует ещё <span className="font-semibold text-ink-soft">{formatCountdown(secondsLeft)}</span>
                      </p>
                    </div>

                    {auth?.deep_link && (
                      <a
                        href={auth.deep_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-brand mt-4 w-full"
                      >
                        <Icon name={provider} size={18} />
                        Открыть {PROVIDER_LABEL[provider]}
                        <Icon name="externalLink" size={15} className="ml-auto opacity-60" />
                      </a>
                    )}

                    <div className="mt-4 flex items-center justify-center gap-2 text-[12px] text-muted">
                      <span className="flex gap-1">
                        {[0, 1, 2].map((index) => (
                          <span
                            key={index}
                            className="size-1.5 animate-pulse-dot rounded-full bg-brand"
                            style={{ animationDelay: `${index * 0.18}s` }}
                          />
                        ))}
                      </span>
                      Ждём подтверждение…
                    </div>

                    {pollError && (
                      <p role="alert" className="mt-3 text-center text-[12px] text-red">
                        {pollError}
                      </p>
                    )}

                    {auth?.mock_auth_enabled && (
                      <div className="mt-5 rounded-[22px] border border-dashed border-brand/25 bg-brand-soft/60 p-4">
                        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-brand">
                          <Icon name="bolt" size={13} />
                          Локальный режим
                        </p>
                        <p className="mt-1.5 text-[12px] leading-5 text-ink-soft/75">
                          Бот на этом стенде не подключён. Подтвердите вход
                          вручную — бэкенд выполнит тот же сценарий, что и бот.
                        </p>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => void confirmMock(false)}
                            disabled={mockBusy !== null}
                            className="btn-outline h-10 min-h-0 px-3 py-2 text-[12px]"
                          >
                            {mockBusy === "user" ? <Spinner size={15} /> : <Icon name="user" size={15} />}
                            Как пользователь
                          </button>
                          <button
                            type="button"
                            onClick={() => void confirmMock(true)}
                            disabled={mockBusy !== null}
                            className="btn-outline h-10 min-h-0 px-3 py-2 text-[12px]"
                          >
                            {mockBusy === "admin" ? <Spinner size={15} /> : <Icon name="admin" size={15} />}
                            Как админ
                          </button>
                        </div>
                        {mockError && (
                          <p role="alert" className="mt-2.5 text-[12px] leading-4 text-red">
                            {mockError}
                          </p>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
