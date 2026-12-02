import { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";

export interface MetricCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: ReactNode;
  trend?: {
    direction: "up" | "down" | "neutral";
    value: string;
  };
  accentColor?: string;
}

export function MetricCard({
  label,
  value,
  sublabel,
  icon,
  trend,
  accentColor,
}: MetricCardProps) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-panel transition-shadow hover:shadow-card flex flex-col justify-between relative overflow-hidden">
      {accentColor && (
        <div
          className="absolute top-0 left-0 right-0 h-1"
          style={{ backgroundColor: accentColor }}
        />
      )}
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </span>
        {icon && <div className="text-slate-400 dark:text-slate-500">{icon}</div>}
      </div>
      <div>
        <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-50 tabular-nums tracking-tight">
          {value}
        </div>
        <div className="flex items-center gap-2 mt-1.5">
          {trend && (
            <span
              className={`inline-flex items-center text-xs font-bold ${
                trend.direction === "up"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : trend.direction === "down"
                  ? "text-red-600 dark:text-red-400"
                  : "text-slate-500"
              }`}
            >
              {trend.direction === "up" && <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />}
              {trend.direction === "down" && <ArrowDownRight className="w-3.5 h-3.5 mr-0.5" />}
              {trend.value}
            </span>
          )}
          {sublabel && (
            <span className="text-xs text-slate-500 dark:text-slate-400">{sublabel}</span>
          )}
        </div>
      </div>
    </div>
  );
}
