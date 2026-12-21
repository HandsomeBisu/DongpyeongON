"use client";

import Link from "next/link";
import {
  Home,
  Inbox,
  MessageCircle,
  Music2,
  Radio,
  Search,
} from "lucide-react";
import { AuthButton } from "@/components/auth/auth-button";
import { BrandLogo } from "@/components/brand-logo";
import { NotificationCenter } from "@/components/notifications/notification-center";
import { SnowToggle } from "@/components/winter-theme";

const links = [
  { href: "/", label: "홈", icon: Home },
  { href: "/community", label: "커뮤니티", icon: MessageCircle },
  { href: "/suggestions", label: "신문고", icon: Inbox },
  { href: "/music", label: "신청곡", icon: Music2 },
];

export function SiteHeader({ active = "" }: { active?: string }) {
  return (
    <>
      <header className="glass-bar sticky top-0 z-40 max-w-full overflow-hidden">
        <div className="mx-auto flex h-[74px] min-w-0 max-w-6xl items-center gap-2 px-3 sm:gap-4 sm:px-5">
          <div className="mr-auto min-w-0 shrink-0 sm:mr-5">
            <BrandLogo />
          </div>
          <label className="hidden h-11 max-w-md flex-1 items-center gap-2.5 rounded-xl border border-black/10 bg-white px-4 text-[var(--muted)] shadow-sm transition focus-within:border-[var(--primary)]/40 focus-within:shadow-[0_0_0_4px_rgba(8,107,91,.09)] sm:flex">
            <Search size={17} />
            <input
              aria-label="검색"
              placeholder="무엇을 찾으시나요?"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#9a9aa0]"
            />
          </label>
          <div className="ml-auto flex min-w-0 shrink items-center gap-1 sm:gap-2">
            <Link
              href="/suggestions"
              className="hidden items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-[var(--muted)] hover:bg-black/5 hover:text-[var(--foreground)] lg:flex"
            >
              <Inbox size={17} className="text-[var(--primary)]" />
              동평신문고
            </Link>
            <Link
              href="/music"
              className="hidden items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-[var(--muted)] hover:bg-black/5 hover:text-[var(--foreground)] lg:flex"
            >
              <Radio size={17} className="text-[var(--berry)]" />
              점심시간 노래방송
            </Link>
            <span className="hidden h-5 w-px bg-black/10 lg:block" />
            <SnowToggle />
            <NotificationCenter />
            <span className="hidden h-5 w-px bg-black/10 sm:block" />
            <AuthButton />
          </div>
        </div>
      </header>
      <nav
        aria-label="모바일 메뉴"
        className="glass-bar fixed inset-x-0 bottom-0 z-50 grid grid-cols-4 border-t border-b-0 px-2 pb-[max(.35rem,env(safe-area-inset-bottom))] pt-1 md:hidden"
      >
        {links.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium ${active === href ? "text-[var(--primary)]" : "text-[var(--muted)]"}`}
          >
            <Icon size={20} strokeWidth={active === href ? 2.5 : 2} />
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
