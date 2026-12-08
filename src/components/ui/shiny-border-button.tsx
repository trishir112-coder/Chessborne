import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ShinyBorderButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  wrapperClassName?: string;
}

export function ShinyBorderButton({
  children,
  className,
  wrapperClassName,
  type = "button",
  ...props
}: ShinyBorderButtonProps) {
  return (
    <span
      className={cn(
        "shiny-border-wrap relative inline-flex shrink-0 overflow-hidden rounded-full p-[1px]",
        wrapperClassName,
      )}
    >
      <button
        type={type}
        className={cn(
          "relative z-10 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0a0a0a] px-7 py-3 text-sm font-medium text-white transition-colors duration-200 hover:bg-[#111115] disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        style={{ transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)" }}
        {...props}
      >
        {children}
      </button>
    </span>
  );
}

export default ShinyBorderButton;
