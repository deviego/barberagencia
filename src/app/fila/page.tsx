import type { Metadata } from "next";
import { LandingHeader } from "@/features/landing/components/landing-header";
import { LandingFooter } from "@/features/landing/components/landing-footer";
import { Icon } from "@/features/landing/components/icon";
import { QueueVisual } from "@/features/landing/components/landing-mocks";
import { salesWaLink } from "@/features/landing/content";
import { FILA_ANNUAL_OFFER, FILA_PAGE_STEPS, filaWaMessage } from "@/features/landing/fila-content";
import "@/features/landing/landing-v2.css";

const TITLE = "Fila com senha para barbearia — Barber Agência";
const DESCRIPTION =
  "Fila por ordem de chegada: QR na parede com login, totem no balcão, posição no celular e painel na TV com som. Nos planos Essencial e Advance.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/fila" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/fila", locale: "pt_BR", type: "website" },
};

const H2 = "m-0 font-display font-black uppercase leading-[0.98] text-[34px] sm:text-[48px]";
const OVERLINE = "text-[12px] font-semibold uppercase tracking-[0.12em] text-accent";
const CTA =
  "inline-flex min-h-[48px] w-full items-center justify-center rounded-md bg-accent px-[26px] py-[15px] text-center text-[15px] font-bold text-text-inverse shadow-lg transition-colors hover:bg-accent-hover sm:w-auto";

/** Página de campanha da fila. Sem pixel e sem analytics. */
export default async function FilaPage({
  searchParams,
}: {
  searchParams: Promise<{ utm_content?: string | string[] }>;
}) {
  const message = filaWaMessage((await searchParams).utm_content);
  const waHref = salesWaLink(message);

  return (
    <div className="min-h-screen overflow-x-clip bg-bg text-text" style={{ fontFamily: "var(--bb-font-ui)" }}>
      <LandingHeader anchorBase="/" ctaMessage={message} />

      <main>
        <section className="relative overflow-hidden px-5 pt-14 sm:px-10 sm:pt-[88px]">
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: "radial-gradient(ellipse 55% 45% at 50% -5%, var(--bb-accent-wash), transparent 70%)" }}
          />
          <div className="relative mx-auto flex max-w-[900px] flex-col items-center gap-6 text-center">
            <span className={OVERLINE}>Para quem atende por ordem de chegada</span>
            <h1 className="m-0 font-display text-[44px] font-black uppercase leading-[0.95] sm:text-[72px]">
              Fila com senha, <span className="text-accent">igual banco.</span>
            </h1>
            <p className="m-0 max-w-[640px] text-[17px] leading-[1.55] text-text-2 sm:text-[18px]">
              “Falta muito?” O cliente escaneia o QR na parede, faz o login e entra na fila, ou pega a senha no totem.
              Acompanha a posição pelo celular, e a TV chama a senha com som.
            </p>
            <a href={waHref} target="_blank" rel="noopener noreferrer" className={CTA}>
              Chamar no WhatsApp
            </a>
            <p className="m-0 text-[13px] text-text-muted">
              A fila faz parte dos planos Essencial e Advance. A nossa equipe ativa na sua barbearia.
            </p>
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

        {FILA_ANNUAL_OFFER && (
          <section className="mx-auto mt-24 flex max-w-[720px] flex-col items-center gap-4 px-5 text-center sm:px-10">
            <h2 className={H2}>{FILA_ANNUAL_OFFER.title}</h2>
            <p className="m-0 font-display text-[40px] font-black text-accent">{FILA_ANNUAL_OFFER.price}</p>
            <p className="m-0 text-[15px] text-text-2">{FILA_ANNUAL_OFFER.condition}</p>
          </section>
        )}

        <section className="mx-auto mt-24 flex max-w-[720px] flex-col items-center gap-5 px-5 text-center sm:px-10">
          <h2 className={H2}>Quer ver na sua barbearia?</h2>
          <p className="m-0 text-[16px] leading-[1.55] text-text-2">
            Chame no WhatsApp e a gente mostra como a fila funciona.
          </p>
          <a href={waHref} target="_blank" rel="noopener noreferrer" className={CTA}>
            Chamar no WhatsApp
          </a>
        </section>
      </main>

      <LandingFooter anchorBase="/" />
    </div>
  );
}
