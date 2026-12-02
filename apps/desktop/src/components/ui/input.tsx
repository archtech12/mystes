import { InputHTMLAttributes, forwardRef, ReactNode } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  required?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      hint,
      error,
      leftIcon,
      rightIcon,
      required,
      className = "",
      id,
      ...props
    },
    ref,
  ) => {
    const inputId = id ?? label?.toLowerCase().replace(/\s+/g, "-");
    const isNumericInput =
      props.type === "number" || props.inputMode === "decimal" || props.inputMode === "numeric";

    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between"
          >
            <span>
              {label}
              {required && <span className="text-red-500 ml-1">*</span>}
            </span>
            {required && <span className="text-[10px] text-slate-400 font-normal">Required</span>}
          </label>
        )}
        <div className="relative flex items-center w-full">
          {leftIcon && (
            <div className="absolute left-3 text-slate-400 pointer-events-none flex items-center">
              {leftIcon}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            className={`w-full bg-slate-50 dark:bg-slate-800/60 border ${
              error
                ? "border-red-400 focus:border-red-500 focus:ring-red-500/20"
                : "border-slate-200 dark:border-slate-700 focus:border-brand-500 focus:ring-brand-500/20"
            } text-slate-900 dark:text-slate-100 text-sm rounded-lg py-2 px-3 focus:outline-none focus:ring-2 transition-all placeholder:text-slate-400 disabled:opacity-50 disabled:bg-slate-100 dark:disabled:bg-slate-900 ${
              leftIcon ? "pl-9" : ""
            } ${rightIcon ? "pr-9" : ""} ${className}`}
            {...props}
            onFocus={(e) => {
              if (isNumericInput) e.currentTarget.select();
              props.onFocus?.(e);
            }}
            onDoubleClick={(e) => {
              if (isNumericInput) e.currentTarget.select();
              props.onDoubleClick?.(e);
            }}
          />
          {rightIcon && (
            <div className="absolute right-3 text-slate-400 flex items-center">
              {rightIcon}
            </div>
          )}
        </div>
        {error && <p className="text-xs text-red-600 dark:text-red-400 m-0">{error}</p>}
        {hint && !error && (
          <p className="text-xs text-slate-500 dark:text-slate-400 m-0">{hint}</p>
        )}
      </div>
    );
  },
);
Input.displayName = "Input";
