/** Lado do quadrado inicial nas cidades grandes. Abaixo disso, uma consulta cobre a sede. */
export const CELL_STEP_KM = 8;
/** Não divide além de um quadrado de 2 km (meia-aresta de 1 km). */
export const MIN_HALF_KM = 1;

const KM_PER_DEG_LAT = 110.574;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function kmPerDegLng(lat) {
  return 111.32 * Math.cos((lat * Math.PI) / 180);
}

function haversineKm(aLat, aLng, bLat, bLng) {
  const r = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(s)));
}

/**
 * Raio de busca a partir da sede municipal.
 * Município denso: cobre a extensão do município (até 40 km).
 * Município extenso e pouco denso: cobre a sede, não o território rural inteiro.
 */
export function cityRadiusKm(city) {
  const popRadius = 2.4 * Math.sqrt(city.population / 100000) + 4;
  const area = Number(city.areaKm2) || 0;
  const density = area > 0 ? city.population / area : 0;
  const denseRadius = area > 0 ? Math.sqrt(area / Math.PI) : popRadius;
  const radius = density >= 400 ? Math.max(popRadius, Math.min(denseRadius, 40)) : popRadius;
  return clamp(radius, 6, 40);
}

function rectangle(lat, lng, halfKm) {
  const dLat = halfKm / KM_PER_DEG_LAT;
  const dLng = halfKm / kmPerDegLng(lat);
  return {
    low: { latitude: lat - dLat, longitude: lng - dLng },
    high: { latitude: lat + dLat, longitude: lng + dLng },
  };
}

function round5(n) {
  return Math.round(n * 1e5) / 1e5;
}

export function cellId(ibgeId, rect) {
  const r = (n) => round5(n).toFixed(5);
  return `${ibgeId}:${r(rect.low.latitude)}:${r(rect.low.longitude)}:${r(rect.high.latitude)}:${r(rect.high.longitude)}`;
}

export function makeCell(ibgeId, lat, lng, halfKm) {
  const rect = rectangle(lat, lng, halfKm);
  return { id: cellId(ibgeId, rect), ibgeId, lat, lng, halfKm, rectangle: rect };
}

/** Quadrados que cobrem o raio da cidade. Cidade pequena: um só. */
export function gridForCity(city) {
  const radius = cityRadiusKm(city);
  if (radius <= CELL_STEP_KM) return [makeCell(city.ibgeId, city.latitude, city.longitude, radius)];

  const half = CELL_STEP_KM / 2;
  const latStep = CELL_STEP_KM / KM_PER_DEG_LAT;
  const lngStep = CELL_STEP_KM / kmPerDegLng(city.latitude);
  const reach = radius + half * Math.SQRT2;
  const steps = Math.ceil(reach / CELL_STEP_KM);
  const cells = [];
  for (let i = -steps; i <= steps; i += 1) {
    for (let j = -steps; j <= steps; j += 1) {
      const lat = city.latitude + i * latStep;
      const lng = city.longitude + j * lngStep;
      if (haversineKm(city.latitude, city.longitude, lat, lng) <= reach) {
        cells.push(makeCell(city.ibgeId, lat, lng, half));
      }
    }
  }
  return cells;
}

/** Quatro quadrados que cobrem a célula. Para quando a meia-aresta chegaria abaixo de 1 km. */
export function splitCell(cell) {
  if (cell.halfKm / 2 < MIN_HALF_KM) return [];
  const childHalf = cell.halfKm / 2;
  const dLat = childHalf / KM_PER_DEG_LAT;
  const dLng = childHalf / kmPerDegLng(cell.lat);
  const children = [];
  for (const sy of [1, -1]) {
    for (const sx of [1, -1]) {
      children.push(makeCell(cell.ibgeId, cell.lat + sy * dLat, cell.lng + sx * dLng, childHalf));
    }
  }
  return children;
}
