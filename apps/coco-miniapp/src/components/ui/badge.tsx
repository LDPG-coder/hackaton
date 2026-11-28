import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition",
  {
    variants: {
      variant: {
        default: "border-[#00AF71]/40 bg-[#00AF71]/15 text-[#00AF71]",
        secondary: "border-[#333333] bg-[#2A2A2A] text-[#A3A3A3]",
        warning: "border-amber-500/40 bg-amber-500/15 text-amber-300",
        destructive: "border-red-500/40 bg-red-500/15 text-red-300",
        solid: "border-transparent bg-[#00AF71] text-[#181818]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
