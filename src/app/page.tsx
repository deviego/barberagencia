import type { Metadata } from "next";
import { LandingHeader } from "@/features/landing/components/landing-header";
import { LandingFooter } from "@/features/landing/components/landing-footer";
import { LandingJsonLd } from "@/features/seo/landing-json-ld";
import { MetaPixel } from "@/features/landing/components/meta-pixel";
import { WhatsAppCta } from "@/features/landing/components/whatsapp-cta";
import { LANDING_SEO_METADATA } from "@/features/seo/site";
import { Faq } from "@/features/landing/components/faq";
import { Icon } from "@/features/landing/components/icon";
import { LandingMotion } from "@/features/landing/components/landing-motion";
import { Beams } from "@/features/landing/components/beams";
import { AgendaMock, QueueVisual } from "@/features/landing/components/landing-mocks";
import { DemoVideo } from "@/features/landing/components/demo-video";
import { SocialProof } from "@/features/landing/components/social-proof";
import "@/features/landing/landing-v2.css";
import { salesWaLink, WA_MESSAGES } from "@/features/landing/content";
import {
  DEMO_VIDEO_URL,
  HOME_ALSO,
  HOME_DESCRIPTION,
  HOME_PLANS,
  HOME_POINTS,
  HOME_STEPS,
  HOME_TITLE,
  SOCIAL_PROOF,
  homeFaqs,
  homePlanFeatures,
  whatsAppAlertsCopy,
} from "@/features/landing/home-content";

export const metadata: Metadata = {
  ...LANDING_SEO_METADATA,
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  openGraph: {
    ...LANDING_SEO_METADATA.openGraph,
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
  },
  twitter: {
    ...LANDING_SEO_METADATA.twitter,
    title: "Fila com senha na TV e agenda com a sua marca",
    description: HOME_DESCRIPTION,
  },
};

const H2 = "m-0 font-display font-black uppercase leading-[0.96] text-[32px] sm:text-[44px]";
const OVERLINE = "text-[12px] font-semibold uppercase tracking-[0.12em] text-accent";
const PRIMARY =
  "inline-flex min-h-12 w-full max-w-[360px] items-center justify-center gap-2 rounded-pill bg-accent px-7 py-3.5 text-center text-[15px] font-bold text-text-inverse shadow-lg transition-colors hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const PROMO_NOTE =
  "Promoção de fim de ano: Personal R$ 69,90/mês nos 2 primeiros meses, depois R$ 129,90/mês. Essencial R$ 89,90/mês nos 2 primeiros meses, depois R$ 189,90/mês. Advance sem promoção. Sem custo de adesão, setup ou migração.";

const TRUST = ["Sem baixar aplicativo", "Sem adesão e sem setup", "Avisos no WhatsApp da barbearia"];

function planOrder(name: string) {
  if (name === "Essencial") return "order-1 lg:order-2";
  if (name === "Personal") return "order-2 lg:order-1";
  return "order-3";
}

