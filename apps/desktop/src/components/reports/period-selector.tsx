import React from "react";
import { Calendar, Clock, Sparkles } from "lucide-react";
import { Badge } from "../ui";

export type Period = "today" | "yesterday" | "week" | "month" | "custom";

export const PERIOD_OPTIONS: { id: Period; label: string; description: string }[] = [
  { id: "today", label: "Today", description: "Today's register activity" },
  { id: "yesterday", label: "Yesterday", description: "Previous business day" },
  { id: "week", label: "This Week", description: "Current calendar week" },
  { id: "month", label: "This Month", description: "Current calendar month" },
  { id: "custom", label: "Custom Range", description: "Specific date interval" },
];

interface PeriodSelectorProps {
  period: Period;
  onChange: (p: Period) => void;
  fromDate: string;
  toDate: string;
  onFromChange: (d: string) => void;
  onToChange: (d: string) => void;
  activeFromDate?: string;
  activeToDate?: string;
}

export function PeriodSelector({
  period,
  onChange,
  fromDate,
  toDate,
  onFromChange,
  onToChange,
  activeFromDate,
  activeToDate,
}: PeriodSelectorProps) {
  const setQuickRange = (daysAgo: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - daysAgo);
    onFromChange(start.toISOString().split("T")[0]);
    onToChange(end.toISOString().split("T")[0]);
    onChange("custom");
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Period Pills */}
        <div className="inline-flex items-center gap-1.5 p-1 bg-surface-100 dark:bg-surface-800/80 rounded-xl border border-surface-200 dark:border-surface-700/60">
          {PERIOD_OPTIONS.map((opt) => {
            const isActive = period === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold tracking-wide transition-all duration-150 cursor-pointer ${
                  isActive
                    ? "bg-brand-600 text-white shadow-sm font-bold"
                    : "text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 hover:bg-surface-200/60 dark:hover:bg-surface-700/50"
                }`}
                title={opt.description}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Server Active Date Range Badge */}
        {activeFromDate && activeToDate && (
          <div className="flex items-center gap-2 text-xs text-surface-500 dark:text-surface-400">
            <Clock size={13} className="text-brand-500" />
            <span>Active Range:</span>
            <Badge variant="neutral" className="font-mono text-xs tabular-nums">
              {activeFromDate} → {activeToDate}
            </Badge>
          </div>
        )}
      </div>

      {/* Custom Date Range Picker */}
      {period === "custom" && (
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-surface-200/80 dark:border-surface-800 animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <Calendar size={15} className="text-surface-400" />
            <span className="text-xs font-medium text-surface-600 dark:text-surface-300">Date Range:</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-700 rounded-lg px-2.5 py-1 shadow-2xs">
              <span className="text-2xs uppercase tracking-wider text-surface-400 font-bold">From</span>
              <input
                type="date"
                aria-label="Start date"
                value={fromDate}
                onChange={(e) => onFromChange(e.target.value)}
                className="text-xs bg-transparent text-surface-800 dark:text-surface-200 focus:outline-hidden font-medium"
              />
            </div>

            <span className="text-surface-400 text-xs">→</span>

            <div className="flex items-center gap-1.5 bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-700 rounded-lg px-2.5 py-1 shadow-2xs">
              <span className="text-2xs uppercase tracking-wider text-surface-400 font-bold">To</span>
              <input
                type="date"
                aria-label="End date"
                value={toDate}
                onChange={(e) => onToChange(e.target.value)}
                className="text-xs bg-transparent text-surface-800 dark:text-surface-200 focus:outline-hidden font-medium"
              />
            </div>
          </div>

          {/* Quick preset shortcuts */}
          <div className="flex items-center gap-1.5 ml-auto text-2xs">
            <span className="text-surface-400">Presets:</span>
            <button
              type="button"
              onClick={() => setQuickRange(7)}
              className="px-2 py-0.5 rounded-md bg-surface-100 hover:bg-surface-200 dark:bg-surface-800 dark:hover:bg-surface-700 text-surface-700 dark:text-surface-300 font-medium transition cursor-pointer"
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => setQuickRange(30)}
              className="px-2 py-0.5 rounded-md bg-surface-100 hover:bg-surface-200 dark:bg-surface-800 dark:hover:bg-surface-700 text-surface-700 dark:text-surface-300 font-medium transition cursor-pointer"
            >
              Last 30 Days
            </button>
            <button
              type="button"
              onClick={() => setQuickRange(90)}
              className="px-2 py-0.5 rounded-md bg-surface-100 hover:bg-surface-200 dark:bg-surface-800 dark:hover:bg-surface-700 text-surface-700 dark:text-surface-300 font-medium transition cursor-pointer"
            >
              Last Quarter
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
