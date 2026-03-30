import type { ReactNode } from "react";

type OnboardingHintProps = {
  children: ReactNode;
  className?: string;
};

export default function OnboardingHint({
  children,
  className = "",
}: OnboardingHintProps) {
  return (
    <div
      className={`onboarding-hint pointer-events-none max-w-[240px] rounded-2xl border border-white/10 bg-slate-950/88 px-3 py-2 text-[11px] font-medium leading-5 text-slate-200 shadow-[0_16px_32px_rgba(2,6,23,0.34)] backdrop-blur-xl ${className}`}
      role="note"
      aria-live="polite"
    >
      {children}
    </div>
  );
}
