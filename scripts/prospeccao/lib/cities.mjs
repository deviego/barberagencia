import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DATA_PATH = join(dirname(fileURLToPath(import.meta.url)), "../data/municipios.json");

export function fold(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

/** Lista commitada: capitais e municípios com 100 mil habitantes ou mais (IBGE). */
export function loadCityList(path = DATA_PATH) {
  const doc = JSON.parse(readFileSync(path, "utf8"));
  return {
    source: doc.source,
    criteria: doc.criteria,
    municipalities: doc.municipalities.map((city) => ({
      ...city,
      capital: Boolean(city.capital),
    })),
  };
}

/**
 * Mantém a ordem do arquivo: capitais (população decrescente), depois o restante.
 * Filtros combinam: --capitais, --uf e --cities restringem juntos.
 */
export function selectCities(municipalities, { capitalsOnly = false, ufs = [], names = [] } = {}) {
  const ufSet = new Set(ufs.map((uf) => String(uf).toUpperCase()).filter(Boolean));
  const nameSet = new Set(names.map(fold).filter(Boolean));
  return municipalities.filter((city) => {
    if (capitalsOnly && !city.capital) return false;
    if (ufSet.size > 0 && !ufSet.has(city.uf)) return false;
    if (nameSet.size > 0 && !nameSet.has(fold(city.name))) return false;
    return true;
  });
}

export function repeatedNames(cities) {
  const byName = new Map();
  for (const city of cities) {
    const key = fold(city.name);
    const list = byName.get(key) ?? [];
    list.push(city);
    byName.set(key, list);
  }
  return [...byName.values()].filter((list) => list.length > 1);
}
