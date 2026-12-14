import Link from "next/link";
import { cn } from "@/lib/utils";

interface LogoProps {
  inverted?: boolean;
  compact?: boolean;
  href?: string | null;
  hideSubtitleOnMobile?: boolean;
  className?: string;
}

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={cn("size-10 shrink-0", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="brand-mark-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#17233e" />
          <stop offset="100%" stopColor="#0c1220" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="13" fill="url(#brand-mark-bg)" />
      <rect
        x="9"
        y="11"
        width="19"
        height="13"
        rx="3.2"
        fill="none"
        stroke="#f7f4ed"
        strokeWidth="2"
      />
      <path
        d="M15.5 29h7M19 24v5"
        fill="none"
        stroke="#f7f4ed"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="m29.4 6.8.95 2.55 2.55.95-2.55.95-.95 2.55-.95-2.55-2.55-.95 2.55-.95.95-2.55Z"
        fill="#ffbf4b"
      />
    </svg>
  );
}

export function Logo({
  inverted = false,
  compact = false,
  href = "/",
  hideSubtitleOnMobile = false,
  className,
}: LogoProps) {
  const content = (
    <span className={cn("flex items-center gap-2.5", className)}>
      <BrandMark />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              "text-[19px] font-extrabold tracking-[-0.045em]",
              inverted ? "text-white" : "text-ink",
            )}
          >
            кампус
          </span>
          <span
            className={cn(
              "mt-1 text-[9px] font-bold uppercase tracking-[0.16em]",
              inverted ? "text-white/45" : "text-muted",
              hideSubtitleOnMobile && "hidden sm:block",
            )}
          >
            сервис неисправностей
          </span>
        </span>
      )}
    </span>
  );
  if (!href) return content;
  return (
    <Link href={href} aria-label="Кампус — на главную" className="inline-flex">
      {content}
    </Link>
  );
}
