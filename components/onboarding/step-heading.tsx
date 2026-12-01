import type { ReactNode } from "react";

export function StepHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div>
      <h1 className="m-0 text-[22px] font-semibold tracking-[-0.02em] md:text-[24px]">{title}</h1>
      {children && <p className="m-0 mt-1.5 text-ink-3">{children}</p>}
    </div>
  );
}
