"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useCallback } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { CATEGORY_LABELS } from "@/config/domain";

interface Props {
  categories: string[];
  statuses: string[];
  priorities: string[];
}

export function IncidentFiltersBar({ categories, statuses, priorities }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const setParam = useCallback(
    (key: string, value: string | null) => {
      const next = new URLSearchParams(params.toString());
      if (value) next.set(key, value);
      else next.delete(key);
      router.push(`${pathname}?${next.toString()}`);
    },
    [params, pathname, router],
  );

  const active = params.get("category") ?? params.get("status") ?? params.get("priority");

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <FilterGroup
        label="Category"
        value={params.get("category")}
        options={categories.map((c) => ({ value: c, label: CATEGORY_LABELS[c as keyof typeof CATEGORY_LABELS] ?? c }))}
        onChange={(v) => setParam("category", v)}
      />
      <FilterGroup
        label="Status"
        value={params.get("status")}
        options={statuses.map((s) => ({ value: s, label: s.replace(/_/g, " ").toLowerCase() }))}
        onChange={(v) => setParam("status", v)}
      />
      <FilterGroup
        label="Priority"
        value={params.get("priority")}
        options={priorities.map((p) => ({ value: p, label: p.toLowerCase() }))}
        onChange={(v) => setParam("priority", v)}
      />
      <FilterGroup
        label="Sort"
        value={params.get("sort") ?? "newest"}
        options={[
          { value: "newest", label: "newest" },
          { value: "priority", label: "priority" },
        ]}
        onChange={(v) => setParam("sort", v === "newest" ? null : v)}
      />
      {active ? (
        <button
          onClick={() => router.push(pathname)}
          className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs text-muted hover:bg-unknown-soft"
        >
          <X size={11} /> clear filters
        </button>
      ) : null}
    </div>
  );
}

function FilterGroup({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | null;
  options: { value: string; label: string }[];
  onChange: (value: string | null) => void;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-faint">{label}</span>
      <div className="flex gap-1">
        {options.map((o) => (
          <button
            key={o.value}
            onClick={() => onChange(value === o.value ? null : o.value)}
            className={cn(
              "rounded-full border px-2.5 py-1 text-xs transition-colors",
              value === o.value
                ? "border-accent bg-accent-soft font-medium text-accent"
                : "border-line text-muted hover:bg-unknown-soft",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
