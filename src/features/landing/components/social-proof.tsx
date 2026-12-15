import type { SocialProofItem } from "@/features/landing/home-content";

/**
 * Prova social. Sem itens reais, não renderiza seção, número, logo nem depoimento.
 */
export function SocialProof({ items }: { items: SocialProofItem[] }) {
  if (items.length === 0) return null;

  return (
    <section aria-label="Depoimentos" className="mx-auto mt-16 flex max-w-[1180px] flex-col gap-6 px-5 sm:mt-24 sm:px-10">
      <h2 className="m-0 font-display text-[32px] font-black uppercase leading-[0.96] sm:text-[44px]">Quem usa</h2>
      <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2">
        {items.map((item) => (
          <li key={`${item.name}-${item.shop}`} className="lv2-card flex flex-col gap-3 p-6">
            <blockquote className="m-0 text-[15px] leading-[1.55] text-text">“{item.quote}”</blockquote>
            <footer className="text-[13px] text-text-muted">
              <span className="font-semibold text-text">{item.name}</span>
              <span> · {item.shop}</span>
            </footer>
          </li>
        ))}
      </ul>
    </section>
  );
}
