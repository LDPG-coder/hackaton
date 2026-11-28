import * as React from "react";
import { cn } from "./cn";

export type ButtonVariant = "default" | "secondary" | "outline" | "ghost";
export type ButtonSize = "default" | "sm" | "lg";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  default:
    "bg-emerald-500 text-zinc-950 shadow-sm hover:bg-emerald-400 active:bg-emerald-500/90",
  secondary:
    "border border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-emerald-500/50 hover:bg-zinc-800",
  outline:
    "border border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900 hover:text-white",
  ghost: "text-zinc-300 hover:bg-zinc-800/70 hover:text-white",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  default: "min-h-[44px] px-4 py-2 text-sm",
  sm: "min-h-[44px] px-3 py-1.5 text-xs",
  lg: "min-h-[48px] px-5 py-3 text-sm",
};

export function buttonClasses(
  variant: ButtonVariant = "default",
  size: ButtonSize = "default",
  className?: string
): string {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 disabled:pointer-events-none disabled:opacity-50",
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[size],
    className
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "default",
  size = "default",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses(variant, size, className)}
      {...props}
    />
  );
}

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-zinc-800/90 bg-zinc-900/70 text-zinc-100 shadow-sm",
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1.5 p-5", className)} {...props} />;
}

export function CardTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn("text-lg font-semibold tracking-tight text-white [text-wrap:balance]", className)}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn("text-sm text-zinc-400 [text-wrap:pretty]", className)} {...props} />
  );
}

export function CardContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 pb-5", className)} {...props} />;
}

export function CardFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex items-center border-t border-zinc-800/80 px-5 py-4", className)}
      {...props}
    />
  );
}

export type BadgeVariant = "emerald" | "violet" | "amber" | "destructive" | "neutral";

const BADGE_VARIANTS: Record<BadgeVariant, string> = {
  emerald: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  violet: "border-violet-500/40 bg-violet-500/15 text-violet-300",
  amber: "border-amber-400/40 bg-amber-400/10 text-amber-300",
  destructive: "border-red-500/40 bg-red-500/15 text-red-300",
  neutral: "border-zinc-700 bg-zinc-900 text-zinc-300",
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({ variant = "neutral", className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold [forced-colors:border]",
        BADGE_VARIANTS[variant],
        className
      )}
      {...props}
    />
  );
}

export type AlertVariant = "default" | "destructive";

export function Alert({
  variant = "default",
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { variant?: AlertVariant }) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-5 text-sm",
        variant === "destructive"
          ? "border-red-500/40 bg-red-500/10 text-red-200"
          : "border-zinc-800 bg-zinc-900/70 text-zinc-300",
        className
      )}
      {...props}
    />
  );
}

export function Separator({ className }: { className?: string }) {
  return <div role="separator" className={cn("h-px w-full bg-zinc-800/80", className)} />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-zinc-800/60", className)} />;
}
