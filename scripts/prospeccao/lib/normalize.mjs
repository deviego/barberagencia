import { qualifyPlace, refineWithHtml } from "./qualify.mjs";

function component(place, type) {
  return (place.addressComponents || []).find((item) => (item.types || []).includes(type));
}

function mapsUrl(place) {
  if (place.googleMapsUri) return place.googleMapsUri;
  if (!place.id) return "";
  return `https://www.google.com/maps/search/?api=1&query_place_id=${encodeURIComponent(place.id)}`;
}

export function normalizePlace(place, searched) {
  const cityComp = component(place, "administrative_area_level_2") || component(place, "locality");
  const ufComp = component(place, "administrative_area_level_1");
  const ufShort = ufComp?.shortText || "";
  const uf = /^[A-Za-z]{2}$/.test(ufShort) ? ufShort.toUpperCase() : searched.uf;
  const qualification = qualifyPlace(place);
  return {
    placeId: place.id,
    name: place.displayName?.text || place.displayName || "",
    city: cityComp?.longText || searched.name,
    uf,
    phone: place.nationalPhoneNumber || "",
    instagram: qualification.instagram,
    rating: typeof place.rating === "number" ? place.rating : null,
    reviews: typeof place.userRatingCount === "number" ? place.userRatingCount : null,
    mapsUrl: mapsUrl(place),
    website: place.websiteUri || "",
    qualificationReason: qualification.reason,
    instagramVitrine: qualification.instagramVitrine,
    ambiguous: qualification.ambiguous,
    searchedIbgeId: searched.ibgeId,
    searchedName: searched.name,
    searchedUf: searched.uf,
    seenAt: new Date().toISOString(),
  };
}

export async function maybeRefine(row, { checkSites, fetchPage }) {
  if (!checkSites || !row.ambiguous || !row.website || typeof fetchPage !== "function") return row;
  const page = await fetchPage(row.website);
  const refined = refineWithHtml(
    { ambiguous: true, instagramVitrine: false, instagram: "", reason: row.qualificationReason, discarded: true },
    page?.html || "",
  );
  return {
    ...row,
    instagram: refined.instagram,
    qualificationReason: refined.reason,
    instagramVitrine: refined.instagramVitrine,
    ambiguous: refined.ambiguous,
  };
}
