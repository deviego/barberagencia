"use client";

import { useMemo, useState } from "react";
import { Play } from "lucide-react";

type Props = {
  /** URL http(s) de mp4/webm ou YouTube. Vazio = não renderiza. */
  url: string;
};

function safeHttpUrl(raw: string): string {
  const value = raw.trim();
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return url.toString();
  } catch {
    return "";
  }
}

function youtubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
      return /^[\w-]{11}$/.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      if (parsed.pathname === "/watch") {
        const id = parsed.searchParams.get("v") ?? "";
        return /^[\w-]{11}$/.test(id) ? id : null;
      }
      const parts = parsed.pathname.split("/").filter(Boolean);
      const slot = parts[0] === "embed" || parts[0] === "shorts" ? parts[1] : "";
      return slot && /^[\w-]{11}$/.test(slot) ? slot : null;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Poster com botão de play. Sem URL válida, não mostra nada (não deixa player quebrado).
 * O iframe ou o arquivo só carrega depois do clique.
 */
export function DemoVideo({ url }: Props) {
  const src = useMemo(() => safeHttpUrl(url), [url]);
  const yt = useMemo(() => (src ? youtubeId(src) : null), [src]);
  const [playing, setPlaying] = useState(false);

  if (!src) return null;

  return (
    <section aria-label="Demonstração" className="mx-auto mt-10 w-full max-w-[880px] px-5 sm:px-10">
      <div className="overflow-hidden rounded-[28px] border border-border bg-[#0a0a09] shadow-lg">
        {playing ? (
          yt ? (
            <iframe
              className="aspect-video w-full"
              src={`https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0`}
              title="Demonstração da fila e da agenda"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <video className="aspect-video w-full" src={src} controls autoPlay playsInline preload="none" />
          )
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            className="relative flex aspect-video w-full items-center justify-center text-white"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-accent text-text-inverse shadow-lg">
              <Play size={28} fill="currentColor" aria-hidden />
            </span>
            <span className="absolute bottom-4 left-4 right-4 text-left text-[14px] font-semibold sm:bottom-6 sm:left-6">
              Ver a fila e a agenda
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
