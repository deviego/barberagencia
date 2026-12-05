"use client";

import type { CSSProperties, ReactNode, MouseEvent } from "react";
import { trackMetaLead } from "@/features/landing/components/meta-pixel";

type Props = {
  href: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  /** Nome do CTA no Pixel (content_name), para filtrar no Gerenciador de Eventos. */
  contentName?: string;
};

/**
 * Link do WhatsApp comercial que dispara Lead no Meta Pixel no clique.
 * A campanha otimiza para Lead; PageView sozinho não basta.
 */
export function WhatsAppCta({ href, className, style, children, contentName = "whatsapp" }: Props) {
  function onClick(_e: MouseEvent<HTMLAnchorElement>) {
    trackMetaLead(contentName);
  }

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} style={style} onClick={onClick}>
      {children}
    </a>
  );
}
