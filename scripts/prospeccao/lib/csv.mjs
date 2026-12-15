export const COLUMNS = [
  ["name", "name"],
  ["city", "city"],
  ["uf", "uf"],
  ["phone", "phone"],
  ["instagram", "instagram"],
  ["rating", "rating"],
  ["reviews", "reviews"],
  ["maps_url", "mapsUrl"],
  ["qualification_reason", "qualificationReason"],
  ["place_id", "placeId"],
  ["website", "website"],
];

function cell(value) {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(rows) {
  const header = COLUMNS.map(([name]) => name).join(",");
  const lines = rows.map((row) => COLUMNS.map(([, key]) => cell(row[key])).join(","));
  return `${[header, ...lines].join("\n")}\n`;
}

export function publicRecord(row) {
  return {
    name: row.name,
    city: row.city,
    uf: row.uf,
    phone: row.phone,
    instagram: row.instagram,
    rating: row.rating,
    reviews: row.reviews,
    maps_url: row.mapsUrl,
    qualification_reason: row.qualificationReason,
    place_id: row.placeId,
    website: row.website,
  };
}
