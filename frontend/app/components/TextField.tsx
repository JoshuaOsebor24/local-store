"use client";

import type { HTMLInputTypeAttribute, ReactNode } from "react";

const shellClassName =
  "group flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-950/75 px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] transition-[border-color,box-shadow,background-color] duration-200 focus-within:border-sky-400/70 focus-within:bg-slate-950 focus-within:shadow-[0_0_0_4px_rgba(56,189,248,0.12)]";

const inputClassName =
  "w-full bg-transparent text-[16px] font-medium text-slate-100 outline-none placeholder:text-slate-500";

type TextFieldProps = {
  autoCapitalize?: string;
  autoComplete?: string;
  autoFocus?: boolean;
  containerClassName?: string;
  disabled?: boolean;
  enterKeyHint?: React.HTMLAttributes<HTMLInputElement>["enterKeyHint"];
  error?: string;
  hideLabel?: boolean;
  id: string;
  icon?: ReactNode;
  inputClassName?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  label: string;
  labelClassName?: string;
  onChange: (value: string) => void;
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  placeholder?: string;
  shellClassName?: string;
  spellCheck?: boolean;
  trailing?: ReactNode;
  type?: HTMLInputTypeAttribute;
  value: string;
};

export default function TextField({
  autoCapitalize,
  autoComplete,
  autoFocus = false,
  containerClassName,
  disabled = false,
  enterKeyHint,
  error,
  hideLabel = false,
  icon,
  id,
  inputClassName: inputClassNameOverride,
  inputMode,
  label,
  labelClassName,
  onBlur,
  onChange,
  onKeyDown,
  placeholder,
  shellClassName: shellClassNameOverride,
  spellCheck,
  trailing,
  type = "text",
  value,
}: TextFieldProps) {
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={containerClassName || "space-y-2"}>
      <label
        htmlFor={id}
        className={[
          hideLabel ? "sr-only" : "text-sm font-medium text-slate-200",
          labelClassName,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {label}
      </label>
      <div
        className={[
          shellClassName,
          error ? "border-rose-400/60 focus-within:border-rose-300 focus-within:shadow-[0_0_0_4px_rgba(251,113,133,0.12)]" : null,
          shellClassNameOverride,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {icon}
        <input
          id={id}
          aria-describedby={errorId}
          aria-invalid={Boolean(error)}
          type={type}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          disabled={disabled}
          enterKeyHint={enterKeyHint}
          inputMode={inputMode}
          placeholder={placeholder}
          spellCheck={spellCheck}
          value={value}
          onBlur={onBlur}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          className={[inputClassName, inputClassNameOverride].filter(Boolean).join(" ")}
        />
        {trailing}
      </div>
      {error ? (
        <p id={errorId} className="text-sm text-rose-300">
          {error}
        </p>
      ) : null}
    </div>
  );
}
