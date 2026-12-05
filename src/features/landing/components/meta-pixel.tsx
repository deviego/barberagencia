import Script from "next/script";

/** Meta Pixel da landing (barberagencia.com). Só na página de marketing. */
export const META_PIXEL_ID = "1704007364416724";

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

/**
 * Dispara o evento padrão Lead no Pixel (campanhas otimizadas para Lead).
 * Seguro chamar sem Pixel carregado: não faz nada.
 */
export function trackMetaLead(contentName?: string) {
  if (typeof window === "undefined") return;
  window.fbq?.("track", "Lead", contentName ? { content_name: contentName } : undefined);
}

const INIT = `
!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${META_PIXEL_ID}');
fbq('track', 'PageView');
`;

export function MetaPixel() {
  return (
    <>
      <Script id="meta-pixel" strategy="afterInteractive">
        {INIT}
      </Script>
      <noscript>
        {/* eslint-disable-next-line @next/next/no-img-element -- pixel 1x1 exigido pelo Meta */}
        <img
          height={1}
          width={1}
          style={{ display: "none" }}
          src={`https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1`}
          alt=""
        />
      </noscript>
    </>
  );
}
