import catalog from './data/airports.json' with { type: 'json' };

export const airports = catalog.airports;
const byCode = new Map(airports.map((airport) => [airport.code, airport]));
const excludedSeaplaneCodes = new Set(catalog.excludedSeaplaneCodes);

export function findAirport(input) {
  return byCode.get(input.trim().toUpperCase());
}

export function isSeaplaneDestination(code, name) {
  return excludedSeaplaneCodes.has(code) || (typeof name === 'string' && /seaplane/i.test(name));
}