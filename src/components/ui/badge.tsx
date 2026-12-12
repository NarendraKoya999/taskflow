import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Badge({ className, tone = "neutral", ...props }: ComponentProps<"span"> & { tone?: "neutral" | "success" | "accent" | "error" }) {
  return <span {...props} className={cn("inline-flex rounded-full px-3 py-1 text-xs font-semibold",
    { neutral: "bg-slate-100 text-slate-700", success: "bg-green-100 text-green-800", accent: "bg-indigo-100 text-indigo-800", error: "bg-red-100 text-red-800" }[tone], className)} />;
}
