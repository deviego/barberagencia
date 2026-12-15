import { gridForCity } from "./grid.mjs";

/** Preço de tabela do Text Search Enterprise em 10/12/2026. A máscara pede telefone, nota, avaliações e site. */
export const SKU = {
  name: "Places API Text Search Enterprise",
  id: "E967-44BC-B44D",
  usdPerThousand: 35,
  freeMonthly: 1000,
  priceListUpdated: "2026-12-10",
  priceListUrl: "https://developers.google.com/maps/billing-and-pricing/pricing",
};

export function usdForRequests(requests, { applyFreeCap }) {
  const billable = applyFreeCap ? Math.max(0, requests - SKU.freeMonthly) : requests;
  return (billable / 1000) * SKU.usdPerThousand;
}

/**
 * Estimativa da grade inicial, antes de subdividir células saturadas (60 resultados).
 * Cada célula gasta de 1 a 3 chamadas (páginas de 20, teto de 60 da API).
 */
export function estimateRun(cities) {
  let cells = 0;
  for (const city of cities) cells += gridForCity(city).length;
  const minRequests = cells;
  const maxRequests = cells * 3;
  return {
    cities: cities.length,
    capitals: cities.filter((city) => city.capital).length,
    cells,
    minRequests,
    maxRequests,
    minCostWithFreeCap: usdForRequests(minRequests, { applyFreeCap: true }),
    maxCostWithFreeCap: usdForRequests(maxRequests, { applyFreeCap: true }),
    minCostFull: usdForRequests(minRequests, { applyFreeCap: false }),
    maxCostFull: usdForRequests(maxRequests, { applyFreeCap: false }),
    sku: SKU,
  };
}

export function formatUsd(value) {
  return `US$ ${value.toFixed(2)}`;
}

export function formatEstimate(estimate, { qps, national }) {
  const minutes = qps > 0 ? estimate.maxRequests / qps / 60 : 0;
  return [
    `Cidades: ${estimate.cities} (${estimate.capitals} capitais).`,
    `Células na grade inicial: ${estimate.cells}.`,
    `Chamadas previstas do Text Search "barbearia": ${estimate.minRequests} a ${estimate.maxRequests}.`,
    `SKU: ${estimate.sku.name} (${estimate.sku.id}), tabela de ${estimate.sku.priceListUpdated}.`,
    `Preço: ${formatUsd(estimate.sku.usdPerThousand)} / 1.000 chamadas até 100.000/mês. ${estimate.sku.freeMonthly.toLocaleString("pt-BR")} chamadas/mês grátis.`,
    `Custo se a cota grátis deste mês ainda estiver inteira: ${formatUsd(estimate.minCostWithFreeCap)} a ${formatUsd(estimate.maxCostWithFreeCap)}.`,
    `Custo se a cota grátis já tiver sido usada: ${formatUsd(estimate.minCostFull)} a ${formatUsd(estimate.maxCostFull)}.`,
    `Ritmo padrão ${qps} chamadas/segundo: até cerca de ${minutes.toFixed(0)} min na estimativa alta.`,
    "Célula com 60 resultados é dividida até quadrados de 2 km. Isso pode passar do intervalo acima.",
    national
      ? "A leva nacional só começa com --confirm."
      : "Esta não é a leva nacional inteira: --confirm não é obrigatório.",
  ].join("\n");
}
