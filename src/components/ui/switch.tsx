"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** Sem `checked`, o estado fica aqui dentro (como antes). Com `checked`, quem usa controla. */
export function Switch({
  defaultChecked = false,
  checked,
  onChange,
  disabled = false,
  ...aria
}: {
  defaultChecked?: boolean;
  checked?: boolean;
  onChange?: (v: boolean) => void;
  disabled?: boolean;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
}) {
  const [inner, setInner] = useState(defaultChecked);
  const on = checked ?? inner;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      {...aria}
      onClick={() => {
        const v = !on;
        if (checked === undefined) setInner(v);
        onChange?.(v);
      }}
      className={cn(
        "relative h-7 w-12 flex-shrink-0 rounded-pill border-2 transition-colors disabled:cursor-not-allowed disabled:opacity-60",
        on
          ? "border-accent bg-accent shadow-[0_0_0_1px_var(--bb-accent)]"
          : "border-text-muted bg-elevated"
      )}
    >
      <span
        className={cn(
          "absolute top-1 h-5 w-5 rounded-full shadow-sm transition-all",
          on ? "left-6 bg-text-inverse" : "left-1 bg-text"
        )}
      />
    </button>
  );
}
