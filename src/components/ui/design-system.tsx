import React from "react";

export function InstaPilotLogo({
  size = "md",
  showWordmark = true,
}: {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
}) {
  const boxSize =
    size === "sm" ? "w-7 h-7 rounded-lg" : size === "lg" ? "w-10 h-10 rounded-xl" : "w-8 h-8 rounded-lg";
  const textSize =
    size === "sm" ? "text-base" : size === "lg" ? "text-xl" : "text-lg";

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`${boxSize} ip-brand-gradient flex items-center justify-center text-white font-bold shadow-xs shrink-0`}
        aria-hidden="true"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
        </svg>
      </span>
      {showWordmark && (
        <span className={`${textSize} font-semibold tracking-tight text-[var(--ip-text)]`}>
          InstaPilot
        </span>
      )}
    </span>
  );
}

type ButtonVariant = "primary" | "secondary" | "destructive" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  className = "",
  disabled,
  children,
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#833AB4]/40 disabled:opacity-50 disabled:pointer-events-none cursor-pointer";

  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-[#833AB4] text-white hover:bg-[#712F9D] active:bg-[#622889] shadow-xs",
    secondary:
      "bg-[var(--ip-surface)] text-[var(--ip-text)] border border-[var(--ip-border)] hover:bg-[var(--ip-bg-secondary)]",
    destructive:
      "bg-[#DC2626] text-white hover:bg-[#B91C1C]",
    ghost:
      "bg-transparent text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)] hover:bg-[var(--ip-bg-secondary)]",
  };

  const sizes: Record<ButtonSize, string> = {
    sm: "h-8 px-3 text-xs",
    md: "h-9 px-4 text-sm",
    lg: "h-10 px-5 text-sm",
  };

  return (
    <button
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading && (
        <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
      )}
      {children}
    </button>
  );
}

export function Card({
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-xl shadow-[0_1px_2px_rgba(32,33,42,0.04)] ${className}`}
    >
      {children}
    </div>
  );
}

type BadgeVariant = "default" | "ai" | "success" | "warning" | "error" | "info";

export function Badge({
  variant = "default",
  className = "",
  children,
}: {
  variant?: BadgeVariant;
  className?: string;
  children: React.ReactNode;
}) {
  const styles: Record<BadgeVariant, string> = {
    default:
      "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] border border-[var(--ip-border)]",
    ai: "bg-[var(--ip-lavender)] text-[#833AB4] dark:text-[#D8B4FE] border border-[#833AB4]/20",
    success:
      "bg-emerald-50 text-[#16A34A] border border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50",
    warning:
      "bg-amber-50 text-[#D97706] border border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50",
    error:
      "bg-rose-50 text-[#DC2626] border border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/50",
    info: "bg-blue-50 text-[#2563EB] border border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/50",
  };

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${styles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Input({
  className = "",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`w-full h-9 px-3 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] text-sm text-[var(--ip-text)] placeholder:text-[var(--ip-text-muted)] focus:outline-none focus:border-[#833AB4] focus:ring-2 focus:ring-[#833AB4]/15 transition-colors ${className}`}
      {...props}
    />
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[var(--ip-divider)]">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--ip-text)]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-[var(--ip-text-secondary)]">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2.5 flex-wrap">{actions}</div>}
    </div>
  );
}

export function Skeleton({ className = "h-4 w-full" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-md bg-[var(--ip-bg-secondary)] border border-[var(--ip-divider)] ${className}`}
    />
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-[var(--ip-border)] rounded-xl bg-[var(--ip-bg-secondary)]/50">
      {icon && (
        <div className="w-11 h-11 rounded-full bg-[var(--ip-lavender)] text-[#833AB4] flex items-center justify-center mb-3">
          {icon}
        </div>
      )}
      <h3 className="text-sm font-semibold text-[var(--ip-text)]">{title}</h3>
      <p className="mt-1 text-xs text-[var(--ip-text-secondary)] max-w-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
