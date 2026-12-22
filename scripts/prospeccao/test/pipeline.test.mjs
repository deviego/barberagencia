import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadCityList, selectCities } from "../lib/cities.mjs";
import { estimateRun } from "../lib/cost.mjs";
import { cityRadiusKm, gridForCity, makeCell, splitCell } from "../lib/grid.mjs";
import { classifyUrl, refineWithHtml } from "../lib/qualify.mjs";
import { normalizePlace } from "../lib/normalize.mjs";
import { runPipeline } from "../lib/pipeline.mjs";
import { buildTextSearchBody, FIELD_MASK, searchBarbearia } from "../lib/places.mjs";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const { municipalities } = loadCityList();

function searched() {
  return { ibgeId: "3552205", name: "Sorocaba", uf: "SP" };
}

test("a lista do IBGE traz as 27 capitais e só municípios com 100 mil ou mais", () => {
  const capitals = municipalities.filter((city) => city.capital);
  assert.equal(capitals.length, 27);
  assert.equal(municipalities.length, 319);
  for (const city of municipalities) {
    assert.ok(city.capital || city.population >= 100000, city.name);
    assert.ok(city.latitude < 6 && city.latitude > -34, city.name);
    assert.ok(city.longitude < -28 && city.longitude > -74, city.name);
    assert.equal(city.ibgeId.length, 7);
  }
  assert.deepEqual(
    municipalities.map((city) => city.ibgeId),
    [...capitals, ...municipalities.filter((city) => !city.capital)].map((city) => city.ibgeId),
  );
  for (let i = 1; i < capitals.length; i += 1) {
    assert.ok(capitals[i - 1].population >= capitals[i].population);
  }
  assert.equal(municipalities[0].name, "São Paulo");
  assert.equal(municipalities[0].uf, "SP");
  const sorocaba = selectCities(municipalities, { ufs: ["sp"], names: ["Sorocaba"] });
  assert.equal(sorocaba.length, 1);
  assert.equal(sorocaba[0].ibgeId, "3552205");
  assert.equal(selectCities(municipalities, { capitalsOnly: true }).length, 27);
  assert.ok(selectCities(municipalities, { ufs: ["SP"] }).every((city) => city.uf === "SP"));
  assert.equal(selectCities(municipalities, { names: ["cidade que não existe"] }).length, 0);
});

test("cidade grande vira grade e célula saturada se divide", () => {
  const saoPaulo = municipalities.find((city) => city.ibgeId === "3550308");
  const small = municipalities.find((city) => cityRadiusKm(city) <= 8);
  assert.ok(small);
  assert.equal(gridForCity(small).length, 1);
  assert.ok(gridForCity(saoPaulo).length > 10);
  const children = splitCell(makeCell("1", -23.5, -46.6, 4));
  assert.equal(children.length, 4);
  assert.ok(children.every((cell) => cell.halfKm === 2));
  assert.equal(new Set(children.map((cell) => cell.id)).size, 4);
  assert.equal(splitCell(makeCell("1", -23.5, -46.6, 1)).length, 0);
});

test("qualificação: Instagram ou sem site entra; site e app saem", () => {
  assert.equal(classifyUrl("").reason, "instagram_vitrine:sem_site");
  assert.equal(classifyUrl("https://instagram.com/fixture.barber/").instagram, "@fixture.barber");
  assert.equal(classifyUrl("https://www.instagram.com/p/ABC123/").reason, "instagram_vitrine:instagram");
  assert.equal(classifyUrl("https://www.booksy.com/barbers/x").reason, "descartada:app:Booksy");
  assert.equal(classifyUrl("https://agenda.trinks.com.br/loja").reason, "descartada:app:Trinks");
  assert.equal(classifyUrl("https://sistema.appbarber.com.br").reason, "descartada:app:AppBarber");
  assert.equal(classifyUrl("https://avec.app/barba").reason, "descartada:app:Avec");
  assert.equal(classifyUrl("https://agendapro.com.br/s").reason, "descartada:app:Agendapro");
  assert.equal(classifyUrl("https://simplesagenda.com.br/s").reason, "descartada:app:Simples Agenda");
  assert.equal(classifyUrl("https://www.barbeariaexemplo.com.br").reason, "descartada:site:barbeariaexemplo.com.br");
  assert.equal(classifyUrl("https://wa.me/5511999990000").instagramVitrine, false);
  const linktree = classifyUrl("https://linktr.ee/fixture");
  assert.equal(linktree.ambiguous, true);
  const fromIg = refineWithHtml(linktree, '<a href="https://instagram.com/fixture.barber">ig</a>');
  assert.equal(fromIg.instagram, "@fixture.barber");
  assert.equal(fromIg.instagramVitrine, true);
  const fromApp = refineWithHtml(linktree, '<script src="https://static.booksy.com/widget.js"></script>');
  assert.equal(fromApp.reason, "descartada:app:Booksy");
  const site = classifyUrl("https://barbeariaexemplo.com.br");
  assert.equal(refineWithHtml(site, "https://booksy.com").reason, site.reason);
});

