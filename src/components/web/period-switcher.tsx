import Link from "next/link";
import { cn } from "@/lib/utils";

const DASHBOARD_PERIODS = [
  { value: "today", label: "Today" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
];

const INSIGHTS_PERIODS = [
  ...DASHBOARD_PERIODS,
  { value: "all", label: "All time" },
];

export function PeriodSwitcher({
  current,
  basePath = "/dashboard",
}: {
  current: string;
  basePath?: string;
}) {
  const periods =
    basePath === "/insights" ? INSIGHTS_PERIODS : DASHBOARD_PERIODS;

  return (
    <div className="flex items-center gap-1 bg-muted/50 border border-border/60 rounded-lg p-0.5 overflow-x-auto no-scrollbar shrink-0 max-w-[calc(100vw-8rem)] sm:max-w-none">
      {periods.map((p) => (
        <Link
          key={p.value}
          href={`${basePath}?period=${p.value}`}
          className={cn(
            "inline-flex items-center justify-center rounded-md text-xs font-medium h-7 px-2.5 transition-all whitespace-nowrap",
            p.value === current
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {p.label}
        </Link>
      ))}
    </div>
  );
}
