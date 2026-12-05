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
        "inline-flex h-6 w-11 flex-shrink-0 items-center rounded-pill p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-60",
        on ? "bg-accent justify-end" : "bg-n-700 justify-start ring-1 ring-inset ring-n-400"
      )}
    >
      <span
        className={cn(
          "block h-4 w-4 rounded-full shadow-sm transition-colors",
          on ? "bg-text-inverse" : "bg-text"
        )}
      />
    </button>
  );
}
