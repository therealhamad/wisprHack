"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  ClipboardList,
  Factory,
  Handshake,
  LayoutDashboard,
  Mic,
  Package,
  Settings,
  Wrench,
} from "lucide-react";
import { APP_NAME, APP_TAGLINE } from "@/config/domain";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/incidents", label: "Incidents", icon: ClipboardList },
  { href: "/production", label: "Production", icon: Factory },
  { href: "/machines", label: "Machines", icon: Wrench },
  { href: "/inventory", label: "Inventory", icon: Package },
  { href: "/handover", label: "Shift handover", icon: Handshake },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

function NavLinks({ onNavigate, layout }: { onNavigate?: () => void; layout: "rail" | "pills" }) {
  const isRail = layout === "rail";
  const pathname = usePathname();
  const isActive = (href: string): boolean =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);
  return (
    <nav className={cn("flex flex-1 flex-col", isRail ? "gap-0.5 px-3" : "gap-1 overflow-x-auto px-3 pb-1")}>
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = isActive(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            className={cn(
              "relative flex items-center gap-2.5 whitespace-nowrap rounded-md text-[13px] transition-colors",
              isRail ? "px-3 py-2" : "px-3 py-1.5",
              active
                ? cn("bg-navy-raised font-medium text-white", isRail && "before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:rounded-full before:bg-accent before:content-['']")
                : "text-navy-muted hover:bg-navy-raised/60 hover:text-navy-text",
            )}
          >
            <Icon size={15} strokeWidth={2} className="shrink-0" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function ReportButton({ className, onNavigate }: { className?: string; onNavigate?: () => void }) {
  return (
    <Link
      href="/incidents/new"
      onClick={onNavigate}
      className={cn(
        "flex items-center justify-center gap-2 rounded-md bg-accent px-3 py-2.5 text-[13px] font-medium text-white shadow-[0_1px_3px_rgba(0,0,0,0.3)] transition-colors hover:bg-accent-strong",
        className,
      )}
    >
      <Mic size={15} />
      Report incident
    </Link>
  );
}

export function Sidebar() {
  return (
    <aside className="hidden w-60 shrink-0 flex-col bg-navy md:flex">
      <div className="flex items-center gap-2.5 px-5 pb-5 pt-6">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-accent text-white">
          <Boxes size={17} />
        </div>
        <div>
          <p className="text-sm font-semibold leading-tight text-white">{APP_NAME}</p>
          <p className="text-[10px] uppercase tracking-[0.14em] leading-tight text-navy-muted">
            {APP_TAGLINE}
          </p>
        </div>
      </div>
      <div className="px-3 pb-5">
        <ReportButton />
      </div>
      <NavLinks layout="rail" />
      <div className="mt-auto border-t border-navy-line px-5 py-4 text-[11px] leading-relaxed text-navy-muted">
        <p className="font-mono text-[10px] uppercase tracking-widest text-navy-text/70">Factory</p>
        <p className="mt-1 text-navy-text">Shree Balaji Precision</p>
        <p>Bhosari, Pune · A shift</p>
      </div>
    </aside>
  );
}

export function MobileNav() {
  return (
    <div className="border-b border-line bg-navy md:hidden">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-accent text-white">
            <Boxes size={15} />
          </div>
          <p className="text-sm font-semibold text-white">{APP_NAME}</p>
        </div>
      </div>
      <div className="px-4 pb-3">
        <ReportButton className="w-full" />
      </div>
      <NavLinks layout="pills" />
    </div>
  );
}
