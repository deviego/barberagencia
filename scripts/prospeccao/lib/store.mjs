import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

export function openStore(dir) {
  mkdirSync(dir, { recursive: true });
  const placesPath = join(dir, "places.jsonl");
  const checkpointPath = join(dir, "checkpoint.json");
  const places = [];
  const seen = new Set();
  if (existsSync(placesPath)) {
    const text = readFileSync(placesPath, "utf8");
    for (const line of text.split("\n")) {
      if (!line.trim()) continue;
      const row = JSON.parse(line);
      if (!row.placeId || seen.has(row.placeId)) continue;
      seen.add(row.placeId);
      places.push(row);
    }
  }
  let checkpoint = { version: 1, cities: {}, queries: {} };
  if (existsSync(checkpointPath)) {
    checkpoint = JSON.parse(readFileSync(checkpointPath, "utf8"));
    checkpoint.cities ??= {};
    checkpoint.queries ??= {};
  }

  function saveCheckpoint() {
    checkpoint.updatedAt = new Date().toISOString();
    const tmp = `${checkpointPath}.tmp`;
    writeFileSync(tmp, JSON.stringify(checkpoint));
    renameSync(tmp, checkpointPath);
  }

  return {
    places,
    seen,
    checkpoint,
    cityDone(ibgeId) {
      return checkpoint.cities[ibgeId]?.status === "done";
    },
    queryDone(id) {
      return checkpoint.queries[id]?.status === "done";
    },
    queryCapped(id) {
      return Boolean(checkpoint.queries[id]?.capped);
    },
    add(row) {
      if (!row.placeId || seen.has(row.placeId)) return false;
      seen.add(row.placeId);
      places.push(row);
      appendFileSync(placesPath, `${JSON.stringify(row)}\n`);
      return true;
    },
    markQuery(id, info) {
      checkpoint.queries[id] = { status: "done", ...info, at: new Date().toISOString() };
      saveCheckpoint();
    },
    markCity(ibgeId, info) {
      checkpoint.cities[ibgeId] = { status: "done", ...info, at: new Date().toISOString() };
      saveCheckpoint();
    },
    paths: { placesPath, checkpointPath },
  };
}
