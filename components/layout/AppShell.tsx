"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/Logo";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { Avatar } from "@/components/ui/Avatar";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { roleLabel } from "@/lib/domain/user";
import type { SessionUser } from "@/lib/types";
import { cn } from "@/lib/utils";

interface AppShellProps {
  user: SessionUser;
  children: ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  active: (pathname: string) => boolean;
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname() ?? "";
  const isRoomPage = pathname.startsWith("/rooms/");

  const items: NavItem[] = [
    {
      href: "/map",
      label: "Карта",
      icon: "map",
      active: (path) => path === "/map" || path.startsWith("/rooms/"),
    },
    {
      href: "/tickets",
      label: "Мои заявки",
      icon: "tickets",
      active: (path) => path.startsWith("/tickets"),
    },
  ];
  if (user.role === "admin") {
    items.push({
      href: "/admin",
      label: "Админ-панель",
      icon: "admin",
      active: (path) => path.startsWith("/admin"),
    });
  }

  const userMeta =
    user.role === "student" && user.group_name
      ? `${roleLabel(user.role)} · ${user.group_name}`
      : roleLabel(user.role);

  return (
    <div className="relative flex min-h-dvh flex-col bg-paper">
      <header className="glass sticky top-0 z-40 border-b border-ink/[0.06]">
        <div className="container-app flex h-[70px] items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-8">
            <Logo hideSubtitleOnMobile />
            <nav aria-label="Основная навигация" className="hidden items-center gap-1 md:flex">
              {items.map((item) => {
                const active = item.active(pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-bold transition-all duration-200",
                      active
                        ? "bg-night text-white shadow-[0_10px_22px_-12px_rgba(12,18,32,0.65)]"
                        : "text-muted hover:bg-ink/[0.05] hover:text-ink",
                    )}
                  >
                    <Icon name={item.icon} size={15} />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <ThemeToggle />
            <div className="hidden items-center gap-2.5 sm:flex">
              <Avatar
                initials={user.initials}
                size="md"
                tone={user.role === "admin" ? "admin" : "brand"}
              />
              <div className="hidden max-w-[160px] leading-tight xl:block">
                <p className="truncate text-[12px] font-bold text-ink">{user.display_name}</p>
                <p className="mt-0.5 truncate text-[10px] font-medium text-muted">{userMeta}</p>
              </div>
            </div>
            <span className="sm:hidden">
              <Avatar
                initials={user.initials}
                size="sm"
                tone={user.role === "admin" ? "admin" : "brand"}
              />
            </span>
            <LogoutButton iconOnly />
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className={cn("flex-1", !isRoomPage && "pb-24 md:pb-0")}
      >
        {children}
      </main>

      {!isRoomPage && (
        <nav
          aria-label="Мобильная навигация"
          className="safe-bottom glass fixed inset-x-0 bottom-0 z-40 border-t border-ink/[0.06] md:hidden"
        >
          <div
            className={cn(
              "mx-auto grid max-w-md px-4 pt-1.5",
              items.length === 3 ? "grid-cols-3" : "grid-cols-2",
            )}
          >
            {items.map((item) => {
              const active = item.active(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-2xl py-1.5 text-[10px] font-bold transition-colors",
                    active ? "text-brand" : "text-muted",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                      active && "bg-brand-soft",
                    )}
                  >
                    <Icon name={item.icon} size={18} />
                  </span>
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