test("a consulta pede barbearia, pagina e respeita 429 sem usar a chave no erro", async () => {
  const body = buildTextSearchBody({
    low: { latitude: -23.6, longitude: -47.5 },
    high: { latitude: -23.4, longitude: -47.3 },
  });
  assert.equal(body.textQuery, "barbearia");
  assert.equal(body.pageSize, 20);
  assert.equal(body.regionCode, "BR");
  assert.ok(FIELD_MASK.includes("places.websiteUri"));
  assert.ok(FIELD_MASK.includes("places.userRatingCount"));
  assert.equal(FIELD_MASK.includes("reservable"), false);

  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push(JSON.parse(init.body));
    assert.equal(init.headers["X-Goog-Api-Key"], "fixture-key");
    assert.equal(url.includes("searchText"), true);
    if (calls.length === 1) {
      return {
        status: 429,
        ok: false,
        headers: { get: () => null },
        text: async () => "",
        json: async () => ({}),
      };
    }
    const token = calls.length === 2 ? "page-2" : undefined;
    return {
      status: 200,
      ok: true,
      headers: { get: () => null },
      text: async () => "",
      json: async () => ({
        places: [{ id: `fixture-page-${calls.length}` }],
        nextPageToken: token,
      }),
    };
  };
  const result = await searchBarbearia({
    apiKey: "fixture-key",
    rectangle: body.locationRestriction.rectangle,
    fetchImpl,
    sleepImpl: async () => {},
  });
  assert.equal(calls.length, 3);
  assert.equal(calls[1].pageToken, undefined);
  assert.equal(calls[2].pageToken, "page-2");
  assert.equal(result.places.length, 2);
  assert.equal(result.capped, false);
  assert.equal(result.requests, 2);
});

function place(id, overrides = {}) {
  return {
    id,
    displayName: { text: `Fixture ${id}` },
    nationalPhoneNumber: "(15) 3000-0000",
    rating: 4.5,
    userRatingCount: 10,
    googleMapsUri: `https://maps.example.test/${id}`,
    addressComponents: [
      { longText: "Sorocaba", shortText: "Sorocaba", types: ["administrative_area_level_2", "political"] },
      { longText: "São Paulo", shortText: "SP", types: ["administrative_area_level_1", "political"] },
    ],
    ...overrides,
  };
}

test("o pipeline deduplica, retoma e não chama a API na leva nacional sem --confirm", async () => {
  const dir = mkdtempSync(join(tmpdir(), "prospeccao-"));
  const cityA = {
    ibgeId: "0000001",
    name: "Cidade Fixture A",
    uf: "SP",
    capital: false,
    population: 120000,
    areaKm2: 40,
    latitude: -23.5,
    longitude: -47.4,
  };
  const cityB = {
    ...cityA,
    ibgeId: "0000002",
    name: "Cidade Fixture B",
    latitude: -22.5,
  };
  let calls = 0;
  const searchCell = async () => {
    calls += 1;
    return {
      requests: 1,
      capped: false,
      places: [
        place("fixture-shared", { websiteUri: "https://instagram.com/fixture.barber" }),
        place("fixture-site", { websiteUri: "https://barbeariaexemplo.com.br", userRatingCount: 99, rating: 5 }),
        place("fixture-none", { websiteUri: "", userRatingCount: 40, rating: 4.2 }),
        place("fixture-closed", { businessStatus: "CLOSED_PERMANENTLY", websiteUri: "" }),
      ],
    };
  };

  const blocked = await runPipeline({
    cities: [cityA],
    outDir: dir,
    national: true,
    confirm: false,
    searchCell: () => {
      throw new Error("não deveria chamar a API");
    },
  });
  assert.equal(blocked.started, false);
  assert.equal(blocked.reason, "confirm");

  const first = await runPipeline({ cities: [cityA, cityB], outDir: dir, searchCell });
  assert.equal(first.started, true);
  assert.equal(calls, 2);
  assert.equal(first.summary.qualified, 2);
  assert.equal(first.places, 4);

  calls = 0;
  const second = await runPipeline({ cities: [cityA, cityB], outDir: dir, searchCell });
  assert.equal(calls, 0);
  assert.equal(second.places, 4);

  const csv = readFileSync(join(dir, "qualificadas.csv"), "utf8");
  assert.match(csv.split("\n")[0], /^name,city,uf,phone,instagram,rating,reviews,maps_url,qualification_reason/);
  assert.match(csv, /@fixture\.barber/);
  assert.match(csv, /instagram_vitrine:sem_site/);
  assert.doesNotMatch(csv, /barbeariaexemplo/);
  assert.doesNotMatch(csv, /fixture-closed/);
  const brasil = readFileSync(join(dir, "brasil.csv"), "utf8");
  assert.match(brasil, /descartada:site:barbeariaexemplo.com.br/);
  assert.match(brasil, /descartada:fechada/);
  const json = JSON.parse(readFileSync(join(dir, "qualificadas.json"), "utf8"));
  assert.ok(json[0].reviews >= json[1].reviews);
  assert.equal(json.find((row) => row.place_id === "fixture-none").phone, "(15) 3000-0000");
  const normalized = normalizePlace(place("fixture-ig", { websiteUri: "https://instagram.com/fixture.barber/" }), searched());
  assert.equal(normalized.city, "Sorocaba");
  assert.equal(normalized.uf, "SP");
});

