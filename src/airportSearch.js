import { airports } from './airports.js';

const normalize = (text) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const index = airports.map((airport) => ({
  airport, code: airport.code.toLowerCase(), fields: [normalize(airport.name), normalize(airport.city)],
}));

export function searchAirports(query, excludedCodes = new Set()) {
  const normalized = normalize(query);
  if (Array.from(normalized.replaceAll(' ', '')).length < 3) return [];
  const terms = normalized.split(' ');
  const matches = [];
  for (const { airport, code, fields } of index) {
    if (excludedCodes.has(airport.code)) continue;
    let rank;
    if (code === normalized) rank = 0;
    else if (fields.includes(normalized)) rank = 1;
    else if (fields.some((field) => field.startsWith(normalized))) rank = 2;
    else if (fields.some((field) => field.includes(` ${normalized}`))) rank = 3;
    else if (terms.every((term) => code === term || fields.some((field) => field.includes(term)))) rank = 4;
    else continue;
    matches.push({ airport, rank });
  }
  // The catalog is already sorted by IATA code; stable sort preserves tie order.
  return matches.sort((a, b) => a.rank - b.rank).slice(0, 8).map(({ airport }) => airport);
}