import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'csv-parse/sync';

const source = 'https://raw.githubusercontent.com/mborsetti/airportsdata/v20261229/airportsdata/iata_macs.csv';
const requiredColumns = ['City Code', 'City Name', 'Airport Code'];
const validCode = (code) => /^[A-Z]{3}$/.test(code);
// One Hop treats Newark as serving the New York metro area; not a source assignment.
const nycOverride = { 'City Code': 'NYC', 'City Name': 'New York', 'Airport Code': 'EWR' };

export function buildMetroCatalog(csv, airports) {
  const rows = parse(csv, { bom: true, skip_empty_lines: true, columns(header) {
    for (const column of requiredColumns) if (!header.includes(column)) throw new Error(`Missing CSV column: ${column}`);
    return header;
  } });
  if (!rows.length) throw new Error('Metro CSV is empty.');
  const catalog = new Map(airports.map((airport) => [airport.code, airport]));
  const groups = new Map();
  const assigned = new Map();
  for (const row of [...rows, nycOverride]) {
    const code = row['City Code'].trim().toUpperCase();
    const name = row['City Name'].trim();
    const airportCode = row['Airport Code'].trim().toUpperCase();
    if (!validCode(code) || !validCode(airportCode) || !name) throw new Error('Invalid metro CSV row.');
    if (!catalog.has(airportCode)) continue;
    if (assigned.has(airportCode) && assigned.get(airportCode) !== code) throw new Error(`Multiple metros for ${airportCode}.`);
    assigned.set(airportCode, code);
    if (!groups.has(code)) groups.set(code, { name, members: new Set() });
    const group = groups.get(code);
    if (group.name !== name) throw new Error(`Conflicting names for ${code}.`);
    group.members.add(airportCode);
  }
  return [...groups.keys()].sort().flatMap((code) => {
    const { name, members } = groups.get(code);
    if (members.size < 2) return [];
    const airportCodes = [...members].sort();
    const points = airportCodes.map((member) => catalog.get(member).coordinates);
    const referenceLon = points[0][1];
    const lat = points.reduce((sum, [latitude]) => sum + latitude, 0) / points.length;
    const lonOffset = points.reduce((sum, [, longitude]) => sum + ((longitude - referenceLon + 540) % 360 - 180), 0) / points.length;
    const lon = (referenceLon + lonOffset + 540) % 360 - 180;
    return [{ code, name, airportCodes, coordinates: [Number(lat.toFixed(6)), Number(lon.toFixed(6))] }];
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [csv, catalog] = await Promise.all([
    readFile(new URL('../reference/airport-data/iata_macs.csv', import.meta.url), 'utf8'),
    readFile(new URL('../src/data/airports.json', import.meta.url), 'utf8'),
  ]);
  const metros = buildMetroCatalog(csv, JSON.parse(catalog).airports);
  await writeFile(new URL('../src/metroAirportsData.json', import.meta.url), `${JSON.stringify({ source, metros }, null, 2)}\n`);
  console.log(`Generated ${metros.length} metro areas.`);
}