test("retoma a cidade e busca os quadrados da célula que bateu no teto", async () => {
  const dir = mkdtempSync(join(tmpdir(), "prospeccao-"));
  const city = {
    ibgeId: "0000099",
    name: "Grade Fixture",
    uf: "RJ",
    capital: false,
    population: 120000,
    areaKm2: 40,
    latitude: -22.9,
    longitude: -43.2,
  };
  const parent = gridForCity(city);
  assert.equal(parent.length, 1);
  const childIds = splitCell(parent[0]).map((cell) => cell.id);
  assert.equal(childIds.length, 4);
  const seen = [];
  const searchCell = async (cell) => {
    seen.push(cell.id);
    const capped = cell.id === parent[0].id;
    return {
      requests: 1,
      capped,
      places: capped ? [place("fixture-cap", { websiteUri: "", userRatingCount: 3, rating: 4 })] : [],
    };
  };
  const partial = await runPipeline({ cities: [city], outDir: dir, maxRequests: 1, searchCell });
  assert.equal(partial.stopped, true);
  assert.deepEqual(seen, [parent[0].id]);
  seen.length = 0;
  const rest = await runPipeline({ cities: [city], outDir: dir, maxRequests: 10, searchCell });
  assert.equal(rest.stopped, false);
  assert.deepEqual(seen, childIds);
  assert.equal(rest.summary.qualified, 1);
});

test("o comando imprime a estimativa e não chama a API sem chave ou sem --confirm", () => {
  const dry = spawnSync(process.execPath, ["scripts/prospeccao/cli.mjs", "--dry-run"], {
    cwd: REPO,
    encoding: "utf8",
    env: { ...process.env, GOOGLE_PLACES_API_KEY: "" },
  });
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /Cidades: 319/);
  assert.match(dry.stdout, /Text Search Enterprise/);
  assert.match(dry.stdout, /Dry-run: nenhuma chamada à API/);

  const capitals = spawnSync(process.execPath, ["scripts/prospeccao/cli.mjs", "--capitais", "--dry-run"], {
    cwd: REPO,
    encoding: "utf8",
    env: { ...process.env, GOOGLE_PLACES_API_KEY: "" },
  });
  assert.equal(capitals.status, 0, capitals.stderr);
  assert.match(capitals.stdout, /Cidades: 27 \(27 capitais\)/);

  const missing = spawnSync(process.execPath, ["scripts/prospeccao/cli.mjs", "--capitais"], {
    cwd: REPO,
    encoding: "utf8",
    env: { ...process.env, GOOGLE_PLACES_API_KEY: "" },
  });
  assert.equal(missing.status, 2, missing.stdout);
  assert.match(missing.stderr, /GOOGLE_PLACES_API_KEY/);

  const national = spawnSync(process.execPath, ["scripts/prospeccao/cli.mjs"], {
    cwd: REPO,
    encoding: "utf8",
    env: { ...process.env, GOOGLE_PLACES_API_KEY: "fixture-not-a-real-key" },
  });
  assert.equal(national.status, 3, national.stderr);
  assert.match(national.stderr, /--confirm/);

  const estimate = estimateRun(selectCities(municipalities, { capitalsOnly: true }));
  assert.equal(estimate.cities, 27);
  assert.ok(estimate.minRequests >= 27);
  assert.equal(estimate.maxRequests, estimate.minRequests * 3);
  assert.equal(estimate.sku.usdPerThousand, 35);
});
