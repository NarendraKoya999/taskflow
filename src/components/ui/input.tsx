import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const fieldClasses = "w-full rounded-xl border border-slate-400 bg-white px-3 py-2.5 text-base text-slate-900 placeholder:text-slate-500 disabled:opacity-60 aria-invalid:border-red-700";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input {...props} className={cn(fieldClasses, "min-h-11", className)} />;
}
