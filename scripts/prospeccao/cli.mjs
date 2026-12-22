#!/usr/bin/env node
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadCityList, repeatedNames, selectCities } from "./lib/cities.mjs";
import { estimateRun, formatEstimate } from "./lib/cost.mjs";
import { runPipeline } from "./lib/pipeline.mjs";
import { createPace, searchBarbearia } from "./lib/places.mjs";

const ROOT = dirname(fileURLToPath(import.meta.url));

function help() {
  return `Prospecção de barbearias no Google Places. Só gera lista. Não envia mensagem.

Uso:
  node scripts/prospeccao/cli.mjs --dry-run
  GOOGLE_PLACES_API_KEY=... node scripts/prospeccao/cli.mjs --capitais
  GOOGLE_PLACES_API_KEY=... node scripts/prospeccao/cli.mjs --uf SP --cities "Sorocaba,Campinas"
  GOOGLE_PLACES_API_KEY=... node scripts/prospeccao/cli.mjs --confirm

Opções:
  --dry-run          Mostra a estimativa e não chama a API.
  --capitais         Só as 27 capitais.
  --uf SP,RJ         Filtra por UF.
  --cities A,B       Filtra pelo nome do município.
  --confirm          Obrigatório para a lista nacional inteira.
  --max-requests N   Para e grava o checkpoint ao atingir N chamadas.
  --checar-sites     Abre agregadores (Linktree etc.) para achar app ou Instagram.
  --out DIR          Pasta de saída. Padrão: scripts/prospeccao/out
  --help

Variáveis:
  GOOGLE_PLACES_API_KEY   Chave da Places API (New). Obrigatória fora do --dry-run.
  PLACES_QPS              Chamadas por segundo. Padrão: 2.
`;
}

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    capitalsOnly: false,
    confirm: false,
    checkSites: false,
    ufs: [],
    names: [],
    maxRequests: Infinity,
    outDir: join(ROOT, "out"),
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      i += 1;
      if (i >= argv.length) throw new Error(`Faltou o valor de ${arg}`);
      return argv[i];
    };
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "--capitais") opts.capitalsOnly = true;
    else if (arg === "--confirm") opts.confirm = true;
    else if (arg === "--checar-sites") opts.checkSites = true;
    else if (arg === "--uf") opts.ufs.push(...next().split(","));
    else if (arg === "--cities") opts.names.push(...next().split(","));
    else if (arg === "--max-requests") opts.maxRequests = Number(next());
    else if (arg === "--out") opts.outDir = resolve(next());
    else throw new Error(`Opção desconhecida: ${arg}`);
  }
  if (opts.maxRequests !== Infinity && (!Number.isFinite(opts.maxRequests) || opts.maxRequests < 1)) {
    throw new Error("--max-requests precisa ser um número maior que zero");
  }
  return opts;
}

async function fetchPage(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: { "user-agent": "BarberAgenciaProspeccao/1.0" },
    });
    if (!response.ok) return { ok: false, html: "" };
    const buffer = await response.arrayBuffer();
    return { ok: true, html: new TextDecoder().decode(buffer.slice(0, 200000)) };
  } catch {
    return { ok: false, html: "" };
  } finally {
    clearTimeout(timer);
  }
}

export async function main(argv = process.argv.slice(2), env = process.env) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (error) {
    console.error(error.message);
    return 1;
  }
  if (opts.help) {
    console.log(help());
    return 0;
  }
  const { municipalities } = loadCityList();
  const cities = selectCities(municipalities, opts);
  if (cities.length === 0) {
    console.error("Nenhuma cidade encontrada com esses filtros.");
    return 1;
  }
  const national = !opts.capitalsOnly && opts.ufs.length === 0 && opts.names.length === 0;
  const qps = Number(env.PLACES_QPS) > 0 ? Number(env.PLACES_QPS) : 2;
  console.log(formatEstimate(estimateRun(cities), { qps, national }));
  for (const group of repeatedNames(cities)) {
    console.log(`Atenção: "${group[0].name}" aparece em ${group.map((city) => city.uf).join(", ")}.`);
  }

  const apiKey = env.GOOGLE_PLACES_API_KEY || "";
  if (!opts.dryRun && !(national && !opts.confirm) && !apiKey) {
    console.error("Defina GOOGLE_PLACES_API_KEY. A chave não fica no código.");
    console.error('Exemplo: GOOGLE_PLACES_API_KEY="..." node scripts/prospeccao/cli.mjs --capitais');
    return 2;
  }

  const pace = createPace(qps);
  const result = await runPipeline({
    cities,
    outDir: opts.outDir,
    national,
    confirm: opts.confirm,
    dryRun: opts.dryRun,
    maxRequests: opts.maxRequests,
    checkSites: opts.checkSites,
    fetchPage: opts.checkSites ? fetchPage : undefined,
    log: (line) => console.log(line),
    searchCell: (cell) => searchBarbearia({ apiKey, rectangle: cell.rectangle, pace }),
  });

  if (!result.started) {
    if (result.reason === "confirm") {
      console.error("Leva nacional não iniciada. Rode de novo com --confirm depois de ler a estimativa.");
      return 3;
    }
    console.log("Dry-run: nenhuma chamada à API.");
    return 0;
  }
  console.log(
    `Chamadas nesta execução: ${result.requests}. Lugares no acervo: ${result.places}. Qualificadas: ${result.summary.qualified}.`,
  );
  console.log(`Arquivos em ${opts.outDir}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then(
    (code) => process.exit(code),
    (error) => {
      console.error(error.message);
      process.exit(4);
    },
  );
}
