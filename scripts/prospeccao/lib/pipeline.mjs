import { gridForCity, splitCell } from "./grid.mjs";
import { estimateRun } from "./cost.mjs";
import { maybeRefine, normalizePlace } from "./normalize.mjs";
import { writeOutputs } from "./output.mjs";
import { openStore } from "./store.mjs";

/**
 * Percorre as cidades em ordem, grava place_id e o checkpoint, e reescreve os CSV/JSON.
 * Não envia mensagem, e-mail nem WhatsApp.
 */
export async function runPipeline({
  cities,
  outDir,
  searchCell,
  national = false,
  confirm = false,
  dryRun = false,
  maxRequests = Infinity,
  checkSites = false,
  fetchPage,
  log = () => {},
}) {
  const estimate = estimateRun(cities);
  if (dryRun || (national && !confirm)) {
    return { started: false, estimate, reason: dryRun ? "dry-run" : "confirm", requests: 0 };
  }

  const store = openStore(outDir);
  let requests = 0;
  let stopped = false;

  try {
    for (const city of cities) {
      if (store.cityDone(city.ibgeId)) {
        log(`${city.name}-${city.uf}: já concluída, pulando.`);
        continue;
      }
      const queue = gridForCity(city);
      let queries = 0;
      let added = 0;
      let index = 0;
      while (index < queue.length) {
        const cell = queue[index];
        index += 1;
        if (store.queryDone(cell.id)) {
          if (store.queryCapped(cell.id)) queue.push(...splitCell(cell));
          continue;
        }
        if (requests >= maxRequests) {
          stopped = true;
          break;
        }
        const result = await searchCell(cell);
        requests += result.requests || 1;
        queries += 1;
        for (const place of result.places || []) {
          if (!place?.id) continue;
          let row = normalizePlace(place, city);
          row = await maybeRefine(row, { checkSites, fetchPage });
          if (store.add(row)) added += 1;
        }
        store.markQuery(cell.id, { results: (result.places || []).length, capped: Boolean(result.capped) });
        if (result.capped) queue.push(...splitCell(cell));
      }
      if (stopped) {
        log(`${city.name}-${city.uf}: parou no teto de ${maxRequests} chamadas. Rode de novo para continuar.`);
        break;
      }
      store.markCity(city.ibgeId, { queries, added });
      log(`${city.name}-${city.uf}: ${queries} consultas, ${added} lugares novos.`);
    }
  } catch (error) {
    writeOutputs(store.places, outDir);
    throw error;
  }

  const summary = writeOutputs(store.places, outDir);
  return { started: true, estimate, requests, stopped, summary, places: store.places.length };
}
