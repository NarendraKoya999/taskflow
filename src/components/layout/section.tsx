import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { Container } from "./container";

export function Section({ className, children, ...props }: ComponentProps<"section">) {
  return <section {...props} className={cn("py-16 sm:py-20 lg:py-24", className)}><Container>{children}</Container></section>;
}
