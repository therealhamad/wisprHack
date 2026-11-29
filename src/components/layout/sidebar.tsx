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

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-1 flex-col gap-0.5 px-3">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
              active
                ? "bg-accent-soft font-medium text-accent"
                : "text-muted hover:bg-unknown-soft hover:text-foreground",
            )}
          >
            <Icon size={16} strokeWidth={2} />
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
        "flex items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent/90",
        className,
      )}
    >
      <Mic size={16} />
      Report incident
    </Link>
  );
}

export function Sidebar() {
  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-surface md:flex">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white">
          <Boxes size={17} />
        </div>
        <div>
          <p className="text-sm font-semibold leading-tight">{APP_NAME}</p>
          <p className="text-[11px] text-faint leading-tight">{APP_TAGLINE}</p>
        </div>
      </div>
      <div className="px-3 pb-4">
        <ReportButton />
      </div>
      <NavLinks />
      <div className="border-t border-line px-5 py-4 text-[11px] text-faint">
        Shree Balaji Precision
        <br />
        Bhosari, Pune
      </div>
    </aside>
  );
}

export function MobileNav() {
  return (
    <div className="border-b border-line bg-surface md:hidden">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-accent text-white">
            <Boxes size={15} />
          </div>
          <p className="text-sm font-semibold">{APP_NAME}</p>
        </div>
      </div>
      <div className="px-4 pb-3">
        <ReportButton className="w-full" />
      </div>
      <div className="flex gap-1 overflow-x-auto px-3 pb-2">
        {NAV.map(({ href, label }) => (
          <NavLinkPill key={href} href={href} label={label} />
        ))}
      </div>
    </div>
  );
}

function NavLinkPill({ href, label }: { href: string; label: string }) {
  const pathname = usePathname();
  const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
  return (
    <Link
      href={href}
      className={cn(
        "whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
        active ? "bg-accent-soft text-accent" : "text-muted hover:bg-unknown-soft",
      )}
    >
      {label}
    </Link>
  );
}
