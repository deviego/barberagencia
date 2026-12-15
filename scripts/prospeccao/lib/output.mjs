import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { publicRecord, toCsv } from "./csv.mjs";

function byBusy(a, b) {
  const reviews = (Number(b.reviews) || 0) - (Number(a.reviews) || 0);
  if (reviews !== 0) return reviews;
  const rating = (Number(b.rating) || 0) - (Number(a.rating) || 0);
  if (rating !== 0) return rating;
  return String(a.name).localeCompare(String(b.name), "pt");
}

export function writeOutputs(places, outDir) {
  mkdirSync(join(outDir, "por-uf"), { recursive: true });
  const ranked = [...places].sort(byBusy);
  const qualified = ranked.filter((row) => row.instagramVitrine);
  const publicAll = ranked.map(publicRecord);
  const publicQualified = qualified.map(publicRecord);

  writeFileSync(join(outDir, "brasil.csv"), toCsv(ranked));
  writeFileSync(join(outDir, "brasil.json"), `${JSON.stringify(publicAll, null, 2)}\n`);
  writeFileSync(join(outDir, "qualificadas.csv"), toCsv(qualified));
  writeFileSync(join(outDir, "qualificadas.json"), `${JSON.stringify(publicQualified, null, 2)}\n`);

  const byUf = new Map();
  for (const row of qualified) {
    const list = byUf.get(row.uf) ?? [];
    list.push(row);
    byUf.set(row.uf, list);
  }
  for (const [uf, rows] of byUf) {
    writeFileSync(join(outDir, "por-uf", `${uf}.csv`), toCsv(rows));
    writeFileSync(join(outDir, "por-uf", `${uf}.json`), `${JSON.stringify(rows.map(publicRecord), null, 2)}\n`);
  }

  const byCity = new Map();
  for (const row of places) {
    const key = row.searchedIbgeId;
    const bucket = byCity.get(key) ?? {
      ibgeId: row.searchedIbgeId,
      name: row.searchedName,
      uf: row.searchedUf,
      places: 0,
      qualified: 0,
    };
    bucket.places += 1;
    if (row.instagramVitrine) bucket.qualified += 1;
    byCity.set(key, bucket);
  }
  const summary = {
    places: places.length,
    qualified: qualified.length,
    discarded: places.length - qualified.length,
    cities: [...byCity.values()].sort((a, b) => b.qualified - a.qualified || b.places - a.places),
  };
  writeFileSync(join(outDir, "resumo.json"), `${JSON.stringify(summary, null, 2)}\n`);
  return summary;
}
