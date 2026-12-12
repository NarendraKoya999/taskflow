import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function buttonClasses(variant: "primary" | "secondary" | "ghost" = "primary", className?: string) {
  return cn("inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60",
    { primary: "bg-primary-action text-white hover:bg-indigo-800", secondary: "border border-slate-300 bg-white text-slate-900 hover:bg-slate-100", ghost: "text-slate-700 hover:bg-slate-100" }[variant], className);
}

export function Button({ variant = "primary", className, type = "button", ...props }: ComponentProps<"button"> & { variant?: "primary" | "secondary" | "ghost" }) {
  return <button {...props} type={type} className={buttonClasses(variant, className)} />;
}
