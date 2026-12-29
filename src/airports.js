import catalog from './data/airports.json' with { type: 'json' };

export const airports = catalog.airports;
const byCode = new Map(airports.map((airport) => [airport.code, airport]));

export function findAirport(input) {
  return byCode.get(input.trim().toUpperCase());
}