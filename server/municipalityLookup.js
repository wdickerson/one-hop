import { airports } from '../src/airports.js';

const radians = (degrees) => degrees * Math.PI / 180;

// The haversine term is enough to rank great-circle distances and also
// handles airports on opposite sides of the International Date Line.
function distanceRank([originLat, originLon], [lat, lon]) {
  return Math.sin(radians(lat - originLat) / 2) ** 2
    + Math.cos(radians(originLat)) * Math.cos(radians(lat)) * Math.sin(radians(lon - originLon) / 2) ** 2;
}

export function createMunicipalityLookup(catalog) {
  const entries = catalog.filter(({ city }) => city).map((airport) => ({ city: airport.city.toLowerCase(), airport }));
  entries.sort((a, b) => a.city < b.city ? -1 : a.city > b.city ? 1 : 0);

  return (name, originCoordinates) => {
    if (typeof name !== 'string' || !name || !originCoordinates) return undefined;
    const city = name.toLowerCase();
    // Lower bound finds the first exact match; only that group needs scanning.
    let lo = 0;
    let hi = entries.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (entries[mid].city < city) lo = mid + 1;
      else hi = mid;
    }
    let closest;
    let bestDistance = Infinity;
    for (let index = lo; entries[index]?.city === city; index += 1) {
      const { airport } = entries[index];
      const distance = distanceRank(originCoordinates, airport.coordinates);
      if (distance < bestDistance || (distance === bestDistance && airport.code < closest.code)) {
        closest = airport;
        bestDistance = distance;
      }
    }
    return closest;
  };
}

// Built once per server process, not once per lookup or in the browser.
export const findAirportByMunicipality = createMunicipalityLookup(airports);