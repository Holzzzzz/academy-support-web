import { cn } from "@/lib/utils";

interface AvatarProps {
  initials: string;
  size?: "sm" | "md" | "lg";
  tone?: "brand" | "admin" | "dark";
  className?: string;
}

export function Avatar({ initials, size = "md", tone = "brand", className }: AvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ring-2 ring-white/25",
        size === "sm" && "size-8 text-[11px]",
        size === "md" && "size-10 text-[12px]",
        size === "lg" && "size-14 text-[16px]",
        tone === "brand" && "bg-gradient-to-br from-[#2457f5] to-[#14a2a2]",
        tone === "admin" && "bg-gradient-to-br from-[#17233e] to-[#3c4f7d]",
        tone === "dark" && "bg-night",
        className,
      )}
    >
      {initials}
    </span>
  );
}
