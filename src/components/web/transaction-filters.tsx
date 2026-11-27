"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useCallback, useTransition, useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";

const TYPES = ["SENT", "PAYBILL", "AIRTIME", "WITHDRAWAL"];

type Category = { id: string; name: string };

/* ── Minimal custom select ─────────────────────────────────────────────── */

type SelectOption = { value: string; label: string };

function CustomSelect({
  value,
  onChange,
  options,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  options: SelectOption[];
  placeholder: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "h-9 pl-3 pr-8 rounded-lg bg-card border text-sm transition-colors flex items-center gap-2 min-w-[130px]",
          open
            ? "border-primary/50 ring-1 ring-primary/50"
            : "border-border/60 hover:border-border",
          value ? "text-foreground" : "text-muted-foreground",
        )}
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <svg
          viewBox="0 0 20 20"
          fill="currentColor"
          className={cn(
            "w-3.5 h-3.5 text-muted-foreground absolute right-2.5 transition-transform",
            open && "rotate-180",
          )}
        >
          <path
            fillRule="evenodd"
            d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {open && (
        <div className="absolute z-50 top-full mt-1 left-0 min-w-full bg-card border border-border/60 rounded-lg shadow-lg overflow-hidden">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => {
                onChange(o.value);
                setOpen(false);
              }}
              className={cn(
                "w-full text-left px-3 py-2 text-sm transition-colors",
                o.value === value
                  ? "bg-primary/15 text-primary font-medium"
                  : "text-foreground hover:bg-accent",
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Main filters component ────────────────────────────────────────────── */

export function TransactionFilters({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const current = {
    search: searchParams.get("search") ?? "",
    type: searchParams.get("type") ?? "",
    category: searchParams.get("category") ?? "",
  };

  const update = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
      startTransition(() => {
        router.push(`${pathname}?${params.toString()}`);
      });
    },
    [router, pathname, searchParams],
  );

  const hasFilters = current.search || current.type || current.category;

  const typeOptions: SelectOption[] = [
    { value: "", label: "All types" },
    ...TYPES.map((t) => ({ value: t, label: t })),
  ];

  const categoryOptions: SelectOption[] = [
    { value: "", label: "All categories" },
    { value: "uncategorized", label: "Uncategorized" },
    ...categories.map((c) => ({ value: c.id, label: c.name })),
  ];

  return (
    <div className="flex flex-wrap items-center gap-3">
      {/* Search */}
      <div className="relative flex-1 min-w-[200px] max-w-sm">
        <svg
          viewBox="0 0 20 20"
          fill="currentColor"
          className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none"
        >
          <path
            fillRule="evenodd"
            d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.452 4.391l3.328 3.329a.75.75 0 1 1-1.06 1.06l-3.329-3.328A7 7 0 0 1 2 9Z"
            clipRule="evenodd"
          />
        </svg>
        <input
          type="text"
          placeholder="Search counterparty…"
          defaultValue={current.search}
          onChange={(e) => update("search", e.target.value)}
          className="w-full h-9 pl-9 pr-3 rounded-lg bg-card border border-border/60 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/50 focus:border-primary/50 transition-colors"
        />
      </div>

      {/* Type filter */}
      <CustomSelect
        value={current.type}
        onChange={(v) => update("type", v)}
        options={typeOptions}
        placeholder="All types"
      />

      {/* Category filter */}
      <CustomSelect
        value={current.category}
        onChange={(v) => update("category", v)}
        options={categoryOptions}
        placeholder="All categories"
      />

      {/* Clear */}
      {hasFilters && (
        <button
          onClick={() => {
            startTransition(() => router.push(pathname));
          }}
          className="h-9 px-3 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
        >
          Clear
        </button>
      )}

      {isPending && (
        <span className="text-xs text-muted-foreground">Loading…</span>
      )}
    </div>
  );
}
