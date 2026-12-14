import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: IconName;
  title: string;
  description: string;
  action?: ReactNode;
  tone?: "neutral" | "brand" | "danger";
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  tone = "neutral",
  className,
}: EmptyStateProps) {
  return (
    <div className={cn("panel relative overflow-hidden p-8 text-center sm:p-12", className)}>
      <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto size-64 rounded-full bg-brand/10 blur-3xl" />
      <div
        className={cn(
          "relative mx-auto flex size-16 items-center justify-center rounded-[22px]",
          tone === "brand" && "bg-brand-soft text-brand",
          tone === "danger" && "bg-red-soft text-red",
          tone === "neutral" && "bg-cream text-ink-soft",
        )}
      >
        <Icon name={icon} size={28} />
      </div>
      <h2 className="relative mt-5 text-[22px] font-extrabold tracking-[-0.035em] text-ink">
        {title}
      </h2>
      <p className="relative mx-auto mt-2 max-w-[420px] text-[13px] leading-6 text-muted">
        {description}
      </p>
      {action && <div className="relative mt-6 flex justify-center">{action}</div>}
    </div>
  );
}