export default function LandingPage() {
  const wa = salesWaLink(WA_MESSAGES.home);
  const points = HOME_POINTS.map((point) =>
    point.title.startsWith("Avisos") ? { ...point, desc: whatsAppAlertsCopy() } : point,
  );

  return (
    <div id="landing" className="min-h-screen overflow-x-clip bg-bg text-text" style={{ fontFamily: "var(--bb-font-ui)" }}>
      <MetaPixel />
      <LandingMotion rootId="landing" />
      <LandingHeader ctaMessage={WA_MESSAGES.home} />
      <LandingJsonLd />

      <main>
        <section id="produto" className="relative -mt-[72px] overflow-hidden px-5 pb-4 pt-[108px] sm:px-10 sm:pt-[140px]">
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: "radial-gradient(ellipse 55% 45% at 50% -5%, var(--bb-accent-wash), transparent 70%)" }}
          />
          <div className="lv2-grid" />
          <div className="relative mx-auto flex max-w-[820px] flex-col items-center gap-5 text-center">
            <h1 className="m-0 max-w-[900px] font-display text-[34px] font-black uppercase leading-[0.92] tracking-[0.01em] sm:text-[56px] lg:text-[76px]">
              Fila com senha na TV
              <br />
              e agenda com a <span className="lv2-grad">sua marca</span>
            </h1>
            <p className="m-0 max-w-[560px] text-[16px] leading-[1.55] text-text-2 sm:text-[18px]">
              Seu cliente entra na fila pelo QR, agenda sozinho e recebe aviso no WhatsApp da sua barbearia. Sem
              bagunça no balcão.
            </p>
            <WhatsAppCta href={wa} contentName="hero_fila_agenda" className={PRIMARY}>
              <Icon name="message-circle" size={18} />
              Quero ver na minha barbearia
            </WhatsAppCta>
            <ul className="m-0 flex list-none flex-col items-center gap-2 p-0 text-[13px] text-text-muted sm:flex-row sm:gap-6">
              {TRUST.map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <Icon name="check" size={15} className="text-[color:var(--bb-success)]" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <DemoVideo url={DEMO_VIDEO_URL} />

        <section id="como-funciona" className="mx-auto mt-16 flex max-w-[1180px] flex-col gap-8 px-5 sm:mt-24 sm:px-10">
          <div data-reveal className="flex max-w-[640px] flex-col gap-3">
            <span className={OVERLINE}>Como funciona</span>
            <h2 className={H2}>
              Três passos,
              <br />
              do QR ao WhatsApp
            </h2>
          </div>
          <ol className="m-0 grid list-none gap-4 p-0 md:grid-cols-3">
            {HOME_STEPS.map((step, i) => (
              <li key={step.num} data-reveal style={{ ["--d" as string]: i }} className="lv2-card flex flex-col gap-3 p-6">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-md bg-accent-wash text-accent">
                    <Icon name={step.icon} size={22} />
                  </span>
                  <span className="font-display text-[28px] font-black leading-none text-accent">{step.num}</span>
                </div>
                <h3 className="m-0 text-[17px] font-semibold">{step.title}</h3>
                <p className="m-0 text-[14px] leading-[1.55] text-text-2">{step.desc}</p>
              </li>
            ))}
          </ol>
        </section>

        <section
          id="fila-agenda"
          data-theme="dark"
          data-header-tone="dark"
          className="lv2-panel mx-3 mt-16 text-text sm:mx-5 sm:mt-24"
        >
          <div className="lv2-glow" />
          <div className="lv2-grid" />
          <div className="relative mx-auto flex max-w-[1180px] flex-col gap-8 px-5 py-14 sm:px-10 sm:py-16">
            <div data-reveal className="flex max-w-[640px] flex-col gap-3">
              <span className={OVERLINE}>Fila e agenda</span>
              <h2 className={H2}>
                Quem chega sem hora
                <br />e quem já marcou
              </h2>
              <p className="m-0 text-[16px] leading-[1.55] text-text-2">
                Os dois caminhos ficam no mesmo sistema, com o logo e as cores da sua barbearia.
              </p>
            </div>
            <div className="grid items-start gap-8 md:grid-cols-2">
              <div data-reveal className="flex flex-col gap-4">
                <h3 className="m-0 text-[20px] font-semibold">Fila com senha</h3>
                <p className="m-0 text-[15px] leading-[1.55] text-text-2">
                  QR na parede, totem no balcão e painel na TV, com som a cada chamada. O cliente acompanha a vez sem
                  perguntar no balcão.
                </p>
                <QueueVisual step={2} />
              </div>
              <div data-reveal style={{ ["--d" as string]: 1 }} className="flex flex-col gap-4">
                <h3 className="m-0 text-[20px] font-semibold">Agenda com a sua marca</h3>
                <p className="m-0 text-[15px] leading-[1.55] text-text-2">
                  O cliente abre o link, escolhe barbeiro e horário. Você confirma em até 10 minutos.
                </p>
                <AgendaMock widthClass="w-full max-w-[420px]" className="mx-auto" />
              </div>
            </div>
            <p className="m-0 text-center text-[12px] text-text-muted">Ilustração com dados fictícios.</p>
          </div>
        </section>

        <section id="marca" className="mx-auto mt-16 flex max-w-[1180px] flex-col gap-8 px-5 sm:mt-24 sm:px-10">
          <div data-reveal className="flex max-w-[640px] flex-col gap-3">
            <span className={OVERLINE}>A cara da sua barbearia</span>
            <h2 className={H2}>Sem app para baixar</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {points.map((point, i) => (
              <div key={point.title} data-reveal style={{ ["--d" as string]: i }} className="lv2-card flex flex-col gap-3 p-6 sm:p-7">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-md bg-accent-wash text-accent">
                  <Icon name={point.icon} size={22} />
                </span>
                <h3 className="m-0 text-[18px] font-semibold">{point.title}</h3>
                <p className="m-0 text-[14px] leading-[1.55] text-text-2">{point.desc}</p>
              </div>
            ))}
          </div>
          <p data-reveal className="m-0 max-w-[720px] text-[14px] leading-[1.55] text-text-muted">
            {HOME_ALSO}
          </p>
        </section>

        <SocialProof items={SOCIAL_PROOF} />

        <section id="planos" className="mx-auto mt-16 flex max-w-[1180px] flex-col gap-8 px-5 sm:mt-24 sm:px-10">
          <div data-reveal className="flex max-w-[640px] flex-col gap-3">
            <span className={OVERLINE}>Planos</span>
            <h2 className={H2}>A fila entra no Essencial</h2>
            <p className="m-0 text-[15px] leading-[1.55] text-text-2">
              Personal organiza a agenda. Essencial e Advance incluem a fila com senha. Promoção de fim de ano nos 2
              primeiros meses do Personal e do Essencial.
            </p>
          </div>
          <div className="grid items-stretch gap-5 pt-3 md:grid-cols-2 lg:grid-cols-3">
            {HOME_PLANS.map((pl) => (
              <div
                key={pl.name}
                data-reveal
                style={
                  pl.highlight
                    ? {
                        border: "2px solid var(--bb-accent)",
                        boxShadow:
                          "inset 0 1px 0 0 rgba(255,255,255,.08), 0 40px 80px -36px color-mix(in srgb, var(--bb-gold-500) 45%, transparent)",
                      }
                    : undefined
                }
                className={`lv2-card relative flex flex-col gap-4 p-6 sm:p-7 ${planOrder(pl.name)}`}
              >
                {pl.highlight && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-pill bg-accent px-4 py-1 text-[11px] font-bold text-text-inverse">
                    Recomendado
                  </span>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-display text-[28px] font-extrabold uppercase leading-none">{pl.name}</div>
                  {pl.discountBadge && (
                    <span className="whitespace-nowrap rounded-md bg-accent px-2.5 py-1 font-display text-[16px] font-black leading-none text-text-inverse">
                      {pl.discountBadge}
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-0.5">
                  {pl.fullPrice && (
                    <span className="text-[14px] font-semibold text-text-muted line-through">{pl.fullPrice}</span>
                  )}
                  <span className="font-display text-[40px] font-black leading-none text-accent">{pl.price}</span>
                  <span className="text-[12px] leading-[1.4] text-text-muted">{pl.cycle}</span>
                </div>
                <div className="h-px bg-border-subtle" />
                <div className="flex flex-1 flex-col gap-2.5">
                  {homePlanFeatures(pl).map((f) => (
                    <div key={f.text} className="flex items-start gap-2.5 text-[13px] leading-[1.45]">
                      <Icon
                        name={f.ok ? "check" : "x"}
                        size={15}
                        className={`mt-0.5 shrink-0 ${f.ok ? "text-[color:var(--bb-success)]" : "text-text-muted"}`}
                      />
                      <span className={f.ok ? "text-text" : "text-text-muted"}>
                        <span className="sr-only">{f.ok ? "Inclui: " : "Não inclui: "}</span>
                        {f.text}
                      </span>
                    </div>
                  ))}
                </div>
                <WhatsAppCta
                  href={wa}
                  contentName={`plano_${pl.name.toLowerCase()}`}
                  className="mt-1 inline-flex min-h-12 w-full items-center justify-center rounded-pill px-3 py-3.5 text-center text-[14px] font-bold transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  style={{
                    border: pl.highlight ? "none" : "1px solid var(--bb-accent)",
                    background: pl.highlight ? "var(--bb-accent)" : "transparent",
                    color: pl.highlight ? "var(--bb-text-inverse)" : "var(--bb-accent)",
                  }}
                >
                  Quero ver na minha barbearia
                </WhatsAppCta>
              </div>
            ))}
          </div>
          <p className="m-0 text-[12px] leading-[1.5] text-text-muted">* {PROMO_NOTE}</p>
        </section>

        <section id="faq" className="mx-auto mt-16 flex max-w-[760px] flex-col gap-6 px-5 sm:mt-24 sm:px-10">
          <h2 data-reveal className="m-0 text-center font-display text-[32px] font-black uppercase sm:text-[44px]">
            Perguntas frequentes
          </h2>
          <Faq items={homeFaqs()} />
        </section>

        <section id="contato" className="mx-auto mt-16 max-w-[1180px] px-5 sm:mt-24 sm:px-10">
          <div data-theme="dark" data-header-tone="dark" className="lv2-panel flex flex-col gap-4 p-7 text-text sm:p-14">
            <div className="lv2-glow" />
            <Beams />
            <div
              className="absolute inset-x-0 top-0 h-[5px]"
              style={{
                background:
                  "repeating-linear-gradient(-45deg, var(--bb-pole-red) 0 10px, var(--bb-pole-white) 10px 20px, var(--bb-pole-blue) 20px 30px)",
              }}
            />
            <div data-reveal className="relative flex flex-col items-center gap-4 text-center">
              <h2 className={H2}>
                Quer ver isso
                <br />
                <span className="lv2-grad">na sua barbearia?</span>
              </h2>
              <p className="m-0 max-w-[460px] text-[16px] leading-[1.55] text-text-2">
                Chame no WhatsApp. A gente mostra a fila e a agenda com a sua marca.{" "}
                <strong className="font-bold text-accent">Promoção de fim de ano:</strong> Personal R$ 69,90 e Essencial
                R$ 89,90 nos 2 primeiros meses.
              </p>
              <WhatsAppCta href={wa} contentName="footer_fila_agenda" className={PRIMARY}>
                <Icon name="message-circle" size={18} />
                Quero ver na minha barbearia
              </WhatsAppCta>
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
}
