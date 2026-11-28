import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

const alertVariants = cva("rounded-xl border px-3.5 py-2.5 text-xs", {
  variants: {
    variant: {
      default: "border-[#333333] bg-[#181818] text-[#A3A3A3]",
      info: "border-amber-500/35 bg-amber-500/10 text-amber-100",
      success: "border-[#00AF71]/40 bg-[#00AF71]/15 text-[#D1FAE5]",
      destructive: "border-red-500/40 bg-red-500/10 text-red-200",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

export function Alert({ className, variant, ...props }: AlertProps) {
  return <div className={cn(alertVariants({ variant }), className)} {...props} />;
}
