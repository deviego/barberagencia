export const TEXT_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";

/** Enterprise. Não pede `reservable` (Atmosphere, US$ 40/1.000). O site da listagem basta para o filtro. */
export const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.addressComponents",
  "places.nationalPhoneNumber",
  "places.rating",
  "places.userRatingCount",
  "places.googleMapsUri",
  "places.websiteUri",
  "places.businessStatus",
  "nextPageToken",
].join(",");

export function buildTextSearchBody(rectangle, pageToken) {
  const body = {
    textQuery: "barbearia",
    pageSize: 20,
    languageCode: "pt-BR",
    regionCode: "BR",
    locationRestriction: { rectangle },
  };
  if (pageToken) body.pageToken = pageToken;
  return body;
}

export function createPace(qps) {
  const gap = 1000 / Math.max(Number(qps) || 0.1, 0.1);
  let next = 0;
  return async function pace() {
    const now = Date.now();
    const wait = Math.max(0, next - now);
    next = Math.max(now, next) + gap;
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  };
}

function retryDelayMs(response, attempt) {
  const header = Number(response.headers?.get?.("retry-after"));
  if (Number.isFinite(header) && header > 0) return header * 1000;
  return 1000 * 2 ** (attempt - 1);
}

async function postTextSearch({ apiKey, rectangle, pageToken, fetchImpl, pace, sleepImpl }) {
  await pace();
  let lastError = "Places não respondeu";
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const response = await fetchImpl(TEXT_SEARCH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": FIELD_MASK,
      },
      body: JSON.stringify(buildTextSearchBody(rectangle, pageToken)),
    });
    if (response.status === 429 || response.status >= 500) {
      lastError = `Places HTTP ${response.status}`;
      if (attempt === 5) break;
      await sleepImpl(retryDelayMs(response, attempt));
      continue;
    }
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Places HTTP ${response.status}: ${detail.slice(0, 280)}`);
    }
    return response.json();
  }
  throw new Error(lastError);
}

/** Pagina até 3 páginas (teto de 60 da Text Search). `capped` pede subdivisão da célula. */
export async function searchBarbearia({
  apiKey,
  rectangle,
  fetchImpl = fetch,
  pace = async () => {},
  sleepImpl = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  maxPages = 3,
}) {
  const places = [];
  let pageToken;
  let requests = 0;
  for (let page = 0; page < maxPages; page += 1) {
    const data = await postTextSearch({ apiKey, rectangle, pageToken, fetchImpl, pace, sleepImpl });
    requests += 1;
    places.push(...(data.places || []));
    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }
  return { places, requests, capped: places.length >= 60 || Boolean(pageToken) };
}
