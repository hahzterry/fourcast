import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center text-[2rem] leading-none",
        className
      )}
      aria-hidden="true"
    >
      💸
    </span>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-[1.6rem] leading-none font-bold tracking-[-0.035em]">
        MON<span className="text-primary">YUNY</span>
      </span>
    </span>
  );
}
