"use client";

import { useEffect, useState } from "react";

type Toast = { id: number; message: string };

let nextId = 1;
const listeners = new Set<(toast: Toast) => void>();

/** Mensagem já em português para o balcão; esconde erro cru do banco. */
export function userFacingError(error: string | undefined, fallback: string) {
  const msg = (error ?? "").trim();
  if (!msg) return fallback;
  if (/duplicate key|violates|syntax error|permission denied|JWT|PGRST|fetch failed|column |relation /i.test(msg)) {
    return fallback;
  }
  return msg;
}

export function showErrorToast(message: string) {
  const toast = { id: nextId++, message };
  listeners.forEach((listener) => listener(toast));
}

/** Avisos de erro no canto. Montar uma vez no layout do painel. */
export function ErrorToastHost() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    const timers: number[] = [];
    const listen = (toast: Toast) => {
      setToasts((current) => [...current, toast]);
      timers.push(
        window.setTimeout(() => {
          setToasts((current) => current.filter((item) => item.id !== toast.id));
        }, 5000)
      );
    };
    listeners.add(listen);
    return () => {
      listeners.delete(listen);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-toast flex w-[min(100%-2rem,22rem)] flex-col gap-2"
      aria-label="Avisos"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="alert"
          className="pointer-events-auto rounded-lg border border-danger bg-danger-bg px-4 py-3 text-body text-danger-strong shadow-lg"
        >
          {toast.message}
        </div>
      ))}
    </div>
  );
}
