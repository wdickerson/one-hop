import data from './metroAirportsData.json' with { type: 'json' };

const metroByAirport = new Map(data.metros.flatMap((metro) => metro.airportCodes.map((code) => [code, metro])));

export function metroForAirport(code) {
  return metroByAirport.get(code);
}