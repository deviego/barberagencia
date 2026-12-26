import type { Metadata } from "next";
import { LandingHeader } from "@/features/landing/components/landing-header";
import { LandingFooter } from "@/features/landing/components/landing-footer";
import { MetaPixel } from "@/features/landing/components/meta-pixel";
import { WhatsAppCta } from "@/features/landing/components/whatsapp-cta";
import { PromoCountdown } from "@/features/landing/components/promo-countdown";
import { Icon } from "@/features/landing/components/icon";
import { QueueVisual } from "@/features/landing/components/landing-mocks";
import { salesWaLink } from "@/features/landing/content";
import { FILA_ANNUAL_OFFER, FILA_PAGE_STEPS, FILA_PROMO_ENDS_AT, filaWaMessage } from "@/features/landing/fila-content";
import { SITE_URL } from "@/features/seo/site";
import "@/features/landing/landing-v2.css";

const TITLE = "Só Fila por R$ 29,90/mês — fila com senha para barbearia | Barber Agência";
const DESCRIPTION =
  "Promoção Só Fila: R$ 29,90/mês no plano anual. Fila por ordem de chegada com QR, totem, posição no celular e painel na TV com som.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/fila` },
  openGraph: { title: TITLE, description: DESCRIPTION, url: `${SITE_URL}/fila`, locale: "pt_BR", type: "website" },
};

const H2 = "m-0 font-display font-black uppercase leading-[0.98] text-[34px] sm:text-[48px]";
const OVERLINE = "text-[12px] font-semibold uppercase tracking-[0.12em] text-accent";
const CTA =
  "inline-flex min-h-[48px] w-full items-center justify-center rounded-md bg-accent px-[26px] py-[15px] text-center text-[15px] font-bold text-text-inverse shadow-lg transition-colors hover:bg-accent-hover sm:w-auto";

/** Página de campanha da fila (Meta ads). Pixel + oferta R$ 29,90. */
export default async function FilaPage({
  searchParams,
}: {
  searchParams: Promise<{ utm_content?: string | string[] }>;
}) {
  const message = filaWaMessage((await searchParams).utm_content);
  const waHref = salesWaLink(message);

  return (
    <div className="min-h-screen overflow-x-clip bg-bg text-text" style={{ fontFamily: "var(--bb-font-ui)" }}>
      <MetaPixel />
      <LandingHeader anchorBase="/" ctaMessage={message} />

      <main>
        <section className="relative overflow-hidden px-5 pt-14 sm:px-10 sm:pt-[88px]">
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: "radial-gradient(ellipse 55% 45% at 50% -5%, var(--bb-accent-wash), transparent 70%)" }}
          />
          <div className="relative mx-auto flex max-w-[900px] flex-col items-center gap-6 text-center">
            <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-pill border border-border bg-surface px-4 py-1.5 text-[13px] text-text-2">
              <strong className="font-bold text-accent">Só Fila</strong>
              <span aria-hidden>·</span>
              <span>
                {FILA_ANNUAL_OFFER.price} <span className="text-text-muted">no anual</span>
              </span>
            </div>
            <div className="w-full max-w-[360px]">
              <PromoCountdown endsAt={FILA_PROMO_ENDS_AT} />
            </div>
            <h1 className="m-0 font-display text-[44px] font-black uppercase leading-[0.95] sm:text-[72px]">
              Fila com senha, <span className="text-accent">igual banco.</span>
            </h1>
            <p className="m-0 max-w-[640px] text-[17px] leading-[1.55] text-text-2 sm:text-[18px]">
              “Falta muito?” O cliente escaneia o QR na parede, faz o login e entra na fila, ou pega a senha no totem.
              Acompanha a posição pelo celular, e a TV chama a senha com som.
            </p>
            <WhatsAppCta href={waHref} contentName="fila_hero_whatsapp" className={CTA}>
              Quero a Só Fila por R$ 29,90
            </WhatsAppCta>
            <p className="m-0 max-w-[520px] text-[13px] text-text-muted">{FILA_ANNUAL_OFFER.condition}</p>
          </div>
        </section>

        <section className="mx-auto mt-24 flex max-w-[1180px] flex-col gap-9 px-5 sm:px-10">
          <div className="flex flex-col gap-3">
            <span className={OVERLINE}>Como funciona</span>
            <h2 className={H2}>Do QR até a cadeira</h2>
          </div>
          <ol className="m-0 grid list-none gap-5 p-0 sm:grid-cols-2 lg:grid-cols-4">
            {FILA_PAGE_STEPS.map((s) => (
              <li key={s.title} className="lv2-card flex flex-col gap-3.5 p-7">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-md bg-accent-wash text-accent">
                  <Icon name={s.icon} size={22} />
                </span>
                <h3 className="m-0 text-[18px] font-semibold">{s.title}</h3>
                <p className="m-0 text-[14px] leading-[1.55] text-text-2">{s.desc}</p>
              </li>
            ))}
          </ol>
          <div className="grid items-center gap-6 md:grid-cols-2">
            <QueueVisual step={0} />
            <QueueVisual step={2} />
          </div>
          <p className="m-0 text-center text-[12px] text-text-muted">Telas ilustrativas com dados fictícios.</p>
        </section>

        <section className="mx-auto mt-24 flex max-w-[720px] flex-col items-center gap-4 px-5 text-center sm:px-10">
          <span className={OVERLINE}>Oferta</span>
          <h2 className={H2}>{FILA_ANNUAL_OFFER.title}</h2>
          <p className="m-0 font-display text-[40px] font-black text-accent">{FILA_ANNUAL_OFFER.price}</p>
          <p className="m-0 text-[15px] text-text-2">{FILA_ANNUAL_OFFER.condition}</p>
          <WhatsAppCta href={waHref} contentName="fila_whatsapp" className={CTA}>
            Chamar no WhatsApp
          </WhatsAppCta>
        </section>

        <section className="mx-auto mt-24 flex max-w-[720px] flex-col items-center gap-5 px-5 text-center sm:px-10">
          <h2 className={H2}>Quer ver na sua barbearia?</h2>
          <p className="m-0 text-[16px] leading-[1.55] text-text-2">
            Chame no WhatsApp e a gente mostra como a fila funciona.
          </p>
          <WhatsAppCta href={waHref} contentName="fila_whatsapp" className={CTA}>
            Chamar no WhatsApp
          </WhatsAppCta>
        </section>
      </main>

      <LandingFooter anchorBase="/" />
    </div>
  );
}
